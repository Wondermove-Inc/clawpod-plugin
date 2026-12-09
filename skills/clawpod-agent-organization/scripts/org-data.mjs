#!/usr/bin/env node
// Org data for the clawpod-agent-organization skill: one approved JSON file is the single source for the view and for every
// agent's files. This module checks it, renders each agent's files from it, and verifies the files after the runner writes
// its prose. No dependencies, so the skill folder runs wherever Node 22 runs.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** An agent id becomes the ClawPod agentId: lowercase letters, digits and hyphens, not starting or ending with a hyphen. */
const SLUG = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
const MAX_AGENT_ID = 20;
/** The files use these as markers; a value containing one, or a line break, would break a placeholder, a slot or a section. */
const UNSAFE = /ROOM_ID:|<!--\s*WRITE|[\r\n]/i;

export const RULES = {
  shape: 'The data has every required field with the right type and allowed value, no unknown field, and no value with a line break or a file marker (ROOM_ID:, <!-- WRITE).',
  'unique-id': 'Each agent id is used once, and each room id once, counting the 1:1 room every agent gets (direct-<agent id>).',
  'agent-id-slug': `An agent id is 1-${MAX_AGENT_ID} lowercase letters, digits and hyphens, not starting or ending with a hyphen; it becomes the agentId.`,
  'unique-name': 'Each agent name is used once, ignoring case and surrounding spaces, as ClawPod compares them.',
  'one-leader': 'Exactly one agent is the leader.',
  'leader-reports-to-lead': 'The leader reports to the lead.',
  'known-ref': 'Every reportsTo, flow step and report names the lead or an agent id, and every room member is an agent id.',
  'no-cycle': 'Following reportsTo from any agent reaches the leader or the lead without a loop.',
  'distinct-rooms': "Each group room has at least two different agents, and no two rooms have the same agents; an agent's 1:1 room already covers one agent.",
  'lead-step-no-ask': 'A flow step the lead takes or receives does not ask the lead first; the lead already sees it.',
  bilingual: 'Every text has both the lead-language text (shown) and the English text (en) that goes into the files.',
  'lead-info': "The lead's name, form of address, language, time zone and working hours are filled in.",
};

export const directRoomId = agentId => `direct-${agentId}`;

// ---- shape: a small schema language, so the expected shape is written once ----
const str = { kind: 'string' };
const bool = { kind: 'boolean' };
const oneOf = (...values) => ({ kind: 'enum', values });
const list = item => ({ kind: 'list', item });
const optional = spec => ({ ...spec, optional: true });
const obj = fields => ({ kind: 'object', fields });
const slug = { kind: 'string', pattern: SLUG, what: 'a slug (lowercase letters, digits and hyphens)' };
/** Marked so the bilingual rule can find every Text by walking the same spec. */
const TEXT = { ...obj({ shown: str, en: str }), text: true };

const ORG = obj({
  locale: str,
  status: oneOf('draft', 'approved', 'built'),
  organization: obj({ name: str, purpose: TEXT }),
  lead: obj({ name: str, address: str, language: str, timezone: str, hours: str }),
  people: list(obj({ name: str, role: str })),
  agents: list(obj({
    id: str, name: str, gender: oneOf('female', 'male'), title: TEXT, summary: TEXT,
    leader: bool, reportsTo: str, does: list(TEXT), never: list(TEXT), asksLeadBefore: list(TEXT),
    // Every slot is written out: the server runs a left-out slot on another slot's model, so the approved list would not show what runs.
    model: obj({ main: str, sub: str, fallback: str, heartbeat: str, costTier: oneOf('low', 'medium', 'high') }),
    keyStatus: oneOf('ok', 'missing', 'unknown'), skills: list(str), setup: optional(oneOf('pending', 'done')),
  })),
  rooms: list(obj({ id: slug, name: str, members: list(str), purpose: TEXT })),
  flows: list(obj({ title: TEXT, steps: list(obj({ by: str, does: TEXT, to: str, gives: TEXT, asksLead: bool })) })),
  reports: list(obj({ subject: TEXT, when: TEXT, to: str, where: TEXT })),
  todos: list(obj({ owner: oneOf('lead', 'leader', 'done'), text: str, where: str })),
  sources: list(obj({ label: str, from: str })),
});

const field = (at, key) => (at ? `${at}.${key}` : key);
const kindOf = value => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value);

