# TODO

## 로드맵

- [ ] Phase 0+1. 셋업, 게임 루프, 렌더링, 입력, 에셋 로딩
- [ ] Phase 2. 타일맵, 카메라, 디버그 표시
- [ ] Phase 3. 플레이어 칸 단위 이동, 타일 충돌
- [ ] Phase 4. 맵 오브젝트(NPC), 오브젝트 충돌, 상호작용
- [ ] Phase 5. 대화 시스템 (단독 버전), 입력 잠금
- [ ] Phase 6. 이벤트 실행기, 스위치, 변수, 조건 분기, 아이템
- [ ] Phase 7. 맵 이동, 게임 상태 정리, 최소 메뉴
- [ ] Phase 8. 세이브 / 로드
- [ ] Phase 9. 작은 게임 1편 제작
- [ ] Phase 10. 에디터

---

## Phase 0+1 결정 대기

구현을 시작하기 전에 확정합니다. 괄호 안은 추천안입니다.

- [ ] 프로젝트 루트 (LOOM 폴더 자체)
- [ ] timestep 방식 (가변 dt + 상한 0.1초)
- [ ] dt 단위 (초)
- [ ] 입력의 프레임 종료 처리 위치 (`main.ts`. loop가 input을 모르게)
- [ ] 디버그 표시 방식 (HTML `<div>` 오버레이)
- [ ] 이미지 로딩을 Phase 1에 포함할지 (포함)
- [ ] 루프와 입력의 작성 스타일 (클래스 대신 모듈 함수)

## Phase 0+1 작업

### 단계 1. 개발 환경
- [ ] Node.js LTS 확인
- [ ] Vite `vanilla-ts` 템플릿으로 생성, `npm install`
- [ ] 템플릿 잔여물 정리
- [ ] `git init`, GitHub 원격 저장소 연결, 첫 커밋
- 완료 조건: `npm run dev`에서 자동 갱신 동작, `npm run build` 성공, `node_modules`와 `dist`가 git에서 제외됨

### 단계 2. Canvas와 픽셀 스케일링
- [ ] 320×240 canvas, 스타일 (검은 배경, 가운데 정렬, `image-rendering: pixelated`)
- [ ] 창 크기에 맞춘 정수 배율 계산과 resize 대응 (devicePixelRatio 고려)
- [ ] 16×16 체크무늬 격자(20×15칸)와 네 모서리 사각형
- 완료 조건: 격자가 정확히 20×15칸, 모서리가 잘리지 않음, 경계가 선명함, 칸 크기가 균일함

### 단계 3. 게임 루프
- [ ] `loop.ts`: rAF, dt 계산(초), 상한 적용, update → render
- [ ] 사각형 자동 왕복 데모 (px/s), 그릴 때 좌표 반올림
- 완료 조건: CPU throttling을 걸어도 초당 이동 거리가 같음, 탭 복귀 시 튀지 않음

### 단계 4. 키보드 입력
- [ ] `input.ts`: held / pressed, `event.code`, `event.repeat` 무시, `preventDefault`, blur 시 초기화
- [ ] 방향키 이동과 Z키 색 변경 데모
- 완료 조건: Z를 꾹 눌러도 한 번만 바뀜, 한글 모드에서 동작, Alt+Tab 후 키가 끼지 않음, 페이지 스크롤 없음

### 단계 5. 디버그 표시
- [ ] FPS(0.5초 평균), dt, 좌표, 배율 표시
- 완료 조건: 60Hz 모니터에서 약 60 FPS, throttling 시 FPS 하락이 보임

### 단계 6. 이미지 로딩
- [ ] Promise 기반 이미지 로드, "로딩 완료 → 루프 시작" 흐름
- [ ] `imageSmoothingEnabled = false` 확인, 잘못된 경로로 실패 처리 확인
- 완료 조건: 확대해도 선명함, 실패 시 어떤 파일인지 에러로 알 수 있음, `npm run preview`에서도 동작
