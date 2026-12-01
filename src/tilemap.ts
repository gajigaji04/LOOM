/**
 * 타일맵: 데이터 구조, JSON 검증, 렌더링.
 *
 * 맵 데이터는 "정적 데이터"다. 로드한 뒤에는 읽기만 하고 수정하지 않는다.
 * (게임 중에 바뀌는 값은 나중에 GameState에 둔다)
 */

import { loadJson } from './assets.ts'
import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from './constants.ts'

// ---------------------------------------------------------------------------
// 타입
// ---------------------------------------------------------------------------

/** 타일 한 종류의 정의. 이후 이미지 영역이 추가된다. */
export interface TileDef {
  id: number
  name: string
  color: string
  /**
   * 이 타일 위로 걸어갈 수 있는가. lower 레이어의 타일만 의미가 있다.
   * upper 레이어(잎, 아치)는 "머리 위"에 있으므로 통행 판정에 쓰지 않는다.
   */
  passable: boolean
}

export interface Tileset {
  name: string
  /** id → 타일 정의. 배열이 아니라 Map인 이유: id가 1부터 시작하고 중간이 비어 있을 수도 있다. */
  tiles: Map<number, TileDef>
}

/**
 * 타일 id가 담긴 1차원 배열. 길이는 width × height.
 * (x, y) 칸의 값은 data[y * width + x]에 있다. 0은 "빈 칸"(아무것도 그리지 않음).
 */
export type TileLayer = number[]

export interface TileMap {
  name: string
  /** 가로 칸 수 */
  width: number
  /** 세로 칸 수 */
  height: number
  tilesetName: string
  /** 캐릭터보다 먼저(아래에) 그리는 레이어: 땅, 벽 */
  lower: TileLayer
  /** 캐릭터보다 나중에(위에) 그리는 레이어: 지붕, 나무 윗부분 */
  upper: TileLayer
}

// ---------------------------------------------------------------------------
// 로딩
// ---------------------------------------------------------------------------

/**
 * 맵과 그 맵이 쓰는 타일셋을 로드한다.
 *
 * 두 파일을 동시에(Promise.all) 요청할 수 없다. 어떤 타일셋이 필요한지는 맵 파일을 읽어야 알 수 있기 때문이다.
 * 이렇게 "앞의 결과가 있어야 다음 요청을 알 수 있는" 로딩은 순서대로 await한다.
 */
export async function loadMap(mapName: string): Promise<{ map: TileMap; tileset: Tileset }> {
  const mapPath = `data/maps/${mapName}.json`
  const rawMap = await loadJson(mapPath)

  const tilesetName = readTilesetName(rawMap, mapPath)
  const tilesetPath = `data/tilesets/${tilesetName}.json`
  const tileset = parseTileset(await loadJson(tilesetPath), tilesetPath)

  const map = parseMap(rawMap, tileset, mapPath)
  return { map, tileset }
}

// ---------------------------------------------------------------------------
// 좌표 변환
// ---------------------------------------------------------------------------

/** (x, y) 칸의 타일 id. 맵 밖이면 0(빈 칸)을 돌려준다. */
export function getTileId(map: TileMap, layer: TileLayer, tileX: number, tileY: number): number {
  if (tileX < 0 || tileY < 0 || tileX >= map.width || tileY >= map.height) {
    return 0
  }
  return layer[tileY * map.width + tileX]
}

/**
 * (x, y) 칸을 걸어서 지나갈 수 있는가. 타일 충돌 판정의 전부다.
 *
 * - 맵 밖: 불가
 * - lower 레이어가 빈 칸(0): 불가 (밟을 땅이 없다)
 * - lower 타일의 passable 값을 따른다
 * - upper 레이어는 보지 않는다
 *
 * 칸 단위 이동에서는 충돌 판정이 "이동하기 전에 목표 칸을 한 번 묻는 것"으로 끝난다.
 * 픽셀 단위 이동처럼 겹친 뒤에 밀어내는 계산(충돌 해소)이 필요 없다.
 */
export function isPassable(map: TileMap, tileset: Tileset, tileX: number, tileY: number): boolean {
  if (tileX < 0 || tileY < 0 || tileX >= map.width || tileY >= map.height) {
    return false
  }
  const id = getTileId(map, map.lower, tileX, tileY)
  if (id === 0) {
    return false
  }
  return tileset.tiles.get(id)?.passable ?? false
}

/** 맵 전체의 픽셀 크기 (월드 크기) */
export function getMapPixelSize(map: TileMap): { width: number; height: number } {
  return { width: map.width * TILE_SIZE, height: map.height * TILE_SIZE }
}

// ---------------------------------------------------------------------------
// 렌더링
// ---------------------------------------------------------------------------

/**
 * 레이어 하나를 그린다. 화면에 보이는 칸만 그린다 (컬링, culling).
 *
 * view: 화면 왼쪽 위가 가리키는 월드 픽셀 좌표 (= 카메라 위치).
 * camera.ts의 Camera를 직접 import하지 않고 {x, y} 모양만 받는다. 타일맵은 카메라 모듈을 몰라도 된다.
 *
 * 반환값: 실제로 그린 칸 수 (디버그 확인용)
 *
 * 화면 밖 칸을 그려도 결과 화면은 같다. Canvas가 알아서 잘라내기 때문이다.
 * 하지만 그리기 명령 자체는 실행되므로, 100×100 맵이면 매 프레임 10,000번 중 대부분이 낭비다.
 */