/** Walks a value against a spec; `visit(spec, value, at)` sees every node whose shape is right. */
function walk(spec, value, at, out, visit = () => {}) {
  const wrong = expected => out.push([at || '(root)', `${at || 'The data'} should be ${expected}, not ${kindOf(value)}${typeof value === 'string' ? ` "${value}"` : ''}.`]);
  if (spec.kind === 'string') {
    if (typeof value !== 'string') return wrong('a string');
    if (UNSAFE.test(value)) return out.push([at, `${at} has a line break or a file marker ("ROOM_ID:" or "<!-- WRITE"); rephrase it as one line without them.`]);
    if (spec.pattern && !spec.pattern.test(value)) return wrong(spec.what);
  } else if (spec.kind === 'boolean') {
    if (typeof value !== 'boolean') return wrong('true or false');
  } else if (spec.kind === 'enum') {
    if (!spec.values.includes(value)) return wrong(`one of ${spec.values.map(item => `"${item}"`).join(', ')}`);
  } else if (spec.kind === 'list') {
    if (!Array.isArray(value)) return wrong('a list');
    value.forEach((item, index) => walk(spec.item, item, `${at}[${index}]`, out, visit));
  } else {
    if (kindOf(value) !== 'object') return wrong('an object');
    for (const [key, child] of Object.entries(spec.fields)) {
      if (value[key] === undefined) { if (!child.optional) out.push([field(at, key), `${field(at, key)} is missing.`]); continue; }
      walk(child, value[key], field(at, key), out, visit);
    }
    for (const key of Object.keys(value)) if (!(key in spec.fields)) out.push([field(at, key), `${field(at, key)} is not a known field.`]);
  }
  visit(spec, value, at);
}

// ---- rules after shape: each returns [at, message] pairs ----
const agentIds = data => new Set(data.agents.map(agent => agent.id));
const firstSeen = (items, keyOf) => {
  const seen = new Map();
  return items.flatMap((item, index) => {
    const key = keyOf(item);
    if (seen.has(key)) return [[index, seen.get(key)]];
    seen.set(key, index);
    return [];
  });
};

function uniqueIds(data) {
  const agents = firstSeen(data.agents, agent => agent.id)
    .map(([index, first]) => [`agents[${index}].id`, `Agent id "${data.agents[index].id}" is also used by agents[${first}].`]);
  const direct = new Set(data.agents.map(agent => directRoomId(agent.id)));
  const rooms = data.rooms.flatMap((room, index) => direct.has(room.id)
    ? [[`rooms[${index}].id`, `Room id "${room.id}" is the id of an agent's 1:1 room; choose another.`]] : []);
  const repeated = firstSeen(data.rooms, room => room.id)
    .map(([index, first]) => [`rooms[${index}].id`, `Room id "${data.rooms[index].id}" is also used by rooms[${first}].`]);
  return [...agents, ...rooms, ...repeated];
}

function references(data) {
  const ids = agentIds(data);
  const person = (at, ref) => (ref === 'lead' || ids.has(ref) ? [] : [[at, `${at} names "${ref}", which is not "lead" or an agent id.`]]);
  return [
    ...data.agents.flatMap((agent, index) => person(`agents[${index}].reportsTo`, agent.reportsTo)),
    ...data.rooms.flatMap((room, index) => room.members.flatMap((member, slot) => ids.has(member) ? []
      : [[`rooms[${index}].members[${slot}]`, `rooms[${index}].members[${slot}] names "${member}", which is not an agent id (the lead is in every room already).`]])),
    ...data.flows.flatMap((flow, index) => flow.steps.flatMap((step, slot) => [
      ...person(`flows[${index}].steps[${slot}].by`, step.by), ...person(`flows[${index}].steps[${slot}].to`, step.to)])),
    ...data.reports.flatMap((report, index) => person(`reports[${index}].to`, report.to)),
  ];
}

/** An agent is on a loop when following reportsTo brings it back to itself before reaching the leader or the lead. */
function loops(data) {
  const byId = new Map();
  for (const agent of data.agents) if (!byId.has(agent.id)) byId.set(agent.id, agent);
  return data.agents.flatMap((agent, index) => {
    if (agent.leader) return [];
    const path = [agent.id];
    for (let next = byId.get(agent.reportsTo); next && !next.leader; next = byId.get(next.reportsTo)) {
      if (next.id === agent.id) return [[`agents[${index}].reportsTo`, `${agent.id} reports in a loop: ${[...path, agent.id].join(' → ')}.`]];
      if (path.includes(next.id)) return [];
      path.push(next.id);
    }
    return [];
  });
}

