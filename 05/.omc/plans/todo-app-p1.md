# 할 일 관리 앱 — 구현 계획 (PRD P1)

> 상태: **구현 완료 (1–4단계), 2026-12-22 승인 후 구현**
> 근거 문서: `PRD.md` 4절 P1, 선행 계획 `.omc/plans/todo-app-p0.md` (P0 완료)
> 작성일: 2026-12-22

---

## 0. 전제

P0 전제(A1–A9)는 그대로 유지합니다. P1에서 새로 정한 내용:

| # | 정한 내용 | 근거 |
|---|---|---|
| B1 | **목표 진행률 = 연결된 주간 진행률의 단순 평균**, 정수로 반올림. 할 일 0개인 주는 0%로 포함. 주간 계획이 0개면 0% | 사용자 결정 (2026-12-22). PRD "주간 계획 진행률을 집계" |
| B2 | 평균은 각 주의 **반올림 전 비율**로 낸 뒤 한 번만 반올림 | 반올림을 두 번 하면 값이 달라짐 (예: 1/8=12.5%, 0/1=0% → 반올림 후 평균 (13+0)/2=6.5→7, 반올림 전 평균 6.25→**6**) |
| B3 | 목표 진행률도 **저장하지 않고 조회할 때 계산** | A8과 같은 이유 |
| B4 | **이월 = 옮기기.** 미완료(todo, doing) 할 일의 주간 계획과 날짜를 바꾼다. 상태와 statusChangedAt은 그대로 | 사용자 결정 (2026-12-22). 지난 주 진행률은 그만큼 올라감(분모 감소) |
| B5 | 이월 날짜 = 대상 주 시작일 + (원래 날짜 − 원래 주 시작일). 두 주 모두 7일이라 항상 대상 기간 안 | PRD 4.5 날짜 규칙을 자동으로 지킴 |
| B6 | 이월 대상 주: 사용자가 고른다. 기본 선택 = 원래 주 종료일 **이후** 시작하는 주 중 가장 빠른 주 (목표가 달라도 됨). 없으면 이월 버튼 비활성 + "다음 주간 계획을 먼저 만드세요" | 주 시작 요일이 자유라(A5) "다음 주"를 날짜만으로 정할 수 없음 |
| B7 | 이월은 주간 계획 상세(`/weeks/[id]`)에서 **그 주의 미완료 전체를 한 번에** 옮긴다 (개별 이월은 기존 할 일 수정 폼으로 이미 가능) | 범위 최소화 |
| B8 | 순서 범위 = **보드 한 칸 (날짜 + 상태)**. `Todo.order: number` 필드 추가 | 보드는 날짜별이므로 |
| B9 | 순서 저장 = 놓은 뒤 **대상 컬럼의 id 전체 순서를 서버로 보내 0..n-1로 다시 매김** (소수 중간값 방식 아님) | 1인 사용(A2)이라 컬럼당 항목이 적고, 정밀도 소진·재정렬 로직이 필요 없음 |
| B10 | `order`가 없는 기존 문서는 마이그레이션 없이 `createdAt` 순으로 보임. 새 할 일·이월된 할 일·`/status`로 상태만 바뀐 할 일은 `order = Date.now()` → 컬럼 맨 아래 | 기존 데이터 무중단 |
| B11 | 필터는 새 화면 **`/todos` (모든 할 일)** 에 둔다. 상태 / 주간 계획 / 1년 목표, 조건은 URL 쿼리(`?status=&weekId=&goalId=`)로 유지해 새로고침·공유 가능 | 날짜별 보드에 주간·목표 필터를 얹으면 의미가 약함 |
| B12 | 필터 각각 단일 선택, 서로 AND. 주간과 목표가 서로 맞지 않으면 빈 결과 | 단순함 |
| B13 | 상위 삭제 시 재연결 흐름(P0 계획 8절)은 PRD P1 목록에 없으므로 **이번 범위 밖** | PRD 4절 P1 |

---

## 1. 요구사항 요약 (PRD P1)

1. **1년 목표 진행률** — 연결된 주간 진행률을 집계해 표시 (B1–B3)
2. **필터** — 상태별, 주간 계획별, 1년 목표별 (B11–B12)
3. **같은 컬럼 안 순서 변경** — 드래그 앤 드롭 (B8–B10)
4. **미완료 할 일 이월** — 다음 주간 계획으로 (B4–B7)

