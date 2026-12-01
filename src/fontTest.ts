/**
 * [임시 — 5-1 폰트 시험] 결정이 끝나면 이 파일과 main.ts의 호출(initFontTest, F3, drawFontTest, describeFontTest)을 지운다.
 *
 * 무엇을 보는가:
 *   canvas의 fillText는 글자 가장자리를 부드럽게(안티앨리어싱) 칠한다. 끌 수 있는 표준 옵션은 없다.
 *   그 결과 배경색도 글자색도 아닌 "중간색" 픽셀이 생기면, 확대했을 때 회색 테두리로 보인다.
 *
 * 왜 배율과 상관없는가:
 *   canvas의 실제 픽셀은 화면 배율과 무관하게 320×240이다. 글자는 이 비트맵에 한 번만 그려지고,
 *   확대는 CSS(image-rendering: pixelated)가 비트맵을 정수배로 키우는 것뿐이다.
 *   그래서 1배율에서 중간색 픽셀이 0개면 몇 배로 확대해도 0개이고, 있으면 같은 자리에 커져서 보인다.
 *
 * 측정 방법:
 *   샘플 한 줄마다 화면 밖 canvas(offscreen)에 미리 그려두고, getImageData로 중간색 픽셀 수를 센다.
 *   화면에는 그 canvas를 drawImage로 정수 좌표에 그대로 복사한다 (복사는 픽셀을 바꾸지 않는다).
 *   측정을 render 안에서 하지 않는 이유: render는 그리기만 하고 상태를 바꾸지 않는다는 규칙 때문이다.
 */

import { SCREEN_WIDTH } from './constants.ts'

/** 대화창에 쓸 예정인 색 (배경 남색, 글자 흰색) */
const BG = '#1a1c2c'
const FG = '#f4f4f4'

const PANEL_X = 8
const PANEL_Y = 8
const ROW_WIDTH = SCREEN_WIDTH - 16 // 304 = 대화창 폭
const ROW_HEIGHT = 18
const TEXT_PADDING = 8 // 대화창 안쪽 여백 예정값

const TEXT_KO = '안녕하세요. 북쪽 다리는 고치는 중!'
const TEXT_MIX = '닭볶음탕 읽었겠죠? 뷁 Abc 0123 …「」'

interface Sample {
  label: string
  font: string
  /** 그릴 x 좌표에 더할 값. 0.5면 소수 좌표 시험 (y는 Chrome이 정수로 맞추므로 x만 본다) */
  offset: number
  text: string
  /**
   * A'안: 알파 임계값. 지정하면 글자를 투명 canvas에 따로 그린 뒤,
   * 알파가 이 값 이상이면 "완전히 칠함", 미만이면 "완전히 투명"으로 바꿔서 붙인다.
   */
  threshold?: number
}

const SAMPLES: Sample[] = [
  { label: 'Galmuri11 12px 정수 좌표', font: '12px Galmuri11', offset: 0, text: TEXT_KO },
  { label: 'Galmuri11 12px 받침/영문/기호', font: '12px Galmuri11', offset: 0, text: TEXT_MIX },
  { label: 'Galmuri11 13px (권장 크기 아님)', font: '13px Galmuri11', offset: 0, text: TEXT_KO },
  { label: 'Galmuri11 11px (권장 크기 아님)', font: '11px Galmuri11', offset: 0, text: TEXT_KO },
  { label: 'Galmuri11 12px 소수 좌표 +0.5', font: '12px Galmuri11', offset: 0.5, text: TEXT_KO },
  { label: '시스템 sans-serif 12px (대조군)', font: '12px sans-serif', offset: 0, text: TEXT_KO },
  { label: "A' 12px +0.5 임계 128", font: '12px Galmuri11', offset: 0.5, text: TEXT_MIX, threshold: 128 },
  { label: "A' 12px +0.5 임계 64", font: '12px Galmuri11', offset: 0.5, text: TEXT_MIX, threshold: 64 },
  { label: "A' 12px 정수 임계 128", font: '12px Galmuri11', offset: 0, text: TEXT_MIX, threshold: 128 },
]

