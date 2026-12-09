# ClawPod plugin

> 한국어 문서는 [README.ko.md](README.ko.md)를 읽어 주세요.

This plugin connects Claude Code to ClawPod. It contains the ClawPod MCP server and two skills.

| Part | Name | Function |
| --- | --- | --- |
| MCP server | `clawpod` | Claude Code uses the ClawPod tools with your ClawPod permissions. |
| Skill | `clawpod:clawpod-agent-files` | Reads and changes the instruction files of an agent, for example SOUL.md, AGENTS.md and WORKFLOW.md. |
| Skill | `clawpod:clawpod-agent-organization` | Plans and makes an agent organization. An agent organization is a team of agents that does the repeated work of a team lead. |

## Install

1. In Claude Code, enter this command:

   ```
   /plugin marketplace add Wondermove-Inc/clawpod-plugin
   ```

2. Enter this command:

   ```
   /plugin install clawpod@clawpod
   ```

3. When Claude Code asks for the ClawPod MCP URL, keep the default value.
4. Enter `/mcp`.
5. Select `clawpod`.
6. Sign in to ClawPod.
7. If `/mcp` shows a second ClawPod server that you added before, disable that server.
