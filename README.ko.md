# ClawPod plugin

> English: [README.md](README.md)

Claude Code를 ClawPod에 연결하는 플러그인이에요. ClawPod MCP 서버와 스킬 두 개가 들어 있어요.

| 구성 | 이름 | 하는 일 |
| --- | --- | --- |
| MCP 서버 | `clawpod` | Claude Code가 내 ClawPod 권한으로 ClawPod 도구를 써요. |
| 스킬 | `clawpod:clawpod-agent-files` | 에이전트의 지시 파일(SOUL.md, AGENTS.md, WORKFLOW.md 등)을 읽고 고쳐요. |
| 스킬 | `clawpod:clawpod-agent-organization` | 에이전트 조직을 설계하고 만들어요. 에이전트 조직은 팀장이 반복해서 하는 일을 맡는 에이전트 팀이에요. |

## 설치

1. Claude Code에서 아래 명령을 입력해요.

   ```
   /plugin marketplace add Wondermove-Inc/clawpod-plugin
   ```

2. 아래 명령을 입력해요.

   ```
   /plugin install clawpod@clawpod
   ```

3. ClawPod MCP URL을 물으면 기본값을 그대로 둬요.
4. `/mcp`를 입력해요.
5. `clawpod`를 골라요.
6. ClawPod에 로그인해요.
7. 전에 직접 추가한 ClawPod 서버가 `/mcp`에 하나 더 보이면 그 서버를 꺼요.
