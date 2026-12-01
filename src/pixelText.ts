/**
 * 픽셀 글자 그리기 (5-1에서 정한 A'안).
 *
 * 문제: canvas의 fillText는 글자 가장자리를 부드럽게(안티앨리어싱) 칠하고, 끄는 표준 옵션이 없다.
 *       픽셀 폰트(Galmuri11)를 권장 크기 12px로 정수 좌표에 그려도 획의 상당수가 회색으로 섞여 나온다.
 *       (5-1 측정: 칠한 1044px 중 818px가 중간색)
 *
 * 해결: 1) 글자를 화면 밖의 투명 canvas에 따로 그린다.
 *       2) 픽셀마다 알파(불투명도)가 기준값 이상이면 "완전히 칠함", 미만이면 "완전히 투명"으로 바꾼다.
 *       3) 그 canvas를 화면에 정수 좌표로 복사한다 (drawImage 복사는 픽셀을 바꾸지 않는다).
 *
 * x를 0.5 옮겨 그리는 이유:
 *   측정해 보니 정수 x에서는 일부 획만 흐려져서(부분적으로 걸침) 기준값에 따라 획이 끊기거나 굵어졌다.
 *   x + 0.5에서는 모든 획이 "같은 정도로" 흐려져서, 기준값을 64로 하든 128로 하든 결과가 같았다 (안정적).
 *   y는 브라우저가 정수 픽셀에 맞춰 그리므로 오프셋이 효과가 없다.
 *
 * 이 모듈은 대화창을 모른다. "문자열 한 줄을 선명하게 그리기"와 "폭 재기"만 한다.
 */

/** 폰트 이름과 파일. main.ts의 시작 순서에서 loadFont로 로드한다. */
export const FONT_FAMILY = 'Galmuri11'
export const FONT_PATH = 'assets/fonts/Galmuri11.woff2'

/** Galmuri11의 권장 크기. 이 크기가 아니면 글자 픽셀이 격자에 맞지 않는다 (5-1 측정: 11px, 13px 모두 더 나쁨) */
const FONT = `12px ${FONT_FAMILY}`

/** 한 줄의 높이(px). 글자 12px + 줄 간격 4px */
export const LINE_HEIGHT = 16

const X_OFFSET = 0.5
/** 줄 canvas 안에서 글자를 그릴 y. 글자가 'top' 기준선보다 1px 가까이 위로 삐져나오므로 여유를 둔다. */
const TEXT_TOP = 2
const ALPHA_THRESHOLD = 128

/**
 * 이미 만든 줄 이미지. 키는 "색 + 문자열".
 *
 * 매 프레임 같은 대사를 다시 만들면 getImageData/putImageData를 60번씩 하게 된다. 한 번 만들고 재사용한다.
 * 게임 상태가 아니라 "그리기 결과의 보관함"이라서 render 중에 채워져도 게임 규칙에 영향이 없다.
 * (게임 전체의 대사 줄 수는 많아야 수백 개라 지우지 않아도 된다)
 */
const lineCache = new Map<string, HTMLCanvasElement>()

/** 폭 측정용 컨텍스트. 처음 필요할 때 만든다. */
let measureContext: CanvasRenderingContext2D | null = null

function createContext(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('글자용 2D 컨텍스트를 만들 수 없습니다')
  return ctx
}

/**
 * 한 줄의 폭(px) = 글자들의 진행 폭 합. 줄바꿈 문자를 포함하지 않은 한 줄을 넘긴다. (한글 12px × 글자 수)
 * X_OFFSET(0.5px)은 더하지 않는다. 그건 그리기 위치의 미세 조정일 뿐 "몇 글자 들어가는가"와 무관하다.
 * 폰트가 로드된 뒤에만 정확하다 (로드 전에는 대체 폰트로 잰다).
 */
export function measureLine(text: string): number {
  if (!measureContext) {
    measureContext = createContext(1, 1)
    measureContext.font = FONT
  }
  return Math.ceil(measureContext.measureText(text).width)
}

/**
 * 한 줄을 화면 (x, y)에 그린다. y는 줄의 위쪽 경계다.
 * x, y는 정수여야 한다 (소수면 복사할 때 다시 번진다).
 *
 * @param visibleChars 앞에서부터 몇 글자만 보여줄지 (타자기 효과). 생략하면 전부.
 *
 * 앞부분만 그릴 때 "잘린 문자열"의 이미지를 새로 만들지 않는다.
 * 그러면 글자가 하나 늘 때마다 캐시에 이미지가 하나씩 쌓인다 (한 페이지 70자면 70장).
 * 대신 전체 줄 이미지 하나에서 "앞부분 문자열의 폭"만큼만 잘라서 그린다 (drawImage 9인자 형태).
 */
export function drawLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  visibleChars: number = text.length,
): void {
  if (text === '' || visibleChars <= 0) return
  const key = `${color}\n${text}`
  let image = lineCache.get(key)
  if (!image) {
    image = renderLine(text, color)
    lineCache.set(key, image)
  }

  if (visibleChars >= text.length) {
    ctx.drawImage(image, x, y)
    return
  }
  const width = measureLine(text.slice(0, visibleChars))
  ctx.drawImage(image, 0, 0, width, image.height, x, y, width, image.height)
}

function renderLine(text: string, color: string): HTMLCanvasElement {
  // +1: X_OFFSET만큼 오른쪽으로 밀려 그려지는 마지막 반 픽셀이 잘리지 않게
  const ctx = createContext(measureLine(text) + 1, LINE_HEIGHT)
  ctx.font = FONT
  ctx.textBaseline = 'top'
  ctx.fillStyle = color
  ctx.fillText(text, X_OFFSET, TEXT_TOP)

  // 픽셀 하나 = RGBA 4바이트. 색은 모두 글자색으로, 알파만 0 또는 255로 나눈다.
  // (가장자리 픽셀의 RGB도 안티앨리어싱 때문에 섞여 있을 수 있어서 글자색으로 다시 칠한다)
  const image = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
  const [r, g, b] = hexToRgb(color)
  const data = image.data
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r
    data[i + 1] = g
    data[i + 2] = b
    data[i + 3] = data[i + 3] >= ALPHA_THRESHOLD ? 255 : 0
  }
  ctx.putImageData(image, 0, 0)
  return ctx.canvas
}

/** '#rrggbb' → [r, g, b]. 글자색은 이 형식으로만 받는다. */
function hexToRgb(hex: string): [number, number, number] {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
    throw new Error(`글자색은 #rrggbb 형식이어야 합니다: ${hex}`)
  }
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ]
}
