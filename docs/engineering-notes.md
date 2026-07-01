# Engineering Notes

## 2026-06-15 Fast Notes

- 2026-06-17: PowerShell here-strings can turn Korean literals into `???` when writing files through `node -`. For generated source edits, keep Korean copied from existing UTF-8 files or write Korean literals with JS `\u` escapes, then verify by checking character codes or a build.
- 2026-06-17: `local-crawler/analyze-jobs-with-codex.js` can report "no queued requests" when the `status == queued` analysis request index is unavailable, even though a user has a queued request. In personal UID mode, fall back to reading `users/{uid}/analysis_requests` directly and filtering queued docs in memory.
- 2026-06-17: Large mechanical extraction with stale string indexes corrupted adjacent functions in `App.jsx`. When removing multiple ranges from one file, do not mutate the source before range deletion; remove from bottom to top or recalculate ranges after every mutation, then immediately build before continuing.
- Indieswork can mix real job posts with career content, interviews, explainers, and recruitment videos inside the same new-grad/intern category. Before saving Indieswork results, require a real job signal and reject content-like titles such as interview/review/vlog/career-tip/job-fair/day-in-life posts.
- When cleaning Firestore data, check source samples before and after deletion. For this cleanup, 752 non-job Indieswork documents were removed from `jobs`.
- Initial page load should not render too many cards. Keep the first page small and paginate; 90 cards made the site feel stuck, while 30 cards loaded much faster.
- Do not statically import heavy resume/PDF parsing libraries into the first-screen bundle. Load `pdfjs-dist` only when the user uploads a PDF.
- PowerShell here-strings can corrupt Korean text when passed to Node stdin. Use Unicode escapes or DOM structure checks for Playwright assertions involving Korean text.
- Refactor threshold: do not split components just because they are small. Extract only when the code is error-prone, reused, heavy enough to affect first load, or clearly blocking maintenance.

## 2026-06-16 Dedup Notes

- Groupby's public sitemap can contain many stale `/positions/{id}` URLs that return HTTP 410. Treat 410 as a closed/inactive posting and skip it quietly; do not assume sitemap URL count equals active job count.
- Firebase Functions deployment can still complete while the CLI repeatedly warns that the Compute Engine API is disabled and falls back to the existing compute service account. Do not paste deployment logs to the user because they may contain environment secrets; report only the operational outcome and enable/check Compute Engine API if scheduler/service-account updates start failing.
- Do not assume an admin login email domain from a visible username prefix. Firebase Auth login aliases in the UI can map to an existing email, but account maintenance scripts should locate the user by UID or by matching the known prefix from Auth records and should not print the full email in user-facing output.
- When adding admin usage metrics, keep date helper functions in the same deployed Functions bundle. A frontend-only build will not catch missing backend helpers such as `getKstTodayStartTime`; verify authenticated adminStats after deployment.
- Local Admin SDK migration scripts can fail when Application Default Credentials are not configured even though Firebase CLI deploy works. For user-owned legacy Firestore data, prefer a browser/client migration path that reads currently allowed legacy collections and writes only to `users/{uid}/...`, or configure ADC explicitly before running Admin SDK scripts.
- Client-side legacy personal-data migrations must query by `ownerUid` or another owner field instead of scanning whole top-level collections. Full collection scans can time out and are also too expensive for public-service scale.

- Do not rely only on per-page frontend deduplication. Jobs that are the same campaign can land hundreds of rows apart when sources crawl at different times.
- Keep duplicate source documents in Firestore, but mark non-representatives with `isDuplicateHidden: true`; the UI should show only the representative and keep child/source links on that card.
- Treat official career sources as the preferred representative when available. For example, NAVER Business Track had 15 documents and should use the `navercareers` document as the canonical card.
- Campaign grouping is different from exact duplicate grouping: track/직렬/지역/project variants should be hidden as child positions under the representative, not discarded.
- After every crawl, run duplicate grouping again so newly added Jobkorea/Saramin/etc. rows do not reappear as separate cards.

이 문서는 Gugujik Jobs를 고치면서 생긴 실수, 잘못된 가정, 반복 방지 규칙을 남기는 곳이다. 새 실수는 표 맨 위에 추가한다.

## 실수 로그

