---
name: gugujik-webapp-ops
description: Use when modifying, debugging, deploying, benchmarking, or documenting the Gugujik Jobs React/Firebase web app, crawler, local Codex analysis agent, resume workflows, or job application tracker.
---

# Gugujik Webapp Ops

## First Reads

Before changing behavior, read:

- `docs/gugujik-agent.md`
- `docs/engineering-notes.md`
- Relevant source files under `frontend/`, `local-crawler/`, `functions/`, and Firebase rules.

## Operating Rules

- If a wrong diagnosis, broken deploy, failed test, or repeated issue happens, append it to `docs/engineering-notes.md` with cause and prevention.
- Keep private user data under `users/{uid}/...`; do not reintroduce top-level personal collections except for read-only migration.
- When adding a Firestore query, check whether `firestore.indexes.json` also needs an index.
- When adding Storage or Firestore writes, update rules and test the real browser path, not only Admin SDK scripts.
- For Korean UI tests, prefer stable selectors and roles. Avoid relying only on Korean text in PowerShell output.
- Do not quote tokens, emails, service account data, or sensitive `firebase-debug.log` content in user-facing messages.

## Webapp Quality Checklist

- Performance: keep first render light, paginate or virtualize large job lists, lazy-load heavy features such as PDF parsing and analysis panels.
- Security: check access control first when touching Auth, Firestore, Storage, or file attachments.
- Accessibility: keep controls keyboard reachable, labels clear, focus visible, and text readable on mobile.
- Reliability: every local crawler or Codex job must handle empty results, index initialization, network failure, and source HTML changes.
- AI analysis: require evidence, unknowns, and source dates. Never let the model invent company facts or resume claims.

## Common Commands

```powershell
cd frontend
npm run build
```

```powershell
npx firebase deploy --only hosting,firestore:rules,storage --project gujik-944ad
```

```powershell
cd local-crawler
npm run analyze:codex -- --help
```
