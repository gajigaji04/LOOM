/**
 * 세이브 데이터 (Phase 8-1): GameState ↔ 저장용 JSON, 그리고 브라우저 저장소(localStorage) 읽기·쓰기.
 *
 * 저장하는 것은 GameState 하나다 (7-1에서 상태를 수명으로 나눈 결과).
 *   - 저장함:   스위치·변수·아이템, 현재 맵 ID, 플레이어 칸·방향
 *   - 저장 안 함: 오브젝트 런타임 (맵에 들어갈 때 정의로부터 다시 만든다. 상자가 열린 것 같은 진행은 스위치에 있다)
 *               잠깐 상태 (대화, 실행기, 전환, 메뉴. 저장은 필드에서 멈춰 있을 때만 하므로 항상 비어 있다)
 *               플레이어의 이동 중 값 (progress 등. 멈춰 있을 때만 저장하므로 항상 0이다)
 *
 * 세이브는 "바깥에서 들어오는 데이터"다. 맵 JSON처럼 unknown으로 받아 검증한 뒤에만 GameState로 만든다.
 * 게다가 세이브를 만든 "뒤에" 게임 데이터가 바뀔 수 있다 (Phase 9에서 스위치를 더하거나 맵을 고치면).
 * 그래서 검증 규칙이 맵 JSON보다 두 갈래로 나뉜다 (8 설계 결정 5):
 *   - ID는 관대하게: 선언에 없는 ID는 버리고 경고, 세이브에 없는 ID는 새 게임 기본값.
 *       스위치를 하나 더할 때마다 세이브가 깨지면 게임을 만드는 동안 매번 처음부터 다시 해야 한다.
 *   - 위치와 형식은 엄격하게: 버전이 다르거나, 맵이 없어졌거나, 그 칸에 설 수 없거나, 값의 모양이 틀리면 실패.
 *       벽 속에 놓이면 움직일 수 없고, 모양이 틀린 값을 고쳐 쓰면 무엇이 저장되어 있었는지 알 수 없다.
 *
 * 변환·검증(toSaveData, parseSaveData)은 저장소 접근과 분리해 둔다. DOM 없이 Node에서 규칙만 시험할 수 있다
 * (parseDatabase를 loadDatabase와 나눈 것과 같은 이유).
 *
 * world를 import하지 않는다. "그 칸에 설 수 있는가"는 판정 함수로 받는다 (player가 canEnter만 받는 것과 같다).
 */

import type { Database } from './database.ts'
import { type Direction, isDirection } from './direction.ts'
import {
  changeItemCount,
  createGameState,
  type GameState,
  setSwitch,
  setVariable,
} from './gameState.ts'
import { placePlayer } from './player.ts'
import { fail, isObject, type JsonObject, readInteger, readString } from './validate.ts'

// ---------------------------------------------------------------------------
// 형식
// ---------------------------------------------------------------------------

/**
 * 세이브 형식의 버전. 형식(필드 이름, 구조)을 바꾸면 올린다.
 * 게임 데이터(스위치 추가 등)가 바뀌는 것은 형식 변경이 아니다. 그건 위의 "관대한 ID" 규칙이 다룬다.
 * 버전이 다르면 지금은 실패로 처리한다. 옛 형식을 새 형식으로 고쳐 읽는 변환은 형식이 실제로 바뀔 때 만든다.
 */
export const SAVE_VERSION = 1

/**
 * 저장되는 모양. Map은 JSON.stringify가 {}로 만들어 버리므로 일반 객체({ id: 값 })로 바꾼다.
 * 배열([id, 값] 쌍) 대신 객체인 이유: 개발자 도구에서 세이브를 열었을 때 사람이 읽기 쉽다.
 */
export interface SaveData {
  readonly version: typeof SAVE_VERSION
  readonly mapId: string
  readonly player: { readonly x: number; readonly y: number; readonly facing: Direction }
  readonly switches: Readonly<Record<string, boolean>>
  readonly variables: Readonly<Record<string, number>>
  readonly items: Readonly<Record<string, number>>
}

/** "이 맵의 이 칸에 플레이어를 놓을 수 있는가". main이 world로 만들어 넘긴다. */
export type PlacementCheck = (mapId: string, tileX: number, tileY: number) => boolean

/** 불러오기 결과. warnings는 게임을 막지 않는 차이(버린 ID)다. 콘솔에 보여 줄지는 부르는 쪽이 정한다. */
export interface LoadedGame {
  readonly state: GameState
  readonly warnings: readonly string[]
}

