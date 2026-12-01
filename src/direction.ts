/**
 * 방향: 칸 단위 세계의 네 방향.
 *
 * 플레이어, NPC, 스프라이트 그리기, (4-3의) 조사가 모두 이 개념을 쓴다.
 * 그래서 특정 모듈(player.ts)에 두지 않고, 아무것도 import하지 않는 독립 모듈로 둔다.
 * 의존 그래프의 맨 아래에 있는 모듈은 다른 모듈을 import하지 않아야 순환이 생길 여지가 없다.
 */

export type Direction = 'up' | 'down' | 'left' | 'right'

/** 방향 → 한 칸 이동량 (타일 좌표 기준). 픽셀이 아니라 칸이므로 TILE_SIZE가 필요 없다. */
export const DIRECTION_VECTORS: Record<Direction, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
}

const OPPOSITE: Record<Direction, Direction> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
}

/** 반대 방향. 4-3에서 "말을 건 플레이어 쪽으로 돌아보기"에 쓴다 (NPC 방향 = 플레이어 방향의 반대) */
export function oppositeDirection(direction: Direction): Direction {
  return OPPOSITE[direction]
}

/** JSON 검증용: 문자열이 네 방향 중 하나인가 */
export function isDirection(value: unknown): value is Direction {
  return value === 'up' || value === 'down' || value === 'left' || value === 'right'
}