---

## 2. 현재 코드에서 바뀌는 곳

| 파일 | 지금 | 바뀌는 점 |
|---|---|---|
| `src/lib/db.ts:24` `TodoDoc` | order 없음 | `order?: number` 추가 |
| `src/lib/db.ts:52-54` 인덱스 | date, weeklyPlanId+status, yearGoalId | `todos { date: 1, status: 1, order: 1 }` 추가 |
| `src/lib/types.ts` | `YearGoal` | `YearGoalWithProgress { weekCount; progress }` 추가, `Todo.order?` |
| `src/lib/domain/progress.ts:5` | `calcProgress` | `calcGoalProgress(weeks: {done,total}[])` 추가 |
| `src/lib/repo/weeks.ts:17` `countTodos` | 주별 done/total | 목표 진행률에서 재사용하도록 export |
| `src/lib/repo/goals.ts:11,17` | 목표만 반환 | 진행률·주간 수 포함해 반환 |
| `src/lib/repo/mappers.ts:11` `toGoal` | — | 진행률 인자 받음 |
| `src/app/goals/page.tsx:25-26` | 화면에서 weekCount 직접 계산 | 저장소 값 사용 + `ProgressBar` |
| `src/app/goals/[id]/page.tsx:33` | `GoalItem`에 weekCount | 진행률 바 표시 |
| `src/lib/repo/todos.ts:19,28` `listTodos` | date/weekId 필터, `date, createdAt` 정렬 | status·goalId 필터 추가, 정렬 `date, order, createdAt` |
| `src/lib/repo/todos.ts:46` `createTodo` | — | `order: Date.now()` |
| `src/lib/repo/todos.ts:87` `updateTodoStatus` | — | 상태가 바뀌면 `order: Date.now()` (B10) |
| `src/app/api/todos/route.ts:9-14` | date 또는 weekId 필수 | status·goalId 쿼리 추가, 넷 중 하나 이상 필수 |
| `src/components/board/Board.tsx:39,96` | 상태 덮어쓰기(overrides), 컬럼 간 이동만 | 컬럼별 순서 덮어쓰기 + 같은 컬럼 내 정렬 |
| `src/components/board/BoardColumn.tsx` | `useDroppable` | `SortableContext` 감싸기 |
| `src/app/weeks/[id]/page.tsx` | 할 일 목록 | 이월 버튼 + 대상 주 선택 |

---

## 3. 구현 단계

### 1단계 — 1년 목표 진행률 (가장 작고 독립적)
- `calcGoalProgress(weeks)`: `weeks.length === 0` → 0; 아니면 `round(mean(total===0 ? 0 : done/total*100))`
- 단위 테스트 먼저: `[]→0`, `[{1,1},{0,9}]→50` (B1 예시), `[{1,8},{0,1}]→6` (B2), `[{0,0},{2,2}]→50` (빈 주 포함), 잘못된 개수 → `RangeError`
- `listGoals`/`getGoal`: 목표별 주간 계획 → `countTodos`로 done/total → `calcGoalProgress`. 쿼리 3번(목표, 주간, 집계)으로 고정, 목표 수에 비례해 늘지 않게
- `/goals`, `/goals/[id]`에 기존 `ProgressBar` 재사용
- **완료 조건:** 단위 테스트 통과, AC-P1-1~3 통합 테스트 통과

### 2단계 — 필터 (`/todos`)
- `listTodos(filter: { date?, weekId?, status?, goalId? })`: goalId → 그 목표의 주간 id들로 `weeklyPlanId: { $in }`; weekId와 함께 오면 교집합
- 잘못된 status 값 → API 400, 화면은 필터 무시
- `/todos` 페이지: 서버 컴포넌트에서 `searchParams` 읽어 저장소 직접 호출, 필터 UI는 `<select>` 3개 (클라이언트에서 `router.replace`로 쿼리 갱신), 기존 `TodoList` 재사용 (`show="date"`), 결과 개수 표시, "필터 초기화" 링크
- 주간 select는 목표 선택 시 그 목표의 주만 보이게
- `NavLinks`에 "모든 할 일" 추가
- 모바일: select는 360px에서 세로로 쌓임
- **완료 조건:** AC-P1-4~7

