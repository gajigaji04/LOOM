/**
 * 맵 오브젝트: NPC, 표지판, 상자, 문처럼 맵 위에 놓이는 물체.
 *
 * 핵심 개념 1: "정의"와 "런타임 상태"를 나눈다.
 *
 *   MapObjectDef  맵 JSON에서 만든 "처음 모습". 로드한 뒤에는 아무도 바꾸지 않는다 (readonly).
 *   MapObject     게임 중의 "지금 모습". 바뀔 수 있는 값(위치, 방향)만 가지고, 나머지는 def를 통해 읽는다.
 *
 * 왜 나누는가:
 * 말을 걸면 NPC가 돌아본다(4-3). 이 변화를 정의에 직접 쓰면 "처음에 어느 쪽을 보고 있었는지"가 사라진다.
 * 맵에 다시 들어올 때 초기화하거나(Phase 7) 세이브에 "바뀐 것만" 저장하려면(Phase 8) 원본이 남아 있어야 한다.
 *
 * 핵심 개념 2 (6-5): 조건부 페이지.
 *
 * 오브젝트는 페이지 여러 장을 가진다. 페이지마다 조건, 겉모습, solid, 명령이 있고,
 * "조건이 맞는 마지막 페이지"가 지금의 모습이다 (활성 페이지). 뒤 페이지일수록 더 진행된 상태를 뜻한다.
 *
 * 상자를 열었을 때 "열린 상자"를 오브젝트에 저장하지 않는다. "열렸다"는 사실은 이미 스위치(chest_opened)에 있고,
 * 같은 사실을 두 곳에 저장하면 언젠가 어긋난다. 활성 페이지는 저장하지 않고 필요할 때마다 조건에서 계산한다.
 * 그래서 스위치 하나가 바뀌면 겉모습, 충돌, 조사 반응이 한꺼번에, 어긋날 수 없게 바뀐다.
 *
 * 경계 규칙:
 *  - "어디에 있는가, 어느 쪽을 보는가"는 반드시 런타임(MapObject)에서 읽는다.
 *  - "무엇인가"(겉모습, solid, 명령)는 활성 페이지에서 읽는다. def.pages를 직접 고르지 않는다.
 *  - 활성 페이지가 없으면(모든 조건이 거짓) 그 오브젝트는 "없는 것"이다. 그리지 않고, 막지 않고, 조사되지 않는다.
 *
 * 이 모듈은 tilemap.ts도 gameState.ts도 import하지 않는다.
 *  - tilemap이 이 모듈을 import한다 (반대로도 하면 순환). 그래서 parseObjects는 맵 크기를 숫자로 받는다.
 *  - 조건 판정은 함수(ConditionCheck)로 받는다. player가 맵 대신 canEnter를 받는 것과 같다.
 *    이 모듈은 "조건이 맞는가"를 물을 뿐, 스위치가 어디에 저장되어 있는지는 모른다.
 */

import { loadImage } from './assets.ts'
import { drawCharacterFrame, FRAME_STAND } from './characterSprite.ts'
import { TILE_SIZE } from './constants.ts'
import { type Direction, isDirection } from './direction.ts'
import { type Command, type Condition, parseCommands, parseCondition } from './events.ts'
import {
  fail,
  isObject,
  type JsonObject,
  readBoolean,
  readInteger,
  readString,
} from './validate.ts'

// ---------------------------------------------------------------------------
// 타입
// ---------------------------------------------------------------------------

/**
 * 겉모습. JSON에서는 "sprite"나 "color" 필드 하나로 쓰지만, 코드 안에서는 판별 유니온으로 바꾼다.
 * kind로 구분되므로 "둘 다 있음" 같은 잘못된 상태를 타입으로 표현할 수 없고,
 * switch (kind)로 분기하면 각 분기 안에서 TypeScript가 필드를 정확히 안다.
 */
export type Appearance =
  | { readonly kind: 'sprite'; readonly sheet: string }
  | { readonly kind: 'color'; readonly color: string }

