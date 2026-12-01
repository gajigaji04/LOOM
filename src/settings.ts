/**
 * 환경 설정 (8-3): 지금은 소리 켜짐/꺼짐 하나. 브라우저 저장소(localStorage)에 세이브와 따로 둔다.
 *
 * 세이브(saveData.ts)와 나눈 이유: 세이브는 "게임의 진행"이고 설정은 "플레이하는 사람의 환경"이다 (7-3 결정).
 *  - 세이브를 불러와도 소리 설정은 그 시점으로 돌아가지 않는다.
 *  - "새 게임"을 골라도 소리 설정은 그대로다.
 * 그래서 키도, 형식도, 검증 규칙도 따로다.
 *
 * 검증은 세이브와 반대로 "관대하게" 한다 (8-3 결정 4).
 * 설정이 깨졌다고 게임을 막을 이유가 없고, 틀린 값은 메뉴에서 바로 보이고 바로 고칠 수 있다
 * ("화면에서 바로 보이는 것은 기본값 허용" 규칙). 깨졌으면 기본값으로 두고 콘솔에 경고만 남긴다.
 * 저장소를 쓸 수 없어도 예외를 내지 않는다. 설정이 저장되지 않을 뿐 게임은 그대로다.
 *
 * 이 모듈은 audio를 모른다. 읽은 값을 소리에 적용하는 것, 바뀐 값을 저장하라고 부르는 것은 main이 한다
 * (audio.ts를 import 없는 모듈로 두기 위해).
 */

import { isObject } from './validate.ts'

export interface Settings {
  readonly soundEnabled: boolean
}

/** 저장된 설정이 없거나 쓸 수 없을 때의 값 */
export const DEFAULT_SETTINGS: Settings = { soundEnabled: true }

/** 세이브 키(loom.save.1)와 같은 이름공간. 슬롯과 상관없이 하나다. */
const SETTINGS_KEY = 'loom.settings'

/**
 * 저장된 설정을 읽는다. 없으면 기본값. 깨졌거나 모양이 틀린 필드는 기본값으로 두고 경고를 남긴다.
 * 필드 단위로 관대하다: 나중에 설정이 늘어도, 옛 설정 파일에 없는 필드만 기본값이 된다.
 */
export function loadSettings(): Settings {
  let text: string | null
  try {
    text = localStorage.getItem(SETTINGS_KEY)
  } catch {
    // 저장소를 쓸 수 없는 환경 (시크릿 모드 등). 조용히 기본값. 게임 내내 같은 상황이라 매번 경고할 필요가 없다.
    return DEFAULT_SETTINGS
  }
  if (text === null) return DEFAULT_SETTINGS

  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    console.warn(`설정(${SETTINGS_KEY})이 손상되어 기본값을 씁니다`)
    return DEFAULT_SETTINGS
  }
  if (!isObject(raw)) {
    console.warn(`설정(${SETTINGS_KEY})의 모양이 틀려 기본값을 씁니다`)
    return DEFAULT_SETTINGS
  }

  let soundEnabled = DEFAULT_SETTINGS.soundEnabled
  if (typeof raw['soundEnabled'] === 'boolean') {
    soundEnabled = raw['soundEnabled']
  } else if (raw['soundEnabled'] !== undefined) {
    console.warn(`설정(${SETTINGS_KEY}) "soundEnabled"가 true/false가 아니라 기본값을 씁니다`)
  }
  return { soundEnabled }
}

/**
 * 설정을 저장한다. 실패하면 콘솔 경고만 남긴다 (설정은 이번 실행 동안은 그대로 적용되어 있다).
 * 소리를 바꿀 때마다 바로 부른다 (8-3 결정 5). 바꾸고 바로 탭을 닫아도 남는다.
 */
export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch (error) {
    console.warn(`설정을 저장하지 못했습니다: ${error instanceof Error ? error.message : String(error)}`)
  }
}
