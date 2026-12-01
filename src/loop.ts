/**
 * 게임 루프.
 *
 * 이 모듈은 "update(dt)와 render()를 매 프레임 반복 호출한다"는 일만 한다.
 * 무엇을 업데이트하고 무엇을 그리는지는 모른다.
 */

/**
 * dt 상한(초).
 * 탭을 다른 곳으로 옮겼다가 돌아오거나 디버거로 멈췄다 재개하면 rAF 사이 간격이 수 초가 될 수 있다.
 * 그 값을 그대로 쓰면 물체가 한 번에 순간이동한다. 그래서 한 프레임에 흐를 수 있는 시간을 제한한다.
 * (대가: 프레임이 10fps 아래로 떨어지면 게임 전체가 느려진다. 이 프로젝트에서는 허용 가능한 동작이다.)
 */
const MAX_DELTA_SECONDS = 0.1

/** dt: 직전 프레임 이후 흐른 시간 (초 단위) */
export type UpdateFn = (dt: number) => void
export type RenderFn = () => void

export function startLoop(update: UpdateFn, render: RenderFn): void {
  // 직전 프레임의 타임스탬프. 첫 프레임에는 비교할 값이 없으므로 null.
  let lastTime: number | null = null

  // rAF는 다음 화면 갱신 직전에 이 함수를 호출하며, 고정밀 타임스탬프(ms)를 넘겨준다.
  // 호출 주기는 모니터 주사율을 따른다 (60Hz면 약 16.7ms, 144Hz면 약 6.9ms).
  function frame(now: number): void {
    const dt = lastTime === null ? 0 : Math.min((now - lastTime) / 1000, MAX_DELTA_SECONDS)
    lastTime = now

    update(dt)
    render()

    // 다음 프레임 예약을 맨 마지막에 둔다.
    // update/render에서 예외가 나면 여기까지 오지 못하고 루프가 멈춘다.
    // 같은 에러가 초당 60번씩 콘솔을 덮는 것보다 디버깅하기 쉽다.
    requestAnimationFrame(frame)
  }

  requestAnimationFrame(frame)
}
