# TODO

## 로드맵

- [x] Phase 0+1. 셋업, 게임 루프, 렌더링, 입력, 에셋 로딩
- [ ] Phase 2. 타일맵, 카메라, 디버그 표시 ← **다음**
- [ ] Phase 3. 플레이어 칸 단위 이동, 타일 충돌
- [ ] Phase 4. 맵 오브젝트(NPC), 오브젝트 충돌, 상호작용
- [ ] Phase 5. 대화 시스템 (단독 버전), 입력 잠금
- [ ] Phase 6. 이벤트 실행기, 스위치, 변수, 조건 분기, 아이템
- [ ] Phase 7. 맵 이동, 게임 상태 정리, 최소 메뉴
- [ ] Phase 8. 세이브 / 로드
- [ ] Phase 9. 작은 게임 1편 제작
- [ ] Phase 10. 에디터

---

## Phase 2 (다음)

- [ ] 설계 검토: 목표, 개념, 맵 JSON 포맷, 레이어 구조, 카메라, 작업 목록
- [ ] 구현 (설계 확정 후 단계별로)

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
- `drawTestPattern`은 Phase 2에서 타일맵 렌더링으로 대체한다.
- 파일이 늘어나면(Phase 2의 `map/`) `core/` 폴더로 `loop`, `input`, `assets`, `debug`를 옮길지 검토한다.
- 맵 JSON을 `fetch`할 때도 `assets.ts`처럼 `BASE_URL` 기준 경로를 쓴다.
