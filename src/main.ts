import { loadImage } from './assets.ts'
import { initDebug, recordFrame, showDebug } from './debug.ts'
import { endInputFrame, initInput, isHeld, isPressed } from './input.ts'
import { startLoop } from './loop.ts'

// 게임 내부 해상도. 모든 게임 로직과 그리기는 이 좌표계만 사용한다.
const SCREEN_WIDTH = 320
const SCREEN_HEIGHT = 240
const TILE_SIZE = 16

// querySelector와 getContext는 null을 반환할 수 있다.
// 함수 안에서 한 번 확인하고 null이 아닌 타입으로 돌려주면, 이후 코드는 null 검사가 필요 없다.
function getCanvas(): HTMLCanvasElement {
  const canvas = document.querySelector<HTMLCanvasElement>('#screen')
  if (!canvas) {
    throw new Error('#screen 캔버스를 찾을 수 없습니다')
  }
  return canvas
}

function getContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('2D 컨텍스트를 만들 수 없습니다')
  }
  return ctx
}

const canvas = getCanvas()
const ctx = getContext(canvas)

// 캔버스 "안에서" 이미지를 확대/축소해 그릴 때 픽셀을 보간하지 않는다.
// (CSS의 image-rendering: pixelated는 캔버스 "전체"를 화면에 확대할 때 적용되는 별개의 설정이다)
// 주의: canvas.width/height를 다시 설정하면 컨텍스트 상태가 초기화되어 이 값도 되돌아간다.
ctx.imageSmoothingEnabled = false

/**
 * 창 크기에 들어가는 가장 큰 "정수 배율"로 캔버스의 표시 크기와 위치를 정한다.
 *
 * 계산을 CSS 픽셀이 아니라 물리 픽셀(device pixel) 기준으로 하는 이유:
 * Windows 디스플레이 배율이 125%라면 CSS 1px = 물리 픽셀 1.25개다.
 * CSS 기준으로 3배(960px)를 맞춰도 물리 픽셀로는 3.75배가 되어 픽셀 크기가 들쭉날쭉해진다.
 * 그래서 물리 픽셀 기준으로 정수 배율을 구한 뒤, CSS 크기로 되돌려 환산한다.
 */
function fitCanvas(canvas: HTMLCanvasElement): number {
  const dpr = window.devicePixelRatio || 1

  const availableWidth = window.innerWidth * dpr
  const availableHeight = window.innerHeight * dpr

  const scale = Math.max(
    1,
    Math.floor(Math.min(availableWidth / SCREEN_WIDTH, availableHeight / SCREEN_HEIGHT)),
  )

  const displayWidth = SCREEN_WIDTH * scale
  const displayHeight = SCREEN_HEIGHT * scale

  // 가운데 정렬 위치도 물리 픽셀 경계에 맞춘다 (반 픽셀 위치에 놓이면 경계가 번진다)
  const left = Math.floor((availableWidth - displayWidth) / 2)
  const top = Math.floor((availableHeight - displayHeight) / 2)

  canvas.style.width = `${displayWidth / dpr}px`
  canvas.style.height = `${displayHeight / dpr}px`
  canvas.style.left = `${left / dpr}px`
  canvas.style.top = `${top / dpr}px`

  return scale
}

function drawTestPattern(ctx: CanvasRenderingContext2D): void {
  // 1) 배경 전체
  ctx.fillStyle = '#1a1c2c'
  ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT)

  // 2) 16×16 체크무늬 격자 (타일 좌표 → 픽셀 좌표 변환의 예행연습)
  const cols = SCREEN_WIDTH / TILE_SIZE // 20
  const rows = SCREEN_HEIGHT / TILE_SIZE // 15

  for (let tileY = 0; tileY < rows; tileY++) {
    for (let tileX = 0; tileX < cols; tileX++) {
      ctx.fillStyle = (tileX + tileY) % 2 === 0 ? '#333c57' : '#29366f'
      ctx.fillRect(tileX * TILE_SIZE, tileY * TILE_SIZE, TILE_SIZE, TILE_SIZE)
    }
  }

  // 3) 네 모서리 표시 (잘리지 않고 화면 끝에 붙어 있어야 한다)
  const right = SCREEN_WIDTH - TILE_SIZE
  const bottom = SCREEN_HEIGHT - TILE_SIZE

  ctx.fillStyle = '#b13e53' // 왼쪽 위: 빨강
  ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE)
  ctx.fillStyle = '#38b764' // 오른쪽 위: 초록
  ctx.fillRect(right, 0, TILE_SIZE, TILE_SIZE)
  ctx.fillStyle = '#ffcd75' // 왼쪽 아래: 노랑
  ctx.fillRect(0, bottom, TILE_SIZE, TILE_SIZE)
  ctx.fillStyle = '#41a6f6' // 오른쪽 아래: 파랑
  ctx.fillRect(right, bottom, TILE_SIZE, TILE_SIZE)
}

