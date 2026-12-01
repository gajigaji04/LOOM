/**
 * 맵 전환 연출: 검은 화면 페이드.
 *
 *   0.0s ──── 나가기(점점 어두워짐) ──── 0.2s ──── 들어오기(점점 밝아짐) ──── 0.4s
 *                                         ↑ 화면이 완전히 검을 때 맵을 바꾼다 ('swap')
 *
 * 맵을 미리 다 로드해 두었으므로(world.ts) 페이드는 로딩을 숨기는 용도가 아니라 순수한 연출이다.
 * 대신 "맵이 바뀌었다"는 것을 플레이어가 알아챌 수 있게 하고, 교체 순간의 화면 튐을 가린다.
 *
 * 진행은 별도 타이머 없이 elapsed 하나에서 계산한다 (타자기, 깜빡임과 같은 방식).
 * 이 모듈은 아무것도 import하지 않는다. 무엇을 바꾸는지(맵, 플레이어)는 모르고, "지금 바꿀 때"만 알려준다.
 * 실제 교체는 결과('swap')를 받은 main이 한다 (대화의 'closed'와 같은 패턴).
 */

/** 나가기·들어오기 각각의 길이(초) */
const FADE_SECONDS = 0.2

export interface Transition<T> {
  /** 전환이 끝나면(정확히는 화면이 검을 때) 적용할 목적지. 무엇인지는 이 모듈이 모른다. */
  readonly target: T
  /** 전환을 시작한 뒤 흐른 시간(초) */
  elapsed: number
  /** 이미 교체했는가. 'swap'을 한 번만 돌려주기 위한 값이다. */
  swapped: boolean
}

export function startTransition<T>(target: T): Transition<T> {
  return { target, elapsed: 0, swapped: false }
}

/**
 * dt만큼 진행한다.
 *  - 'swap':  화면이 완전히 검다. 지금 맵을 바꿔라 (전환마다 정확히 한 번)
 *  - 'done':  들어오기까지 끝났다. 부르는 쪽이 전환을 치운다
 *  - 'running': 진행 중
 *
 * 프레임이 느려 한 번에 0.2초를 넘어가도 'swap'을 건너뛰지 않는다. swapped 값으로 "아직 안 바꿨으면 지금"을 판단한다.
 * 같은 프레임에 끝까지(0.4초) 가더라도 swap을 먼저 돌려주고, done은 다음 프레임에 돌려준다.
 */
export function updateTransition<T>(
  transition: Transition<T>,
  dt: number,
): 'swap' | 'done' | 'running' {
  transition.elapsed += dt
  if (!transition.swapped && transition.elapsed >= FADE_SECONDS) {
    transition.swapped = true
    // 시간을 정확히 "가장 어두운 순간"으로 맞춘다. 0.2초를 조금 넘긴 값 그대로 두면 이 프레임이 이미
    // 밝아지기 시작해서(예: 불투명도 0.92) 바뀐 맵이 살짝 비친다. 교체하는 프레임은 완전히 검게 그린다.
    transition.elapsed = FADE_SECONDS
    return 'swap'
  }
  if (transition.swapped && transition.elapsed >= FADE_SECONDS * 2) {
    return 'done'
  }
  return 'running'
}

/** 화면을 덮는 검은색의 불투명도 0 ~ 1. 0.2초에서 1(완전히 검음), 양 끝에서 0. */
export function transitionAlpha(transition: Transition<unknown>): number {
  const t = transition.elapsed / FADE_SECONDS
  const alpha = t <= 1 ? t : 2 - t
  return Math.min(1, Math.max(0, alpha))
}

/** 화면 좌표에서 맨 마지막(대화창보다도 위)에 그린다. 그리기만 하고 상태는 바꾸지 않는다. */
export function drawTransition(
  ctx: CanvasRenderingContext2D,
  transition: Transition<unknown>,
  width: number,
  height: number,
): void {
  ctx.fillStyle = `rgba(0, 0, 0, ${transitionAlpha(transition)})`
  ctx.fillRect(0, 0, width, height)
}
