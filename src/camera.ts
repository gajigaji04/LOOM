/**
 * 카메라.
 *
 * 카메라는 "월드(맵)의 어느 부분을 화면에 보여줄지"를 정하는 값이다.
 * camera.x, camera.y = 화면 왼쪽 위 모서리가 가리키는 월드 픽셀 좌표.
 *
 *   화면 좌표 = 월드 좌표 - 카메라 좌표
 *
 * 카메라가 물체를 "움직이는" 것이 아니다. 물체는 월드 좌표 그대로 있고, 그릴 때만 카메라만큼 빼서 그린다.
 */

import { SCREEN_HEIGHT, SCREEN_WIDTH } from './constants.ts'

export interface Camera {
  x: number
  y: number
}

export function createCamera(): Camera {
  return { x: 0, y: 0 }
}

/**
 * 한 축(가로 또는 세로)에서 카메라 위치를 정한다.
 * - 대상이 화면 가운데 오도록 하되
 * - 맵 바깥(검은 영역)이 보이지 않도록 맵 경계에서 멈춘다.
 * - 맵이 화면보다 작으면 따라갈 필요가 없으므로 맵을 화면 가운데 둔다. (이때 카메라 값은 음수)
 */
function followAxis(targetCenter: number, screenSize: number, worldSize: number): number {
  if (worldSize <= screenSize) {
    return (worldSize - screenSize) / 2
  }
  const wanted = targetCenter - screenSize / 2
  return Math.min(Math.max(wanted, 0), worldSize - screenSize)
}

/**
 * 대상(월드 좌표의 중심점)을 따라가도록 카메라를 옮긴다.
 * 카메라 위치도 "상태"이므로 render가 아니라 update에서, 대상이 움직인 "다음에" 호출한다.
 * (대상보다 먼저 호출하면 카메라가 항상 한 프레임 늦게 따라가서 미세하게 떨려 보인다)
 */
export function followTarget(
  camera: Camera,
  targetCenterX: number,
  targetCenterY: number,
  worldWidth: number,
  worldHeight: number,
): void {
  camera.x = followAxis(targetCenterX, SCREEN_WIDTH, worldWidth)
  camera.y = followAxis(targetCenterY, SCREEN_HEIGHT, worldHeight)
}
