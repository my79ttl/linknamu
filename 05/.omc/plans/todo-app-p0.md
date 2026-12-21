# 할 일 관리 앱 — 구현 계획 (PRD P0)

> 상태: **P0 구현 완료 (1–7단계), 실제 Atlas 연결 확인 완료 (2026-12-22)**
> 근거 문서: `PRD.md`
> 작성일: 2026-12-21

---

## 0. 전제 (직접 확인 필요)

PRD에 없는 내용은 아래처럼 정했습니다. 다르면 이 절만 고치면 됩니다.

| # | 정한 내용 | 이유 |
|---|---|---|
| A1 | 기술 스택: Next.js 16 (App Router) + TypeScript + Tailwind CSS + MongoDB Atlas | 상위 프로젝트(`../CLAUDE.md`)와 같은 스택 |
| A2 | **1인 사용자, 로그인 없음** | PRD 2절 타깃이 "개인 사용자"이고 인증 요구사항이 없음 |
| A3 | 앱은 `05/` 폴더에 생성 | PRD가 이 폴더에 있음 |
| A4 | 날짜는 `YYYY-MM-DD` 문자열로 저장 (시간대 없음) | 자정 경계에서 날짜가 하루 밀리는 버그 방지 |
| A5 | 주간 계획 시작일은 아무 요일이나 가능, 종료일 = 시작일 + 6일 (자동 계산) | PRD 4.4: "7일"만 명시 |
| A6 | 주간 계획 시작일의 연도 = 연결된 1년 목표의 연도 | PRD 4.4/4.5의 계층을 일관되게 유지 |
| A7 | 상위 항목 삭제 시 하위 항목이 있으면 **삭제 차단** (재연결은 P1에서) | PRD 4.5가 "차단 또는 재연결"을 허용, 차단이 더 단순 |
| A8 | 주간 진행률은 **저장하지 않고 조회할 때 계산** | 할 일 변경 경로(생성/수정/삭제/상태변경)마다 갱신 코드를 둘 필요가 없어, 값이 어긋날 수 없음 |
| A9 | 규칙 검사와 쓰기를 트랜잭션으로 묶지 않음 (예: 주간 삭제와 같은 순간에 그 주에 할 일 생성) | A2(1인 사용)에서는 두 탭을 동시에 조작할 때만 생길 수 있음. 여러 사용자를 지원하게 되면 MongoDB 트랜잭션으로 바꾼다 (7단계 코드 리뷰) |

---

## 1. 요구사항 요약 (PRD P0)

- **1년 목표** CRUD: 제목, 연도 (PRD 4.4)
- **주간 계획** CRUD: 제목, 시작일, 종료일(자동), 1년 목표 필수 연결 (PRD 4.4, 4.5)
- **할 일** CRUD: 제목(필수), 설명, 날짜(필수), 주간 계획(필수), 상태 (PRD 4.1)
- 상태 `todo/doing/done`, 기본값 `todo`, 변경 시각 기록 (PRD 4.2)
- 일일 보드 3컬럼 + 드래그 앤 드롭 상태 변경, 실패 시 원위치 + 오류 표시 (PRD 4.3)
- 할 일 날짜 ∈ 주간 계획 기간 (PRD 4.5)
- 주간 진행률 = done / 전체 × 100, 0개면 0%, 진행률 바 (PRD 4.6)

---

## 2. 데이터 모델

```ts
// src/lib/types.ts
type Status = 'todo' | 'doing' | 'done';

interface YearGoal   { _id; title: string; year: number; createdAt; updatedAt }
interface WeeklyPlan { _id; title: string; startDate: string; endDate: string;
                       yearGoalId: ObjectId; createdAt; updatedAt }
interface Todo       { _id; title: string; description?: string; date: string;
                       weeklyPlanId: ObjectId; status: Status;
                       statusChangedAt: Date; createdAt; updatedAt }
```