function rooms(data) {
  const sets = data.rooms.map((room, index) => ({ index, members: [...new Set(room.members)].sort() }));
  const small = sets.filter(({ members }) => members.length < 2)
    .map(({ index }) => [`rooms[${index}].members`, `rooms[${index}] has fewer than two different agents; each agent's 1:1 room already covers one agent.`]);
  const groups = sets.filter(({ members }) => members.length >= 2);
  const same = firstSeen(groups, ({ members }) => members.join('\n'))
    .map(([position, first]) => [`rooms[${groups[position].index}].members`, `rooms[${groups[position].index}] has the same agents as rooms[${groups[first].index}]; ClawPod would return the same chat.`]);
  return [...small, ...same];
}

function texts(data) {
  const out = [];
  walk(ORG, data, '', [], (spec, value, at) => {
    if (!spec.text) return;
    for (const key of ['shown', 'en']) if (!value[key].trim()) out.push([`${at}.${key}`, `${at}.${key} is empty; every text needs ${key === 'en' ? 'the English that goes into the files' : "the lead's language for the view"}.`]);
  });
  return out;
}

/** Rule table. A rule runs only when the rules it needs found nothing, so every problem has exactly one owner. */
const RULE_TABLE = [
  { rule: 'shape', needs: [], check: data => { const out = []; walk(ORG, data, '', out); return out; } },
  { rule: 'unique-id', check: uniqueIds },
  { rule: 'agent-id-slug', check: data => data.agents.flatMap((agent, index) => SLUG.test(agent.id) && agent.id.length <= MAX_AGENT_ID ? []
    : [[`agents[${index}].id`, `Agent id "${agent.id}" is not 1-${MAX_AGENT_ID} lowercase letters, digits and hyphens.`]]) },
  { rule: 'unique-name', check: data => firstSeen(data.agents, agent => agent.name.trim().toLowerCase())
    .map(([index, first]) => [`agents[${index}].name`, `Agent name "${data.agents[index].name}" is also used by agents[${first}] (names are compared ignoring case).`]) },
  { rule: 'one-leader', check: data => {
    const count = data.agents.filter(agent => agent.leader).length;
    return count === 1 ? [] : [['agents', `${count} agents are marked leader; exactly one must be.`]];
  } },
  { rule: 'leader-reports-to-lead', needs: ['shape', 'one-leader'], check: data => data.agents.flatMap((agent, index) => agent.leader && agent.reportsTo !== 'lead'
    ? [[`agents[${index}].reportsTo`, `The leader ${agent.id} reports to "${agent.reportsTo}"; the leader reports to "lead".`]] : []) },
  { rule: 'known-ref', check: references },
  { rule: 'no-cycle', check: loops },
  { rule: 'distinct-rooms', check: rooms },
  { rule: 'lead-step-no-ask', check: data => data.flows.flatMap((flow, f) => flow.steps.flatMap((step, i) => step.asksLead && (step.by === 'lead' || step.to === 'lead')
    ? [[`flows[${f}].steps[${i}].asksLead`, `This step ${step.by === 'lead' ? 'is taken by' : 'goes to'} the lead, so it does not ask the lead first; set asksLead to false.`]] : [])) },
  { rule: 'bilingual', check: texts },
  { rule: 'lead-info', check: data => Object.entries(data.lead).flatMap(([key, value]) => value.trim() ? [] : [[`lead.${key}`, `lead.${key} is empty.`]]) },
];

export function checkOrgData(data) {
  const failed = new Set();
  const problems = [];
  for (const { rule, needs = ['shape'], check } of RULE_TABLE) {
    if (needs.some(need => failed.has(need))) continue;
    const found = check(data).map(([at, message]) => ({ rule, at, message }));
    if (found.length) failed.add(rule);
    problems.push(...found);
  }
  return problems;
}

/** An agent's rooms: the group rooms that list it, then its 1:1 room with the lead. Rooms are derived, never stored per agent. */
export function roomsOf(data, agentId) {
  const agent = data.agents.find(candidate => candidate.id === agentId);
  return [
    ...data.rooms.filter(room => room.members.includes(agentId)).map(({ id, name, members }) => ({ id, name, members: [...members] })),
    { id: directRoomId(agentId), name: `${agent?.name ?? agentId} and ${data.lead.name}`, members: [agentId] },
  ];
}

