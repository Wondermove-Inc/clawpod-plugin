/** Types for org-data.mjs. The test in this repo imports them; the skill itself only runs the .mjs. */
export type Text = { shown: string; en: string };          // shown: the lead's language; en: goes into the files
export type AgentRef = 'lead' | string;                      // 'lead' or an agents[].id
export type OrgData = {
  locale: string; status: 'draft' | 'approved' | 'built';
  organization: { name: string; purpose: Text };
  lead: { name: string; address: string; language: string; timezone: string; hours: string };
  people: Array<{ name: string; role: string }>;             // human teammates, view only
  agents: Array<{
    id: string;                                              // becomes agentId: ^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$, at most 20
    name: string; gender: 'female' | 'male'; title: Text; summary: Text;
    leader: boolean; reportsTo: AgentRef;
    does: Text[]; never: Text[]; asksLeadBefore: Text[];
    model: { main: string; sub: string; fallback: string; heartbeat: string; costTier: 'low' | 'medium' | 'high' };
    keyStatus: 'ok' | 'missing' | 'unknown'; skills: string[];
    setup?: 'pending' | 'done';                              // set during Greet
  }>;
  rooms: Array<{ id: string; name: string; members: string[]; purpose: Text }>;   // group rooms only; each agent's 1:1 room is implied
  flows: Array<{ title: Text; steps: Array<{ by: AgentRef; does: Text; to: AgentRef; gives: Text; asksLead: boolean }> }>;
  reports: Array<{ subject: Text; when: Text; to: AgentRef; where: Text }>;
  todos: Array<{ owner: 'lead' | 'leader' | 'done'; text: string; where: string }>;
  sources: Array<{ label: string; from: string }>;
};
export type RuleId = 'shape' | 'unique-id' | 'agent-id-slug' | 'unique-name' | 'one-leader' | 'leader-reports-to-lead'
  | 'known-ref' | 'no-cycle' | 'distinct-rooms' | 'lead-step-no-ask' | 'bilingual' | 'lead-info';
export type Problem = { rule: RuleId; at: string; message: string };     // at: a JSON path like agents[1].reportsTo
export type Room = { id: string; name: string; members: string[] };

export const RULES: Record<RuleId, string>;
export function checkOrgData(data: unknown): Problem[];
export function directRoomId(agentId: string): string;
export function roomsOf(data: OrgData, agentId: string): Room[];

export type AgentFiles = { soulMd: string; agentsMd: string; toolsMd: string; organizationsMd: string; workflowMd: string };
export type FileRuleId = 'files-shape' | 'templated-intact' | 'org-sections' | 'write-slot-left' | 'placeholder-once' | 'placeholder-left' | 'size';
export const ORG_SECTIONS: readonly string[];             // the five runtime H2 titles, in order
export const BUILD_MARKER: (org: string) => string;       // `Created by clawpod-agent-organization for ${org}`
export function writeSlot(name: string): string;          // `<!-- WRITE: ${name} -->`
export function roomPlaceholder(roomId: string): string;  // `ROOM_ID:${roomId}`
export function renderFiles(data: OrgData, agentId: string): AgentFiles;
export function verifyFiles(data: OrgData, agentId: string, files: AgentFiles, stage: 'drafted' | 'built'): Array<{ rule: FileRuleId; file: string; message: string }>  // file: a key of AgentFiles, or the stray key files-shape names;
export function roomIdEdits(organizationsMd: string, ids: Record<string, number>): Array<{ oldText: string; newText: string }>;
export function embedView(template: string, data: OrgData): string;  // the view with data as its org-data block, '<' '>' '&' escaped