/** 오브젝트의 한 상태 (페이지). 정적 데이터다. */
export interface ObjectPage {
  /** 이 페이지가 활성이 될 조건. null이면 항상 참. */
  readonly condition: Condition | null
  /** 겉모습. null이면 그리지 않는다 (열린 문처럼 "사라진" 상태, 또는 보이지 않는 벽) */
  readonly appearance: Appearance | null
  /** 이 칸을 막는가 */
  readonly solid: boolean
  /**
   * 명령이 언제 실행되는가.
   *  - action: 앞에서 확인 키로 조사했을 때 (NPC, 표지판, 상자)
   *  - touch:  플레이어가 걸어서 이 칸에 "도착"했을 때 (출입구, 함정). 그래서 solid일 수 없다.
   */
  readonly trigger: Trigger
  /** 실행할 명령 목록. null이면 아무 반응이 없다 (조사해도 돌아보지 않는다). */
  readonly commands: readonly Command[] | null
}

export type Trigger = 'action' | 'touch'

/** 오브젝트 정의 (맵 JSON, 읽기 전용) */
export interface MapObjectDef {
  /** 맵 안에서 고유. 세이브(Phase 8)가 이 값을 키로 쓴다. */
  readonly id: string
  /** 초기 위치 (타일 좌표) */
  readonly x: number
  readonly y: number
  /** 초기 방향. 방향은 런타임 상태(돌아보기)라 페이지가 아니라 오브젝트에 하나만 둔다. */
  readonly facing: Direction
  /** 1장 이상. 조건이 맞는 마지막 페이지가 활성이다. */
  readonly pages: readonly ObjectPage[]
}

/** 오브젝트 런타임 상태. 게임 중에 바뀔 수 있는 값만 직접 가진다. */
export interface MapObject {
  readonly def: MapObjectDef
  /** 현재 위치 (타일 좌표). 지금은 바뀌지 않지만, 판정 코드가 처음부터 이 값을 보게 해 둔다. */
  tileX: number
  tileY: number
  /** 현재 방향. 4-3에서 말을 걸면 바뀐다. */
  facing: Direction
}

/** 칸 검색 결과: 오브젝트와 그 순간의 활성 페이지. 조사하는 쪽이 페이지를 다시 계산하지 않게 함께 돌려준다. */
export interface ActiveObject {
  readonly object: MapObject
  readonly page: ObjectPage
  /** 디버그 표시용 */
  readonly pageIndex: number
}

/** 조건이 지금 참인가. main.ts가 gameState로 판정하는 함수를 넘긴다. */
export type ConditionCheck = (condition: Condition) => boolean

/** 시트 이름 → 로드된 이미지 */
export type SpriteSheets = ReadonlyMap<string, HTMLImageElement>

// ---------------------------------------------------------------------------
// JSON 검증
// ---------------------------------------------------------------------------

/**
 * 6-5 이전에는 오브젝트에 직접 있었고, 지금은 페이지 안으로 옮겨 간 필드.
 * 오브젝트에 남아 있으면 에러로 알린다. 그냥 두면 "solid": true를 적었는데 통과되는 조용한 버그가 된다.
 */
const PAGE_ONLY_FIELDS = [
  'condition',
  'sprite',
  'color',
  'solid',
  'trigger',
  'commands',
  'message',
] as const

/**
 * 맵 JSON의 "objects" 배열을 검증해 정의 목록을 만든다.
 *
 * @param raw     맵 JSON의 objects 값 (unknown)
 * @param width   맵 가로 칸 수 (범위 검사용)
 * @param height  맵 세로 칸 수
 * @param source  에러 메시지에 쓸 파일 경로
 */