인덱스: `todos { date: 1 }`, `todos { weeklyPlanId: 1, status: 1 }`, `weeklyPlans { yearGoalId: 1 }`

진행률 계산 (A8): `todos`를 `weeklyPlanId`로 묶어 `status === 'done'` 개수와 전체 개수를 세는 aggregation 한 번.

---

## 3. 폴더 구조

```
05/
├─ src/
│  ├─ app/
│  │  ├─ page.tsx                     → /board 로 이동
│  │  ├─ board/page.tsx               일일 보드 (?date=YYYY-MM-DD)
│  │  ├─ weeks/page.tsx               주간 계획 목록 + 진행률 바
│  │  ├─ weeks/[id]/page.tsx          주간 계획 상세 (할 일 목록, 진행률)
│  │  ├─ goals/page.tsx               1년 목표 목록
│  │  ├─ goals/[id]/page.tsx          목표 상세 (연결된 주간 계획)
│  │  └─ api/
│  │     ├─ goals/route.ts, goals/[id]/route.ts
│  │     ├─ weeks/route.ts, weeks/[id]/route.ts
│  │     ├─ todos/route.ts, todos/[id]/route.ts
│  │     └─ todos/[id]/status/route.ts   PATCH (드래그 앤 드롭 전용)
│  ├─ components/                     (CLAUDE.md 규칙: 컴포넌트는 여기)
│  │  ├─ board/Board.tsx, BoardColumn.tsx, TodoCard.tsx
│  │  ├─ todo/TodoForm.tsx, TodoList.tsx
│  │  ├─ week/WeekForm.tsx, ProgressBar.tsx
│  │  ├─ goal/GoalForm.tsx
│  │  └─ ui/ConfirmDialog.tsx, Toast.tsx
│  └─ lib/
│     ├─ db.ts                        MongoClient 싱글톤
│     ├─ types.ts
│     ├─ domain/dates.ts              addDays, isWithin (순수 함수)
│     ├─ domain/progress.ts           calcProgress(done, total) (순수 함수)
│     ├─ validation.ts                zod 스키마 + 교차 규칙
│     └─ repo/goals.ts, weeks.ts, todos.ts
├─ tests/unit/*.test.ts               Vitest
├─ tests/e2e/*.spec.ts                Playwright
└─ .env.local                         MONGODB_URI (커밋 금지)
```

라이브러리: `mongodb`, `zod`, `@dnd-kit/core`, `vitest`, `@playwright/test`

---

## 4. 구현 단계

### 1단계 — 프로젝트 세팅
- `create-next-app` (TypeScript, Tailwind, App Router, `src/`)
- `src/lib/db.ts`, `.env.local.example`, `.gitignore`에 `.env.local` 확인
- Vitest, Playwright 설정
- **완료 조건:** `npm run build`, `npm run lint`, `npx vitest run` 모두 통과

### 2단계 — 도메인 로직 (순수 함수 + 단위 테스트 먼저)
- `dates.ts`: `addDays('2026-12-28', 6) === '2027-01-03'`, `isWithin(date, start, end)`
- `progress.ts`: `calcProgress(0, 0) === 0`, `calcProgress(1, 3) === 33` (반올림 규칙: 정수 반올림)
- `validation.ts`: 할 일 날짜가 주간 기간 밖이면 오류, 주간 시작일 연도 ≠ 목표 연도면 오류, 제목 공백만 있으면 오류
- **완료 조건:** 위 사례 전부 단위 테스트로 존재하고 통과