// ---- rendering: each file is a list of fixed parts and write slots, so verifying uses the very parts that rendered it ----
export const ORG_SECTIONS = ['Organizations and Teams', 'Members and Responsibilities', 'Collaboration and Dependencies', 'Decision Ownership', 'Reporting'];
export const BUILD_MARKER = org => `Created by clawpod-agent-organization for ${org}`;
export const writeSlot = name => `<!-- WRITE: ${name} -->`;
export const roomPlaceholder = roomId => `ROOM_ID:${roomId}`;
const MAX_FILE = 100_000;
const PLACEHOLDER = /ROOM_ID:([a-z0-9](?:[a-z0-9-]*[a-z0-9])?)(?![a-z0-9-])/g;

const fixed = text => ({ text });
const slot = name => ({ slot: name });
const en = text => text.en;
const cell = value => value.replace(/\|/g, '\\|');
const labeled = (label, value) => `- ${label}: ${value}`;
const items = (label, values) => (values.length ? [`- ${label}:`, ...values.map(value => `  - ${value}`)].join('\n') : labeled(label, 'None'));
/** A section repeats its block per item; an empty section keeps the template's fields with None, so no label disappears. */
const blocks = (list, render, labels) => (list.length ? list.map(render) : [labels.map(label => labeled(label, 'None')).join('\n')]).join('\n\n');

/** What an agent must ask the lead before: its own asksLeadBefore items and the flow steps it takes that the lead approves. */
const leadGates = (data, agent) => [
  ...agent.asksLeadBefore.map(en),
  ...data.flows.flatMap(flow => flow.steps.filter(step => step.by === agent.id && step.asksLead).map(step => en(step.does))),
];

function context(data, agentId) {
  const problems = checkOrgData(data);
  if (problems.length) throw new Error(`The org data has problems; run check and fix them first: ${problems.map(problem => `${problem.at}: ${problem.message}`).join(' ')}`);
  const agent = data.agents.find(candidate => candidate.id === agentId);
  if (!agent) throw new Error(`No agent with id "${agentId}" in the org data.`);
  const byId = new Map(data.agents.map(each => [each.id, each]));
  const who = ref => (ref === 'lead' ? `${data.lead.name} (team lead)` : `${byId.get(ref).name} (${ref})`);
  return { data, agent, who, address: data.lead.address, leader: data.agents.find(each => each.leader) };
}

function soulParts({ data, agent, address }) {
  const gates = leadGates(data, agent);
  return [
    fixed(`Name: ${agent.name}. Gender: ${agent.gender}.\n${BUILD_MARKER(data.organization.name)}\n\n# ${agent.name} - ${agent.title.en}\n\n## Identity`), slot('soul.identity'),
    fixed('## Responsibilities'), slot('soul.responsibilities'),
    fixed('## Skills'), slot('soul.skills'),
    fixed(`## Communication Style\n\nReply to ${address} in ${data.lead.language}.`), slot('soul.communication-style'),
    fixed([
      '## Decision Making', '',
      'I decide:', ...agent.does.map(text => `- ${text.en}`), '',
      `I ask ${address} before:`, ...(gates.length ? gates.map(gate => `- ${gate}`) : ['- Nothing beyond the flows in ORGANIZATIONS.md']), '',
      'I never:', ...(agent.never.length ? agent.never.map(text => `- ${text.en}`) : ['- Nothing listed']), '',
      '## Boundaries',
    ].join('\n')), slot('soul.boundaries'),
    fixed('## Goals'), slot('soul.goals'),
    fixed('## Working Principles'), slot('soul.working-principles'),
  ];
}

