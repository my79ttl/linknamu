# 할 일 관리 앱

할 일 → 주간 계획 → 1년 목표를 연결해 관리하는 앱입니다. 요구사항은 [`PRD.md`](PRD.md), 구현 계획과 수용 기준은 [`.omc/plans/todo-app-p0.md`](.omc/plans/todo-app-p0.md)에 있습니다.

- **보드** (`/board?date=YYYY-MM-DD`): 그날의 할 일을 todo / doing / done 컬럼 사이로 끌어 상태를 바꿉니다. 목록 보기에서 수정·삭제합니다.
- **주간 계획** (`/weeks`): 7일 단위 계획과 자동 계산되는 진행률(완료 수 / 전체 수)
- **1년 목표** (`/goals`): 연도별 목표와 연결된 주간 계획

## 시작하기

Node.js 20.9 이상이 필요합니다.

```bash
npm install
cp .env.local.example .env.local   # MONGODB_URI 값을 채웁니다 (커밋 금지)
npm run dev                        # http://localhost:3000
```

| 환경 변수 | 설명 |
|---|---|
| `MONGODB_URI` | MongoDB Atlas 연결 문자열 (필수) |
| `MONGODB_DB` | 데이터베이스 이름 (기본값 `todo-app`) |

컬렉션 인덱스는 앱이 처음 DB에 연결할 때 자동으로 만듭니다.

## 명령어

| 명령 | 내용 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run build` / `npm start` | 프로덕션 빌드 / 실행 |
| `npm run lint` | ESLint |
| `npm run typecheck` | Next 타입 생성 후 `tsc --noEmit` |
| `npm test` | 단위 + 통합 테스트 (Vitest, 메모리 MongoDB) |
| `npm run test:e2e` | E2E 테스트 (Playwright, 데스크톱 + 360px 모바일) |

테스트는 실제 DB에 연결하지 않습니다. 통합 테스트와 E2E 서버(`scripts/e2e-server.mjs`)는 `mongodb-memory-server`로 메모리 MongoDB를 띄웁니다. 처음 실행할 때 MongoDB 실행 파일을 내려받으므로 시간이 걸립니다. E2E를 처음 돌리기 전에 `npx playwright install chromium`이 필요합니다.

## 구조

```
src/
├─ app/            페이지(/board, /weeks, /goals)와 API(/api/...)
├─ components/     board · todo · week · goal · ui
└─ lib/
   ├─ domain/      날짜·진행률 계산 (순수 함수)
   ├─ repo/        MongoDB 읽기/쓰기와 항목 사이 규칙 검사
   ├─ validation.ts  입력 검사 (zod)
   └─ db.ts        연결 (전역 1개 재사용)
tests/
├─ unit/           순수 함수, 입력 검사
├─ integration/    API 라우트 핸들러 + 메모리 MongoDB
└─ e2e/            Playwright
```

## API

| 메서드 | 경로 | 설명 |
|---|---|---|
| GET, POST | `/api/goals` | 목표 목록 / 생성 |
| GET, PATCH, DELETE | `/api/goals/[id]` | 주간 계획이 연결돼 있으면 삭제 409 |
| GET, POST | `/api/weeks?goalId=` | 진행률 포함 목록 / 생성 (종료일은 서버가 계산) |
| GET, PATCH, DELETE | `/api/weeks/[id]` | 할 일이 연결돼 있으면 삭제 409, 기간을 옮겨 할 일이 밖에 남으면 422 |
| GET, POST | `/api/todos?date=` 또는 `?weekId=` | 목록 / 생성 (상태 기본값 `todo`) |
| GET, PATCH, DELETE | `/api/todos/[id]` | 날짜가 주간 기간 밖이면 422 |
| PATCH | `/api/todos/[id]/status` | 보드 드래그 앤 드롭 전용 |

오류 응답은 `{ "error": "한국어 메시지", "details"?: ... }` 형태입니다. 400 입력 오류, 404 없음, 409 하위 항목 있음, 422 항목 사이 규칙 위반.

## 정해 둔 전제

- 혼자 쓰는 앱이라 로그인이 없습니다.
- 날짜는 시간대 없는 `YYYY-MM-DD` 문자열입니다. 보드의 "오늘"은 브라우저 시간대로 정합니다.
- 주간 계획은 아무 요일에나 시작할 수 있고 7일이며, 시작일의 연도는 연결된 목표의 연도와 같아야 합니다.
- 진행률은 저장하지 않고 조회할 때 계산합니다.
- 규칙 검사와 쓰기를 트랜잭션으로 묶지 않았습니다. 혼자 쓰는 앱에서는 두 탭을 동시에 조작할 때만 문제가 될 수 있습니다.
