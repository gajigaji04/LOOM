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

import {
  drawCharacterFrame,
  FRAME_STAND,
  FRAME_STEP_LEFT,
  FRAME_STEP_RIGHT,
} from './characterSprite.ts'
import { TILE_SIZE } from './constants.ts'
import { DIRECTION_VECTORS, type Direction } from './direction.ts'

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

/**
 * 플레이어를 (x, y) 칸에 멈춘 상태로 놓는다. 시작할 때와 맵에 들어갈 때(7-2 맵 이동) 쓴다.
 *
 * 새 Player를 만들지 않고 값을 바꾸는 이유: 플레이어는 GameState에 들어 있는 "게임 내내 사는" 상태다.
 * 맵이 바뀌어도 같은 플레이어이고, stepCount(걷기 발 순서)처럼 이어져야 하는 값도 있다.
 * 이동 중이던 값(progress, from)은 지운다. 새 맵에서 이전 맵 좌표로 보간하면 엉뚱한 곳에서 미끄러져 온다.
 */
export function placePlayer(player: Player, tileX: number, tileY: number, facing: Direction): void {
  player.tileX = tileX
  player.tileY = tileY
  player.fromTileX = tileX
  player.fromTileY = tileY
  player.progress = 0
  player.moving = false
  player.facing = facing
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
 * @param wanted   이번 프레임에 입력된 방향 (없으면 null)
 * @param canEnter 그 칸에 들어갈 수 있는지 알려주는 함수
 * @param stopsAt  도착한 칸에서 멈춰야 하는지 알려주는 함수 (밟기 이벤트가 있는 칸)
 * @returns 이번 프레임에 "stopsAt이 참인 칸에 도착해서 멈췄다"면 true. 부르는 쪽이 그 칸의 이벤트를 실행한다.
 *
 * 상태는 두 가지뿐이다: 멈춤(idle) / 이동 중(moving).
 *  - 이동 중에는 입력을 받지 않는다. 칸 중간에서 방향을 바꿀 수 없다.
 *  - 이동이 끝나는 프레임에 방향키가 눌려 있으면 "남은 시간"을 이어서 다음 칸 이동을 시작한다.
 *  - 단, 도착한 칸에서 멈춰야 하면(stopsAt) 이어 걷지 않는다 (7-2).
 *
 * 왜 멈춰야 하는가: 이어 걸으면 같은 프레임에 논리 위치가 이미 "다음 칸"으로 바뀐다.
 * 그러면 출구 칸에 도착했다는 사실을 부르는 쪽이 알아챘을 때 플레이어는 출구를 지나쳐 있다.
 * player는 그 칸에 무엇이 있는지 모른다. canEnter처럼 판정 함수만 받는다.
 */
export function updatePlayer(
  player: Player,
  dt: number,
  wanted: Direction | null,
  canEnter: (tileX: number, tileY: number) => boolean,
  stopsAt: (tileX: number, tileY: number) => boolean,
): boolean {
  // 이번 프레임에 쓸 수 있는 시간. 이동을 마치고 남은 시간은 다음 이동에 넘긴다.
  let remaining = dt

  if (player.moving) {
    player.progress += remaining / MOVE_SECONDS_PER_TILE
    if (player.progress < 1) {
      return false
    }

    // 도착. 1을 넘긴 만큼은 "이미 흘렀지만 아직 쓰지 않은 시간"이다.
    // 이걸 버리면 칸마다 아주 짧게 멈췄다 가는 끊김(stutter)이 생긴다.
    remaining = (player.progress - 1) * MOVE_SECONDS_PER_TILE
    player.moving = false
    player.progress = 0
    player.fromTileX = player.tileX
    player.fromTileY = player.tileY

    // 밟기 이벤트 칸이면 여기서 멈춘다. 남은 시간은 버린다 (곧 이벤트나 맵 이동이 시작되므로 이어 쓸 이동이 없다).
    if (stopsAt(player.tileX, player.tileY)) {
      return true
    }
  }

  if (wanted === null) {
    return false
  }

  // 막혀 있어도 방향은 바꾼다. (벽을 향해 키를 누르면 벽 쪽을 바라본다)
  player.facing = wanted

  const { dx, dy } = DIRECTION_VECTORS[wanted]
  const targetX = player.tileX + dx
  const targetY = player.tileY + dy
  if (!canEnter(targetX, targetY)) {
    return false
  }

  // 이동 시작: 논리 위치를 즉시 도착 칸으로 (칸 예약)
  player.fromTileX = player.tileX
  player.fromTileY = player.tileY
  player.tileX = targetX
  player.tileY = targetY
  player.moving = true
  player.progress = remaining / MOVE_SECONDS_PER_TILE
  player.stepCount++
  return false
}

// ---------------------------------------------------------------------------
// 그리기: 걷기 애니메이션
// (시트 규격과 잘라 그리는 방법은 characterSprite.ts. 여기서는 "어느 프레임인가"만 정한다)
// ---------------------------------------------------------------------------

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
  drawCharacterFrame(ctx, spriteSheet, pos.x, pos.y, player.facing, getFrameColumn(player))
}