| 날짜 | 상황 | 실제 원인 | 다음부터 막는 방법 |
| --- | --- | --- | --- |
| 2026-06-15 | Firestore 설정 갱신용 `node -e`에서 `admin.credential.cert`를 호출해 즉시 실패했다. | 현재 설치된 Admin SDK 사용 방식과 맞지 않게 `firebase-admin` 루트 import를 예전 스타일로 썼다. | 로컬 스크립트에서는 `firebase-admin/app`의 `initializeApp`, `cert`와 `firebase-admin/firestore`의 `getFirestore`를 명시적으로 import한다. |
| 2026-06-15 | 신입 수집을 추가하면서 제목에 `신입`이 있지만 상세 경력은 `3년 이상`인 공고가 일부 통과했다. | 경력유형 필터가 제목의 신입 신호를 상세 경력 연차보다 우선했다. | 인턴은 별도 허용하되, 비인턴 공고는 `minExperience > 0`이면 신입/경력무관 기본 수집에서 제외한다. |
| 2026-06-14 | 변경 확인 중 `git diff`를 실행했지만 현재 작업 폴더가 git 저장소가 아니라 실패했다. | 이전에 git 초기화 여부를 이미 알고 있었는데도 습관적으로 git 명령을 썼다. | 변경 요약이 필요하면 먼저 `Test-Path .git`로 확인하고, git 저장소가 아니면 `Select-String`과 직접 파일 확인으로 검증한다. |
| 2026-06-14 | 보상 검산용 `RegExp()`에서 `\s*`가 문자열 단계에서 사라져 `월급 500만원`을 매칭하지 못했다. | 동적 RegExp 생성자에 `\s`를 한 번만 이스케이프해 패턴이 `s*`로 변했다. | 동적 정규식은 작은 샘플 매칭 테스트를 먼저 돌리고, 한국어 문자는 `String.fromCharCode` 또는 유니코드 escape와 `\\s*`를 명확히 쓴다. |
| 2026-06-14 | 모두닥 공고 분석에서 `2026년 목표 연매출 300억`을 급여 충돌처럼 해석해 월500만원 공고에 잘못된 리스크를 만들었다. | 원문 페이지의 숫자 문맥을 구조화하지 않고 Codex가 본문 숫자와 급여 정보를 섞어 해석했다. | 분석 전 공고 원문을 수집하고, `월급/월 N만원` 보상 문맥과 `연매출/시장규모` 문맥을 별도 facts로 추출해 프롬프트에 넣는다. |
| 2026-06-14 | Node에서 `spawn('npx.cmd', ...)`로 Codex fallback을 실행하려다 Windows에서 다시 `spawn EINVAL`이 났다. | 이 환경에서는 Node child_process가 `npx.cmd`를 직접 spawn하지 못하지만 PowerShell에서 `npx` 실행은 가능했다. | Windows fallback은 `powershell.exe`에서 `Get-Content -Raw prompt.txt | npx ... codex exec -`로 실행한다. |
| 2026-06-14 | 로컬 Codex 분석 에이전트가 실제 요청 처리에서 `spawn EINVAL`로 실패했다. | 긴 분석 프롬프트를 Windows 명령 인자로 넘겨 `codex exec` 실행이 깨졌다. | 긴 프롬프트는 `codex exec -`와 stdin으로 전달하고, 실제 queued 요청을 최소 1건 처리해 실행 경로를 검증한다. |
| 2026-06-14 | 정밀 분석 버튼이 즉시 Codex가 실행되는 것처럼 보였지만 실제로는 Firebase 큐에 요청만 넣었다. | 로컬 Codex 에이전트 실행 여부와 큐 상태를 UI에 표시하지 않았다. | 비동기/로컬 에이전트 기능은 `queued`, `processing`, `ready`, `failed`와 진행률, 현재 작업 문구를 화면에 반드시 보여준다. |
| 2026-06-14 | Windows에서 Vite preview를 `Start-Process npx`로 띄운 뒤 서버가 뜬 것으로 보고 바로 접속했다. | `npx`가 실행 후 유지되지 않아 preview 서버가 실제로 listen하지 않았다. | Windows background 실행은 `npx.cmd`를 쓰고, 접속 전 `Get-NetTCPConnection` 또는 HTTP 요청으로 listen 상태를 확인한다. |
| 2026-06-14 | Storage 업로드 실패를 Blaze/결제 문제로 먼저 의심했다. | 프로젝트는 이미 Blaze였고, 실제 문제는 Storage Rules의 write 조건과 브라우저 업로드 경로였다. | 결제 상태는 Cloud Billing API로 먼저 확인하고, Storage 문제는 브라우저 SDK에서 실제 origin으로 최소 업로드 테스트를 한다. |
| 2026-06-14 | Node/Admin SDK 중심 테스트만으로 Storage 동작을 판단하려 했다. | Admin SDK는 보안 규칙을 우회하거나 브라우저 SDK와 다르게 동작할 수 있다. | 파일 업로드, Auth, Rules 문제는 Playwright 또는 브라우저 SDK 경로로도 검증한다. |
| 2026-06-14 | `collectionGroup` 쿼리를 추가한 뒤 인덱스 준비 상태 때문에 로컬 잡이 바로 돌지 않았다. | `analysis_requests`, `snapshot_requests`에 collection group single-field index가 필요했고 배포 후 초기화 시간이 있었다. | collection group 필터/정렬을 추가하면 `firestore.indexes.json`까지 같이 수정하고, 초기화 중에는 graceful fallback 메시지를 둔다. |
| 2026-06-14 | Firebase Auth가 코드에 있어도 바로 동작한다고 가정했다. | Identity Toolkit API와 이메일/비밀번호 provider 초기화가 별도로 필요했다. | Auth 기능을 추가하면 콘솔/API 설정, 임시 사용자 생성, 실제 client sign-in을 한 세트로 검증한다. |
| 2026-06-14 | 한국어 텍스트를 PowerShell here-string/출력 기준으로 검사하다가 UI 검증이 흔들렸다. | 콘솔 인코딩과 브라우저 DOM 인코딩이 다르게 보일 수 있다. | 한국어 UI 테스트는 `data-testid`, role, 버튼 순서, DOM 구조를 함께 사용한다. |
| 2026-06-14 | Codex CLI가 PowerShell PATH에 있다고 가정했다. | 현재 환경에서 `codex` 실행 파일이 바로 잡히지 않았다. | 로컬 에이전트 스크립트는 `codex`가 없으면 `npx -y @openai/codex@latest`로 fallback하고, `--help` dry run을 둔다. |
| 2026-06-14 | PDF 파싱 기능을 바로 bundle에 넣어 프론트 chunk가 커졌다. | `pdfjs-dist` worker와 parser가 빌드 산출물에 크게 포함됐다. | 이력 마스터처럼 가끔 쓰는 기능은 다음 개선 때 `React.lazy` 또는 동적 import로 분리한다. |