export function parseObjects(
  raw: unknown,
  width: number,
  height: number,
  source: string,
): MapObjectDef[] {
  // objects는 필수다. 오브젝트가 없는 맵도 "objects": []로 명시한다.
  // 필드 이름 오타("object")를 "오브젝트 없음"으로 조용히 넘기지 않기 위해서다.
  if (!Array.isArray(raw)) fail(source, '"objects"는 배열이어야 합니다 (없으면 []로 적습니다)')

  const defs: MapObjectDef[] = []
  const ids = new Set<string>()
  // 같은 칸에 오브젝트가 둘이면 "조사하면 어느 쪽이 반응하는가"가 모호해진다. 로드할 때 막는다.
  // 페이지가 생긴 뒤에도 유지한다. "닫힌 문"과 "열린 문"을 같은 칸에 두 개 놓는 대신 한 오브젝트의 페이지로 쓴다.
  const occupied = new Map<string, string>() // "x,y" → id

  raw.forEach((item: unknown, index) => {
    let where = `${source} objects[${index}]`
    if (!isObject(item)) fail(where, '객체여야 합니다')

    const id = readString(item, 'id', where)
    if (id === '') fail(where, '"id"가 비어 있습니다')
    where = `${where} "${id}"`
    if (ids.has(id)) fail(where, `id "${id}"가 중복됩니다`)
    ids.add(id)

    for (const key of PAGE_ONLY_FIELDS) {
      if (item[key] !== undefined) {
        fail(where, `"${key}"는 오브젝트가 아니라 페이지("pages"의 원소) 안에 적습니다`)
      }
    }

    const x = readInteger(item, 'x', where)
    const y = readInteger(item, 'y', where)
    if (x < 0 || y < 0 || x >= width || y >= height) {
      fail(where, `(${x}, ${y})가 맵 범위 (0~${width - 1}, 0~${height - 1}) 밖입니다`)
    }
    const key = `${x},${y}`
    const other = occupied.get(key)
    if (other !== undefined) fail(where, `(${x}, ${y})에 이미 "${other}"가 있습니다`)
    occupied.set(key, id)

    // facing만 기본값을 허용한다. 빠뜨려도 화면에서 바로 보이므로 조용한 버그가 아니다.
    let facing: Direction = 'down'
    if (item['facing'] !== undefined) {
      if (!isDirection(item['facing'])) {
        fail(where, '"facing"은 "up", "down", "left", "right" 중 하나여야 합니다')
      }
      facing = item['facing']
    }

    defs.push({ id, x, y, facing, pages: parsePages(item['pages'], where) })
  })

  return defs
}

/**
 * "pages": [ { condition?, sprite|color?, solid, commands? }, ... ]
 *
 * 페이지가 하나뿐인 표지판·NPC도 pages로 쓴다 (축약형 없음). 형식이 하나뿐이면 파서와 규칙이 단순하다.
 * 모양만 본다. ID 참조와 대사 폭은 선언·폰트가 준비된 뒤 main.ts가 검사한다.
 */
function parsePages(raw: unknown, where: string): ObjectPage[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    fail(where, '"pages"는 비어 있지 않은 배열이어야 합니다')
  }
  return raw.map((item: unknown, index) => {
    const pageWhere = `${where} pages[${index}]`
    if (!isObject(item)) fail(pageWhere, '페이지는 객체여야 합니다')

    // solid는 페이지마다 필수다. 빠뜨렸을 때 "NPC를 통과하는" 버그는 조용히 생긴다.
    const solid = readBoolean(item, 'solid', pageWhere)
    const trigger = readTrigger(item, pageWhere)
    // 밟기는 "그 칸에 도착했을 때"다. solid면 들어갈 수 없으므로 영원히 실행되지 않는다. 조용히 두지 않고 막는다.
    if (trigger === 'touch' && solid) {
      fail(pageWhere, '"trigger": "touch"인 페이지는 밟을 수 있어야 합니다 ("solid": false)')
    }

    return {
      condition:
        item['condition'] === undefined
          ? null
          : parseCondition(item['condition'], `${pageWhere} condition`),
      appearance: readAppearance(item, pageWhere),
      solid,
      trigger,
      // commands는 선택이다. 빠뜨리면 "조사해도 반응이 없다"는 것이 화면에서 바로 보인다.
      commands:
        item['commands'] === undefined
          ? null
          : parseCommands(item['commands'], `${pageWhere} commands`),
    }
  })
}

