# Company Classification V2 Tasks

Status: Planned  
Date: 2026-06-16

## Phase 1: Foundation

- [x] Create a shared classifier result shape:
  - `primaryCategory`
  - `categories`
  - `confidence`
  - `status`
  - `reason`
  - `evidence`
- [x] Add category constants for `small`, `nonprofit`, and `unknown`.
- [x] Replace user-facing "other" wording with "unknown/review needed".
- [x] Keep existing classifier behavior as a fallback, but mark fallback confidence clearly.

## Phase 2: Firestore Classification Cache

- [x] Add read path for `company_classifications/{normalizedCompany}`.
- [x] Add write path for crawler/admin-generated company classifications.
- [x] Ensure manual `locked` classifications are not overwritten.
- [x] Check Firestore rules for public company metadata versus user-private data.

## Phase 3: Source Signal Extraction

- [ ] Update crawlers to save visible company type labels when available.
- [ ] Add mapping table from source raw labels to internal categories.
- [ ] Store evidence URL and fetched date with every signal.
- [ ] Add slow refresh/backfill script for current company names.

## Phase 4: Admin Review

- [x] Add `/admin` company classification review section.
- [x] Show category counts, unknown count, low-confidence count, and conflict count.
- [x] Add edit controls for primary category and multi-select secondary categories.
- [x] Add alias management for company names that appear in several spellings.
- [x] Add lock/reviewed state.

## Phase 5: Backfill And Cleanup

- [x] Add admin action to backfill current visible job companies into `company_classifications`.
- [ ] Review top unknown companies by posting count.
- [ ] Review top conflicting companies by posting count.
- [ ] Fix known bad examples before broad deployment.
- [ ] Re-run duplicate grouping after classification updates if company aliases affect grouping.

## Phase 6: Verification

- [x] `cd frontend; npm run build`
- [ ] `cd functions; node -c src/index.js` if functions change.
- [ ] Verify `/admin` login and admin stats still work after deployment.
- [ ] Verify normal job cards do not become heavier on first load.
- [ ] Verify filters still apply to the whole loaded dataset, not only the current page.

## First Implementation Slice

Recommended first code slice:

1. Add category vocabulary and classification result shape.
2. Add admin inventory view for unknown/low-confidence/conflict companies.
3. Backfill Firestore with current classifier results and confidence.
4. Add manual override and lock.
5. Only then add external source enrichment.

This order makes the product useful quickly and prevents crawler mistakes from silently polluting the whole dataset.
