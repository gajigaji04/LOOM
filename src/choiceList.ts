/**
 * 커서로 고르는 세로 목록 (8-2): 커서 이동과 그리기. 메뉴와 타이틀이 같이 쓴다.
 *
 * 7-3에서는 메뉴 안에 있었다. 타이틀이 같은 동작(위아래로 커서, 끝에서 넘어가기, ▶ 표시)을 필요로 해서 뺐다.
 * 쓰는 곳이 하나일 때 미리 나누지 않은 것은 "필요해질 때 추상화" 원칙 때문이다 (uiWindow와 같은 경위).
 *
 * 상태 객체를 따로 두지 않는다. 커서는 숫자 하나라 각 화면(Menu, Title)의 상태에 그대로 두고,
 * 이 모듈은 "다음 커서는 몇인가"를 계산하는 함수와 그리는 함수만 준다.
 * 항목이 무엇인지, 골랐을 때 무엇을 할지도 모른다 (그건 menu, title이 정한다).
 */

import { drawLine, LINE_HEIGHT } from './pixelText.ts'
import { COLOR_TEXT, COLOR_TEXT_DISABLED } from './uiWindow.ts'

/** 목록의 한 줄 */
export interface Choice {
  readonly label: string
  /**
   * 고를 수 있는가. false면 흐리게 그린다. 확인 키를 무시하는 것은 쓰는 쪽(title)의 일이다.
   * 커서는 비활성 항목에도 올라간다 (8-2 결정 3: 건너뛰면 "왜 못 고르는지" 볼 기회가 없다).
   */
  readonly enabled: boolean
}

/** 커서(▶)가 차지하는 폭. 글자는 이만큼 오른쪽에서 시작한다. */
export const CURSOR_SPACE = 10

/**
 * 위아래 입력으로 다음 커서 위치를 계산한다. 끝에서 반대쪽 끝으로 넘어간다 (항목이 적어서 한 번에 닿는 편이 빠르다).
 * 위·아래가 같은 프레임에 눌리면 둘 다 적용되어 제자리다.
 */
export function moveCursor(cursor: number, count: number, up: boolean, down: boolean): number {
  let next = cursor
  // + count: 음수의 % 결과가 음수가 되지 않게
  if (up) next = (next - 1 + count) % count
  if (down) next = (next + 1) % count
  return next
}

/** 목록 높이(px). 창 크기를 정할 때 쓴다. */
export function choicesHeight(count: number): number {
  return LINE_HEIGHT * count
}

/**
 * (x, y)부터 한 줄씩 항목을 그리고, 커서 줄 왼쪽에 ▶를 찍는다. 화면 좌표, 정수만.
 * 창(테두리)은 그리지 않는다. 창 크기와 위치는 쓰는 쪽마다 다르다.
 */
export function drawChoices(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  choices: readonly Choice[],
  cursor: number,
): void {
  choices.forEach((choice, i) => {
    const color = choice.enabled ? COLOR_TEXT : COLOR_TEXT_DISABLED
    drawLine(ctx, choice.label, x + CURSOR_SPACE, y + i * LINE_HEIGHT, color)
  })
  // 글자 줄(16px) 안에서 5px 높이 화살표를 가운데쯤(위에서 5px)에 둔다.
  drawCursor(ctx, x, y + cursor * LINE_HEIGHT + 5)
}

/** 3×5 픽셀 오른쪽 화살표(▶). 대화창의 ▼처럼 글자 대신 fillRect로 찍는다. */
function drawCursor(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = COLOR_TEXT
  ctx.fillRect(x, y, 1, 5)
  ctx.fillRect(x + 1, y + 1, 1, 3)
  ctx.fillRect(x + 2, y + 2, 1, 1)
}