function organizationsParts({ data, agent, who, address, leader }) {
  const org = data.organization.name;
  const lead = [labeled('Name and role', `${data.lead.name}, team lead (a person)`), labeled('Organization', org),
    labeled('Responsibilities and expected outcomes', 'Sets priorities and makes the decisions under Decision Ownership.'),
    labeled('Decisions this role owns', 'The decisions under Decision Ownership.'), labeled('Reports to', 'None'), labeled('Contact', 'None')].join('\n');
  const member = each => [
    labeled('Name and role', `${each.name} (${each.id}), ${each.title.en}${each.leader ? ', leader of the agents' : ''}`), labeled('Organization', org),
    labeled('Responsibilities and expected outcomes', each.summary.en), items('Decisions this role owns', each.does.map(en)),
    labeled('Reports to', who(each.reportsTo)), labeled('Contact', 'None'),
    items('Never does', each.never.map(en)), items(`Asks ${address} before`, leadGates(data, each)),
  ].join('\n');
  const steps = data.flows.flatMap(flow => flow.steps.map((step, index) => ({ flow, step, index })));
  const step = ({ flow, step: each, index }) => [
    labeled('Participating roles or teams', `${who(each.by)} and ${who(each.to)} (${flow.title.en}, step ${index + 1})`),
    labeled('Responsibility of each participant', `${who(each.by)}: ${each.does.en}`),
    labeled('What is received, and from whom', `${each.gives.en}, from ${who(each.by)}`),
    labeled('What is provided, and to whom', `${each.gives.en}, to ${who(each.to)}`),
    labeled('When responsibility passes to the next participant', `When ${who(each.by)} hands over ${each.gives.en}${each.asksLead ? `, after ${address} approves` : ''}`),
  ].join('\n');
  const decisions = data.agents.flatMap(each => leadGates(data, each).map(text => ({ each, text })));
  const decision = ({ each, text }) => [labeled('Decision or situation', text), labeled('Decision owner', who('lead')), labeled('Roles to consult', who(each.id))].join('\n');
  const row = values => `| ${values.map(cell).join(' | ')} |`;
  const rooms = roomsOf(data, agent.id).filter(room => room.id !== directRoomId(agent.id));
  const purpose = id => data.rooms.find(room => room.id === id).purpose.en;
  return [fixed([
    '# ORGANIZATIONS.md - Organizations and Reporting', '',
    `## ${ORG_SECTIONS[0]}`, '',
    [labeled('Name', org), labeled('Purpose and expected outcomes', data.organization.purpose.en), labeled('Parent organization', 'None'), labeled('Lead', `${who('lead')}; agent leader: ${who(leader.id)}`)].join('\n'), '',
    `## ${ORG_SECTIONS[1]}`, '', [lead, ...data.agents.map(member)].join('\n\n'), '',
    `## ${ORG_SECTIONS[2]}`, '', blocks(steps, step, ['Participating roles or teams', 'Responsibility of each participant', 'What is received, and from whom', 'What is provided, and to whom', 'When responsibility passes to the next participant']), '',
    `## ${ORG_SECTIONS[3]}`, '', blocks(decisions, decision, ['Decision or situation', 'Decision owner', 'Roles to consult']), '',
    `## ${ORG_SECTIONS[4]}`, '',
    '| Subject or event | Timing or trigger | Recipient | Channel or location |',
    '| ---------------- | ----------------- | --------- | ------------------- |',
    ...(data.reports.length ? data.reports.map(report => row([report.subject.en, report.when.en, who(report.to), report.where.en])) : [row(['None', 'None', 'None', 'None'])]), '',
    '## Rooms', '',
    '| Room | Room id | Members | Use it for |', '| --- | --- | --- | --- |',
    ...(rooms.length ? rooms.map(room => `| ${cell(room.name)} | ${roomPlaceholder(room.id)} | ${cell(room.members.map(who).join(', '))} | ${cell(purpose(room.id))} |`) : [row(['None', 'None', 'None', 'None'])]), '',
    '## This agent', '',
    `You are ${agent.name} (${agent.id}).`,
    `Your 1:1 room with ${data.lead.name}: ${roomPlaceholder(directRoomId(agent.id))}`, '',
  ].join('\n'))];
}

function workflowParts({ data, agent, address }) {
  const gates = leadGates(data, agent);
  return [
    fixed('# WORKFLOW.md - Organization and Agent Work Rules\n\n## Routing'), slot('workflow.routing'),
    fixed([
      '## Gates', '',
      ...(gates.length ? gates.map(gate => `Before ${gate}: ask ${address} in your 1:1 room and wait.`) : [`Nothing you start needs ${address}'s approval first.`]),
      `No approval needed for your own decisions: ${agent.does.map(en).join('; ') || 'none listed'}.`, '',
      '## Execution',
    ].join('\n')), slot('workflow.execution'),
    fixed('## Evidence'), slot('workflow.evidence'),
    fixed('## Closure'), slot('workflow.closure'),
    fixed('## Stop conditions'), slot('workflow.stop-conditions'),
  ];
}

