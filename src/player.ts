/**
 * 플레이어: 칸 단위 이동.
 *
 * 핵심 개념: "논리 위치"와 "표시 위치"는 다르다.
 *  - 논리 위치 (tileX, tileY): 플레이어가 "차지하고 있는" 칸. 게임 규칙(충돌, 조사, 이벤트)은 이것만 본다.
 *  - 표시 위치 (getPixelPosition): 화면에 그려지는 픽셀 위치. 이동 중에는 출발 칸과 도착 칸 사이 어딘가다.
 *
 * 이동을 "시작하는 순간" 논리 위치를 도착 칸으로 바꾼다 (칸 예약).
 * 이동이 "끝날 때" 바꾸면, 이동하는 0.25초 동안 그 칸이 비어 있는 것으로 보여서
 * 나중에 NPC가 같은 칸으로 동시에 들어오는 버그가 생긴다.
 *
 * 이 모듈은 맵을 모른다. "그 칸에 들어갈 수 있는가"는 밖에서 함수(canEnter)로 받는다.
 */

import { TILE_SIZE } from './constants.ts'

export type Direction = 'up' | 'down' | 'left' | 'right'

export const DIRECTION_VECTORS: Record<Direction, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
}

/** 한 칸 이동에 걸리는 시간(초). 0.25초 = 초당 4칸 = 64px/s */
export const MOVE_SECONDS_PER_TILE = 0.25

export interface Player {
  /** 논리 위치. 이동 중에는 이미 "도착할 칸"을 가리킨다. */
  tileX: number
  tileY: number
  /** 이동을 시작한 칸. 표시 위치 보간에만 쓴다. */
  fromTileX: number
  fromTileY: number
  /** 이동 진행도 0 ~ 1. 멈춰 있으면 0. */
  progress: number
  moving: boolean
  /** 바라보는 방향. 나중에 "앞 칸 조사"(Phase 4)에 쓴다. */
  facing: Direction
  /** 지금까지 시작한 이동 횟수. 걷기 애니메이션에서 왼발/오른발을 번갈아 고르는 데 쓴다. */
  stepCount: number
}

export function createPlayer(tileX: number, tileY: number): Player {
  return {
    tileX,
    tileY,
    fromTileX: tileX,
    fromTileY: tileY,
    progress: 0,
    moving: false,
    facing: 'down',
    stepCount: 0,
  }
}

/** 표시 위치(월드 픽셀). 출발 칸과 도착 칸 사이를 progress만큼 선형 보간한다. */
export function getPixelPosition(player: Player): { x: number; y: number } {
  const t = player.progress
  return {
    x: (player.fromTileX + (player.tileX - player.fromTileX) * t) * TILE_SIZE,
    y: (player.fromTileY + (player.tileY - player.fromTileY) * t) * TILE_SIZE,
  }
}

/**
 * 플레이어 상태를 dt만큼 진행한다.
 *
 * @param wanted  이번 프레임에 입력된 방향 (없으면 null)
 * @param canEnter 그 칸에 들어갈 수 있는지 알려주는 함수
 *
 * 상태는 두 가지뿐이다: 멈춤(idle) / 이동 중(moving).
 *  - 이동 중에는 입력을 받지 않는다. 칸 중간에서 방향을 바꿀 수 없다.
 *  - 이동이 끝나는 프레임에 방향키가 눌려 있으면 "남은 시간"을 이어서 다음 칸 이동을 시작한다.
 */
export function updatePlayer(
  player: Player,
  dt: number,
  wanted: Direction | null,
  canEnter: (tileX: number, tileY: number) => boolean,
): void {
  // 이번 프레임에 쓸 수 있는 시간. 이동을 마치고 남은 시간은 다음 이동에 넘긴다.
  let remaining = dt

  if (player.moving) {
    player.progress += remaining / MOVE_SECONDS_PER_TILE
    if (player.progress < 1) {
      return
    }

    // 도착. 1을 넘긴 만큼은 "이미 흘렀지만 아직 쓰지 않은 시간"이다.
    // 이걸 버리면 칸마다 아주 짧게 멈췄다 가는 끊김(stutter)이 생긴다.
    remaining = (player.progress - 1) * MOVE_SECONDS_PER_TILE
    player.moving = false
    player.progress = 0
    player.fromTileX = player.tileX
    player.fromTileY = player.tileY
  }

  if (wanted === null) {
    return
  }

  // 막혀 있어도 방향은 바꾼다. (벽을 향해 키를 누르면 벽 쪽을 바라본다)
  player.facing = wanted

  const { dx, dy } = DIRECTION_VECTORS[wanted]
  const targetX = player.tileX + dx
  const targetY = player.tileY + dy
  if (!canEnter(targetX, targetY)) {
    return
  }

  // 이동 시작: 논리 위치를 즉시 도착 칸으로 (칸 예약)
  player.fromTileX = player.tileX
  player.fromTileY = player.tileY
  player.tileX = targetX
  player.tileY = targetY
  player.moving = true
  player.progress = remaining / MOVE_SECONDS_PER_TILE
  player.stepCount++
}

// ---------------------------------------------------------------------------
// 그리기: 스프라이트 시트와 걷기 애니메이션
// ---------------------------------------------------------------------------

/**
 * 스프라이트 시트(public/assets/player.png, 48×64)의 배치.
 *
 *   열(column) 0: 서 있기   1: 왼발   2: 오른발
 *   행(row)    0: 아래     1: 왼쪽   2: 오른쪽   3: 위
 *
 * 프레임마다 파일을 따로 두지 않고 한 장에 모아두는 이유:
 * 요청 한 번으로 모든 프레임을 받고, 그릴 때는 "어느 부분을 잘라서 그릴지"만 바꾸면 된다.
 */
const SPRITE_ROW: Record<Direction, number> = { down: 0, left: 1, right: 2, up: 3 }
const FRAME_STAND = 0
const FRAME_STEP_LEFT = 1
const FRAME_STEP_RIGHT = 2

/**
 * 지금 보여줄 프레임(열)을 고른다.
 *
 * 애니메이션을 별도의 타이머로 돌리지 않고 "이동 상태"에서 바로 계산한다.
 *  - 멈춤: 서 있기
 *  - 한 칸 이동의 앞쪽 절반: 발을 내딛은 프레임 (칸마다 왼발/오른발 번갈아)
 *  - 뒤쪽 절반: 서 있기
 * 그래서 계속 걸으면 왼발 → 서기 → 오른발 → 서기 순서가 되고,
 * 걸음과 애니메이션이 절대 어긋나지 않으며, 멈추면 항상 서 있는 자세로 끝난다.
 */
function getFrameColumn(player: Player): number {
  if (!player.moving || player.progress >= 0.5) {
    return FRAME_STAND
  }
  return player.stepCount % 2 === 1 ? FRAME_STEP_LEFT : FRAME_STEP_RIGHT
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  player: Player,
  spriteSheet: HTMLImageElement,
): void {
  const pos = getPixelPosition(player)

  const sourceX = getFrameColumn(player) * TILE_SIZE
  const sourceY = SPRITE_ROW[player.facing] * TILE_SIZE

  // drawImage의 9개 인자 형태: (이미지, 잘라낼 x, y, 너비, 높이, 그릴 x, y, 너비, 높이)
  // 시트에서 16×16 한 칸을 잘라서 플레이어 위치에 그린다.
  ctx.drawImage(
    spriteSheet,
    sourceX,
    sourceY,
    TILE_SIZE,
    TILE_SIZE,
    Math.round(pos.x),
    Math.round(pos.y),
    TILE_SIZE,
    TILE_SIZE,
  )
}
