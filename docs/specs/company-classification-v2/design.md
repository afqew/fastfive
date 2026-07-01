# Company Classification V2 Design

Status: Draft  
Date: 2026-06-16

## Current Structure

Current frontend classification is in `frontend/src/companyClassifier.js`.

It uses:

- Hard-coded keyword lists by category.
- Official source direct mappings such as Samsung, LG, Naver, Kakao, CJ, SK, Toss.
- Source fallback mappings such as Wanted/Superookie to startup and Saramin/JobKorea/Catch/Incruit/Indieswork/Linkareer to mid.
- Heuristic keywords for finance, public, mid, and startup.
- A primary category priority of large, startup, foreign, mid, finance, public.

This makes the first version easy to run, but it hides why a company was classified and makes wrong labels hard to audit.

## Firestore Data Model

Use a top-level shared classification cache because the same company appears across many users and many jobs.

```text
company_classifications/{normalizedCompany}
  displayName: string
  aliases: string[]
  primaryCategory: string
  categories: string[]
  confidence: number
  status: "auto" | "review_needed" | "reviewed" | "conflict" | "unknown"
  reason: string
  reviewedByUser: boolean
  reviewedAt: timestamp | null
  locked: boolean
  updatedAt: timestamp
  sourceSummary:
    bestSource: string
    bestEvidenceUrl: string
    sourceCount: number
    conflictCount: number
  signals: array
    source: string
    rawLabel: string
    mappedCategories: string[]
    confidence: number
    evidenceUrl: string
    fetchedAt: timestamp
    sourceJobIds: string[]
```

Keep user-specific application data under `users/{uid}/...`. Company classification can stay shared because it is public company metadata, not private application state.

## Signal Sources

Official and authoritative:

- Official group/career pages: Samsung, LG, SK, Hyundai, Lotte, CJ, Naver, Kakao, Coupang, Toss, and other direct career sources.
- DART for listed/large/finance clues where applicable.
- Job-Alio, Cleaneye, government/public recruitment sources for public institutions.

Recruiting platform labels:

- Superookie: explicit company type labels such as large, startup, foreign, public, mid/small, nonprofit when visible.
- Saramin: company type labels such as large, mid, KOSPI/KOSDAQ, 1000 companies.
- Catch: themes and company profile labels such as large groups, top mid/small, foreign, hot startup, listed.
- JobKorea: company profile/group/company-type labels when visible.

Local signals:

- Curated admin overrides.
- Existing local dictionary.
- Source fallback and keyword heuristics as the lowest-confidence backup.

## Confidence Rules

Recommended score bands:

- `100`: manual admin override.
- `95`: official career source or authoritative public/company database.
- `85`: multiple public recruiting platforms agree.
- `80`: one recruiting platform exposes an explicit company type label.
- `65`: local curated dictionary.
- `45`: source fallback.
- `30`: keyword heuristic.
- `0`: unknown or missing company name.

Conflict handling:

- If high-confidence signals disagree, set `status = "conflict"`.
- If only low-confidence signals exist, set `status = "review_needed"`.
- If company name is missing or looks like a job title, set `status = "unknown"`.
- Never overwrite `locked = true` documents with crawler output.

## Decision Algorithm

1. Normalize company name.
2. Load `company_classifications/{normalizedCompany}` if it exists.
3. If locked/reviewed, use the stored final categories.
4. Merge new source signals from the job and crawler.
5. Map raw source labels to internal categories.
6. Rank signals by confidence.
7. Choose `primaryCategory` by:
   - Manual override first.
   - Official/authoritative signal next.
   - User-facing usefulness next.
   - If finance overlaps with large/startup, keep finance as a secondary tag unless the job is clearly finance-sector first.
8. Save evidence and reason.
9. Surface conflicts and unknowns in admin.

## UI Changes

Job cards:

- Show at most 1-2 compact company-type badges.
- Do not show raw source evidence on normal cards.

Job detail:

- Show all company tags.
- Show "classification basis" only in a compact details area if useful.

Admin:

- Add a company classification panel at `/admin`.
- Show counts by category, unknown, low confidence, conflict, and reviewed.
- Allow admin to set primary category, add/remove secondary categories, add aliases, and lock.
- Show examples of jobs attached to each company so the user can judge real cases.

## Validation Examples

Before deployment, inspect these kinds of cases:

- Public institution with finance-like words should become `public`, not `finance`.
- Foreign airline/global subsidiary should become `foreign`, not `public`.
- Fintech that is also startup should keep both `startup` and `finance`.
- Large finance company can keep both `large` and `finance`.
- Missing company name should become `unknown` and enter admin review.

## Risks

- Public pages may change HTML and break extraction.
- Some sites may not allow automated scraping at scale; keep crawling slow, cache results, and prefer explicit allowed/public data.
- Platform labels may disagree.
- Over-classification can make the filter feel false; low confidence should be visible to admin rather than hidden.