/** The file table. AGENTS.md and TOOLS.md render nothing fixed: a team habit or a system note never grants authority. */
const FILES = {
  soulMd: soulParts,
  agentsMd: () => [slot('agents.team-habits')],
  toolsMd: () => [slot('tools.systems')],
  organizationsMd: organizationsParts,
  workflowMd: workflowParts,
};
/** Parts are separated by a blank line; nothing is added at the end, so a file of one empty slot is an empty file. */
const join = parts => parts.map(part => ('slot' in part ? writeSlot(part.slot) : part.text)).join('\n\n');
const partsOf = (data, agentId) => {
  const ctx = context(data, agentId);
  return Object.fromEntries(Object.entries(FILES).map(([name, parts]) => [name, parts(ctx)]));
};

export function renderFiles(data, agentId) {
  return Object.fromEntries(Object.entries(partsOf(data, agentId)).map(([name, parts]) => [name, join(parts)]));
}

/** A rendered part as a pattern: verbatim, except that a room placeholder may already hold its id. */
const partPattern = text => new RegExp(text.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(PLACEHOLDER, '(?:ROOM_ID:$1|[^\\s|]+)'));
const count = (text, placeholder) => text.split('\n').reduce((total, line) => total + [...line.matchAll(PLACEHOLDER)].filter(match => match[0] === placeholder).length, 0);

const FILE_KEYS = Object.keys(FILES);
const asObject = value => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
const FILES_SHAPE = `The files are one JSON object with exactly the keys ${FILE_KEYS.join(', ')}, each the whole text of that file, as render prints them.`;

/**
 * File rules, like the data rules: a rule runs only when the rules it needs found nothing, and every rule needs files-shape.
 * `stages` limits a rule to the drafted files (placeholders still in) or the built ones (ids filled in).
 */
const FILE_RULES = [
  { rule: 'files-shape', needs: [], check: ({ files }) => [
    ...FILE_KEYS.filter(key => typeof asObject(files)[key] !== 'string').map(key => [key, `${key} is missing or not text. ${FILES_SHAPE}`]),
    ...Object.keys(asObject(files)).filter(key => !FILE_KEYS.includes(key)).map(key => [key, `${key} is not one of the keys. ${FILES_SHAPE}`]),
  ] },
  { rule: 'templated-intact', check: ({ parts, files }) => Object.entries(parts).flatMap(([file, list]) => list
    .filter(part => 'text' in part && !partPattern(part.text).test(files[file]))
    .map(part => [file, `${file} changed or lost rendered text starting "${part.text.trim().split('\n')[0]}"; restore it from render.`])) },
  { rule: 'org-sections', check: ({ files }) => {
    const wanted = [...ORG_SECTIONS, 'Rooms'];
    const found = files.organizationsMd.split('\n').filter(line => line.startsWith('## ')).map(line => line.slice(3).trim()).filter(title => wanted.includes(title));
    return found.join('\n') === wanted.join('\n') ? [] : [['organizationsMd', `organizationsMd must have the sections ${wanted.join(', ')} in that order; found ${found.join(', ') || 'none'}.`]];
  } },
  { rule: 'write-slot-left', check: ({ files }) => Object.entries(files).filter(([, text]) => /<!--\s*WRITE:/.test(text))
    .map(([file]) => [file, `${file} still has a write slot (<!-- WRITE: ... -->); write that part.`]) },
  { rule: 'placeholder-once', stages: ['drafted'], check: ({ rooms, files }) => rooms.flatMap(room => {
    const placeholder = roomPlaceholder(room.id);
    return Object.entries(files).flatMap(([file, text]) => {
      const times = count(text, placeholder);
      const want = file === 'organizationsMd' ? 1 : 0;
      return times === want ? [] : [[file, `${placeholder} appears ${times} times in ${file}; it must appear ${want ? 'exactly once' : 'only'} in organizationsMd${want ? '' : ', nowhere else'}.`]];
    });
  }) },
  { rule: 'placeholder-left', stages: ['built'], check: ({ files }) => Object.entries(files).filter(([, text]) => text.includes('ROOM_ID:'))
    .map(([file]) => [file, `${file} still has a ROOM_ID: placeholder; apply the room id edits.`]) },
  { rule: 'size', check: ({ files }) => Object.entries(files).filter(([, text]) => text.length > MAX_FILE)
    .map(([file, text]) => [file, `${file} has ${text.length} characters; the limit is ${MAX_FILE}.`]) },
];

