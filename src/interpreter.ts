/**
 * 이벤트 실행기 (interpreter).
 *
 * 명령 목록을 순서대로 실행한다. 핵심 문제는 "기다리는 명령"이다.
 * text는 플레이어가 대화를 다 읽을 때까지 여러 프레임 동안 기다려야 하는데, update는 한 프레임 안에 끝나야 한다.
 * for문은 프레임을 넘어 멈춰 있을 수 없으므로, "어디까지 실행했는가"를 JS 실행 흐름이 아니라 데이터(index)로 들고 있다가
 * 다음 프레임에 그 자리에서 이어간다. CPU의 프로그램 카운터와 같다.
 * (대화창이 pageIndex와 elapsed를 상태로 들고 있는 것과 같은 원리다)
 *
 * 왜 스택인가:
 * 6-3의 if는 then/else라는 "안쪽 목록"을 가진다. 안으로 들어가면 새 프레임 { commands: then, index: 0 }을 쌓고,
 * 그 목록이 끝나면 꺼내서 바깥 목록의 다음 명령으로 돌아간다. 재귀 함수가 JS 호출 스택에 하던 일을
 * 눈에 보이는 배열로 옮긴 것이다. 그래서 프레임 사이에 멈출 수 있고, 디버그로 들여다볼 수 있다.
 *
 * 이 모듈은 대화창(dialogue)을 모른다. text를 만나면 대화를 직접 열지 않고 "대사를 보여 달라"는 요청을 돌려준다.
 * 대화를 열고 닫는 것은 main.ts가 한다 (updateDialogue가 'closed'를 돌려주고 main이 닫는 것과 같은 패턴).
 * 입력도 읽지 않는다. 확인 키는 대화만 소비한다.
 */

import type { Direction } from './direction.ts'
import type { Command } from './events.ts'
import {
  changeItemCount,
  checkCondition,
  type GameState,
  getVariable,
  setSwitch,
  setVariable,
} from './gameState.ts'

/** 실행 중인 명령 목록 하나와 "다음에 실행할" 위치 */
interface Frame {
  readonly commands: readonly Command[]
  index: number
}

export interface Interpreter {
  /** 맨 뒤가 지금 실행 중인 목록. 비면 실행이 끝난 것이다. */
  readonly stack: Frame[]
}

/** 실행기가 main에 부탁하는 일. 이 요청이 끝날 때까지(대화가 닫힐 때까지) 실행기는 멈춰 있다. */
export type InterpreterRequest =
  | { readonly kind: 'text'; readonly pages: readonly string[] }
  /** 맵 이동. main이 페이드와 맵 교체를 끝낼 때까지 실행기는 멈춰 있다. */
  | {
      readonly kind: 'transfer'
      readonly map: string
      readonly x: number
      readonly y: number
      readonly facing: Direction | null
    }

export function startInterpreter(commands: readonly Command[]): Interpreter {
  return { stack: [{ commands, index: 0 }] }
}

/**
 * 기다려야 하는 명령을 만나거나 끝날 때까지 실행한다.
 *  - 요청을 돌려주면: main이 그 일을 처리하고, 끝나면 다음 프레임에 다시 부른다.
 *  - 'done'이면: 실행이 끝났다. main이 실행기를 치운다 (닫기는 결과를 받은 쪽이 한다).
 *
 * 즉시 끝나는 명령(setSwitch, setVariable, giveItem, takeItem, if)은 한 프레임 안에 연달아 실행한다. 명령마다 한 프레임씩 쓰면
 * 스위치 하나 켜는 데도 프레임이 지나가서, 명령 수에 따라 반응이 늦어진다.
 * (명령에 반복문이 없으므로 이 while은 반드시 끝난다)
 *
 * 상태(state)는 모듈 전역이 아니라 인자로 받는다. 실행기는 "무엇을 바꾸는가"만 알고 "어디에 저장되어 있는가"는 모른다.
 * (player가 맵 대신 canEnter를 받는 것과 같은 이유. Phase 7에서 GameState의 위치가 바뀌어도 여기는 그대로다)
 */
export function stepInterpreter(
  interpreter: Interpreter,
  state: GameState,
): InterpreterRequest | 'done' {
  const stack = interpreter.stack
  while (stack.length > 0) {
    const frame = stack[stack.length - 1]
    if (frame.index >= frame.commands.length) {
      // 이 목록을 다 실행했다. 꺼내면 바깥 목록의 "다음 명령"부터 이어진다.
      stack.pop()
      continue
    }

    const command = frame.commands[frame.index]
    // 실행하기 "전에" 위치를 넘긴다. 기다린 뒤 다시 불렸을 때 같은 명령을 또 실행하지 않고 다음으로 가기 위해서다.
    frame.index++

    switch (command.type) {
      // ── 기다리는 명령: 요청을 돌려주고 멈춘다 ──
      case 'text':
        return { kind: 'text', pages: command.pages }
      case 'transfer':
        // 맵을 직접 바꾸지 않는다. 실행기는 맵도 세션도 모른다. 요청만 돌려주고 main이 전환한다.
        return {
          kind: 'transfer',
          map: command.map,
          x: command.x,
          y: command.y,
          facing: command.facing,
        }

      // ── 즉시 명령: 처리하고 같은 프레임에 다음 명령으로 ──
      case 'setSwitch':
        setSwitch(state, command.id, command.value)
        break
      case 'setVariable': {
        const next =
          command.op === 'set' ? command.value : getVariable(state, command.id) + command.value
        setVariable(state, command.id, next)
        break
      }
      // 얻기/잃기 모두 "개수 더하기"다. 0 미만 처리는 changeItemCount가 한 곳에서 한다.
      case 'giveItem':
        changeItemCount(state, command.id, command.count)
        break
      case 'takeItem':
        changeItemCount(state, command.id, -command.count)
        break
      case 'if': {
        // 고른 분기를 스택에 쌓는다. 그 목록이 끝나면 꺼내지고, 바깥 목록은 if의 "다음"부터 이어간다.
        // (위에서 index를 이미 넘겼으므로 if 자신을 다시 실행하지 않는다)
        // else가 없는데 조건이 거짓이면 아무것도 쌓지 않는다 = if를 건너뛴 것과 같다.
        const branch = checkCondition(state, command.condition) ? command.then : command.else
        if (branch) stack.push({ commands: branch, index: 0 })
        break
      }
    }
  }
  return 'done'
}

/** 디버그용: "깊이 1, 2/3" = 스택 깊이, 맨 위 목록에서 마지막으로 실행한 명령 번호/전체 */
export function describeInterpreter(interpreter: Interpreter): string {
  const stack = interpreter.stack
  if (stack.length === 0) return '끝남'
  const top = stack[stack.length - 1]
  return `깊이 ${stack.length}, ${top.index}/${top.commands.length}`
}
