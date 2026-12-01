/**
 * 맵 오브젝트: NPC, 표지판, 상자처럼 맵 위에 놓이는 물체.
 *
 * 핵심 개념: "정의"와 "런타임 상태"를 나눈다.
 *
 *   MapObjectDef  맵 JSON에서 만든 "처음 모습". 로드한 뒤에는 아무도 바꾸지 않는다 (readonly).
 *   MapObject     게임 중의 "지금 모습". 바뀔 수 있는 값(위치, 방향)만 가지고, 나머지는 def를 통해 읽는다.
 *
 * 왜 나누는가:
 * 말을 걸면 NPC가 돌아본다(4-3). 이 변화를 정의에 직접 쓰면 "처음에 어느 쪽을 보고 있었는지"가 사라진다.
 * 맵에 다시 들어올 때 초기화하거나(Phase 7) 세이브에 "바뀐 것만" 저장하려면(Phase 8) 원본이 남아 있어야 한다.
 *
 * 경계 규칙:
 *  - "어디에 있는가, 어느 쪽을 보는가"는 반드시 런타임(MapObject)에서 읽는다.
 *  - "무엇인가"(겉모습, solid)는 게임 중에 바뀌지 않는 속성이라 def를 통해 읽는다.
 *  - 정의(MapObjectDef)를 받는 함수는 parseObjects, createMapObjects, loadObjectSprites 셋뿐이다.
 *    그리기(그리고 4-2의 충돌, 4-3의 조사)는 MapObject만 받으므로, 실수로 초기 위치로 판정할 수 없다.
 *
 * 이 모듈은 tilemap.ts를 import하지 않는다 (tilemap이 이 모듈을 import한다. 반대로도 하면 순환이 된다).
 * 그래서 parseObjects는 TileMap 대신 맵 크기를 숫자로 받는다.
 */

import { loadImage } from './assets.ts'
import { drawCharacterFrame, FRAME_STAND } from './characterSprite.ts'
import { TILE_SIZE } from './constants.ts'
import { type Direction, isDirection } from './direction.ts'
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
 * kind로 구분되므로 "둘 다 있음", "둘 다 없음" 같은 잘못된 상태를 타입으로 표현할 수 없고,
 * switch (kind)로 분기하면 각 분기 안에서 TypeScript가 필드를 정확히 안다.
 */
export type Appearance =
  | { readonly kind: 'sprite'; readonly sheet: string }
  | { readonly kind: 'color'; readonly color: string }

/** 오브젝트 정의 (맵 JSON, 읽기 전용) */
export interface MapObjectDef {
  /** 맵 안에서 고유. 이후 스위치(Phase 6)와 세이브(Phase 8)가 이 값을 키로 쓴다. */
  readonly id: string
  /** 초기 위치 (타일 좌표) */
  readonly x: number
  readonly y: number
  /** 초기 방향. sprite 오브젝트에서만 의미가 있다. */
  readonly facing: Direction
  readonly appearance: Appearance
  /** 이 칸을 막는가 (4-2에서 충돌에 사용) */
  readonly solid: boolean
  /**
   * 조사하면 보여줄 대사. 원소 하나가 한 페이지, 페이지 안의 줄바꿈은 '
'. 대사가 없으면 null.
   * Phase 5의 임시 형식이다. Phase 6에서 이벤트 명령("대사 표시")으로 흡수된다.
   */
  readonly message: readonly string[] | null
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

/** 시트 이름 → 로드된 이미지 */
export type SpriteSheets = ReadonlyMap<string, HTMLImageElement>

// ---------------------------------------------------------------------------
// JSON 검증
// ---------------------------------------------------------------------------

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
  const occupied = new Map<string, string>() // "x,y" → id

  raw.forEach((item: unknown, index) => {
    let where = `${source} objects[${index}]`
    if (!isObject(item)) fail(where, '객체여야 합니다')

    const id = readString(item, 'id', where)
    if (id === '') fail(where, '"id"가 비어 있습니다')
    where = `${where} "${id}"`
    if (ids.has(id)) fail(where, `id "${id}"가 중복됩니다`)
    ids.add(id)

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
    // 반대로 solid는 필수다. 빠뜨렸을 때 "NPC를 통과하는" 버그는 조용히 생긴다.
    let facing: Direction = 'down'
    if (item['facing'] !== undefined) {
      if (!isDirection(item['facing'])) {
        fail(where, '"facing"은 "up", "down", "left", "right" 중 하나여야 합니다')
      }
      facing = item['facing']
    }

    defs.push({
      id,
      x,
      y,
      facing,
      appearance: readAppearance(item, where),
      solid: readBoolean(item, 'solid', where),
      message: readMessage(item, where),
    })
  })

  return defs
}

/**
 * "message": ["페이지1", "페이지2
둘째 줄"] 을 읽는다. 없으면 null.
 *
 * message는 선택 필드다. 빠뜨리면 "말이 없다"는 것이 화면에서 바로 보이므로 조용한 버그가 아니다.
 * 여기서는 JSON 모양만 본다. 줄 수와 폭이 창에 들어가는지는 창을 아는 dialogue.ts가 폰트 로드 뒤에 확인한다.
 */
