/**
 * 디버그 표시.
 *
 * 게임 화면(canvas)이 아니라 HTML 요소에 글자를 쓴다.
 * - 320×240 캔버스에 작은 글씨를 그리면 확대되면서 뭉개진다.
 * - 디버그 정보는 게임의 일부가 아니라 개발 도구다. 게임 렌더링 코드와 섞지 않는다.
 * (Canvas 텍스트 렌더링은 Phase 5 대화창에서 제대로 다룬다)
 */

/** FPS를 다시 계산하는 간격(초). 매 프레임 갱신하면 숫자가 떨려서 읽을 수 없다. */
const FPS_SAMPLE_SECONDS = 0.5

let element: HTMLElement | null = null

let frameCount = 0
let sampleStart = 0
let fps = 0
let averageFrameMs = 0

export function initDebug(): void {
  element = document.querySelector<HTMLElement>('#debug')
  sampleStart = performance.now()
}

/**
 * 매 프레임 한 번 호출해서 프레임 수를 센다.
 *
 * 루프가 넘겨주는 dt가 아니라 performance.now()로 직접 시간을 잰다.
 * dt는 상한(0.1초)이 걸려 있어서, 프레임이 크게 떨어지면 실제보다 좋은 값이 나오기 때문이다.
 */
export function recordFrame(): void {
  frameCount++

  const now = performance.now()
  const elapsedMs = now - sampleStart
  if (elapsedMs >= FPS_SAMPLE_SECONDS * 1000) {
    fps = (frameCount * 1000) / elapsedMs
    averageFrameMs = elapsedMs / frameCount
    frameCount = 0
    sampleStart = now
  }
}

/** 화면에 보여줄 줄 목록을 받아 표시한다. FPS 줄은 자동으로 맨 위에 붙는다. */
export function showDebug(lines: string[]): void {
  if (!element) return

  const text = [`FPS ${fps.toFixed(1)} (${averageFrameMs.toFixed(2)} ms)`, ...lines].join('\n')

  // 내용이 같으면 DOM을 건드리지 않는다. DOM 갱신은 canvas 그리기보다 비싸다.
  if (element.textContent !== text) {
    element.textContent = text
  }
}
