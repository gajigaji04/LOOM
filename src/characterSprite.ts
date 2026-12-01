/**
 * 캐릭터 스프라이트 시트: 배치 규격과 한 프레임 그리기.
 *
 * 플레이어와 NPC가 같은 규격의 시트를 쓴다. "어느 프레임을 고를지"는 각자 정하고
 * (플레이어는 이동 상태로, NPC는 지금은 항상 서 있기), "시트에서 잘라 그리는 방법"만 여기서 공유한다.
 *
 * 시트 규격 (48×64, 한 칸 16×16):
 *   열(column) 0: 서 있기   1: 왼발   2: 오른발
 *   행(row)    0: 아래     1: 왼쪽   2: 오른쪽   3: 위
 *
 * 프레임마다 파일을 따로 두지 않고 한 장에 모아두는 이유:
 * 요청 한 번으로 모든 프레임을 받고, 그릴 때는 "어느 부분을 잘라서 그릴지"만 바꾸면 된다.
 */

import { TILE_SIZE } from './constants.ts'
import type { Direction } from './direction.ts'

const SPRITE_ROW: Record<Direction, number> = { down: 0, left: 1, right: 2, up: 3 }

export const FRAME_STAND = 0
export const FRAME_STEP_LEFT = 1
export const FRAME_STEP_RIGHT = 2

/**
 * 시트에서 (방향, 프레임) 한 칸을 잘라 월드 좌표 (x, y)에 그린다.
 * x, y는 소수일 수 있다. 그릴 때만 반올림한다 (위치는 소수로 저장, 그릴 때만 Math.round).
 */
export function drawCharacterFrame(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  x: number,
  y: number,
  facing: Direction,
  column: number,
): void {
  // drawImage의 9개 인자 형태: (이미지, 잘라낼 x, y, 너비, 높이, 그릴 x, y, 너비, 높이)
  ctx.drawImage(
    sheet,
    column * TILE_SIZE,
    SPRITE_ROW[facing] * TILE_SIZE,
    TILE_SIZE,
    TILE_SIZE,
    Math.round(x),
    Math.round(y),
    TILE_SIZE,
    TILE_SIZE,
  )
}
