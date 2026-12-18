# Tutor LMS for Wix (working name): Agent Contract

Wix CLI app (new CLI, `@wix/custom-extensions`). App ID `6cc448f3-6a8c-4e67-8a42-ea008f9a13f9`, namespace `@addonzeo/tutor-lms`, code identifier `tutor_lms`. Registered on the **addonzeo** Wix account.
Feature reference: the Tutor LMS WordPress plugin (https://wordpress.org/plugins/tutor/, https://tutorlms.com/). Reference only: no PHP is copied, and the public app name, logo and UI must be our own ("Tutor" is Themeum's brand). Coding standard: `../chat-bubbles` (approved on the Wix App Market). Design: `../wix-app-ui` + Wix Design System.

## Layout

```
.agents/
  research/tutor-inventory.md      # Gate 1: what Tutor LMS does (free + Pro)
  research/wix-evidence.md         # Gate 1: what Wix allows, with doc URLs
  specs/lms-wix-spec.md            # Gate 2: requirements + acceptance criteria
  tasks/architecture.md            # Gate 3: extensions, data flow, security, plans
  tasks/chunks.md                  # Gate 4: numbered chunks
  tasks/numbered-chunk-template.md # per-chunk record format (chunks/NNN-name.md)
  rules/                           # no-code-before-spec
  skills/wix-app, wix-docs, wix-design-system   # official Wix skills
src/                               # app code
```

## Gates

1. Research: Tutor LMS inventory + Wix evidence
2. Spec: approved by the owner
3. Architecture: approved by the owner
4. Chunks: a chunk is Ready only after 2 and 3 are approved
5. Implementation: one chunk at a time, only its listed files
6. Verification: typecheck, build, tests, dev-site check of each acceptance criterion
7. Release: **human owner only**

On 2026-12-17 the owner gave full permission to go from research to code without stopping at each gate ("architecture, code, sob suru koro"). The orchestrator records each gate as approved under that permission and lists any open questions at the end of the spec.

## Orchestrator rules

- The orchestrator plans, delegates one chunk per sub-agent with a self-contained prompt (chunk text, files, acceptance criteria, spec IDs), then reviews the result before the next chunk.
- Sub-agents never edit files outside their chunk, never re-plan scope, and report: files changed, checks run with results, criteria passed/failed, manual steps for the owner.
- No product code in `src/` without an approved chunk (`.agents/rules/no-code-before-spec.md`).
- Do not guess Wix APIs. Check `.agents/skills/wix-docs` (or the Wix MCP in `.mcp.json`) and cite the doc URL in the chunk record.
- Read `.agents/skills/wix-app/SKILL.md` before touching an extension; read `.agents/skills/wix-design-system` before editing dashboard `.tsx`.
- Follow `../chat-bubbles` for structure: `src/lib/plan-config.ts` for gating, `src/api/` for HTTP endpoints, `src/styles/wix-app-ui/` pinned copy, `tests/` with `node --test`.
- Grading, enrollment and progress are decided on the server, never trusted from the browser.
- Scaffold with the CLI: `npm run generate -- --params '<json>'`. Do not hand-write extension UUIDs.
- Node 24 first: `source ~/.nvm/nvm.sh && nvm use 24`.
- Checks: `npm run typecheck`, `npm run build`, `npm test`, `npm run dev` on a dev site.
- Secrets: never print or commit `.env.local`. Never send secrets to browser code.
- Git: commit only when the owner asks; message `chunk NNN: outcome`.

## Release: agents never run it

Agents MUST NOT run `npm run release`, `wix release`, `wix app release` or anything that publishes an app version. The owner runs the release.
