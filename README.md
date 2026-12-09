# ClawPod plugin

ClawPod MCP 커넥터와 스킬 두 개를 묶은 Claude Code 플러그인이다.

| 구성 | 이름 | 하는 일 |
| --- | --- | --- |
| MCP 서버 | `clawpod` (http) | ClawPod tool을 사용자 권한으로 쓴다. URL은 플러그인을 켤 때 입력한다 |
| 스킬 | `clawpod:clawpod-agent-files` | 에이전트의 지시 파일(SOUL.md, AGENTS.md, WORKFLOW.md 등)을 읽고 고친다 |
| 스킬 | `clawpod:clawpod-agent-organization` | 팀장의 반복 업무를 맡을 에이전트 조직을 설계하고 만든다. `scripts/org-data.mjs`에 Node 22가 필요하고, Node가 없으면 references에 적힌 대로 손으로 한다 |

## 설치

Claude Code 안에서 실행한다.

```
/plugin marketplace add Wondermove-Inc/clawpod-plugin
/plugin install clawpod@clawpod
```

설치하지 않고 한 번만 시험하려면 레포를 받아 `claude --plugin-dir <받은 폴더>`로 실행한다.

1. 켤 때 **ClawPod MCP URL**을 묻는다. 기본값은 프로덕션 `https://console.clawpod.cloud/mcp`이다. 다른 서버(stg 등)를 쓰면 그 서버의 `MCP_PUBLIC_URL`과 같은 값을 넣는다. 나중에 `/config`에서 바꿀 수 있다.
2. `/mcp`에서 `clawpod`를 골라 로그인한다. 로그인(OAuth)과 토큰 발급은 ClawPod 서버가 맡는다.
3. 이미 ClawPod MCP를 따로 등록해 두었다면 tool이 두 벌로 보이니 하나는 끈다.

## 출처

`clawpod-mcp` 레포 `dev`(PR #31 머지 커밋 `0bd05f4`, `stg`·`main`과 같은 내용)의 `skill/`을 `evals/`만 빼고 복사했다. 원본은 레포에 있으니 여기서 고치지 말고 레포에서 고친 뒤 다시 복사한다.
