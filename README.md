# ClawPod plugin

> 한국어 문서는 [README.ko.md](README.ko.md)를 읽어 주세요.

A Claude Code plugin that bundles the ClawPod MCP connector and two skills.

| Part | Name | What it does |
| --- | --- | --- |
| MCP server | `clawpod` (http) | Calls ClawPod tools with the signed-in user's permissions. The URL is asked when you enable the plugin |
| Skill | `clawpod:clawpod-agent-files` | Reads and edits an agent's instruction files (SOUL.md, AGENTS.md, WORKFLOW.md and others) |
| Skill | `clawpod:clawpod-agent-organization` | Designs and builds a team of agents (an agent organization) for a team lead's recurring work. `scripts/org-data.mjs` needs Node 22; without Node, the skill's references describe how to do the same by hand |

## Install

Run these inside Claude Code:

```
/plugin marketplace add Wondermove-Inc/clawpod-plugin
/plugin install clawpod@clawpod
```

To try it once without installing, clone this repository and run `claude --plugin-dir <cloned folder>`.

1. When you enable the plugin, it asks for the **ClawPod MCP URL**. The default is production, `https://console.clawpod.cloud/mcp`. For another server (such as staging), enter that server's `MCP_PUBLIC_URL`. You can change it later in `/config`.
2. In `/mcp`, pick `clawpod` and sign in. The ClawPod server handles sign-in (OAuth) and issues the token.
3. If you already added the ClawPod MCP server yourself, its tools show up twice. Turn one of them off.
