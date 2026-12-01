/**
 * 디버그 표시.
 *
 * 1) 글자 정보(FPS, 좌표 등)는 게임 화면(canvas)이 아니라 HTML 요소에 쓴다.
 *    - 320×240 캔버스에 작은 글씨를 그리면 확대되면서 뭉개진다.
 *    - 디버그 정보는 게임의 일부가 아니라 개발 도구다. 게임 렌더링 코드와 섞지 않는다.
 *    (Canvas 텍스트 렌더링은 Phase 5 대화창에서 제대로 다룬다)
 * 2) 격자처럼 "월드 위치"와 겹쳐 봐야 의미가 있는 것은 캔버스에 그린다. F2로 켜고 끈다.
 */

import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from './constants.ts'

/** FPS를 다시 계산하는 간격(초). 매 프레임 갱신하면 숫자가 떨려서 읽을 수 없다. */
const FPS_SAMPLE_SECONDS = 0.5

let element: HTMLElement | null = null

let frameCount = 0
let sampleStart = 0
let fps = 0
let averageFrameMs = 0

export function initDebug(): void {
  element = document.querySelector<HTMLElement>('#debug')
  sampleStart = performance.now()
}

/**
 * 매 프레임 한 번 호출해서 프레임 수를 센다.
 *
 * 루프가 넘겨주는 dt가 아니라 performance.now()로 직접 시간을 잰다.
 * dt는 상한(0.1초)이 걸려 있어서, 프레임이 크게 떨어지면 실제보다 좋은 값이 나오기 때문이다.
 */
export function recordFrame(): void {
  frameCount++

  const now = performance.now()
  const elapsedMs = now - sampleStart
  if (elapsedMs >= FPS_SAMPLE_SECONDS * 1000) {
    fps = (frameCount * 1000) / elapsedMs
    averageFrameMs = elapsedMs / frameCount
    frameCount = 0
    sampleStart = now
  }
}

/** 화면에 보여줄 줄 목록을 받아 표시한다. FPS 줄은 자동으로 맨 위에 붙는다. */
export function showDebug(lines: string[]): void {
  if (!element) return

  const text = [`FPS ${fps.toFixed(1)} (${averageFrameMs.toFixed(2)} ms)`, ...lines].join('\n')

  // 내용이 같으면 DOM을 건드리지 않는다. DOM 갱신은 canvas 그리기보다 비싸다.
  if (element.textContent !== text) {
    element.textContent = text
  }
}

// ---------------------------------------------------------------------------
// 상태 패널 (F3)
// ---------------------------------------------------------------------------
//
// debug는 GameState를 모른다. 켜져 있는지만 기억하고, 보여줄 줄은 main.ts가 만들어서 showDebug에 넘긴다.
// (격자가 맵을 모르고 판정 함수만 받는 것과 같은 이유: debug가 게임 모듈을 import하기 시작하면 모든 것에 의존하게 된다)

let statePanelVisible = false

export function toggleStatePanel(): void {
  statePanelVisible = !statePanelVisible
}

export function isStatePanelVisible(): boolean {
  return statePanelVisible
}

// ---------------------------------------------------------------------------
// 격자 표시 (F2)
// ---------------------------------------------------------------------------

let gridVisible = false

/**
 * 칸이 막힌 이유. 격자에서 색을 나눠 보여주기 위한 값이다.
 * debug는 맵도 오브젝트도 모른다. "무엇이 막는지"는 main.ts가 판정해서 이 값으로 알려준다.
 */
export type BlockReason = 'tile' | 'object'

const BLOCK_COLORS: Record<BlockReason, string> = {
  tile: 'rgba(255, 0, 0, 0.35)', // 빨강: 통행 불가 타일
  object: 'rgba(160, 80, 255, 0.45)', // 보라: solid 오브젝트
}

export function toggleGrid(): void {
  gridVisible = !gridVisible
}

export function isGridVisible(): boolean {
  return gridVisible
}

/**
 * 타일 경계선과 대상 칸 표시를 그린다. 월드 좌표계(translate된 상태)에서 호출한다.
 *
 * 선을 strokeRect/lineTo가 아니라 폭 1px짜리 fillRect로 그리는 이유:
 * Canvas의 선(stroke)은 좌표를 "중심"으로 양쪽에 반씩 그린다.
 * x = 16에 1px 선을 그으면 15.5 ~ 16.5에 걸쳐서 두 픽셀이 반투명하게 칠해진다 (흐린 2px 선).
 * fillRect(16, y, 1, h)는 16 ~ 17을 정확히 채우므로 선명한 1px 선이 된다.
 */
export function drawGrid(
  ctx: CanvasRenderingContext2D,
  view: { x: number; y: number },
  mapPixelWidth: number,
  mapPixelHeight: number,
  highlightTileX: number,
  highlightTileY: number,
  getBlockReason: (tileX: number, tileY: number) => BlockReason | null,
): void {
  if (!gridVisible) return

  // 화면에 보이는 범위만, 맵 범위 안에서만 그린다
  const left = Math.max(0, view.x)
  const top = Math.max(0, view.y)
  const right = Math.min(mapPixelWidth, view.x + SCREEN_WIDTH)
  const bottom = Math.min(mapPixelHeight, view.y + SCREEN_HEIGHT)

  // 막힌 칸을 이유별 색으로 덮는다. "어디가 왜 막혀 있는지"를 데이터 그대로 보여준다.
  // debug는 맵을 모르므로 판정 함수를 받아서 쓴다. (실제 충돌 판정과 같은 함수라 표시와 동작이 어긋나지 않는다)
  const startTileX = Math.floor(left / TILE_SIZE)
  const startTileY = Math.floor(top / TILE_SIZE)
  const endTileX = Math.ceil(right / TILE_SIZE)
  const endTileY = Math.ceil(bottom / TILE_SIZE)
  for (let ty = startTileY; ty < endTileY; ty++) {
    for (let tx = startTileX; tx < endTileX; tx++) {
      const reason = getBlockReason(tx, ty)
      if (reason !== null) {
        ctx.fillStyle = BLOCK_COLORS[reason]
        ctx.fillRect(tx * TILE_SIZE, ty * TILE_SIZE, TILE_SIZE, TILE_SIZE)
      }
    }
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)'

  // 세로선: 화면 왼쪽 경계 이후의 첫 타일 경계부터
  for (let x = Math.ceil(left / TILE_SIZE) * TILE_SIZE; x <= right; x += TILE_SIZE) {
    ctx.fillRect(x, top, 1, bottom - top)
  }
  // 가로선
  for (let y = Math.ceil(top / TILE_SIZE) * TILE_SIZE; y <= bottom; y += TILE_SIZE) {
    ctx.fillRect(left, y, right - left, 1)
  }

  // 대상 칸 테두리 (네 변을 각각 1px fillRect로)
  const hx = highlightTileX * TILE_SIZE
  const hy = highlightTileY * TILE_SIZE
  ctx.fillStyle = '#ffcd75'
  ctx.fillRect(hx, hy, TILE_SIZE, 1)
  ctx.fillRect(hx, hy + TILE_SIZE - 1, TILE_SIZE, 1)
  ctx.fillRect(hx, hy, 1, TILE_SIZE)
  ctx.fillRect(hx + TILE_SIZE - 1, hy, 1, TILE_SIZE)
}
