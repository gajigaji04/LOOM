/**
 * 소리. 지금은 대사 비트음 하나와, 켜기/끄기 설정뿐이다.
 *
 * 소리 파일 대신 Web Audio API로 직접 만든다 (합성).
 *   OscillatorNode(사각파) → GainNode(음량 변화) → 스피커(destination)
 * 오실레이터는 정해진 높이의 파형을 계속 만드는 부품이고, 게인은 음량 손잡이다.
 * 사각파는 게임보이·패미컴의 칩튠 소리다. 에셋도 로딩도 필요 없고, 높이와 길이를 숫자로 바로 바꿀 수 있다.
 *
 * <audio> 요소를 쓰지 않는 이유: 같은 소리를 초당 십수 번 빠르게 내야 하는데, <audio>는 재생 시작이 늦고 겹쳐 내기 어렵다.
 * Web Audio는 "정확히 이 시각에 시작해서 이 시각에 끝"을 예약할 수 있다.
 *
 * 이 모듈은 아무것도 import하지 않는다. 대화도 입력도 모른다. "언제 울릴지"는 main.ts가 정한다.
 */

/** 높이(Hz). 높을수록 가볍고 날카롭다. */
const BLIP_FREQUENCY = 880
/** 길이(초) */
const BLIP_DURATION = 0.04
/** 최대 음량 (0~1). 사각파는 같은 음량이라도 크게 들리므로 작게 둔다. */
const BLIP_VOLUME = 0.06
/** 소리가 0에서 최대까지 올라가는 시간(초). 순간적으로 켜면 "틱" 잡음이 난다. */
const ATTACK = 0.003

/**
 * AudioContext는 처음 소리를 낼 때 만든다 (지연 생성).
 *
 * 브라우저의 자동 재생 정책: 사용자가 페이지와 상호작용(클릭, 키 입력)하기 전에는 소리를 막는다.
 * 시작할 때 만들면 "suspended" 상태로 생기고 콘솔에 경고가 찍힌다.
 * 비트음은 항상 Z 키로 조사한 "뒤에" 울리므로, 그때 만들면 이미 상호작용이 있었던 뒤다.
 */
let context: AudioContext | null = null

function getContext(): AudioContext | null {
  if (!context) {
    try {
      context = new AudioContext()
    } catch {
      // 소리를 낼 수 없는 환경이어도 게임은 계속된다. 소리는 없어도 되는 기능이다.
      return null
    }
  }
  // 탭 전환 등으로 멈췄을 수 있다. resume은 Promise지만 기다릴 필요는 없다 (이번 소리가 빠져도 괜찮다).
  if (context.state === 'suspended') void context.resume()
  return context
}

/**
 * 소리를 낼 것인가 (7-3 메뉴의 "소리 켜기/끄기").
 *
 * GameState에 넣지 않는다. 스위치·아이템은 "게임의 진행"이고, 소리는 "플레이하는 사람의 환경 설정"이다.
 * 세이브 파일을 불러올 때 소리 설정까지 그 시점으로 돌아가면 이상하다. (설정을 저장하려면 세이브와 따로)
 *
 * "언제 울릴지"를 정하는 main이 매번 검사하지 않고 여기서 막는다.
 * 소리 내는 곳이 늘어나도 끄기를 빠뜨리는 곳이 생기지 않는다 (입력 잠금을 분기 하나로 모은 것과 같은 이유).
 */
let soundEnabled = true

export function isSoundEnabled(): boolean {
  return soundEnabled
}

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled
}

/** 짧은 "삑" 하나. 부를 때마다 오실레이터를 새로 만든다 (오실레이터는 한 번 stop하면 다시 start할 수 없다). */
export function playBlip(): void {
  if (!soundEnabled) return
  const ctx = getContext()
  if (!ctx) return

  const start = ctx.currentTime
  const end = start + BLIP_DURATION

  const oscillator = ctx.createOscillator()
  oscillator.type = 'square'
  oscillator.frequency.value = BLIP_FREQUENCY

  // 엔벨로프: 0 → (짧게) 최대 → (점점) 거의 0.
  // 음량을 뚝 켜거나 끄면 파형이 중간에 잘려서 "틱" 하는 잡음이 난다. 양 끝을 짧게 기울여서 막는다.
  // exponentialRamp는 0에 도달할 수 없으므로(로그 계산) 들리지 않는 아주 작은 값까지 줄인다.
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(BLIP_VOLUME, start + ATTACK)
  gain.gain.exponentialRampToValueAtTime(0.0001, end)

  oscillator.connect(gain).connect(ctx.destination)
  oscillator.start(start)
  oscillator.stop(end)
  // stop된 노드는 연결을 끊으면 가비지 컬렉션 대상이 된다
  oscillator.onended = () => gain.disconnect()
}
