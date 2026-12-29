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
cp .env.local.example .env.local   # MONGODB_URI, GITHUB_* 값을 채웁니다 (커밋 금지)
npm run dev                        # http://localhost:3000
```

| 환경 변수 | 설명 |
|---|---|
| `MONGODB_URI` | MongoDB Atlas 연결 문자열 (필수) |
| `MONGODB_DB` | 데이터베이스 이름 (기본값 `todo-app`) |
| `GITHUB_CLIENT_ID` | GitHub OAuth App의 Client ID (필수) |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth App의 Client secret (필수, 커밋 금지) |

컬렉션 인덱스는 앱이 처음 DB에 연결할 때 자동으로 만듭니다.

### GitHub 로그인 설정

1. GitHub → Settings → Developer settings → [OAuth Apps](https://github.com/settings/developers) → **New OAuth App**
2. 값을 채웁니다.
   - Homepage URL: `http://localhost:3000`
   - Authorization callback URL: `http://localhost:3000/auth/github/callback`
3. 만든 앱 화면의 **Client ID**와 **Generate a new client secret**으로 만든 값을 `.env.local`의 `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`에 넣고 서버를 다시 켭니다.

배포할 때는 배포 주소로 OAuth App을 따로 만들고(콜백은 `https://<도메인>/auth/github/callback`), 두 값을 배포 환경 변수에 넣습니다. 포트나 도메인이 등록한 콜백 주소와 다르면 GitHub가 로그인을 거부합니다. 로컬에서는 `127.0.0.1`이 아니라 `localhost`로 접속하세요.

### 로그인 도입 전 데이터 옮기기

로그인 기능이 생기기 전에 만든 목표·주간 계획·할 일에는 `user_id`가 없어 아무에게도 보이지 않습니다. 앱에 GitHub로 한 번 로그인한 뒤, 데이터를 가질 사용자를 지정해 실행합니다.

```bash
npm run migrate:user-id -- <GitHub username>            # 미리보기 (저장하지 않음)
npm run migrate:user-id -- <GitHub username> --apply    # 저장
```

이미 주인이 있는 문서는 바꾸지 않으므로 여러 번 실행해도 됩니다.

## 명령어

| 명령 | 내용 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run build` / `npm start` | 프로덕션 빌드 / 실행 |
| `npm run lint` | ESLint |
| `npm run typecheck` | Next 타입 생성 후 `tsc --noEmit` |
| `npm test` | 단위 + 통합 테스트 (Vitest, 메모리 MongoDB) |
| `npm run migrate:user-id` | 로그인 도입 전 데이터에 주인 정하기 (위 설명) |
| `npm run test:e2e` | E2E 테스트 (Playwright, 데스크톱 + 360px 모바일) |

테스트는 실제 DB와 GitHub에 연결하지 않습니다. E2E는 가짜 GitHub 서버(`scripts/fake-github.mjs`)로 로그인합니다. 통합 테스트와 E2E 서버(`scripts/e2e-server.mjs`)는 `mongodb-memory-server`로 메모리 MongoDB를 띄웁니다. 처음 실행할 때 MongoDB 실행 파일을 내려받으므로 시간이 걸립니다. E2E를 처음 돌리기 전에 `npx playwright install chromium`이 필요합니다.

## 구조

```
src/
├─ app/            페이지(/board, /todos, /weeks, /goals, /login), 로그인(/auth/...), API(/api/...)
├─ components/     board · todo · week · goal · auth · ui
├─ proxy.ts        로그인하지 않은 방문자를 /login으로 보냄
└─ lib/
   ├─ auth/        GitHub OAuth, 세션
   ├─ domain/      날짜·진행률·이월·보드 순서 계산 (순수 함수)
   ├─ repo/        MongoDB 읽기/쓰기와 항목 사이 규칙 검사
   ├─ validation.ts  입력 검사 (zod)
   ├─ mongo.ts     연결 (전역 1개 재사용)
   ├─ userCollection.ts  모든 쿼리를 로그인한 사용자의 문서로 제한
   └─ db.ts        문서 형태, 사용자별 컬렉션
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
| GET | `/auth/github` | GitHub 로그인 시작 (state, PKCE) |
| GET | `/auth/github/callback` | 사용자의 `username`, `avatar_url` 저장, 세션 시작 후 `/board`로 이동. 실패하면 `/login?error=` |
| POST | `/auth/logout` | DB의 세션과 쿠키를 지우고 `/login`으로 이동 |

`/api/...`는 모두 로그인이 필요하고(없으면 401), 본인의 데이터만 다룹니다. 다른 사용자의 id는 없는 id와 똑같이 404 또는 422입니다.

오류 응답은 `{ "error": "한국어 메시지", "details"?: ... }` 형태입니다. 400 입력 오류, 401 로그인 필요, 404 없음, 409 하위 항목 있음, 422 항목 사이 규칙 위반.

## 정해 둔 전제

- GitHub 계정이 있으면 누구나 로그인할 수 있고, 목표·주간 계획·할 일은 사용자별로 나뉩니다. 공유 기능은 없습니다.
- 세션은 30일 뒤 만료됩니다. 로그아웃은 그 브라우저의 세션만 지웁니다. GitHub 액세스 토큰은 저장하지 않습니다.
- 날짜는 시간대 없는 `YYYY-MM-DD` 문자열입니다. 보드의 "오늘"은 브라우저 시간대로 정합니다.
- 주간 계획은 아무 요일에나 시작할 수 있고 7일이며, 시작일의 연도는 연결된 목표의 연도와 같아야 합니다.
- 진행률은 저장하지 않고 조회할 때 계산합니다. 목표 진행률은 연결된 주의 완료 수 합 ÷ 할 일 수 합을 한 번만 반올림합니다 (할 일 없는 주는 영향 없음, 이월 수는 넣지 않음). 주간 진행률은 이월해 나간 할 일을 계획에 포함합니다.
- 보드 순서는 날짜 + 상태 칸마다 매깁니다. 순서 값이 없는 예전 할 일은 만든 순서로 보입니다.
- 규칙 검사와 쓰기를 트랜잭션으로 묶지 않았습니다. 데이터가 사용자별로 나뉘므로 한 사용자가 두 탭을 동시에 조작할 때만 문제가 될 수 있습니다.
