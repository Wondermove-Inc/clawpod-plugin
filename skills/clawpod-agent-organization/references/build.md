# Checking and building the team

Read this before Check and keep it open through Build, Greet, First task and Hand off. It gives the order of the calls
and what the skill decides between them. How to fill in each call, what an error means and how to wait come from the
tool descriptions and the call results; when they say what to do next, do that first.

## Check: before the lead approves

Everything that can be checked is checked before the lead sees the list, so the lead approves once and Build runs
without coming back to them.

1. Dry-run `create_organization` with the organization name: it shows whether the lead may create it, whether the
   workspace has room for another organization, and whether the name is free.
2. Read `list_agents` and compare each planned name and agent id with the existing ones, ignoring case, and with the
   other names in this team.
3. Pick each agent's four models from `list_models` and its keys from `list_credential_profiles`. The results and the
   field descriptions say how to choose.
4. If the organization already exists, dry-run `create_agent` for every agent with the input Build will send, without
   the five files: they are written after approval, and `verify` checks them. Otherwise these dry runs happen in Build,
   right after the organization is created.
5. Put the outcome on the approval list in three groups: passed; problems, each with a proposed fix; and what cannot be
   known yet (the agent limit, dry runs that need the organization first, names held by agents the lead cannot see).

A problem found here is shown to the lead, not a reason to stop: ClawPod makes the final decision when the real call
runs.

## Build

Use the input that was checked and approved, unchanged.

1. **Read** what the calls need: `whoami`, `list_organizations`, `list_agents`, `list_models`,
   `list_credential_profiles`, `list_agent_images`, `list_agent_presets`, and `list_skill_catalog` only when the team
   uses skills.
2. **Keys.** Check already judged them; an agent without a usable key is on the approval list as a problem.
3. **Create the organization** with `create_organization`, unless it already exists.
4. **Create each agent** with `create_agent`: the organization's id, all four models, the image, an avatar that fits the
   agent's gender, the keys, and the five files from agent-files.md with their room placeholders. Dry-run each agent
   with exactly that input, files included, then create it; ask the lead again only if a fix changes an approved name,
   model, key or the number of agents. If ClawPod refuses an agent because the workspace limit is reached, stop there:
   show what was created and what was not, with the delete link each create result gives for what was created, and ask
   whether to shrink the team and approve again, or to keep what exists.
5. **Create the rooms** with `create_chat`: each group room with its numeric agent ids, then every agent's 1:1 room with
   the lead (one agent id). Always pass the organization's id.
6. **Fill in the room ids.** Once an agent is running, write a JSON object from room id to chat id, for example
   `{"weekly-report": 101, "direct-nora": 102}`, and run
   `node scripts/org-data.mjs room-edits <organizations.md> <ids.json>` on the ORGANIZATIONS.md you sent. It prints one
   edit per placeholder line; send them with `update_agent_files`. These edits were on the approval list, so they need
   no new approval. If the call fails, follow its result; before trying again, read the file and look for the
   placeholders again.
7. **Install skills** with `install_agent_skill` when the team uses any, and check the status in the result.
8. **Verify.** Read `list_agents` once to see every agent's readiness and keys. Read each agent's files with
   `get_agent_files`, save them as `{soulMd, agentsMd, toolsMd, organizationsMd, workflowMd}`, and run
   `node scripts/org-data.mjs verify <data.json> <agentId> <files.json> built`.

## Greet

A new agent prepares itself in its first conversation, so it is greeted before it gets any work. Greet every agent,
always.

1. Send the greeting to every agent's 1:1 room first, all of them, before reading any reply: the agents get ready at the
   same time. Use `send_chat_message` with `task: true`, and note each agent's `taskToken` and `afterMessageId`.
2. Build each greeting from this template, filling the angle brackets from the approval list. Add nothing the lead did
   not say.

   > Hi <agent>. I'm <lead name>; please call me <address>. I work in <language>, <timezone>, usually <hours>. I set up
   > <org> today; your role and the team are in SOUL.md and ORGANIZATIONS.md as I approved them. Take the time you need
   > to get set up. When you are ready to work, tell me, along with anything you still need from me. You can reach me
   > here in ClawPod chat.

3. Read each room with `list_chat_messages`, passing that agent's `afterMessageId` and `taskToken`.
   - `[DONE]`: the agent is ready.
   - `[BLOCKED]`: pass its question to the lead word for word, and send the lead's answer back to that room.
   - No reply yet: keep waiting the way the read result says. The skill keeps no timer of its own. If the lead wants to
     go on without waiting, report that agent as "getting ready" and move to the next step.

Do not tell an agent how to get ready, what to skip or in what order. Send no work before an agent says it is ready.
Send no greeting to a group room: nobody there knows who should answer.

## First task

Only when the lead wants it. Use the small, reversible, real piece of work chosen while asking questions. Send it after
the agents are running, their keys work and Greet is done: send it to the leader's 1:1 room with `send_chat_message` and
`task: true`, then read it with `list_chat_messages` and the `taskToken`, waiting the way the result says. If the lead
does not want to wait, give them the room link from the result and say what to look for.

## Hand off

After the first task, or when the lead declined it, send one message to the leader's 1:1 room with the work that is
left: what, who, where, and how everyone will know it is done. The lead's details already went out with the greeting.

## Resuming

- A write whose answer was lost is retried the way the tool descriptions and results say.
- If the session changed and the earlier calls are unknown, find what was built by its marker. Every agent the skill
  creates has `Created by clawpod-agent-organization for <org>` in its SOUL.md. Take over only agents with that line
  in the same organization; an agent with the same name elsewhere is not this team's.

## When something fails

Follow the result's `nextActions` first. The skill adds only the decisions that change the approved list: a new name
after a clash, fewer agents because of a limit, another model because of a key. Then show the lead what changed against
the approved list and get approval again before going on.
