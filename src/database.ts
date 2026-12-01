/**
 * 데이터베이스: 게임 전체에서 쓰는 ID의 "선언" (정적 데이터, 읽기 전용).
 *
 * 스위치·변수·아이템의 "현재 값"은 여기 없다. 값은 gameState.ts가 가진다.
 *   - database  = "이 게임에는 chest_opened라는 스위치가 있다" (파일에서 읽고 바뀌지 않음)
 *   - gameState = "지금 chest_opened는 true다" (게임 중에 바뀜, Phase 8에서 저장 대상)
 *
 * 왜 ID를 미리 선언하는가:
 * 이벤트 명령이 "chest_opend"(오타)를 켜도, 선언이 없으면 그냥 새 스위치가 생겨서 조용히 동작하지 않는다.
 * 선언 목록이 있으면 맵을 불러올 때 모든 참조를 대조해서, 오타를 "시작하자마자 에러"로 바꿀 수 있다 (6-3).
 */

import { loadJson } from './assets.ts'
import { type Direction, isDirection } from './direction.ts'
import { fail, isObject, readInteger, readString } from './validate.ts'

/** 아이템 정의. 이 프로젝트의 아이템은 열쇠·퍼즐용이라 이름 말고는 속성이 없다. */
export interface ItemDef {
  readonly id: string
  /** 화면에 보이는 이름 (Phase 7 메뉴, 대사 등) */
  readonly name: string
}

export interface Database {
  /** 스위치 ID 목록. 값은 true/false. Set인 이유: "이 ID가 선언되었나"만 물으면 되므로 */
  readonly switches: ReadonlySet<string>
  /** 변수 ID 목록. 값은 숫자. */
  readonly variables: ReadonlySet<string>
  /** 아이템 ID → 정의. Map인 이유: ID로 이름을 찾아야 하므로. 선언 순서가 유지되어 표시 순서로 쓴다. */
  readonly items: ReadonlyMap<string, ItemDef>
  /**
   * 게임에 있는 맵 ID 목록 (= data/maps/<ID>.json). 시작할 때 전부 미리 로드하고 검사한다 (world.ts).
   * 스위치처럼 선언해 두면, 맵 이동 명령(7-2)의 목적지 오타도 시작할 때 잡을 수 있다.
   */
  readonly maps: ReadonlySet<string>
  /** 새 게임의 시작 위치. 맵 범위와 통행 가능 여부는 맵을 읽은 뒤 world.ts가 확인한다. */
  readonly start: StartPoint
}

export interface StartPoint {
  readonly map: string
  readonly x: number
  readonly y: number
  readonly facing: Direction
}

const SYSTEM_PATH = 'data/system.json'
const ITEMS_PATH = 'data/items.json'

/**
 * 두 선언 파일을 읽는다. 서로의 내용이 필요 없으므로 동시에(Promise.all) 요청한다.
 * (맵 → 타일셋처럼 "앞의 결과가 있어야 다음을 아는" 관계가 아니다)
 */
export async function loadDatabase(): Promise<Database> {
  const [rawSystem, rawItems] = await Promise.all([loadJson(SYSTEM_PATH), loadJson(ITEMS_PATH)])
  return parseDatabase(rawSystem, rawItems)
}

/**
 * 읽어 온 JSON(unknown)을 검증해서 Database로 만든다.
 * 로딩(fetch)과 분리해 둔 이유: 브라우저 없이 Node에서 검증 규칙만 따로 시험할 수 있다.
 */
export function parseDatabase(rawSystem: unknown, rawItems: unknown): Database {
  if (!isObject(rawSystem)) fail(SYSTEM_PATH, '최상위는 객체여야 합니다')

  const maps = parseIdList(rawSystem.maps, `${SYSTEM_PATH} "maps"`)
  return {
    switches: parseIdList(rawSystem.switches, `${SYSTEM_PATH} "switches"`),
    variables: parseIdList(rawSystem.variables, `${SYSTEM_PATH} "variables"`),
    items: parseItems(rawItems, ITEMS_PATH),
    maps,
    start: parseStart(rawSystem.start, maps, `${SYSTEM_PATH} "start"`),
  }
}

/**
 * "start": { "map": "field", "x": 9, "y": 7, "facing": "down" }
 * 여기서는 모양과 "선언된 맵인가"만 본다. 좌표가 맵 안인지, 걸을 수 있는 칸인지는 맵 데이터가 있어야 알 수 있다.
 */
function parseStart(raw: unknown, maps: ReadonlySet<string>, where: string): StartPoint {
  if (!isObject(raw)) fail(where, '객체여야 합니다')
  const map = readString(raw, 'map', where)
  if (!maps.has(map)) fail(where, `맵 "${map}"이 "maps"에 선언되지 않았습니다`)

  // facing만 기본값(down)을 허용한다. 빠뜨려도 시작하자마자 화면에서 보인다 (오브젝트 facing과 같은 규칙).
  let facing: Direction = 'down'
  if (raw['facing'] !== undefined) {
    if (!isDirection(raw['facing'])) {
      fail(where, '"facing"은 "up", "down", "left", "right" 중 하나여야 합니다')
    }
    facing = raw['facing']
  }
  return { map, x: readInteger(raw, 'x', where), y: readInteger(raw, 'y', where), facing }
}

/** ["a", "b"] 같은 ID 문자열 배열 → Set. 빈 ID와 목록 안의 중복을 막는다. */
function parseIdList(raw: unknown, source: string): ReadonlySet<string> {
  // 필수 필드다. 빠뜨렸을 때 "빈 목록"으로 넘어가면, 나중에 모든 참조가 "알 수 없는 ID"로 터져서 원인을 찾기 어렵다.
  if (!Array.isArray(raw)) fail(source, '문자열 배열이어야 합니다')

  const ids = new Set<string>()
  raw.forEach((value, index) => {
    const where = `${source}[${index}]`
    if (typeof value !== 'string') fail(where, '문자열이어야 합니다')
    checkId(value, where)
    // 중복을 Set에 그냥 넣으면 조용히 하나로 합쳐진다. 같은 이름을 두 용도로 쓰려던 실수일 수 있으므로 에러로 알린다.
    if (ids.has(value)) fail(where, `"${value}"가 중복 선언되었습니다`)
    ids.add(value)
  })
  return ids
}

function parseItems(raw: unknown, source: string): ReadonlyMap<string, ItemDef> {
  if (!Array.isArray(raw)) fail(source, '최상위는 배열이어야 합니다')

  const items = new Map<string, ItemDef>()
  raw.forEach((value, index) => {
    const where = `${source}[${index}]`
    if (!isObject(value)) fail(where, '객체여야 합니다')

    const id = readString(value, 'id', where)
    checkId(id, where)
    if (items.has(id)) fail(where, `아이템 "${id}"가 중복 선언되었습니다`)

    // 이름은 필수. 기본값(예: id를 그대로 표시)을 두면 이름을 빠뜨려도 화면에 "key"가 나와 눈치채기 어렵다.
    const name = readString(value, 'name', where)
    if (name === '') fail(where, `아이템 "${id}"의 "name"이 비어 있습니다`)

    items.set(id, { id, name })
  })
  return items
}

/** 빈 문자열과 앞뒤 공백을 막는다. "key "는 눈으로 "key"와 구별되지 않아 참조가 안 맞는 원인이 된다. */
function checkId(id: string, source: string): void {
  if (id === '') fail(source, 'ID가 비어 있습니다')
  if (id.trim() !== id) fail(source, `ID "${id}" 앞뒤에 공백이 있습니다`)
}