export function drawLayer(
  ctx: CanvasRenderingContext2D,
  map: TileMap,
  layer: TileLayer,
  tileset: Tileset,
  view: { x: number; y: number },
): number {
  // 화면에 걸치는 타일 범위. 화면 경계에 반쯤 걸친 칸도 그려야 하므로 시작은 내림, 끝은 올림.
  // 맵 범위 밖으로 나가지 않게 자른다.
  const startX = Math.max(0, Math.floor(view.x / TILE_SIZE))
  const startY = Math.max(0, Math.floor(view.y / TILE_SIZE))
  const endX = Math.min(map.width, Math.ceil((view.x + SCREEN_WIDTH) / TILE_SIZE))
  const endY = Math.min(map.height, Math.ceil((view.y + SCREEN_HEIGHT) / TILE_SIZE))

  let drawn = 0
  for (let tileY = startY; tileY < endY; tileY++) {
    for (let tileX = startX; tileX < endX; tileX++) {
      const id = getTileId(map, layer, tileX, tileY)
      if (id === 0) continue

      // parseMap에서 모든 id가 타일셋에 있는지 검사했으므로 여기서는 반드시 존재한다.
      const tile = tileset.tiles.get(id)
      if (!tile) continue

      // 타일 좌표 → 월드 픽셀 좌표
      ctx.fillStyle = tile.color
      ctx.fillRect(tileX * TILE_SIZE, tileY * TILE_SIZE, TILE_SIZE, TILE_SIZE)
      drawn++
    }
  }
  return drawn
}

// ---------------------------------------------------------------------------
// JSON 검증
//
// loadJson은 unknown을 돌려준다. 여기서 모양을 하나씩 확인하고 타입이 붙은 값을 만든다.
// 잘못된 파일이면 "어느 파일의 어느 필드가 왜 틀렸는지" 메시지와 함께 즉시 실패한다.
// 맵을 손으로 작성하는 동안(Phase 9까지) 이 메시지가 가장 많이 보게 될 에러다.
// ---------------------------------------------------------------------------

type JsonObject = Record<string, unknown>

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function fail(source: string, message: string): never {
  throw new Error(`${source}: ${message}`)
}

function readString(obj: JsonObject, key: string, source: string): string {
  const value = obj[key]
  if (typeof value !== 'string') fail(source, `"${key}"는 문자열이어야 합니다`)
  return value
}

function readBoolean(obj: JsonObject, key: string, source: string): boolean {
  const value = obj[key]
  if (typeof value !== 'boolean') fail(source, `"${key}"는 true 또는 false여야 합니다`)
  return value
}

function readPositiveInt(obj: JsonObject, key: string, source: string): number {
  const value = obj[key]
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    fail(source, `"${key}"는 1 이상의 정수여야 합니다`)
  }
  return value
}

export function parseTileset(raw: unknown, source: string): Tileset {
  if (!isObject(raw)) fail(source, '최상위 값은 객체여야 합니다')

  const name = readString(raw, 'name', source)
  const rawTiles = raw['tiles']
  if (!Array.isArray(rawTiles)) fail(source, '"tiles"는 배열이어야 합니다')

  const tiles = new Map<number, TileDef>()
  rawTiles.forEach((rawTile: unknown, index) => {
    const where = `${source} tiles[${index}]`
    if (!isObject(rawTile)) fail(where, '객체여야 합니다')

    const id = readPositiveInt(rawTile, 'id', where)
    if (tiles.has(id)) fail(where, `id ${id}가 중복됩니다`)

    tiles.set(id, {
      id,
      name: readString(rawTile, 'name', where),
      color: readString(rawTile, 'color', where),
      // 기본값(true)을 두지 않고 필수로 받는다.
      // 기본값이 있으면 벽 타일에 passable을 빠뜨렸을 때 "벽을 뚫고 지나가는" 버그가 조용히 생긴다.
      passable: readBoolean(rawTile, 'passable', where),
    })
  })

  return { name, tiles }
}

function readLayer(
  layers: JsonObject,
  key: string,
  width: number,
  height: number,
  tileset: Tileset,
  source: string,
): TileLayer {
  const where = `${source} layers.${key}`
  const value = layers[key]
  if (!Array.isArray(value)) fail(where, '배열이어야 합니다')

  if (value.length !== width * height) {
    fail(where, `길이가 ${value.length}입니다. width × height = ${width * height}여야 합니다`)
  }

  value.forEach((id: unknown, index) => {
    // 에러 메시지에는 인덱스 대신 (x, y)를 보여준다. JSON을 손으로 고칠 때 찾기 쉽다.
    const x = index % width
    const y = Math.floor(index / width)
    if (typeof id !== 'number' || !Number.isInteger(id) || id < 0) {
      fail(where, `(${x}, ${y})의 값은 0 이상의 정수여야 합니다`)
    }
    if (id !== 0 && !tileset.tiles.has(id)) {
      fail(where, `(${x}, ${y})의 타일 id ${id}가 타일셋 "${tileset.name}"에 없습니다`)
    }
  })

  return value as TileLayer
}

/** 맵의 타일셋 이름만 먼저 읽는다. 맵을 검증하려면 타일셋이 필요하기 때문이다. */
export function readTilesetName(raw: unknown, source: string): string {
  if (!isObject(raw)) fail(source, '최상위 값은 객체여야 합니다')
  return readString(raw, 'tileset', source)
}

export function parseMap(raw: unknown, tileset: Tileset, source: string): TileMap {
  if (!isObject(raw)) fail(source, '최상위 값은 객체여야 합니다')

  const width = readPositiveInt(raw, 'width', source)
  const height = readPositiveInt(raw, 'height', source)

  const layers = raw['layers']
  if (!isObject(layers)) fail(source, '"layers"는 객체여야 합니다')

  return {
    name: readString(raw, 'name', source),
    width,
    height,
    tilesetName: readString(raw, 'tileset', source),
    lower: readLayer(layers, 'lower', width, height, tileset, source),
    upper: readLayer(layers, 'upper', width, height, tileset, source),
  }
}
