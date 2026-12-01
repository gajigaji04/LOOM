/**
 * 이벤트 명령: 타입과 JSON 검증.
 *
 * 명령 목록은 "데이터로 된 작은 프로그램"이다. 이 모듈은 프로그램의 "문법"(어떤 명령이 있고 각각 어떤 모양인가)만
 * 알고, 실행은 interpreter.ts가 한다. 문법과 실행을 나누면, 맵을 불러올 때 실행 없이 검증만 할 수 있다.
 *
 * JSON에서는 { "type": "text", ... }처럼 type 필드로 명령을 구분한다. 코드 안에서도 type을 판별자로 하는
 * 판별 유니온(Appearance의 kind와 같은 방식)이라, switch (cmd.type) 안에서 각 명령의 필드를 TypeScript가 안다.
 * 명령이 늘어나면(6-3 setSwitch, if …) 유니온에 한 줄, parseCommand에 case 하나를 더한다.
 *
 * 이 모듈은 validate만 import한다. mapObjects(파싱)와 interpreter(실행)가 이 모듈을 바라보고, 이 모듈은 둘을 모른다.
 */

import { fail, isObject } from './validate.ts'

// ---------------------------------------------------------------------------
// 타입
// ---------------------------------------------------------------------------

/** 대사 표시. 원소 하나가 한 페이지, 페이지 안의 줄바꿈은 '\n'. (Phase 5의 message를 흡수했다) */
export interface TextCommand {
  readonly type: 'text'
  readonly pages: readonly string[]
}

/** 명령 하나. 지금은 text뿐이다. */
export type Command = TextCommand

// ---------------------------------------------------------------------------
// JSON 검증
// ---------------------------------------------------------------------------

/**
 * 명령 배열을 검증한다. 빈 배열은 에러다.
 *
 * 비어 있는 목록은 "명령을 적다 말았다"는 뜻일 가능성이 크다. 명령이 없는 오브젝트는 필드 자체를 뺀다.
 * (Phase 5 message의 "대사가 없으면 필드를 빼세요" 규칙과 같다)
 *
 * @param where 에러 위치. 예: 'data/maps/field.json objects[1] "villager" commands'
 */
export function parseCommands(raw: unknown, where: string): Command[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    fail(where, '비어 있지 않은 명령 배열이어야 합니다 (명령이 없으면 필드를 빼세요)')
  }
  return raw.map((item: unknown, index) => parseCommand(item, `${where}[${index}]`))
}

function parseCommand(raw: unknown, where: string): Command {
  if (!isObject(raw)) fail(where, '명령은 객체여야 합니다')

  const type = raw['type']
  switch (type) {
    case 'text':
      return { type: 'text', pages: readPages(raw['pages'], `${where} "pages"`) }
    default:
      // 모르는 type을 건너뛰지 않는다. "txet" 오타가 "아무 일도 안 일어남"이 되면 찾기 어렵다.
      fail(where, `알 수 없는 명령 type ${JSON.stringify(type)} (가능: "text")`)
  }
}

/**
 * 대사 페이지 배열. 여기서는 JSON 모양만 본다.
 * 줄 수와 폭이 창에 들어가는지는 창을 아는 dialogue.ts가 폰트 로드 뒤에 확인한다 (forEachTextCommand로 찾아서).
 */
function readPages(raw: unknown, where: string): string[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    fail(where, '비어 있지 않은 문자열 배열이어야 합니다')
  }
  return raw.map((page: unknown, index) => {
    if (typeof page !== 'string' || page.trim() === '') {
      fail(`${where}[${index}]`, '비어 있지 않은 문자열이어야 합니다')
    }
    return page
  })
}

// ---------------------------------------------------------------------------
// 순회
// ---------------------------------------------------------------------------

/**
 * 명령 트리 안의 모든 text 명령을 찾아 fn을 부른다. path는 에러 메시지용 위치 (예: 'commands[2]').
 *
 * 지금은 목록이 평평하지만, 6-3의 if가 들어오면 then/else 안에도 대사가 생긴다.
 * 실행되지 않은 분기의 대사도 시작할 때 검사해야 "그 분기에 들어갔을 때만 터지는" 일이 없다.
 * 그래서 처음부터 "트리를 끝까지 내려가는" 함수 하나로 만들어 두고, 분기가 생기면 여기에만 재귀를 더한다.
 */
export function forEachTextCommand(
  commands: readonly Command[],
  path: string,
  fn: (command: TextCommand, path: string) => void,
): void {
  commands.forEach((command, index) => {
    const here = `${path}[${index}]`
    switch (command.type) {
      case 'text':
        fn(command, here)
        break
    }
  })
}