interface RenderedSample {
  label: string
  canvas: HTMLCanvasElement
  /** 배경색도 글자색도 아닌 픽셀 수. 0이면 완전히 선명 */
  midtone: number
  /** 글자가 칠해진 픽셀 수 (중간색 비율을 보기 위한 기준) */
  inked: number
}

let rendered: RenderedSample[] = []
let visible = false
let charInfo = ''

/** 폰트 로드가 끝난 뒤 한 번 호출한다 */
export function initFontTest(): void {
  rendered = SAMPLES.map(renderSample)

  // 한 줄에 한글이 몇 자 들어가는가 (5-2 창 크기 결정용)
  const ctx = createContext(1, 1)
  ctx.font = '12px Galmuri11'
  const charWidth = ctx.measureText('가'.repeat(10)).width / 10
  const usable = ROW_WIDTH - TEXT_PADDING * 2
  charInfo = `한글 1자 ${charWidth}px → ${usable}px에 ${Math.floor(usable / charWidth)}자`
}

function createContext(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('시험용 2D 컨텍스트를 만들 수 없습니다')
  return ctx
}

function renderSample(sample: Sample): RenderedSample {
  const ctx = createContext(ROW_WIDTH, ROW_HEIGHT)

  ctx.fillStyle = BG
  ctx.fillRect(0, 0, ROW_WIDTH, ROW_HEIGHT)

  if (sample.threshold === undefined) {
    drawText(ctx, sample)
  } else {
    // 배경 위에 바로 그리면 글자색과 배경색이 섞인 픽셀이 생겨 알파로 구분할 수 없다.
    // 그래서 투명한 canvas에 글자만 그리고, 알파를 0/255로 나눈 뒤 배경 위에 붙인다.
    const layer = createContext(ROW_WIDTH, ROW_HEIGHT)
    drawText(layer, sample)
    const image = layer.getImageData(0, 0, ROW_WIDTH, ROW_HEIGHT)
    const fg = hexToRgb(FG)
    for (let i = 0; i < image.data.length; i += 4) {
      const on = image.data[i + 3] >= sample.threshold
      image.data[i] = fg[0]
      image.data[i + 1] = fg[1]
      image.data[i + 2] = fg[2]
      image.data[i + 3] = on ? 255 : 0
    }
    layer.putImageData(image, 0, 0)
    ctx.drawImage(layer.canvas, 0, 0)
  }

  // 픽셀 하나 = RGBA 4바이트
  const data = ctx.getImageData(0, 0, ROW_WIDTH, ROW_HEIGHT).data
  const bg = hexToRgb(BG)
  const fg = hexToRgb(FG)
  let midtone = 0
  let inked = 0
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const isBg = r === bg[0] && g === bg[1] && b === bg[2]
    const isFg = r === fg[0] && g === fg[1] && b === fg[2]
    if (!isBg) inked++
    if (!isBg && !isFg) midtone++
  }

  return { label: sample.label, canvas: ctx.canvas, midtone, inked }
}

function drawText(ctx: CanvasRenderingContext2D, sample: Sample): void {
  ctx.font = sample.font
  // 'top': y가 글자 상자의 위쪽 경계가 된다. 줄 배치를 계산하기 쉽다.
  ctx.textBaseline = 'top'
  ctx.fillStyle = FG
  ctx.fillText(sample.text, TEXT_PADDING + sample.offset, 4)
}

function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ]
}

export function toggleFontTest(): void {
  visible = !visible
}

/** 화면 좌표에서 호출한다 (ctx.restore() 다음) */
export function drawFontTest(ctx: CanvasRenderingContext2D): void {
  if (!visible) return
  rendered.forEach((sample, index) => {
    ctx.drawImage(sample.canvas, PANEL_X, PANEL_Y + index * (ROW_HEIGHT + 2))
  })
}

/** 디버그 오버레이에 붙일 줄 */
export function describeFontTest(): string[] {
  if (!visible) return ['[F3] 폰트 시험 OFF']
  return [
    `[F3] 폰트 시험 ON — Galmuri11 로드됨: ${document.fonts.check('12px Galmuri11')}`,
    ...rendered.map(
      (s, i) => `  ${i + 1}. ${s.label}: 중간색 ${s.midtone} / 칠한 ${s.inked}px`,
    ),
    `  ${charInfo}`,
  ]
}