### 3단계 — 저장소 + API
| 메서드 | 경로 | 동작 / 오류 |
|---|---|---|
| GET/POST | `/api/goals` | 목록 / 생성 |
| PATCH/DELETE | `/api/goals/[id]` | 하위 주간 계획 있으면 DELETE → **409** |
| GET/POST | `/api/weeks?goalId=` | 목록(진행률 포함) / 생성 (endDate 서버 계산) |
| PATCH/DELETE | `/api/weeks/[id]` | 기간 변경 시 기존 할 일이 범위를 벗어나면 **422**; 하위 할 일 있으면 DELETE → **409** |
| GET/POST | `/api/todos?date=` `?weekId=` | 목록 / 생성 (status=`todo`, statusChangedAt=now) |
| PATCH/DELETE | `/api/todos/[id]` | 날짜·주간 변경 시 범위 검증 → **422** |
| PATCH | `/api/todos/[id]/status` | status가 실제로 바뀔 때만 statusChangedAt 갱신 |

- 잘못된 입력 400, 없는 id 404
- **완료 조건:** 각 오류 코드에 대한 통합 테스트(테스트용 DB 또는 `mongodb-memory-server`) 통과

### 4단계 — 1년 목표 / 주간 계획 화면
- `/goals`: 목록, 생성/수정/삭제 (삭제 409 시 "연결된 주간 계획이 있어 삭제할 수 없습니다" 표시)
- `/goals/[id]`: 연결된 주간 계획 목록 (PRD 3절 7번)
- `/weeks`, `/weeks/[id]`: 진행률 바 `ProgressBar` (0~100%, 숫자 함께 표시)

### 5단계 — 할 일 CRUD + 일자별 목록
- `TodoForm`: 주간 계획 선택 시 날짜 입력의 min/max를 그 주 기간으로 제한 (클라이언트) + 서버 422 메시지 표시
- 삭제는 `ConfirmDialog` 확인 후 (PRD 4.1)
- `/board?date=`에 날짜 이동(이전/다음/오늘) 및 목록 보기 전환

### 6단계 — 보드 + 드래그 앤 드롭
- `@dnd-kit/core`로 3컬럼, 카드를 다른 컬럼에 놓으면:
  1. 화면 즉시 이동 (낙관적 업데이트)
  2. `PATCH /status` 호출
  3. 실패(네트워크 오류 또는 2xx 아님) → 카드를 원래 컬럼으로 되돌리고 `Toast`로 오류 표시
- 같은 컬럼에 놓으면 요청 없음
- 터치(모바일) 센서 포함 — 모바일 우선 (CLAUDE.md)

### 7단계 — 마무리
- 360px 폭에서 보드 컬럼이 가로 스크롤 또는 세로 쌓임으로 깨지지 않게
- 빈 상태 문구 (목표 없음 / 주간 계획 없음 / 오늘 할 일 없음)
- E2E 테스트 (아래 검증 절)

---

## 5. 수용 기준 (테스트 가능)

| ID | 기준 | 검증 방법 |
|---|---|---|
| AC1 | 제목 또는 날짜 또는 주간 계획 없이 할 일 생성 → 400, 저장 안 됨 | 통합 |
| AC2 | 새 할 일의 status는 `todo`, statusChangedAt이 설정됨 | 통합 |
| AC3 | 상태 변경 시 statusChangedAt이 요청 전 값보다 이후 시각 | 통합 |
| AC4 | 주간 기간(예: 12-21~12-27) 밖 날짜(12-28)로 생성/수정 → 422 | 통합 |
| AC5 | 할 일이 있는 주간 계획 삭제 → 409, 주간이 있는 목표 삭제 → 409 | 통합 |
| AC6 | 주간 할 일 3개 중 1개 done → 진행률 33%; 0개 → 0% | 단위 + 통합 |
| AC7 | 할 일 생성/수정(주간 이동)/삭제/상태변경 후 `/weeks/[id]` 다시 열면 진행률이 바로 반영됨 | E2E |
| AC8 | 카드를 todo → done으로 끌면 새로고침 후에도 done 컬럼에 있음 | E2E |
| AC9 | 상태 API가 500을 돌려주도록 가로챈 상태에서 드래그 → 카드가 원래 컬럼으로 돌아가고 오류 토스트 표시 | E2E (`page.route` 가로채기) |
| AC10 | 할 일 삭제는 확인 창에서 취소하면 삭제되지 않음 | E2E |
| AC11 | `/goals/[id]`에 연결된 주간 계획만 보임 | E2E |
| AC12 | 360px 폭에서 보드의 세 컬럼 모두 접근 가능 | E2E (viewport 360×740) |