### 3단계 — 미완료 할 일 이월
- 저장소 `carryOverWeek(sourceId, targetId)`:
  1. 두 주 존재 확인 (없으면 404/422), 같은 주면 422
  2. 원래 주의 `status ∈ {todo, doing}` 할 일 조회
  3. 각 할 일의 새 날짜 = `addDays(target.startDate, diffDays(todo.date, source.startDate))` (B5) — `dates.ts`에 `diffDays` 추가 + 단위 테스트 (연말 넘김: `2026-12-28` 주 → `2027-01-04` 주)
  4. `bulkWrite`로 `weeklyPlanId`, `date`, `order: Date.now()+i`, `updatedAt` 갱신 (상태·statusChangedAt 유지, B4)
  5. 옮긴 개수 반환
- API: `POST /api/weeks/[id]/carry-over` body `{ targetWeekId }` → `200 { moved: n }`
- 화면: `/weeks/[id]`에 "미완료 N개 이월" 영역 — 대상 주 select(기본값 B6), 확인 창(`ConfirmDialog`) 후 실행, 완료 토스트 "N개를 ○○ 주로 옮겼습니다", `router.refresh()`
- 미완료가 0개면 영역 숨김, 대상 후보가 없으면 버튼 비활성 + 안내 문구
- A9과 같은 이유로 트랜잭션 없음 (1인 사용)
- **완료 조건:** AC-P1-8~11

### 4단계 — 같은 컬럼 안 순서 변경 (가장 위험, 마지막)
- `npm i @dnd-kit/sortable` (설치된 `@dnd-kit/core@6.3.1`과 맞는 버전인지 peerDependencies 확인)
- API: `PATCH /api/todos/[id]/move` body `{ status, orderedIds: string[] }`
  - `orderedIds`는 놓은 뒤 **대상 컬럼**의 전체 순서, 반드시 `id` 포함, 중복 없음 (400)
  - 모든 id가 같은 날짜의 할 일이어야 함, 아니면 422
  - 상태가 바뀌면 status + statusChangedAt 갱신 (PRD 4.2 규칙 유지)
  - `bulkWrite`로 각 id에 `order = index`
  - 기존 `PATCH /status`는 키보드·기존 테스트용으로 유지
- `Board.tsx`: `SortableContext`(컬럼별, `verticalListSortingStrategy`), `TodoCard`는 `useSortable`
  - 덮어쓰기를 "id→상태"에서 "**컬럼별 id 순서**"로 확장. 서버 데이터가 같은 순서로 돌아오면 지움 (지금의 settled 처리와 같은 방식, `Board.tsx:47-58`)
  - 같은 컬럼·같은 자리에 놓으면 요청 없음
  - 실패 시 그 컬럼(들)의 덮어쓰기를 지워 서버 순서로 되돌리고 토스트 (P0 AC9와 같은 동작)
  - 저장 중인 카드는 다시 끌 수 없음 (지금처럼 `saving`)
  - 터치 센서 설정(`Board.tsx:65-70`) 그대로
  - 스크린 리더 안내문: "할 일 컬럼 3번째" 처럼 위치 포함
- **완료 조건:** AC-P1-12~16, 기존 보드 E2E(AC7–AC9, AC12) 회귀 없음

---

## 4. 수용 기준