// 현재 배율. 디버그 표시용.
let currentScale = 1

function onResize(): void {
  currentScale = fitCanvas(canvas)
}

window.addEventListener('resize', onResize)
onResize()

// ---------------------------------------------------------------------------
// 데모: 방향키로 움직이고 Z키로 색이 바뀌는 사각형 (Phase 3에서 Player로 대체된다)
// ---------------------------------------------------------------------------

const BOX_COLORS = ['#f4f4f4', '#ef7d57', '#a7f070', '#73eff7']

const box = {
  x: 9 * TILE_SIZE, // 위치는 소수로 저장한다. 느린 속도에서도 이동량이 누적되도록.
  y: 7 * TILE_SIZE,
  speed: 100, // 초당 픽셀 (px/s)
  colorIndex: 0,
}

// 직전 update가 받은 dt. 디버그 표시용 (상한이 걸린 값이 실제로 얼마였는지 보기 위해).
let lastDt = 0

// update: 상태만 바꾼다. 그리지 않는다.
function update(dt: number): void {
  recordFrame()
  lastDt = dt

  // "누르고 있음" → 누르는 동안 계속 이동
  let dx = 0
  let dy = 0
  if (isHeld('ArrowLeft')) dx -= 1
  if (isHeld('ArrowRight')) dx += 1
  if (isHeld('ArrowUp')) dy -= 1
  if (isHeld('ArrowDown')) dy += 1

  // 대각선은 √2배 빠르다. 칸 단위 이동(Phase 3)에는 대각선이 없으므로 이 데모에서는 보정하지 않는다.
  box.x += dx * box.speed * dt
  box.y += dy * box.speed * dt

  // 화면 밖으로 나가지 않게 제한
  box.x = Math.min(Math.max(box.x, 0), SCREEN_WIDTH - TILE_SIZE)
  box.y = Math.min(Math.max(box.y, 0), SCREEN_HEIGHT - TILE_SIZE)

  // "방금 누름" → 누를 때마다 한 번만
  if (isPressed('KeyZ')) {
    box.colorIndex = (box.colorIndex + 1) % BOX_COLORS.length
  }

  // 이번 프레임의 입력을 모두 읽었으므로 "방금 누름"을 비운다. 반드시 update의 마지막에 둔다.
  endInputFrame()
}

// render: 상태를 읽어서 그리기만 한다. 상태를 바꾸지 않는다.
// Canvas는 이전에 그린 것을 "물체"로 기억하지 않으므로 매 프레임 화면 전체를 처음부터 다시 그린다.
function render(): void {
  drawTestPattern(ctx)

  // 그릴 때만 반올림한다. 소수 좌표로 그리면 경계가 반투명하게 번진다.
  ctx.fillStyle = BOX_COLORS[box.colorIndex]
  ctx.fillRect(Math.round(box.x), Math.round(box.y), TILE_SIZE, TILE_SIZE)

  // 이미지: 원래 크기(16×16)와 캔버스 안에서 3배 확대(48×48)
  ctx.drawImage(testImage, 2 * TILE_SIZE, 2 * TILE_SIZE)
  ctx.drawImage(testImage, 4 * TILE_SIZE, 2 * TILE_SIZE, TILE_SIZE * 3, TILE_SIZE * 3)

  showDebug([
    `dt  ${(lastDt * 1000).toFixed(2)} ms`,
    `box ${box.x.toFixed(2)}, ${box.y.toFixed(2)}`,
    `배율 ${currentScale}x (dpr ${window.devicePixelRatio})`,
  ])
}

// ---------------------------------------------------------------------------
// 시작 순서: 에셋 로드 → (완료 후) 입력과 루프 시작
// ---------------------------------------------------------------------------

// 최상위 await: 이미지가 도착할 때까지 아래 코드는 실행되지 않는다.
// 로드에 실패하면 예외가 나서 루프가 시작되지 않고, 콘솔에 실패한 파일 경로가 찍힌다.
// 에셋이 여러 개가 되면 Promise.all로 동시에 요청한다 (하나씩 await하면 순서대로 기다리느라 느리다).
const testImage = await loadImage('assets/test.png')

initDebug()
initInput()
startLoop(update, render)
