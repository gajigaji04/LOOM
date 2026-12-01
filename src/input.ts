/**
 * 키보드 입력.
 *
 * 브라우저는 키 입력을 "이벤트"(keydown / keyup)로 알려준다.
 * 게임 루프는 매 프레임 "지금 이 키가 눌려 있나?"를 묻고 싶어한다.
 * 이 모듈은 이벤트를 받아서 상태로 쌓아두고, 루프가 언제든 물어볼 수 있게 한다.
 *
 * 키 이름은 event.key가 아니라 event.code를 쓴다.
 * - event.key  : 입력되는 "글자". 한글 IME가 켜져 있으면 Z키가 'ㅋ'나 'Process'로 들어온다.
 * - event.code : 키보드의 "물리적 위치". 입력 언어와 상관없이 Z키는 항상 'KeyZ'다.
 */

/** 지금 눌려 있는 키 (keydown에서 추가, keyup에서 제거) */
const held = new Set<string>()

/** 이번 프레임에 새로 눌린 키 (프레임이 끝나면 비운다) */
const pressed = new Set<string>()

/**
 * 브라우저 기본 동작을 막을 키.
 * 방향키와 스페이스는 기본적으로 페이지를 스크롤한다.
 * 모든 키를 막으면 F5(새로고침), F12(개발자 도구)까지 막히므로 게임에서 쓰는 키만 지정한다.
 * F3은 브라우저의 "찾기"(다음 찾기) 창을 연다. 디버그 상태 패널 키로 쓰므로 막는다.
 */
const PREVENT_DEFAULT_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'F3',
])

function onKeyDown(event: KeyboardEvent): void {
  if (PREVENT_DEFAULT_CODES.has(event.code)) {
    event.preventDefault()
  }

  // 키를 꾹 누르고 있으면 OS가 keydown을 반복해서 보낸다 (자동 반복).
  // 이걸 무시하지 않으면 "방금 누름"이 계속 발생해서, 결정 키를 누르고 있는 동안 대화가 계속 넘어간다.
  if (event.repeat) {
    return
  }

  held.add(event.code)
  pressed.add(event.code)
}

function onKeyUp(event: KeyboardEvent): void {
  held.delete(event.code)
}

/**
 * 창이 포커스를 잃으면 모든 키를 뗀 것으로 처리한다.
 * 방향키를 누른 채 Alt+Tab 하면 keyup은 다른 창으로 가버려서 여기에는 오지 않는다.
 * 이 처리가 없으면 돌아왔을 때 키가 "계속 눌린 상태"로 남아 캐릭터가 혼자 걸어간다.
 */
function onBlur(): void {
  held.clear()
  pressed.clear()
}

/**
 * 이벤트 리스너를 등록한다. 시작할 때 한 번 호출한다.
 *
 * import만 해도 리스너가 등록되게 만들 수도 있지만,
 * "언제부터 입력을 받기 시작하는가"가 main.ts에 드러나도록 명시적으로 호출하게 했다.
 * 캔버스가 아니라 window에 등록하는 이유: 캔버스는 기본적으로 포커스를 받지 못해 키 이벤트가 오지 않는다.
 */
export function initInput(): void {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
}

/** 키를 누르고 있는가. 이동처럼 "누르는 동안 계속"인 동작에 쓴다. */
export function isHeld(code: string): boolean {
  return held.has(code)
}

/** 이번 프레임에 키를 새로 눌렀는가. 결정, 취소처럼 "한 번만"인 동작에 쓴다. */
export function isPressed(code: string): boolean {
  return pressed.has(code)
}

/**
 * 프레임 종료 처리. 매 프레임 update가 입력을 다 읽은 뒤 한 번 호출한다.
 *
 * pressed는 "직전 프레임 이후 새로 눌린 키"를 뜻해야 한다.
 * update가 읽기 전에 비우면 입력이 사라지고, 비우지 않으면 한 번 누른 키가 매 프레임 "방금 누름"이 된다.
 */
export function endInputFrame(): void {
  pressed.clear()
}
