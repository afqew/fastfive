# Company Classification and Development Workflow

## External Company Classification Signals

Company type should not rely only on the local hard-coded dictionary. Use external source signals when they are clearly visible in public pages or allowed APIs.

Priority order:

1. Official or authoritative source
   - Official career page, DART/public filings, public institution data.
   - Highest confidence for conglomerate, public institution, listed company, finance.
2. Explicit recruiting-platform company type
   - Saramin "기업형태" values such as 대기업, 중견기업, 코스피, 코스닥, 1000대기업.
   - Superookie company type filters such as 중소기업, 중견기업, 스타트업, 외국계, 공공기관, 대기업.
   - Catch themes such as 80대 그룹사, 1000대기업, TOP중견·중소, 외국계, 핫스타트업, 코스피·코스닥.
   - JobKorea company/group pages where company type or group membership is visible.
3. Local curated dictionary
   - Known companies manually mapped from admin review.
4. Heuristic fallback
   - Keyword and source-based fallback. This is lowest confidence and must be easy to override.

Recommended Firestore shape:

```text
company_classifications/{normalizedCompany}
  displayName
  primaryCategory
  categories[]
  confidence
  reviewedByUser
  reviewedAt
  signals[]
    source
    category
    rawLabel
    evidenceUrl
    fetchedAt
    confidence
```

Rules:

- Keep evidence and fetchedAt with every external classification.
- Do not silently replace a reviewed category with a crawler guess.
- If platforms disagree, show the conflict in admin instead of hiding it.
- Cache external classification results and refresh slowly; do not hammer company pages.
- Do not depend on private or authenticated APIs without permission.

## Practical Mapping

- 대기업: official group career source, group membership, Saramin/JobKorea/Catch large-company labels.
- 스타트업: explicit startup labels from Superookie/Catch/Wanted-like startup pages, curated venture/startup list, manually reviewed admin overrides.
- 중견/브랜드: explicit 중견기업, 1000대기업, 코스피/코스닥, strong brand/company info but not conglomerate.
- 외국계: explicit 외국계/global labels, global parent company evidence, foreign legal entity labels.
- 금융권: bank, securities, card, insurance, capital, asset-management labels.
- 공공기관: Job-Alio/Cleaneye/Nara jobs, 공사/공단/정부출연기관 official labels.
- 기타: only when no reliable company name or signal exists.

## OpenSpec-Lite Workflow for This Project

Use a lightweight spec-driven workflow for non-trivial changes.

1. Proposal
   - What user problem is being solved?
   - Which screens/data/functions change?
   - What could break?
2. Design
   - Data model changes.
   - Source/crawler rules.
   - UI states.
   - Security rules and admin access.
3. Tasks
   - Small checklist with verification commands.
4. Implementation
   - Keep changes scoped.
   - Do not mix unrelated refactors.
5. Verification
   - Frontend: `cd frontend; npm run build`
   - Functions: `cd functions; node -c src/index.js`
   - Auth/admin changes: verify real token path.
   - Deployment: verify live URL, not only local build.

## BMAD-Inspired Roles

For this one-person project, use BMAD ideas without adding heavy ceremony:

- Analyst: benchmark other job services and inspect actual data.
- PM: decide the user-facing workflow and priority.
- Architect: choose data model, crawler source strategy, security boundaries.
- Dev: implement the smallest working change.
- QA/Ops: verify live behavior and update engineering notes after mistakes.

## Superpower Usage

Superpower ChatGPT is useful for organizing ChatGPT conversations, prompts, exports, and research folders. It is not part of the production app. If used, keep project conversations grouped by:

- Gugujik bugs
- Gugujik feature specs
- Crawler/source research
- Legal/business risk notes
- Resume/job-analysis strategy

Do not treat a browser extension as a source of truth for code or credentials.