## 웹앱 작업 체크리스트

### 성능

- 첫 화면에는 모든 공고를 한 번에 렌더링하지 않는다. 페이지네이션, staged load, 필요하면 virtual list를 쓴다.
- PDF 파싱, 스냅샷 뷰어, AI 분석 패널처럼 무거운 기능은 기본 화면에서 분리한다.
- Core Web Vitals 기준을 본다: LCP 2.5초 이하, INP 200ms 이하, CLS 0.1 이하를 목표로 한다. 참고: [web.dev Web Vitals](https://web.dev/articles/vitals)
- React에서는 처음부터 필요하지 않은 화면을 `React.lazy`와 `Suspense`로 늦게 불러온다. 참고: [React lazy](https://react.dev/reference/react/lazy)

### 보안과 데이터

- 개인 데이터는 `users/{uid}/...` 아래에 둔다.
- Firestore/Storage Rules는 `request.auth.uid` 기반으로 사용자별 접근을 제한한다. 참고: [Firebase Security Rules and Authentication](https://firebase.google.com/docs/rules/rules-and-auth), [Firebase Storage Security](https://firebase.google.com/docs/storage/security)
- Admin SDK로 되는 작업이 브라우저에서도 되는지 별도로 확인한다.
- OWASP에서 Broken Access Control은 핵심 위험으로 분류된다. 저장한 공고, 이력서, 첨부파일, 분석 결과는 접근 제어를 먼저 확인한다. 참고: [OWASP Top 10 Broken Access Control](https://owasp.org/Top10/2025/A01_2025-Broken_Access_Control/)

### Firestore와 크롤러

- 새 쿼리에는 필요한 인덱스가 있는지 확인한다. collection group에서 필터/정렬을 쓰면 collection group scope index가 필요할 수 있다. 참고: [Firestore index overview](https://firebase.google.com/docs/firestore/query-data/index-overview)
- 크롤러는 빈 결과, HTML 변경, 차단, 네트워크 실패, 마감일 파싱 실패를 정상 상태로 처리한다.
- 수집량이 갑자기 줄면 UI보다 수집 로그와 소스별 raw count부터 본다.

### 접근성과 UI

- 버튼, 필터, 탭, 별표 저장, 숨김은 키보드로 접근 가능해야 한다.
- 모바일에서 텍스트가 버튼/카드 밖으로 넘치지 않아야 한다.
- 색만으로 상태를 구분하지 않는다.
- 기본 기준은 WCAG 2.2 Quick Reference를 따른다. 참고: [W3C WCAG 2.2 Quick Reference](https://www.w3.org/WAI/WCAG22/quickref/)

### AI 분석

- 회사 분석과 공고 분석은 근거, 출처 날짜, 모르는 점을 같이 저장한다.
- 추론은 추론이라고 표시하고, 사실처럼 쓰지 않는다.
- 사용자 이력은 DB에 쪼개서 저장하고, 지원 전략 생성 시 관련 경험만 골라 연결한다.
- 근거가 부족하면 “확인 필요”로 남긴다. 헛소리를 채워 넣지 않는다.

## 다음 개선 후보

- 이력 마스터/PDF 파서 lazy-load로 초기 bundle 줄이기
- 주요 버튼과 탭에 `data-testid` 추가
- Storage 업로드 브라우저 smoke test 스크립트화
- Firestore Rules 테스트를 emulator 또는 최소 client script로 자동화
- 운영 점검 리포트에 “새로 생긴 실수/주의사항” 섹션 추가