// ---------------------------------------------------------------------------
// GameState → SaveData
// ---------------------------------------------------------------------------

/**
 * 지금 상태를 저장용 객체로 만든다.
 * 플레이어는 멈춰 있어야 한다 (이동 중이면 tileX가 "도착할 칸"이라 아직 가지 않은 칸이 저장된다).
 * 저장은 메뉴에서만 하고 메뉴는 멈춰 있을 때만 열리므로 정상이라면 걸리지 않는다. 걸리면 부르는 쪽의 버그다.
 */
export function toSaveData(state: GameState): SaveData {
  const { player } = state
  if (player.moving) throw new Error('이동 중에는 저장할 수 없습니다 (저장하는 곳의 버그)')
  return {
    version: SAVE_VERSION,
    mapId: state.mapId,
    player: { x: player.tileX, y: player.tileY, facing: player.facing },
    // Map은 선언 순서를 유지하므로 세이브의 키 순서도 선언 순서가 된다 (읽기 쉽게)
    switches: Object.fromEntries(state.switches),
    variables: Object.fromEntries(state.variables),
    items: Object.fromEntries(state.items),
  }
}

// ---------------------------------------------------------------------------
// unknown → GameState (검증)
// ---------------------------------------------------------------------------

const SOURCE = '세이브'

/**
 * 읽어 온 세이브(unknown)를 검증해서 GameState를 만든다. 실패하면 이유가 담긴 Error를 던진다.
 *
 * 새 게임 상태(createGameState)를 먼저 만들고, 세이브에 있는 값을 "덮어쓴다".
 * 그래서 세이브에 없는 ID(세이브 이후에 선언된 스위치 등)는 저절로 기본값이 된다.
 * 덮어쓰기는 gameState의 set 함수로 한다 (모르는 ID 검사, 아이템 규칙이 한 곳에 있으므로).
 */
export function parseSaveData(raw: unknown, db: Database, canPlace: PlacementCheck): LoadedGame {
  if (!isObject(raw)) fail(SOURCE, '최상위는 객체여야 합니다')

  // 버전을 가장 먼저 본다. 형식이 다르면 아래 필드 검사의 에러 메시지가 엉뚱한 곳을 가리키게 된다.
  if (raw['version'] !== SAVE_VERSION) {
    fail(SOURCE, `버전 ${String(raw['version'])}은 읽을 수 없습니다 (지금 형식은 ${SAVE_VERSION})`)
  }

  const mapId = readString(raw, 'mapId', SOURCE)
  if (!db.maps.has(mapId)) fail(SOURCE, `맵 "${mapId}"이 지금 게임에 없습니다`)

  const player = raw['player']
  const playerSource = `${SOURCE} "player"`
  if (!isObject(player)) fail(playerSource, '객체여야 합니다')
  const x = readInteger(player, 'x', playerSource)
  const y = readInteger(player, 'y', playerSource)
  // 오브젝트·시작 위치와 달리 facing의 기본값을 두지 않는다. 세이브는 사람이 쓰는 파일이 아니라 항상 넣어서 저장한다.
  // 빠져 있다면 손상된 것이다.
  const facing = player['facing']
  if (!isDirection(facing)) fail(playerSource, '"facing"은 "up", "down", "left", "right" 중 하나여야 합니다')
  // 맵이 고쳐져서 저장한 칸이 벽이 되었거나 맵이 작아졌으면 실패. 벽 속에 놓이면 움직일 수 없다.
  // (그 칸에 오브젝트가 생긴 경우는 보지 않는다. 시작 위치 검사(checkWorld)와 같은 기준)
  if (!canPlace(mapId, x, y)) {
    fail(playerSource, `맵 "${mapId}"의 (${x}, ${y})에 설 수 없습니다 (맵이 바뀌었을 수 있습니다)`)
  }

  const state = createGameState(db)
  const warnings: string[] = []

  state.mapId = mapId
  placePlayer(state.player, x, y, facing)

  readValues(raw, 'switches', state.switches, warnings, (value, where) => {
    if (typeof value !== 'boolean') fail(where, 'true 또는 false여야 합니다')
    return value
  }).forEach(([id, value]) => setSwitch(state, id, value))

  readValues(raw, 'variables', state.variables, warnings, (value, where) => {
    // 변수는 정수만 (6-3 규칙). 소수가 들어 있으면 손상으로 본다.
    if (typeof value !== 'number' || !Number.isInteger(value)) fail(where, '정수여야 합니다')
    return value
  }).forEach(([id, value]) => setVariable(state, id, value))

  readValues(raw, 'items', state.items, warnings, (value, where) => {
    // 개수는 0 이상의 정수. 실행 중에는 0 미만이 되지 않으므로(changeItemCount가 막음) 음수는 손상이다.
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
      fail(where, '0 이상의 정수여야 합니다')
    }
    return value
  }).forEach(([id, count]) => changeItemCount(state, id, count)) // 새 게임은 0개이므로 +count = count

  return { state, warnings }
}

