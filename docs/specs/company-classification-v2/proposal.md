# Company Classification V2 Proposal

Status: Proposal  
Date: 2026-06-16  
Workflow: OpenSpec-lite + BMAD-lite

## Problem

The current company classification relies mostly on local keyword dictionaries, source fallback rules, and broad heuristics. This makes the UI look less trustworthy when a company is placed in the wrong bucket, when too many companies fall into "mid/other", or when one company has multiple possible identities such as large group, finance, startup, or foreign-owned.

Examples that need better handling:

- Public institutions can be misread as finance when their names include words like investment.
- Foreign airlines or global subsidiaries can be misread as public institutions when their Korean legal name includes corporation-like words.
- Startup-like companies can be pushed into mid/other when no curated keyword exists.
- "Company name needed" rows should not become a normal company bucket.

## Goals

- Classify companies with evidence, not only guesses.
- Support multiple company tags while keeping one primary category for sorting and simple filtering.
- Store classification signals in Firestore so the result is reusable across jobs and sources.
- Let crawlers save explicit company-type labels when a source shows them.
- Add confidence, evidence URL, fetched date, and conflict status.
- Let the admin page review, override, and lock company classifications.
- Reduce meaningless "other" and over-broad "mid" buckets.

## Non-Goals

- Do not scrape private or authenticated APIs without permission.
- Do not try to build a perfect legal company database in one pass.
- Do not replace original job pages or company pages.
- Do not make every classification fully automatic when evidence conflicts.

## BMAD-Lite Roles

Analyst:

- Benchmark how Korean job sites expose company type labels.
- Inspect current Firestore company distribution and wrong examples.
- Collect public classification signals from pages such as Superookie, Saramin, Catch, JobKorea, official career pages, DART, and public institution sources.

PM:

- Keep the user-facing buckets useful for internship search: large company, promising startup, foreign/global, mid/small brand, finance, public institution, unknown.
- Prioritize clear filtering over legally perfect taxonomy.
- Keep multi-select filters because one company can be both large and finance.

Architect:

- Add a reusable company classification collection.
- Store raw evidence separately from final UI category.
- Protect manual admin overrides from crawler overwrites.

Dev:

- Implement the smallest useful version first: shared classifier result shape, Firestore company classification documents, admin review panel, and current-data backfill.

QA/Ops:

- Verify build and deployed admin path.
- Track unknown count, conflict count, and manually reviewed count.
- Add mistakes and prevention notes to `docs/engineering-notes.md` when classification or deployment goes wrong.

## Recommended Category Model

Internal categories:

- `large`: conglomerate, group affiliate, major platform, or official large-company source.
- `startup`: startup/venture/high-growth company.
- `foreign`: foreign-owned, global company, Korean subsidiary of overseas company.
- `mid`: mid-sized, listed, strong brand, or stable non-conglomerate company.
- `small`: small company when a source explicitly says small business.
- `finance`: bank, securities, card, insurance, fintech, capital, asset management.
- `public`: public institution, government agency, public corporation, foundation funded/operated by government.
- `nonprofit`: nonprofit, association, NGO, foundation when not public.
- `unknown`: insufficient evidence or missing company name.

UI recommendation:

- Keep the main filter simple: large, startup, foreign/global, mid/small/brand, finance, public, unknown.
- Allow multi-select.
- Show only the most useful 1-2 badges on cards, but keep all tags in detail/admin pages.

## Acceptance Criteria

- The classifier returns `primaryCategory`, `categories`, `confidence`, `evidence`, and `reason`.
- Admin can see companies by category, unknown, low confidence, and conflict.
- Manual admin override wins over crawler guesses.
- A company with multiple real identities can keep multiple tags.
- The "other" bucket is replaced by `unknown` and becomes something to fix, not a normal category.
- Current known bad examples are reviewed in the new structure before deployment.
