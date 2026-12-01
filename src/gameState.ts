/**
 * 게임 상태: 게임 중에 바뀌는 값 (런타임 상태).
 *
 * "세이브할 것 = GameState"다. Phase 8에서 이 객체 하나를 저장/불러오기 한다 (변환·검증은 saveData.ts).
 * 그래서 "게임 내내 살아야 하는" 상태만 넣는다 (7-1에서 수명으로 나눴다):
 *   - 여기 (게임 내내):   스위치·변수·아이템, 현재 맵 ID, 플레이어
 *   - main의 맵 세션:     맵·타일셋 참조, 오브젝트 런타임 (맵에 들어갈 때마다 다시 만든다)
 *   - main의 잠깐 상태:   대화, 실행기 (실행 중에는 세이브하지 않으므로 저장할 필요가 없다)
 * 대화·실행기까지 넣으면 저장할 때 "빼는" 코드가 따로 필요해진다.
 *
 * 값은 반드시 아래 함수로만 읽고 바꾼다. 필드(Map)를 직접 만지지 않는 이유:
 *  1) 모르는 ID 검사를 한 곳에서 한다. Map.get("오타")는 조용히 undefined를 돌려준다.
 *  2) "아이템이 0개 아래로 내려가지 않는다" 같은 규칙을 한 곳에서 지킨다.
 * (TypeScript로 외부 접근을 완전히 막으려면 클래스의 private이 필요하지만,
 *  인스턴스가 하나뿐이고 규칙이 단순하므로 함수 + 약속으로 둔다.)
 */

// 타입만 가져온다. gameState는 database의 "모양"만 알면 되고, 로딩 코드에는 의존하지 않는다.
import type { Database } from './database.ts'
import type { CompareOp, Condition } from './events.ts'
import { createPlayer, type Player } from './player.ts'

export interface GameState {
  readonly switches: Map<string, boolean>
  readonly variables: Map<string, number>
  /** 아이템 ID → 가진 개수. 0개도 항목으로 남긴다 ("선언되었지만 없음"과 "모르는 ID"를 구별하기 위해) */
  readonly items: Map<string, number>
  /** 지금 있는 맵의 ID. 바뀌는 곳은 맵 이동(7-2) 한 곳이다. */
  mapId: string
  /**
   * 플레이어. 객체는 게임 내내 같은 것이고(readonly), 위치·방향 값이 바뀐다.
   * 이동 중 값(progress 등)도 들어 있지만, 세이브(Phase 8)는 멈춰 있을 때만 하므로 위치·방향만 저장하면 된다.
   */
  readonly player: Player
}

/**
 * "새 게임" 상태를 만든다. 선언된 모든 ID를 기본값으로 채우고(스위치 false, 변수 0, 아이템 0개),
 * 플레이어를 시작 위치(system.json "start")에 둔다.
 *
 * 미리 다 채워 두는 이유: "Map에 키가 있다 = 선언된 ID"가 되어, 모르는 ID 검사가 has() 하나로 끝난다.
 * 처음 쓸 때 만드는 방식이면, 오타 ID도 그 순간 생겨나서 검사할 방법이 없다.
 */
export function createGameState(db: Database): GameState {
  return {
    switches: new Map([...db.switches].map((id) => [id, false])),
    variables: new Map([...db.variables].map((id) => [id, 0])),
    items: new Map([...db.items.keys()].map((id) => [id, 0])),
    mapId: db.start.map,
    player: createStartPlayer(db),
  }
}

function createStartPlayer(db: Database): Player {
  const player = createPlayer(db.start.x, db.start.y)
  player.facing = db.start.facing
  return player
}

// ---------------------------------------------------------------------------
// 읽기 / 쓰기
// ---------------------------------------------------------------------------
//
// 모르는 ID는 예외를 던진다. 6-3부터 맵을 불러올 때 모든 참조를 선언과 대조하므로,
// 실행 중에 여기서 터진다면 데이터가 아니라 "검증을 빠뜨린 코드"의 버그다. 조용히 넘기지 않고 바로 드러낸다.

export function getSwitch(state: GameState, id: string): boolean {
  return readKnown(state.switches, id, '스위치')
}

export function setSwitch(state: GameState, id: string, value: boolean): void {
  readKnown(state.switches, id, '스위치')
  state.switches.set(id, value)
}