/**
 * "trigger": "action" | "touch". 없으면 action.
 * 기본값을 두는 이유: 빠뜨려도 "밟았는데 반응이 없다"가 화면에서 바로 보여 조용한 버그가 아니다 (facing과 같은 규칙).
 * 오브젝트 대부분(NPC, 표지판, 상자)이 action이라 매번 적지 않아도 된다.
 */
function readTrigger(item: JsonObject, where: string): Trigger {
  const value = item['trigger']
  if (value === undefined) return 'action'
  if (value !== 'action' && value !== 'touch') {
    fail(where, '"trigger"는 "action" 또는 "touch"여야 합니다')
  }
  return value
}

/**
 * JSON의 평면 필드 sprite / color를 판별 유니온으로 바꾼다. 둘 다 없으면 null(그리지 않음), 둘 다 있으면 에러.
 *
 * 겉모습 없음을 허용하는 이유: 열린 문처럼 "사라진" 상태가 필요하다.
 * 겉모습 없음 + solid는 "보이지 않는 벽"이 된다. 의도한 연출일 수 있어 막지 않는다 (F2 격자에 보라색으로 보인다).
 */
function readAppearance(item: JsonObject, where: string): Appearance | null {
  const hasSprite = item['sprite'] !== undefined
  const hasColor = item['color'] !== undefined
  if (hasSprite && hasColor) fail(where, '"sprite"와 "color"는 하나만 적습니다')
  if (hasSprite) {
    const sheet = readString(item, 'sprite', where)
    if (sheet === '') fail(where, '"sprite"가 비어 있습니다')
    return { kind: 'sprite', sheet }
  }
  if (hasColor) return { kind: 'color', color: readString(item, 'color', where) }
  return null
}

// ---------------------------------------------------------------------------
// 런타임 상태와 에셋
// ---------------------------------------------------------------------------

/** 정의 목록 → 런타임 상태 목록. 맵에 들어갈 때 한 번 만든다. */
export function createMapObjects(defs: readonly MapObjectDef[]): MapObject[] {
  return defs.map((def) => ({ def, tileX: def.x, tileY: def.y, facing: def.facing }))
}

/**
 * 정의에 등장하는 스프라이트 시트를 모두 로드한다.
 *
 * 지금 활성이 아닌 페이지의 시트도 미리 로드한다. 게임 중에 스위치가 바뀌어 페이지가 넘어가는 순간
 * 이미지가 아직 없으면 그 오브젝트가 한동안 그려지지 않기 때문이다.
 * 같은 시트를 여러 번 쓰더라도 한 번만 요청하도록 이름을 Set으로 모으고, Promise.all로 동시에 요청한다.
 */
export async function loadObjectSprites(defs: readonly MapObjectDef[]): Promise<SpriteSheets> {
  const names = new Set<string>()
  for (const def of defs) {
    for (const page of def.pages) {
      if (page.appearance?.kind === 'sprite') names.add(page.appearance.sheet)
    }
  }

  const entries = await Promise.all(
    [...names].map(async (name) => [name, await loadImage(`assets/${name}.png`)] as const),
  )
  return new Map(entries)
}

// ---------------------------------------------------------------------------
// 활성 페이지
// ---------------------------------------------------------------------------

/**
 * 조건이 맞는 "마지막" 페이지의 번호. 없으면 -1.
 *
 * 뒤에서부터 찾아서 처음 맞는 것을 고른다 (= 앞에서부터 찾은 마지막과 같고, 일찍 끝난다).
 * 저장하지 않고 부를 때마다 계산한다. 결과를 캐시하면 "상태를 한 번 더 저장"하는 셈이라,
 * 스위치가 바뀐 뒤 캐시를 갱신하는 것을 잊으면 겉모습과 스위치가 어긋난다.
 * 비용은 페이지 수만큼의 조건 판정이다. F2 격자가 화면 칸마다 불러도 지금 규모에서는 무시할 만하다.
 */
