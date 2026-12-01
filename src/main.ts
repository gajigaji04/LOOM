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

function onResize(): void {
  const scale = fitCanvas(canvas)
  console.log(`배율 ${scale}x (devicePixelRatio ${window.devicePixelRatio})`)
}

window.addEventListener('resize', onResize)
onResize()

// 아직 게임 루프가 없으므로 한 번만 그린다. (캔버스 내용은 CSS 크기가 바뀌어도 유지된다)
drawTestPattern(ctx)