| ID | 기준 | 검증 |
|---|---|---|
| AC-P1-1 | 주 A(1/1 done), 주 B(0/9 done)인 목표 → 진행률 50 | 단위 + 통합 |
| AC-P1-2 | 주간 계획 없는 목표 → 0, 할 일 없는 주만 있는 목표 → 0 | 단위 + 통합 |
| AC-P1-3 | 할 일 상태를 done으로 바꾼 뒤 `/goals`와 `/goals/[id]`를 다시 열면 진행률 바 값이 바로 바뀜 | E2E |
| AC-P1-4 | `GET /api/todos?status=done` → done만; `?goalId=X` → X에 연결된 주의 할 일만; 조합은 AND | 통합 |
| AC-P1-5 | `?status=foo` → 400; 쿼리 없음 → 400 | 통합 |
| AC-P1-6 | `/todos?status=doing` 진입 시 select가 "진행 중"으로 선택되어 있고 doing만 보임; 새로고침해도 유지 | E2E |
| AC-P1-7 | `/todos`에서 목표 선택 → 주간 select에 그 목표의 주만 남음 | E2E |
| AC-P1-8 | 주 12-21~27의 todo(12-23), doing(12-24), done(12-25)을 주 12-28~01-03으로 이월 → 2개 이동, 날짜 12-30·12-31, 상태·statusChangedAt 불변, done은 남음 | 통합 |
| AC-P1-9 | 이월 후 원래 주 진행률 100% (1/1), 대상 주 total +2 | 통합 |
| AC-P1-10 | 대상 = 원래 주 → 422, 없는 대상 → 422, 없는 원래 주 → 404 | 통합 |
| AC-P1-11 | 확인 창에서 취소하면 아무것도 옮겨지지 않음; 확인하면 목록에서 사라지고 토스트 표시 | E2E |
| AC-P1-12 | 같은 컬럼의 A,B,C 중 C를 맨 위로 끌면 새로고침 후 C,A,B | E2E |
| AC-P1-13 | todo 컬럼 카드를 done 컬럼의 두 번째 자리에 놓으면 새로고침 후 done 컬럼 두 번째, 상태 done | E2E |
| AC-P1-14 | `/move`가 500을 주도록 가로챈 상태에서 순서 변경 → 원래 순서로 돌아오고 오류 토스트 | E2E (`page.route`) |
| AC-P1-15 | `/move`에 다른 날짜의 id 포함 → 422; id 누락·중복 → 400 | 통합 |
| AC-P1-16 | `order` 필드가 없는 기존 할 일도 보드에 createdAt 순으로 보이고, 순서를 바꿀 수 있음 | 통합 (order 없이 직접 insert) |

---

## 5. 위험과 대응

| 위험 | 대응 |
|---|---|
| 정렬 가능 드래그와 기존 컬럼 간 드래그·낙관적 덮어쓰기가 얽혀 카드가 튐 | 4단계를 맨 마지막에, 덮어쓰기 해제 조건을 "서버 순서 == 덮어쓴 순서"로 한정; P0 회귀 E2E(다른 카드 저장 중 새로고침)를 그대로 통과해야 완료 |
| 다른 탭에서 지운 할 일이 `orderedIds`에 남음 | 서버는 존재하는 id만 갱신하고 없는 id는 무시(422 아님) → 이후 `router.refresh()`로 정리 |
| `@dnd-kit/sortable` 버전이 core와 안 맞음 | 설치 전 `npm view @dnd-kit/sortable peerDependencies` 확인 |
| 목표 진행률 계산이 목표 수만큼 쿼리를 늘림 | 1단계: 목표 전체·주간 전체·집계 1번, 메모리에서 묶기 |
| 이월 후 사용자가 지난 주 진행률이 올라간 것을 오해 | 이월 확인 창에 "옮긴 할 일은 이 주의 진행률 계산에서 빠집니다" 문구 |
| 이월 중 일부만 저장됨 | `bulkWrite`는 순서대로 실패 지점까지 적용될 수 있음 → 결과의 `modifiedCount`를 응답에 담고, 화면은 항상 `router.refresh()`로 실제 상태 표시 |
| 연말 넘김 날짜 계산 | `dates.ts` 안에서만 계산 (A4), 2026-12-28 → 2027 주 단위 테스트 |

---

## 6. 검증 단계

1. `npm run lint` — 오류 0
2. `npm run typecheck` — 오류 0
3. `npx vitest run` — 기존 + AC-P1-1,2,4,5,8,9,10,15,16 통과
4. `npm run build` — 성공
5. `npx playwright test` — 기존 E2E 전부 + AC-P1-3,6,7,11,12,13,14 통과, 360×740 뷰포트에서 `/todos`·이월 영역 확인
6. 직접 확인: 목표 → 주 2개 → 첫 주 할 일 3개(todo/doing/done) → 목표 진행률 확인 → 이월 → 두 주·목표 진행률 변화 확인 → 보드에서 같은 컬럼 순서 바꾸고 새로고침 → `/todos?status=done` 필터

---

## 7. 범위 밖

- 상위 삭제 시 재연결 (B13)
- 할 일 개별 이월 버튼 (수정 폼으로 가능)
- 다중 선택 필터, 텍스트 검색
- 주간 상세·`/todos` 목록에서의 순서 변경 (보드에서만)