export function getVariable(state: GameState, id: string): number {
  return readKnown(state.variables, id, '변수')
}

export function setVariable(state: GameState, id: string, value: number): void {
  readKnown(state.variables, id, '변수')
  state.variables.set(id, value)
}

export function getItemCount(state: GameState, id: string): number {
  return readKnown(state.items, id, '아이템')
}

/**
 * 아이템 개수를 delta만큼 바꾼다 (얻기 +, 잃기 −). 바뀐 뒤의 개수를 돌려준다.
 *
 * 얻기/잃기를 함수 두 개로 나누지 않은 이유: 둘 다 "개수 더하기"이고, 0 미만 처리만 공통으로 필요하다.
 * giveItem/takeItem은 명령 이름(6-4)이고, 그 명령들이 이 함수 하나를 부른다.
 *
 * 0 미만이 되면 콘솔 에러 + 0으로 맞춘다 (예외가 아님).
 * 가진 것보다 많이 빼는 것은 이벤트 데이터의 논리 실수지만, 게임을 멈출 만큼은 아니다.
 * 보통은 조건(item atLeast)으로 확인한 뒤에 빼므로, 에러가 보이면 조건을 빠뜨린 이벤트를 찾으면 된다.
 */
export function changeItemCount(state: GameState, id: string, delta: number): number {
  const current = readKnown(state.items, id, '아이템')
  let next = current + delta
  if (next < 0) {
    console.error(`아이템 "${id}": ${current}개에서 ${-delta}개를 뺄 수 없습니다. 0개로 맞춥니다.`)
    next = 0
  }
  state.items.set(id, next)
  return next
}

/** 선언된 ID면 값을, 아니면 예외. get/set 모두 이 함수로 검사한다. */
function readKnown<T>(values: Map<string, T>, id: string, kind: string): T {
  const value = values.get(id)
  // values에 undefined가 들어갈 일은 없으므로, undefined = 키가 없음 = 선언되지 않은 ID
  if (value === undefined) {
    throw new Error(`알 수 없는 ${kind} ID: "${id}"`)
  }
  return value
}

// ---------------------------------------------------------------------------
// 조건 평가
// ---------------------------------------------------------------------------

/**
 * 조건이 지금 상태에서 참인가.
 *
 * 왜 실행기가 아니라 여기인가: 조건은 "상태에 던지는 질문"이고, 묻는 쪽이 둘이다.
 * if 명령(interpreter)과 오브젝트 페이지 활성 계산(6-5). 둘 다 이미 gameState에 의존하므로 새 의존이 생기지 않는다.
 * gameState는 Condition의 "타입"만 알고, 명령의 파싱이나 실행은 모른다.
 */
export function checkCondition(state: GameState, condition: Condition): boolean {
  switch (condition.type) {
    case 'switch':
      return getSwitch(state, condition.id) === condition.value
    case 'variable':
      return compare(getVariable(state, condition.id), condition.op, condition.value)
    case 'item':
      return getItemCount(state, condition.id) >= condition.atLeast
  }
}

function compare(left: number, op: CompareOp, right: number): boolean {
  switch (op) {
    case '==':
      return left === right
    case '!=':
      return left !== right
    case '>':
      return left > right
    case '>=':
      return left >= right
    case '<':
      return left < right
    case '<=':
      return left <= right
  }
}

// ---------------------------------------------------------------------------
// 디버그
// ---------------------------------------------------------------------------

/**
 * 디버그 패널(F3)에 보여줄 줄 목록. 글자로 만드는 것까지만 하고, 어디에 보여줄지는 debug/main이 정한다.
 * 아이템 이름은 상태가 아니라 선언(db)에 있으므로 함께 받는다.
 */
export function describeGameState(state: GameState, db: Database): string[] {
  // 플레이어 위치는 기본 디버그 줄에 이미 있으므로 맵 ID만 보탠다
  const lines: string[] = [`맵 ${state.mapId}`, '스위치']
  for (const [id, value] of state.switches) {
    lines.push(`  ${id} ${value ? 'ON' : 'OFF'}`)
  }
  lines.push('변수')
  for (const [id, value] of state.variables) {
    lines.push(`  ${id} = ${value}`)
  }
  lines.push('아이템')
  for (const [id, count] of state.items) {
    lines.push(`  ${id} (${db.items.get(id)?.name ?? '?'}) ×${count}`)
  }
  return lines
}