/**
 * 세이브의 { id: 값 } 객체 하나를 읽는다. 선언된 ID의 값만 돌려주고, 모르는 ID는 경고로 남기고 버린다.
 *
 * 필드 자체가 없거나 객체가 아니면 실패 (관대한 것은 "ID"이지 "모양"이 아니다).
 * 값의 모양은 모르는 ID든 아니든 검사한다. 모르는 ID에 이상한 값이 들어 있다면 세이브가 손상된 것이다.
 *
 * @param declared 새 게임 상태의 Map. 키가 있다 = 선언된 ID (createGameState가 전부 채워 두었다)
 */
function readValues<T>(
  raw: JsonObject,
  key: string,
  declared: ReadonlyMap<string, T>,
  warnings: string[],
  readValue: (value: unknown, where: string) => T,
): [string, T][] {
  const source = `${SOURCE} "${key}"`
  const values = raw[key]
  if (!isObject(values)) fail(source, '객체여야 합니다')

  const known: [string, T][] = []
  for (const [id, value] of Object.entries(values)) {
    const parsed = readValue(value, `${source} "${id}"`)
    if (declared.has(id)) {
      known.push([id, parsed])
    } else {
      // 선언에서 지워졌거나 이름이 바뀐 ID. 이름을 바꿨다면 그 진행이 사라진 것이므로 개발 중에 알 수 있게 남긴다.
      warnings.push(`${source}: "${id}"는 지금 선언되어 있지 않아 버렸습니다`)
    }
  }
  return known
}

// ---------------------------------------------------------------------------
// 저장소 (localStorage)
// ---------------------------------------------------------------------------
//
// localStorage를 고른 이유 (8 설계 결정 1): 동기 API라 읽고 쓰기가 한 줄이고, 새로고침·브라우저 재시작에도 남는다.
// 사이트(origin)마다 따로라서 다른 사이트와 섞이지 않는다. 대신 이 브라우저 안에만 있다 (다른 기기로 옮기기는 필요해지면 내보내기로).
//
// localStorage는 "없을 수도" 있다. 시크릿 모드나 저장소를 막은 설정에서는 접근하는 순간 예외가 나고,
// 용량이 차면 setItem이 예외를 던진다. 그래서 읽기·쓰기 모두 실패를 부르는 쪽에 알린다 (게임 자체는 계속된다).

/**
 * 저장 키. 슬롯은 하나(8 설계 결정 2)지만 번호를 붙여 둔다. 슬롯을 늘릴 때 키 규칙을 바꾸지 않아도 된다.
 * 앞의 "loom."은 같은 주소(localhost:5173)에서 다른 프로젝트를 띄웠을 때 키가 겹치지 않게 하는 이름공간이다.
 */
const SAVE_KEY = 'loom.save.1'

/** 저장한다. 저장소를 쓸 수 없으면 이유가 담긴 Error를 던진다. */
export function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data))
  } catch (error) {
    throw new Error(`저장하지 못했습니다: ${describeError(error)}`)
  }
}

/**
 * 저장된 세이브를 읽는다. 없으면 null. 검증은 하지 않는다 (parseSaveData의 일).
 * JSON이 깨져 있거나 저장소를 읽을 수 없으면 이유가 담긴 Error를 던진다.
 *
 * "없음"(null)과 "깨짐"(예외)을 구별한다. 타이틀에서 없음은 "이어하기 비활성", 깨짐은 "이유를 보여 주기"로 다르게 다룬다.
 */
export function readSave(): unknown {
  let text: string | null
  try {
    text = localStorage.getItem(SAVE_KEY)
  } catch (error) {
    throw new Error(`세이브를 읽지 못했습니다: ${describeError(error)}`)
  }
  if (text === null) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new Error('세이브가 손상되었습니다 (JSON이 아닙니다)')
  }
}

/** 세이브가 있는가 (타이틀의 "이어하기"를 켤지 정하는 용도). 저장소를 읽을 수 없으면 없는 것으로 본다. */
export function hasSave(): boolean {
  try {
    return localStorage.getItem(SAVE_KEY) !== null
  } catch {
    return false
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
