/**
 * 이벤트 명령과 조건: 타입, JSON 검증, 순회, 참조 검사.
 *
 * 명령 목록은 "데이터로 된 작은 프로그램"이다. 이 모듈은 프로그램의 "문법"(어떤 명령이 있고 각각 어떤 모양인가)만
 * 알고, 실행은 interpreter.ts가, 조건 평가는 gameState.ts가 한다. 문법과 실행을 나누면, 맵을 불러올 때 실행 없이 검증만 할 수 있다.
 *
 * JSON에서는 { "type": "text", ... }처럼 type 필드로 명령을 구분한다. 코드 안에서도 type을 판별자로 하는
 * 판별 유니온(Appearance의 kind와 같은 방식)이라, switch (cmd.type) 안에서 각 명령의 필드를 TypeScript가 안다.
 * 조건도 같은 방식이다. 명령이 늘어나면 유니온에 한 줄, parseCommand와 forEachCommand/checkCommandRefs에 case를 더한다.
 *
 * 의존: validate(값), database(타입만). mapObjects(파싱)·interpreter(실행)·gameState(조건 평가)가 이 모듈을 바라보고,
 * 이 모듈은 그들을 모른다.
 */

import type { Database } from './database.ts'
import { type Direction, isDirection } from './direction.ts'
import {
  fail,
  isObject,
  type JsonObject,
  readBoolean,
  readInteger,
  readPositiveInt,
  readString,
} from './validate.ts'

// ---------------------------------------------------------------------------
// 타입: 조건
// ---------------------------------------------------------------------------

export const COMPARE_OPS = ['==', '!=', '>', '>=', '<', '<='] as const
export type CompareOp = (typeof COMPARE_OPS)[number]

/**
 * 조건. if 명령(6-3)과 오브젝트 페이지 조건(6-5)이 같은 형식을 쓴다.
 * 복합 조건(and/or)은 없다. 여러 조건이 필요하면 if를 중첩한다.
 */
export type Condition =
  | { readonly type: 'switch'; readonly id: string; readonly value: boolean }
  | { readonly type: 'variable'; readonly id: string; readonly op: CompareOp; readonly value: number }
  /** 아이템을 atLeast개 이상 가졌는가. "가지고 있지 않다"는 atLeast: 1의 else로 쓴다. */
  | { readonly type: 'item'; readonly id: string; readonly atLeast: number }

// ---------------------------------------------------------------------------
// 타입: 명령
// ---------------------------------------------------------------------------

/** 대사 표시. 원소 하나가 한 페이지, 페이지 안의 줄바꿈은 '\n'. (Phase 5의 message를 흡수했다) */
export interface TextCommand {
  readonly type: 'text'
  readonly pages: readonly string[]
}

export interface SetSwitchCommand {
  readonly type: 'setSwitch'
  readonly id: string
  readonly value: boolean
}

export const VARIABLE_OPS = ['set', 'add'] as const
export type VariableOp = (typeof VARIABLE_OPS)[number]

/** 변수 바꾸기. set = 대입, add = 더하기(빼기는 음수). 값은 상수 정수만 (변수끼리 계산은 없다) */
export interface SetVariableCommand {
  readonly type: 'setVariable'
  readonly id: string
  readonly op: VariableOp
  readonly value: number
}

/**
 * 아이템 얻기 / 잃기. count는 1 이상.
 * 얻었다는 안내문은 자동으로 나오지 않는다. 언제, 어떤 말로 알릴지는 데이터가 text 명령으로 정한다.
 * 가진 것보다 많이 잃으면 gameState가 콘솔 에러를 찍고 0으로 맞춘다 (보통은 item 조건으로 먼저 확인한다).
 */
export interface GiveItemCommand {
  readonly type: 'giveItem'
  readonly id: string
  readonly count: number
}

export interface TakeItemCommand {
  readonly type: 'takeItem'
  readonly id: string
  readonly count: number
}

/**
 * 맵 이동. 기다리는 명령이다: 실행기는 "옮겨 달라"는 요청을 돌려주고, 전환(페이드)이 끝나면 다음 명령으로 이어간다.
 * 그래서 이동한 맵에서 같은 이벤트의 대사를 이어서 보여줄 수 있다 (실행기는 맵을 넘어 산다).
 * facing이 null이면 플레이어의 지금 방향을 유지한다.
 * 목적지 맵이 선언되었는지는 checkCommandRefs가, 도착 칸이 걸을 수 있는 칸인지는 맵 데이터를 가진 world.ts가 검사한다.
 */
export interface TransferCommand {
  readonly type: 'transfer'
  readonly map: string
  readonly x: number
  readonly y: number
  readonly facing: Direction | null
}

/**
 * 조건 분기. then/else는 "안쪽 명령 목록"이다. 실행기는 고른 쪽을 스택에 쌓는다.
 * else가 없으면 null (JSON에서 필드를 뺀다).
 */
