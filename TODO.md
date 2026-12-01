# TODO

## 로드맵

- [x] Phase 0+1. 셋업, 게임 루프, 렌더링, 입력, 에셋 로딩
- [x] Phase 2. 타일맵, 카메라, 디버그 표시
- [x] Phase 3. 플레이어 칸 단위 이동, 타일 충돌
- [ ] Phase 4. 맵 오브젝트(NPC), 오브젝트 충돌, 상호작용 ← **다음**
- [ ] Phase 5. 대화 시스템 (단독 버전), 입력 잠금
- [ ] Phase 6. 이벤트 실행기, 스위치, 변수, 조건 분기, 아이템
- [ ] Phase 7. 맵 이동, 게임 상태 정리, 최소 메뉴
- [ ] Phase 8. 세이브 / 로드
- [ ] Phase 9. 작은 게임 1편 제작
- [ ] Phase 10. 에디터

---

## Phase 4 (다음)

- [ ] `feat/player-movement-collision` PR 및 머지
- [ ] 설계 검토: 맵 오브젝트 데이터 구조, NPC 배치, 오브젝트 충돌, 조사 키와 상호작용 대상 탐색, y 정렬, 작업 목록
- [ ] 구현 (설계 확정 후 단계별로)

---

## 완료: Phase 3 (브랜치 `feat/player-movement-collision`)

### 적용한 결정 (설계 검토 없이 추천안으로 적용, 필요하면 재검토)

- [x] 이동 속도: 한 칸 0.25초 (초당 4칸, `MOVE_SECONDS_PER_TILE`)
- [x] 방향키 동시 입력: 고정 우선순위 위 → 아래 → 왼쪽 → 오른쪽
- [x] 짧게 누르기: 바로 한 칸 이동 (제자리 방향 전환 없음)
- [x] 이동 중 입력: 무시 (칸 중간에서 꺾지 않음)
- [x] 통행 판정: lower 레이어만, 타일셋의 `passable`은 기본값 없는 필수 필드
- [x] 스프라이트: 48×64 시트 (4방향 × 서기/왼발/오른발), 스크립트로 생성

### 3-1. 칸 단위 이동 — `2c28842`
- [x] `player.ts`: 논리 위치(`tileX/Y`)와 표시 위치(보간) 분리
- [x] 이동 시작 시 도착 칸을 논리 위치로 (칸 예약)
- [x] 도착하고 남은 시간을 다음 이동에 이어 씀 (끊김 방지)
- [x] 막혀도 방향은 바뀜, 플레이어는 맵을 모르고 `canEnter` 함수만 받음

### 3-2. 타일 충돌 — `04b8415`
- [x] 타일셋 `passable` 필드와 검증
- [x] `tilemap.ts`의 `isPassable`: 맵 밖, 빈 칸, 통행 불가 타일은 막힘
- [x] F2 격자에서 통행 불가 칸 빨강 표시, 디버그에 앞 칸 정보

### 3-3. 스프라이트와 걷기 애니메이션 — `5b93f87`
- [x] `public/assets/player.png` 스프라이트 시트
- [x] `drawImage` 9인자로 시트에서 한 칸 잘라 그리기
- [x] 프레임을 타이머가 아니라 이동 상태(진행도, `stepCount`)에서 계산

### 다음 단계로 넘길 메모

- `canEnter`에 "그 칸에 NPC나 오브젝트가 있는가"를 더하면 오브젝트 충돌이 된다 (Phase 4).
- `getFacingTile`(앞 칸)은 조사 대상 탐색에 그대로 쓸 수 있다 (Phase 4).
- NPC가 생기면 캐릭터끼리 앞뒤 순서(y 정렬)가 필요하다. 지금은 플레이어 하나라 순서 문제가 없다.
- 웃는 얼굴(`testImage`)은 아직 임시 물체로 남아 있다. Phase 4에서 맵 오브젝트로 대체한다.
- 스프라이트 생성 스크립트는 저장소 밖(임시 폴더)에 있다. 이미지를 바꾸려면 직접 그리거나 다시 만들어야 한다.

---

## 완료: Phase 2 (브랜치 `feat/tilemap-camera`)

### 적용한 결정 (설계 검토 없이 추천안으로 적용, 필요하면 재검토)

- [x] 레이어 데이터: 1차원 숫자 배열, `(x, y)` = `data[y * width + x]`, `0` = 빈 칸. JSON은 한 줄이 맵의 한 행
- [x] 레이어 구성: `lower`, `upper` 두 개로 고정 (범용 N개 레이어 아님)
- [x] 타일셋: 별도 JSON 파일, 맵은 `"tileset": "basic"`처럼 이름으로 참조
- [x] JSON 검증: 직접 작성한 검증 함수. 틀리면 파일, 필드, (x, y)를 담은 메시지로 즉시 실패
- [x] 폴더: `src/` 평면 구조 유지 (`core/`, `map/` 분리는 보류)
- [x] 격자 토글 키: F2