---

## 8. 진행 기록

| 단계 | 상태 | 검증 |
|---|---|---|
| 1. 목표 진행률 | 완료 | 단위 (`calcGoalProgress`), 통합 (AC-P1-1, 2), E2E (AC-P1-3) |
| 2. 필터 | 완료 | 통합 (AC-P1-4, 5), E2E (AC-P1-6, 7), 360px 가로 스크롤 없음 (`/todos` 추가) |
| 3. 이월 | 완료 | 단위 (`diffDays`, `carryOverDate`, `defaultCarryTarget`), 통합 (AC-P1-8~10), E2E (AC-P1-11, 대상 없음 안내) |
| 4. 같은 컬럼 순서 변경 | 완료 | 단위 (`boardOrder`), 통합 (AC-P1-15, 16 + 이동·삭제된 id), E2E (AC-P1-12~14, 키보드), P0 보드 E2E 회귀 없음 |

구현하며 계획과 달라진 점:
- B10 확장: 상태뿐 아니라 **날짜**가 바뀌어도(할 일 수정 폼) 새 칸 맨 아래로 간다. 같은 이유(보드의 다른 칸으로 이동)
- 정렬에 `_id`를 마지막 기준으로 추가: 같은 밀리초에 만든 할 일의 순서가 흔들리지 않게
- 이월 대상 후보는 "이 주 종료일 이후 시작하는 주"만 보인다 (B6의 기본값 규칙을 후보 범위로도 사용)
- 진행률 바(`ProgressBar`)는 `done/total` 대신 `detail` 문구를 받도록 바꿔 목표 화면에서도 쓴다
- `Toast`에 `tone="success"`, `ConfirmDialog`에 `tone="primary"` 추가 (이월 확인·완료 안내)
- 보드 드래그는 `/status` 대신 새 `/move`를 부른다. 기존 보드 E2E의 가로채기 경로를 `/move`로 바꿈 (AC9 동작은 그대로)
- 의존성 추가: `@dnd-kit/sortable@^10` (peer `@dnd-kit/core ^6.3.0`, 설치본 6.3.1)

독립 코드 리뷰 (2026-12-22, 차단 문제 없음) 반영:
- M1: 카드 사이 틈·컬럼 제목에 놓으면 컬럼 끝으로 가던 문제 → 컬럼 안 가장 가까운 카드를 고르도록 충돌 판정 변경 (빈 컬럼만 컬럼 자체), E2E 추가
- M2/M3: 저장 요청이 겹쳐 순서가 뒤바뀌거나, 실패 시 다른 카드의 이동까지 되돌리던 문제 → `/move`를 놓은 순서대로 하나씩 보냄. 실패하면 화면을 서버 상태로 전부 되돌리고 그 뒤에 대기 중인 요청은 보내지 않음, E2E 추가. P0의 "느린 저장" E2E는 순차 저장에 맞게 순서를 바꿔 같은 규칙(저장 중인 카드는 다른 카드의 새로고침에 튀지 않음)을 확인
- M4: `/move`가 서버에서 다른 상태인 할 일의 순서까지 바꾸던 문제 → 대상 컬럼(날짜 + 상태)의 할 일만 다시 매김, 통합 테스트 추가
- L1: 이월 API가 앞선 주·겹치는 주도 받던 문제 → 화면 후보와 같은 규칙으로 422, 통합 테스트 추가
- L5: 다른 컬럼 카드의 아래쪽 절반 판정을 카드 가운데가 아니라 포인터 위치로
- 남긴 것: L2 (원래 주 기간 밖에 있던 예전 데이터의 이월 날짜, `updateWeek`가 막아 생기지 않음), L3 (다른 탭에서 바꾼 상태가 보드 덮어쓰기에 가려질 수 있음, 날짜를 바꾸거나 새로고침하면 풀림), L4 (`/todos` 필터 없을 때 개수 제한 없음, 1인 사용이라 보류)

검증 (2026-12-22): lint 0, typecheck 0, Vitest 113개 통과, `npm run build` 성공, Playwright 70개 통과 (전체 3회 연속). 보드·P1 E2E를 `--repeat-each`로 돌린 중에 1회 원인 미확인 실패가 있었고 이후 재현되지 않음