export interface IfCommand {
  readonly type: 'if'
  readonly condition: Condition
  readonly then: readonly Command[]
  readonly else: readonly Command[] | null
}

/** 명령 하나 */
export type Command =
  | TextCommand
  | SetSwitchCommand
  | SetVariableCommand
  | GiveItemCommand
  | TakeItemCommand
  | TransferCommand
  | IfCommand

// ---------------------------------------------------------------------------
// JSON 검증: 명령
// ---------------------------------------------------------------------------

/**
 * 명령 배열을 검증한다. 빈 배열은 에러다.
 *
 * 비어 있는 목록은 "명령을 적다 말았다"는 뜻일 가능성이 크다. 명령이 없는 오브젝트는 필드 자체를 뺀다.
 * if의 then/else도 같은 규칙이다. then을 비워야 할 상황이면 조건을 뒤집으면 된다 (!=, value: false).
 *
 * 여기서는 "모양"만 본다. ID가 선언되어 있는지는 checkCommandRefs가 database와 대조한다.
 * (파싱이 database를 몰라야 맵과 선언 파일을 동시에 로드할 수 있다)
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
      return { type, pages: readPages(raw['pages'], `${where} "pages"`) }
    case 'setSwitch':
      return { type, id: readString(raw, 'id', where), value: readBoolean(raw, 'value', where) }
    case 'setVariable':
      return {
        type,
        id: readString(raw, 'id', where),
        op: readOneOf(raw, 'op', VARIABLE_OPS, where),
        // 정수만. 소수를 허용하면 0.1 + 0.2 === 0.3이 거짓인 것처럼 == 비교가 조용히 틀어질 수 있다.
        value: readInteger(raw, 'value', where),
      }
    case 'giveItem':
    case 'takeItem':
      // 0개 얻기는 의미가 없고, 음수 얻기는 "잃기"를 다른 명령으로 쓰는 셈이라 막는다. 방향은 명령 이름이 정한다.
      return { type, id: readString(raw, 'id', where), count: readPositiveInt(raw, 'count', where) }
    case 'transfer': {
      // facing은 선택. 빠뜨리면 방향 유지 = 화면에서 바로 보이므로 기본값을 둔다 (오브젝트 facing과 같은 규칙)
      let facing: Direction | null = null
      if (raw['facing'] !== undefined) {
        if (!isDirection(raw['facing'])) {
          fail(where, '"facing"은 "up", "down", "left", "right" 중 하나여야 합니다')
        }
        facing = raw['facing']
      }
      return {
        type,
        map: readString(raw, 'map', where),
        x: readInteger(raw, 'x', where),
        y: readInteger(raw, 'y', where),
        facing,
      }
    }
    case 'if':
      return {
        type,
        condition: parseCondition(raw['condition'], `${where} condition`),
        then: parseCommands(raw['then'], `${where}.then`),
        // else는 선택. 있으면 then과 같은 규칙(비어 있지 않은 배열)
        else: raw['else'] === undefined ? null : parseCommands(raw['else'], `${where}.else`),
      }
    default:
      // 모르는 type을 건너뛰지 않는다. "txet" 오타가 "아무 일도 안 일어남"이 되면 찾기 어렵다.
      fail(
        where,
        `알 수 없는 명령 type ${JSON.stringify(type)} ` +
          '(가능: "text", "setSwitch", "setVariable", "giveItem", "takeItem", "transfer", "if")',
      )
  }
}

/**
 * 대사 페이지 배열. 여기서는 JSON 모양만 본다.
 * 줄 수와 폭이 창에 들어가는지는 창을 아는 dialogue.ts가 폰트 로드 뒤에 확인한다 (forEachCommand로 찾아서).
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
// JSON 검증: 조건
// ---------------------------------------------------------------------------

/** 조건 하나. if와 (6-5) 오브젝트 페이지가 함께 쓴다. */
export function parseCondition(raw: unknown, where: string): Condition {
  if (!isObject(raw)) fail(where, '조건은 객체여야 합니다')

  const type = raw['type']
  switch (type) {
    case 'switch':
      return { type, id: readString(raw, 'id', where), value: readBoolean(raw, 'value', where) }
    case 'variable':
      return {
        type,
        id: readString(raw, 'id', where),
        op: readOneOf(raw, 'op', COMPARE_OPS, where),
        value: readInteger(raw, 'value', where),
      }
    case 'item':
      // atLeast: 0은 항상 참이라 조건으로서 의미가 없다 (적었다면 실수일 가능성이 크다).
      return { type, id: readString(raw, 'id', where), atLeast: readPositiveInt(raw, 'atLeast', where) }
    default:
      fail(
        where,
        `알 수 없는 조건 type ${JSON.stringify(type)} (가능: "switch", "variable", "item")`,
      )
  }
}