export function verifyFiles(data, agentId, files, stage) {
  const input = { parts: partsOf(data, agentId), files, rooms: roomsOf(data, agentId) };
  const failed = new Set();
  const problems = [];
  for (const { rule, needs = ['files-shape'], stages, check } of FILE_RULES) {
    if ((stages && !stages.includes(stage)) || needs.some(need => failed.has(need))) continue;
    const found = check(input).map(([file, message]) => ({ rule, file, message }));
    if (found.length) failed.add(rule);
    problems.push(...found);
  }
  return problems;
}

/** One update_agent_files edit per placeholder line, in file order. The whole line is the oldText, so it occurs exactly once. */
export function roomIdEdits(organizationsMd, ids) {
  return organizationsMd.split('\n').flatMap(line => {
    const fillable = [...line.matchAll(PLACEHOLDER)].filter(match => match[1] in ids);
    return fillable.length ? [{ oldText: line, newText: line.replace(PLACEHOLDER, (whole, id) => (id in ids ? String(ids[id]) : whole)) }] : [];
  });
}

// ---- View ----
const VIEW_TEMPLATE = new URL('../assets/org-view.html', import.meta.url);
const DATA_BLOCK = /(<script type="application\/json" id="org-data">)[\s\S]*?(<\/script>)/;
/** JSON inside an HTML script element: with these escaped, no text can end the element or open a comment, and it parses the same. */
const EMBED_ESCAPES = { '<': '\\u003c', '>': '\\u003e', '&': '\\u0026', '\u2028': '\\u2028', '\u2029': '\\u2029' };
const EMBED_UNSAFE = new RegExp(`[${Object.keys(EMBED_ESCAPES).join('')}]`, 'g');

/** The view with `data` as its one org-data block. Nothing else in the template changes, so its CSP hashes still hold. */
export function embedView(template, data) {
  const blocks = template.split('id="org-data"').length - 1;
  if (blocks !== 1) throw new Error(`The view template must have exactly one org-data block, not ${blocks}.`);
  const json = JSON.stringify(data).replace(EMBED_UNSAFE, char => EMBED_ESCAPES[char]);
  return template.replace(DATA_BLOCK, (whole, open, close) => `${open}${json}${close}`);
}


// ---- CLI ----
const readJson = file => JSON.parse(readFileSync(file, 'utf8'));
const printProblems = problems => {
  for (const problem of problems) process.stdout.write(`${JSON.stringify(problem)}\n`);
  return problems.length ? 1 : 0;
};
const COMMANDS = {
  check: { args: ['<data.json>'], run: ([file]) => printProblems(checkOrgData(readJson(file))) },
  render: { args: ['<data.json>', '<agentId>'], run: ([file, agentId]) => {
    process.stdout.write(`${JSON.stringify(renderFiles(readJson(file), agentId), null, 2)}\n`);
    return 0;
  } },
  verify: { args: ['<data.json>', '<agentId>', '<files.json>', '<drafted|built>'], run: ([file, agentId, filesFile, stage]) => {
    if (stage !== 'drafted' && stage !== 'built') throw new Error(`Stage must be drafted or built, not "${stage}".`);
    return printProblems(verifyFiles(readJson(file), agentId, readJson(filesFile), stage));
  } },
  'room-edits': { args: ['<organizations.md>', '<ids.json>'], run: ([file, idsFile]) => {
    process.stdout.write(`${JSON.stringify(roomIdEdits(readFileSync(file, 'utf8'), readJson(idsFile)), null, 2)}\n`);
    return 0;
  } },
  // The lead sees no warnings, so data the checker rejects never becomes a page.
  view: { args: ['<data.json>', '<out.html>'], run: ([file, out]) => {
    const data = readJson(file);
    const problems = checkOrgData(data);
    if (problems.length) return printProblems(problems);
    writeFileSync(out, embedView(readFileSync(VIEW_TEMPLATE, 'utf8'), data));
    return 0;
  } },
};

function main(argv) {
  const [name, ...args] = argv;
  const command = COMMANDS[name];
  if (!command || args.length !== command.args.length) {
    for (const [each, { args: shape }] of Object.entries(COMMANDS)) process.stderr.write(`Usage: node scripts/org-data.mjs ${each} ${shape.join(' ')}\n`);
    return 2;
  }
  try {
    return command.run(args);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