export function getActivePageIndex(object: MapObject, isMet: ConditionCheck): number {
  const pages = object.def.pages
  for (let i = pages.length - 1; i >= 0; i--) {
    const condition = pages[i].condition
    if (condition === null || isMet(condition)) return i
  }
  return -1
}

// ---------------------------------------------------------------------------
// 칸 검색 (충돌, 조사)
// ---------------------------------------------------------------------------

/**
 * (x, y) 칸에 "있는" 오브젝트와 그 활성 페이지. 없으면 undefined.
 * 오브젝트가 그 칸에 놓여 있어도 활성 페이지가 없으면 없는 것으로 친다.
 *
 * 배열을 처음부터 훑는 선형 탐색이다. 맵당 오브젝트가 수십 개라 매 프레임 몇 번 불러도 비용이 무시할 만하다.
 * 칸별 인덱스를 두면 더 빠르지만, 오브젝트가 움직일 때마다 인덱스도 함께 고쳐야 하고
 * 둘이 어긋나면 "보이는 곳과 막히는 곳이 다른" 버그가 생긴다. 느려지는 것이 확인되면 그때 바꾼다.
 *
 * 비교하는 값은 런타임 위치(tileX, tileY)다. 같은 칸에 둘 이상 없다는 것은 parseObjects가 보장한다.
 */
export function findObjectAt(
  objects: readonly MapObject[],
  tileX: number,
  tileY: number,
  isMet: ConditionCheck,
): ActiveObject | undefined {
  const object = objects.find((obj) => obj.tileX === tileX && obj.tileY === tileY)
  if (!object) return undefined
  const pageIndex = getActivePageIndex(object, isMet)
  if (pageIndex < 0) return undefined
  return { object, page: object.def.pages[pageIndex], pageIndex }
}

/**
 * (x, y) 칸을 오브젝트가 막고 있는가. 활성 페이지의 solid를 따른다.
 * 열린 문(페이지 solid: false)이나 활성 페이지가 없는 오브젝트는 막지 않는다.
 */
export function isBlockedByObject(
  objects: readonly MapObject[],
  tileX: number,
  tileY: number,
  isMet: ConditionCheck,
): boolean {
  return findObjectAt(objects, tileX, tileY, isMet)?.page.solid ?? false
}

// ---------------------------------------------------------------------------
// 그리기
// ---------------------------------------------------------------------------

/**
 * 오브젝트를 모두 그린다. 위치와 방향은 런타임 상태에서, 겉모습은 활성 페이지에서 읽는다.
 *
 * 활성 페이지 계산은 "읽기"라서 render에서 해도 원칙(render는 상태를 바꾸지 않는다)에 어긋나지 않는다.
 * 컬링은 하지 않는다. 맵당 오브젝트가 수십 개 수준이라 화면 밖 판정을 하는 비용과 차이가 없다.
 * 그리는 순서는 배열 순서다. 스프라이트가 16×16이라 오브젝트끼리 겹치지 않으므로 정렬이 필요 없다.
 */
export function drawMapObjects(
  ctx: CanvasRenderingContext2D,
  objects: readonly MapObject[],
  sheets: SpriteSheets,
  isMet: ConditionCheck,
): void {
  for (const obj of objects) {
    const pageIndex = getActivePageIndex(obj, isMet)
    if (pageIndex < 0) continue
    const appearance = obj.def.pages[pageIndex].appearance
    if (!appearance) continue

    const x = obj.tileX * TILE_SIZE
    const y = obj.tileY * TILE_SIZE
    switch (appearance.kind) {
      case 'sprite': {
        // loadObjectSprites가 모든 페이지의 시트를 로드했으므로 반드시 있다.
        const sheet = sheets.get(appearance.sheet)
        if (!sheet) continue
        // NPC는 이동하지 않으므로 항상 서 있는 프레임
        drawCharacterFrame(ctx, sheet, x, y, obj.facing, FRAME_STAND)
        break
      }
      case 'color':
        ctx.fillStyle = appearance.color
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE)
        break
    }
  }
}