/** 정해진 문자열 중 하나. 반환 타입이 그 문자열들의 유니온으로 좁혀진다. */
function readOneOf<const T extends readonly string[]>(
  obj: JsonObject,
  key: string,
  options: T,
  where: string,
): T[number] {
  const value = obj[key]
  if (!isOneOf(options, value)) {
    fail(where, `"${key}"는 ${options.map((o) => `"${o}"`).join(', ')} 중 하나여야 합니다`)
  }
  return value
}

/**
 * 타입 가드. includes()만으로는 TypeScript가 value를 좁혀 주지 않으므로 `value is ...`로 알려 준다.
 * (as로 단언하지 않고, 실제로 검사한 함수가 타입을 붙이게 한다. isDirection과 같은 방식)
 */
function isOneOf<T extends readonly string[]>(options: T, value: unknown): value is T[number] {
  return typeof value === 'string' && options.includes(value)
}

// ---------------------------------------------------------------------------
// 순회
// ---------------------------------------------------------------------------

/**
 * 명령 트리의 모든 명령을 (if의 then/else 안쪽까지) 차례로 방문한다. path는 에러 메시지용 위치.
 * 예: 'commands[1].else[0].then[2]'
 *
 * 대사 폭 검사와 ID 참조 검사가 이 함수 하나를 쓴다. 각자 순회를 만들면, 명령이 늘어날 때
 * 한쪽만 안쪽으로 내려가는 실수가 생긴다. "어디에 하위 목록이 있는가"는 이 함수만 안다.
 *
 * 실행되지 않을 분기까지 내려가는 것이 핵심이다. 그래야 "그 분기에 들어갔을 때만 터지는" 오류가 시작할 때 드러난다.
 */
export function forEachCommand(
  commands: readonly Command[],
  path: string,
  fn: (command: Command, path: string) => void,
): void {
  commands.forEach((command, index) => {
    const here = `${path}[${index}]`
    fn(command, here)
    if (command.type === 'if') {
      forEachCommand(command.then, `${here}.then`, fn)
      if (command.else) forEachCommand(command.else, `${here}.else`, fn)
    }
  })
}

// ---------------------------------------------------------------------------
// 참조 검사 (선언과 대조)
// ---------------------------------------------------------------------------

/**
 * 명령 트리의 모든 스위치·변수 ID가 선언(database)에 있는지 확인한다. 없으면 위치가 담긴 에러.
 *
 * gameState도 모르는 ID에 예외를 던지지만, 그건 그 명령이 "실행될 때"다. 여기서는 시작할 때 전부 본다.
 * 맵 파싱과 선언 로드가 모두 끝난 뒤(시작 순서)에 부른다.
 *
 * @param source 에러 위치 앞부분. 예: 'data/maps/field.json objects "villager"'
 */
export function checkCommandRefs(commands: readonly Command[], db: Database, source: string): void {
  forEachCommand(commands, 'commands', (command, path) => {
    const where = `${source} ${path}`
    switch (command.type) {
      case 'text':
        break
      case 'setSwitch':
        checkRef(db.switches, command.id, '스위치', where)
        break
      case 'setVariable':
        checkRef(db.variables, command.id, '변수', where)
        break
      case 'giveItem':
      case 'takeItem':
        checkItemRef(db, command.id, where)
        break
      case 'transfer':
        // 선언만 본다. 도착 칸이 맵 안이고 걸을 수 있는지는 맵 데이터가 필요하므로 world.ts의 checkWorld가 본다.
        if (!db.maps.has(command.map)) {
          fail(where, `맵 "${command.map}"이 data/system.json "maps"에 선언되지 않았습니다`)
        }
        break
      case 'if':
        checkConditionRefs(command.condition, db, `${where} condition`)
        break
    }
  })
}

/** 조건 하나의 ID 참조 검사. (6-5 오브젝트 페이지 조건도 이 함수를 쓴다) */
export function checkConditionRefs(condition: Condition, db: Database, where: string): void {
  switch (condition.type) {
    case 'switch':
      checkRef(db.switches, condition.id, '스위치', where)
      break
    case 'variable':
      checkRef(db.variables, condition.id, '변수', where)
      break
    case 'item':
      checkItemRef(db, condition.id, where)
      break
  }
}

/** 아이템은 선언 파일이 다르므로(items.json) 메시지도 그 파일을 가리킨다 */
function checkItemRef(db: Database, id: string, where: string): void {
  if (!db.items.has(id)) {
    fail(where, `아이템 "${id}"가 data/items.json에 선언되지 않았습니다`)
  }
}

function checkRef(declared: ReadonlySet<string>, id: string, kind: string, where: string): void {
  if (!declared.has(id)) {
    fail(where, `${kind} "${id}"가 data/system.json에 선언되지 않았습니다`)
  }
}