### 2-1. 맵 데이터와 렌더링 — `031a790`
- [x] `public/data/maps/field.json` (30×20), `public/data/tilesets/basic.json`
- [x] `constants.ts`로 화면, 타일 크기 상수 분리
- [x] `assets.ts`: `loadJson` (`unknown` 반환, `response.ok` 확인)
- [x] `tilemap.ts`: 타입, `loadMap`(맵 → 타일셋 순서 로딩), `getTileId`, `drawLayer`, 검증

### 2-2. 카메라 — `8c08b8b`
- [x] `camera.ts`: 대상 중심 따라가기, 맵 경계에서 정지, 맵이 화면보다 작으면 가운데 정렬
- [x] `ctx.save` → `translate(-카메라)` → 월드 그리기 → `restore`
- [x] 컬링: 화면에 걸치는 칸만 그림 (300~336칸 / 600칸)

### 2-3. upper 레이어 — `25db7c5`
- [x] 타일 추가: 나무 밑동(lower), 나무 잎, 아치(upper)
- [x] 그리는 순서: lower → 물체, box → upper

### 2-4. 디버그 보강 — `502fa7c`
- [x] F2 격자 토글, box가 선 칸 강조 (1px `fillRect`)
- [x] box가 선 칸의 lower/upper 타일 이름 표시

### 다음 단계로 넘길 메모

- 맵 JSON 생성 스크립트는 저장소 밖(임시 폴더)에 있다. 이후 맵은 JSON을 직접 편집한다.
- 지금은 upper 레이어가 무조건 캐릭터를 덮는다. 나무 "앞"에 서도 잎이 머리를 덮을 수 있다. 캐릭터끼리의 앞뒤(y 정렬)는 Phase 4에서 다룬다.
- Phase 3에서 타일셋에 통행 가능 여부 필드를 추가하면 `parseTileset` 검증도 함께 고친다.
- 웃는 얼굴(`testImage`)은 임시 물체다. Phase 4에서 맵 오브젝트로 대체한다.

---

## 완료: Phase 0+1

### 확정한 결정

- [x] 프로젝트 루트: LOOM 폴더 자체
- [x] timestep: 가변 dt + 상한 0.1초 (`loop.ts`의 `MAX_DELTA_SECONDS`)
- [x] dt 단위: 초
- [x] 입력의 프레임 종료 처리: `main.ts`의 update 마지막에서 `endInputFrame()` 호출 (loop는 input을 모름)
- [x] 디버그 표시: HTML `<div>` 오버레이
- [x] 이미지 로딩: Phase 1에 포함
- [x] 작성 스타일: 루프, 입력, 디버그, 에셋은 클래스 대신 모듈 함수

### 단계 1. 개발 환경 — `d6956bd`
- [x] Node.js LTS 확인 (v24)
- [x] Vite `vanilla-ts` 템플릿 (Vite 8, TypeScript 7), `npm install`
- [x] 템플릿 잔여물 정리
- [x] git 저장소, GitHub 원격 저장소 연결

### 단계 2. Canvas와 픽셀 스케일링 — `ee9bca0`
- [x] 320×240 canvas, `image-rendering: pixelated`
- [x] 물리 픽셀(devicePixelRatio) 기준 정수 배율, 위치도 물리 픽셀에 정렬
- [x] 16×16 체크무늬 격자(20×15칸)와 네 모서리 표시

### 단계 3. 게임 루프 — `bcb9bdf`
- [x] `loop.ts`: rAF, dt(초), 상한 0.1초, update → render
- [x] 그릴 때만 좌표 반올림

### 단계 4. 키보드 입력 — `172d587`
- [x] `input.ts`: held / pressed, `event.code`, `event.repeat` 무시, `preventDefault`, blur 시 초기화
- [x] 방향키 이동과 Z키 색 변경 데모

### 단계 5. 디버그 표시 — `36d80fd`
- [x] `debug.ts`: FPS(0.5초 평균, `performance.now()` 기준), dt, 좌표, 배율

### 단계 6. 이미지 로딩 — `7b8ac77`
- [x] `assets.ts`: Promise 기반 `loadImage`, 실패 시 경로가 담긴 에러, `BASE_URL` 기준 경로
- [x] 최상위 `await`로 "로드 완료 → 루프 시작"
- [x] `imageSmoothingEnabled = false`

### 다음 단계로 넘길 메모

- 데모 사각형(`main.ts`의 `box`)은 Phase 3에서 Player로 대체한다.
- ~~`drawTestPattern`은 Phase 2에서 타일맵 렌더링으로 대체한다.~~ (2-1에서 완료)
- 파일이 늘어나면 `core/` 폴더로 `loop`, `input`, `assets`, `debug`를 옮길지 검토한다. (Phase 2에서는 보류)
- ~~맵 JSON을 `fetch`할 때도 `BASE_URL` 기준 경로를 쓴다.~~ (2-1에서 `loadJson`으로 적용)