---

## 6. 위험과 대응

| 위험 | 대응 |
|---|---|
| 시간대 때문에 날짜가 하루 밀림 | A4: 날짜를 문자열로만 다루고 `Date` 변환은 `dates.ts` 안에서만 |
| 주간 기간을 바꿨는데 기존 할 일이 범위 밖에 남음 | 3단계: 주간 PATCH에서 범위 밖 할 일이 있으면 422 |
| 할 일을 다른 주로 옮길 때 두 주의 진행률이 어긋남 | A8: 진행률을 저장하지 않으므로 발생하지 않음 |
| 드래그 중 빠르게 연속 이동 시 응답 순서가 뒤바뀜 | 카드별로 진행 중인 요청이 있으면 새 드래그를 막거나, 마지막 요청 결과만 반영 |
| Vercel 서버리스에서 MongoDB 연결이 계속 늘어남 | `db.ts`에서 전역 캐시된 클라이언트 재사용 |
| `MONGODB_URI` 노출 | `.env.local`만 사용, `.env.local.example`에는 값 없이 키만 |

---

## 7. 검증 단계

1. `npm run lint` — 오류 0
2. `npx tsc --noEmit` — 오류 0
3. `npx vitest run` — 단위/통합 테스트 전부 통과 (AC1–AC6)
4. `npm run build` — 성공
5. `npx playwright test` — E2E 전부 통과 (AC7–AC12)
6. 직접 확인: 목표 → 주간 → 할 일 3개 생성 → 1개를 done으로 끌기 → 주간 화면 33% 확인

---

## 8. 범위 밖 (P1, 이후 계획)

- 1년 목표 진행률 집계
- 상태/주간/목표 필터
- 같은 컬럼 안 순서 변경 (→ `Todo.order` 필드 추가 필요)
- 미완료 할 일 다음 주 이월
- 상위 삭제 시 재연결 흐름 (A7 확장)

---

## 9. 진행 기록

| 단계 | 상태 | 검증 |
|---|---|---|
| 1. 세팅 | 완료 | lint, typecheck, build, Vitest, Playwright |
| 2. 도메인 로직 | 완료 | 단위 테스트 |
| 3. 저장소 + API | 완료 | 통합 테스트 (AC1–AC6) |
| 4. 목표·주간 화면 | 완료 | E2E (AC11) |
| 5. 할 일 CRUD + 일자별 목록 | 완료 | E2E (AC4 화면, AC10) |
| 6. 보드 + 드래그 앤 드롭 | 완료 | E2E (AC7, AC8, AC9, AC12) |
| 7. 마무리 | 완료 | 전체 시나리오 E2E, 404 화면, 전 페이지 360px, 독립 코드 리뷰 반영 |

7단계 코드 리뷰 반영:
- 보드: 다른 카드 저장 후 새로고침이 저장 중인 카드를 되돌리던 문제 → 화면에서 먼저 옮긴 상태를 서버 데이터 위에 덮어쓰는 방식으로 변경, 회귀 E2E 추가
- 보드: 저장 실패 시에도 서버 데이터 다시 불러오기
- 삭제 중 버튼 비활성화 (DELETE 중복 방지)
- 주간 기간 변경 시 할 일 추가 폼 기본 날짜 갱신
- 새 목표 기본 연도를 브라우저 기준으로
- 규칙 검사/쓰기 경쟁 상태 → 전제 A9로 기록

실제 Atlas 연결 확인 (2026-12-22): 링크나무 클러스터의 별도 DB `todo-app`에서 생성·상태 변경·진행률(1/2 = 50%)·422·409·보드/주간 화면 표시 확인 후 테스트 데이터 삭제