function readMessage(item: JsonObject, where: string): string[] | null {
  const value = item['message']
  if (value === undefined) return null
  if (!Array.isArray(value) || value.length === 0) {
    fail(where, '"message"는 비어 있지 않은 문자열 배열이어야 합니다 (대사가 없으면 필드를 빼세요)')
  }
  return value.map((page: unknown, index) => {
    if (typeof page !== 'string' || page.trim() === '') {
      fail(where, `"message"[${index}]는 비어 있지 않은 문자열이어야 합니다`)
    }
    return page
  })
}

/** JSON의 평면 필드 sprite / color 중 정확히 하나를 판별 유니온으로 바꾼다 */
function readAppearance(item: JsonObject, where: string): Appearance {
  const hasSprite = item['sprite'] !== undefined
  const hasColor = item['color'] !== undefined
  if (hasSprite === hasColor) {
    fail(where, '"sprite"와 "color" 중 정확히 하나만 있어야 합니다')
  }
  if (hasSprite) {
    const sheet = readString(item, 'sprite', where)
    if (sheet === '') fail(where, '"sprite"가 비어 있습니다')
    return { kind: 'sprite', sheet }
  }
  return { kind: 'color', color: readString(item, 'color', where) }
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
 * 어떤 이미지가 필요한지는 맵을 읽어야 알 수 있다 (타일셋 로딩과 같은 구조: 맵 → 그다음 요청).
 * 같은 시트를 쓰는 NPC가 여러 명이어도 한 번만 요청하도록 이름을 Set으로 모은다.
 * 서로 의존하지 않으므로 Promise.all로 동시에 요청한다. 하나라도 없으면 경로가 담긴 에러로 실패한다.
 */
export async function loadObjectSprites(defs: readonly MapObjectDef[]): Promise<SpriteSheets> {
  const names = new Set<string>()
  for (const def of defs) {
    if (def.appearance.kind === 'sprite') names.add(def.appearance.sheet)
  }

  const entries = await Promise.all(
    [...names].map(async (name) => [name, await loadImage(`assets/${name}.png`)] as const),
  )
  return new Map(entries)
}

// ---------------------------------------------------------------------------
// 칸 검색 (충돌, 조사)
// ---------------------------------------------------------------------------

/**
 * (x, y) 칸에 있는 오브젝트. 없으면 undefined.
 *
 * 배열을 처음부터 훑는 선형 탐색이다. 맵당 오브젝트가 수십 개라 매 프레임 몇 번 불러도 비용이 무시할 만하다.
 * 칸별 인덱스(Map<"x,y", 오브젝트>)를 두면 더 빠르지만, 오브젝트가 움직일 때마다 인덱스도 함께 고쳐야 하고
 * 둘이 어긋나면 "보이는 곳과 막히는 곳이 다른" 버그가 생긴다. 느려지는 것이 확인되면 그때 바꾼다.
 *
 * 비교하는 값은 런타임 위치(tileX, tileY)다. 정의의 초기 위치(def.x, def.y)가 아니다.
 * 같은 칸에 둘 이상 없다는 것은 parseObjects가 로드할 때 보장한다.
 */
export function findObjectAt(
  objects: readonly MapObject[],
  tileX: number,
  tileY: number,
): MapObject | undefined {
  return objects.find((obj) => obj.tileX === tileX && obj.tileY === tileY)
}

/**
 * (x, y) 칸을 오브젝트가 막고 있는가.
 * 오브젝트가 있어도 solid가 false면(바닥 스위치 같은 것) 막지 않는다.
 */
export function isBlockedByObject(
  objects: readonly MapObject[],
  tileX: number,
  tileY: number,
): boolean {
  return findObjectAt(objects, tileX, tileY)?.def.solid ?? false
}

// ---------------------------------------------------------------------------
// 그리기
// ---------------------------------------------------------------------------

/**
 * 오브젝트를 모두 그린다. 위치와 방향은 런타임 상태(tileX, tileY, facing)에서 읽는다.
 *
 * 컬링은 하지 않는다. 맵당 오브젝트가 수십 개 수준이라 화면 밖 판정을 하는 비용과 차이가 없다.
 * 그리는 순서는 배열 순서다. 스프라이트가 16×16이라 오브젝트끼리 겹치지 않으므로 정렬이 필요 없다.
 */
export function drawMapObjects(
  ctx: CanvasRenderingContext2D,
  objects: readonly MapObject[],
  sheets: SpriteSheets,
): void {
  for (const obj of objects) {
    const x = obj.tileX * TILE_SIZE
    const y = obj.tileY * TILE_SIZE
    const appearance = obj.def.appearance

    switch (appearance.kind) {
      case 'sprite': {
        // loadObjectSprites가 정의의 모든 시트를 로드했으므로 반드시 있다.
        const sheet = sheets.get(appearance.sheet)
        if (!sheet) continue
        // NPC는 이동하지 않으므로(Phase 4 범위) 항상 서 있는 프레임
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
