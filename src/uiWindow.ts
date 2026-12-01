/**
 * 화면 고정 창(대화창, 메뉴)의 공통 겉모습: 배경, 1px 테두리, 글자색, 안쪽 여백.
 *
 * 7-3에서 메뉴가 생기면서 대화창에 있던 그리기 코드를 여기로 옮겼다.
 * 창이 둘이 되었을 때 나눈 이유: 하나만 색을 바꾸면 "같은 게임의 창"처럼 보이지 않는다.
 * 창이 하나뿐일 때 미리 나누지 않은 것은 "필요해질 때 추상화" 원칙 때문이다.
 *
 * 이 모듈은 아무것도 import하지 않는다. 창 안에 무엇이 들어가는지(대사, 메뉴 항목)는 모른다.
 */

/** 창 안쪽 여백(px). 테두리에서 글자까지. */
export const WINDOW_PADDING = 8

/** 창 바깥 여백(px). 화면 가장자리에서 창까지. */
export const WINDOW_MARGIN = 8

/** 창 안의 기본 글자색. pixelText.drawLine은 '#rrggbb' 형식만 받는다. */
export const COLOR_TEXT = '#f4f4f4'

/** 고를 수 없는 항목의 글자색 (8-2, 세이브가 없을 때의 "이어하기"). 배경 위에서 읽히되 흰 글자와 확실히 구별되게. */
export const COLOR_TEXT_DISABLED = '#566c86'

const COLOR_BOX = '#1a1c2c'
const COLOR_BORDER = '#94b0c2'

/**
 * 창 배경과 1px 테두리를 그린다. 화면 좌표, 정수만.
 * 선은 stroke 대신 폭 1의 fillRect로 그린다 (stroke는 픽셀 경계에 걸쳐 반 픽셀씩 번진다).
 */
export function drawWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  ctx.fillStyle = COLOR_BOX
  ctx.fillRect(x, y, width, height)
  ctx.fillStyle = COLOR_BORDER
  ctx.fillRect(x, y, width, 1)
  ctx.fillRect(x, y + height - 1, width, 1)
  ctx.fillRect(x, y, 1, height)
  ctx.fillRect(x + width - 1, y, 1, height)
}
