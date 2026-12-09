# How ClawPod works, for designing a team

Read this before Draft, and again when the lead asks why the team is shaped the way it is. Each item is a fact about
ClawPod followed by what it means for the design. How to call each tool is not here: the tool descriptions and each
call's result say that at the step where it matters, so follow them. Runtime facts were checked against clawpod-agent
`6551167`. Items marked "current server behavior" can change without notice.

## Agents and their files

- **Each agent runs in its own pod with its own workspace. Agents share no disk.**
  So: work moves between agents only through rooms, attachments and Tasks. Never plan "A leaves a file for B".
- **On every turn an agent reads its instruction files (SOUL, AGENTS, TOOLS, ORGANIZATIONS and WORKFLOW), and
  WORKFLOW.md is the procedure it puts first. Sub-agents and scheduled runs do not read MEMORY.md or HEARTBEAT.md.**
  So: the team's rules live in ORGANIZATIONS.md and WORKFLOW.md, where every turn sees them.
- **A file longer than 20,000 characters (60,000 for SOUL.md and WORKFLOW.md) loses its middle when the agent reads it.**
  So: keep every file short and put what matters most at the top.
- **AGENTS.md starts empty in ClawPod.**
  So: write there only the working habits this team needs, or nothing.
- **ORGANIZATIONS.md has a platform form with five sections: Organizations and Teams, Members and Responsibilities,
  Collaboration and Dependencies, Decision Ownership, Reporting. An agent created without the file gets the empty form.**
  So: every agent gets all five sections filled in. The renderer does this from the approved data (agent-files.md).
- **Agents keep their own WORKFLOW.md current with what they learn, and may edit a role file such as SOUL.md when their
  role has to change, telling a person when they do.**
  So: the lead's approval covers the files as sent at creation. Check that the files are exactly as sent only until the
  greeting; after that, edits are the agent's normal work.
- **The `create_agent` result warns that a new agent's first reply can take a while.**
  So: every Build ends with Greet (build.md): each agent is greeted in its 1:1 room and says when it is ready before it
  gets any work. Do not tell an agent how to get ready.
- **An agent does not inherit its creator's permissions, and a rule written in a file guides the agent; ClawPod does not
  enforce it.**
  So: tell the lead that "asks you before" rules are followed by the agent, not enforced. Anything that must be
  impossible has to be blocked by permissions or by keeping the access away from the agent.

## Rooms and messages

- **Rooms are created only with `create_chat`; agents cannot create rooms. Asking again for the same agents in the same
  organization gives back the room that exists: for one agent, your 1:1 room with it; for several, the group room with
  exactly those agents.**
  So: Build creates every room the team needs, two-agent rooms included, and no two rooms may have the same members
  (the checker refuses that).
- **Everyone in a room receives every message, and each agent in it spends a turn (a model call) on it. A message sent
  through ClawPod names no recipient, and a message an agent posts wakes the other agents in the room too. Nothing caps
  such a chain: each agent decides whether to answer.**
  So: a group room holds only the members who must see every message in it. One message in a room of N agents costs N
  turns. Every message names the agent who should act on it, and an agent answers a group-room message only when it
  names that agent.
- **An agent posts with `room_send` and the room's numeric id, the same id `create_chat` returns (the agent sees it as
  room-<N>).**
  So: room ids are written in one place, the Rooms table of ORGANIZATIONS.md, and filled in once the rooms exist.
- **All room messages for an agent go into one conversation; rooms do not get separate contexts (current server
  behavior).**
  So: group-room and 1:1 work mix in the agent's context. Have each message say which room and which piece of work it
  belongs to, and keep the number of rooms small.

## Organizations, models and limits

- **Creating an organization needs the `core:org:Create` permission. Workspace admins have it; anyone else needs an IAM
  policy that grants it. The creator and every workspace admin become admins of the new organization, and people are
  invited to it only in the portal (current server behavior).**
  So: in Draft, say in one line that creating the organization needs this permission. Check confirms it with a dry run
  (build.md). The lead invites teammates in the portal afterwards.
- **An agent has four model slots: main, sub (for its sub-agents), fallback and heartbeat. Heartbeat runs on a schedule
  even when nobody talks to the agent. A slot that is left out is not empty: ClawPod runs it on another slot's model
  (current server behavior).**
  So: the org data names all four slots, and the approval list shows each agent's cost tier and that heartbeat spends
  money while the team is idle.
- **The default HEARTBEAT.md is the same work-board loop for every role, and it does not run at an exact time.**
  So: recurring work goes into WORKFLOW.md. Work that must happen at a set time goes through Tasks or a webhook.
- **Agents can install only official or workspace skill packages.**
  So: a procedure specific to this team goes into WORKFLOW.md, not into a new skill.
- **Secrets are added on the agent's Secrets page in the portal, or by the agent itself with `memory_secret` in its 1:1
  room.**
  So: the skill never takes a secret. A secret pasted into this conversation counts as exposed, so it is revoked and
  reissued, and the new one is added in one of those two ways.
