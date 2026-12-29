# 할 일 관리 앱

할 일 → 주간 계획 → 1년 목표를 연결해 관리하는 앱입니다. 요구사항은 [`PRD.md`](PRD.md), 구현 계획과 수용 기준은 [`.omc/plans/todo-app-p0.md`](.omc/plans/todo-app-p0.md) (P0)와 [`.omc/plans/todo-app-p1.md`](.omc/plans/todo-app-p1.md) (P1)에 있습니다.

- **보드** (`/board?date=YYYY-MM-DD`): 그날의 할 일을 todo / doing / done 컬럼 사이로 끌어 상태를 바꾸고, 같은 컬럼 안에서 끌어 순서를 바꿉니다 (키보드: 스페이스로 집고 방향키로 옮긴 뒤 스페이스). 목록 보기에서 수정·삭제합니다.
- **모든 할 일** (`/todos?status=&goalId=&weekId=`): 상태 / 1년 목표 / 주간 계획 필터. 조건은 주소에 남습니다.
- **주간 계획** (`/weeks`): 7일 단위 계획과 자동 계산되는 진행률(완료 수 / (전체 수 + 이월해 나간 수)). 상세 화면에서 미완료 할 일을 다음 주간 계획으로 이월하고, 완료 알림의 "실행 취소"로 10초 안에 되돌릴 수 있습니다. 이월한 할 일은 원래 주에 "완료 1 / 계획 3 (이월 2)"처럼 남습니다.
- **1년 목표** (`/goals`): 연도별 목표, 연결된 주간 계획, 목표 진행률(연결된 주의 완료 수 합 ÷ 할 일 수 합)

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
├─ app/            페이지(/board, /todos, /weeks, /goals)와 API(/api/...)
├─ components/     board · todo · week · goal · ui
└─ lib/
   ├─ domain/      날짜·진행률·이월·보드 순서 계산 (순수 함수)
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
| GET, POST | `/api/goals` | 진행률(`progress`)·완료/전체 수(`doneCount`, `totalCount`)·주간 수(`weekCount`) 포함 목록 / 생성 |
| GET, PATCH, DELETE | `/api/goals/[id]` | 주간 계획이 연결돼 있으면 삭제 409 |
| GET, POST | `/api/weeks?goalId=` | 진행률·이월 수(`carriedCount`) 포함 목록 / 생성 (종료일은 서버가 계산) |
| GET, PATCH, DELETE | `/api/weeks/[id]` | 시작일을 바꾸면 연결된 할 일 날짜도 같은 간격만큼 이동. 할 일이 있으면 `DELETE ?moveTo=<주간 계획 id>`로 옮긴 뒤 삭제, `moveTo`가 없으면 409 |
| POST | `/api/weeks/[id]/carry-over` | `{ targetWeekId }` → `{ moved, items }`. 미완료(todo, doing)를 옮기고 원래 주 id를 `carriedFromWeekIds`에 기록, 날짜는 주 시작일로부터의 간격 유지. `items`는 되돌리기용 이전 값. 같은 주·없는 대상 422 |
| POST | `/api/weeks/[id]/carry-over/undo` | `{ targetWeekId, items }` → `{ restored }`. 아직 대상 주에 있고 마지막 이월 기록이 이 주인 할 일만 되돌림. 날짜가 이 주 기간 밖이면 422 |
| GET, POST | `/api/todos?date=&weekId=&goalId=&status=` | 목록(하나 이상 필수, AND) / 생성 (상태 기본값 `todo`) |
| GET, PATCH, DELETE | `/api/todos/[id]` | 날짜가 주간 기간 밖이면 422 |
| PATCH | `/api/todos/[id]/status` | 상태만 변경 (새 컬럼 맨 아래로) |
| PATCH | `/api/todos/[id]/move` | 보드 드래그 앤 드롭: `{ status, orderedIds }` (놓은 뒤 대상 컬럼의 전체 순서). 다른 날짜의 id 422 |

오류 응답은 `{ "error": "한국어 메시지", "details"?: ... }` 형태입니다. 400 입력 오류, 404 없음, 409 하위 항목 있음, 422 항목 사이 규칙 위반.

## 정해 둔 전제

- 혼자 쓰는 앱이라 로그인이 없습니다.
- 날짜는 시간대 없는 `YYYY-MM-DD` 문자열입니다. 보드의 "오늘"은 브라우저 시간대로 정합니다.
- 주간 계획은 아무 요일에나 시작할 수 있고 7일이며, 시작일의 연도는 연결된 목표의 연도와 같아야 합니다.
- 진행률은 저장하지 않고 조회할 때 계산합니다. 목표 진행률은 연결된 주의 완료 수 합 ÷ 할 일 수 합을 한 번만 반올림합니다 (할 일 없는 주는 영향 없음, 이월 수는 넣지 않음). 주간 진행률은 이월해 나간 할 일을 계획에 포함합니다.
- 보드 순서는 날짜 + 상태 칸마다 매깁니다. 순서 값이 없는 예전 할 일은 만든 순서로 보입니다.
- 규칙 검사와 쓰기를 트랜잭션으로 묶지 않았습니다. 혼자 쓰는 앱에서는 두 탭을 동시에 조작할 때만 문제가 될 수 있습니다.
