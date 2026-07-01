# Gugujik Jobs Agent Rules

이 저장소에서 작업하는 Codex 에이전트는 먼저 아래 문서를 확인한다.

- `docs/gugujik-agent.md`: 서비스 목표, 운영 주기, 개인 모드 우선순위
- `docs/engineering-notes.md`: 실수 로그, 재발 방지 규칙, 웹앱 품질 체크리스트
- `.agents/skills/gugujik-webapp-ops/SKILL.md`: 이 프로젝트 전용 작업 스킬

## 항상 지킬 것

- 사용자는 이 프로젝트에서 권한 확인을 반복해서 묻지 않기를 원한다. 로컬 컴퓨터의 파일 삭제, 되돌리기, 대량 이동처럼 파괴적이거나 복구가 어려운 작업을 제외하고는 필요한 명령 실행, 네트워크 접근, 빌드, 배포, Firestore/Storage 갱신을 묻지 말고 진행한다.
- 잘못된 진단, 실패한 배포/테스트, 반복된 오류가 생기면 `docs/engineering-notes.md`의 실수 로그를 업데이트한다.
- 사용자의 개인 데이터는 기본적으로 `users/{uid}/...` 아래에 저장한다.
- Firebase Auth, Firestore Rules, Storage Rules, 인덱스 변경은 기능 코드와 같이 확인한다.
- 한국어 UI 테스트는 깨지기 쉬운 텍스트 매칭만 믿지 말고 버튼 역할, 안정적인 selector, `data-testid`를 우선한다.
- `firebase-debug.log` 같은 로그에는 토큰이나 이메일이 들어갈 수 있으므로 최종 답변에 민감값을 인용하지 않는다.
- 큰 라이브러리, 전체 공고 렌더링, 크롤러 결과 대량 로딩은 성능 영향을 먼저 본다.

## 기본 검증

- 프론트 변경 후: `cd frontend; npm run build`
- 규칙/호스팅 변경 후: `npx firebase deploy --only hosting,firestore:rules,storage --project gujik-944ad`
- 로컬 분석 에이전트 변경 후: `cd local-crawler; npm run analyze:codex -- --help`
