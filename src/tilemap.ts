/**
 * 타일맵: 데이터 구조, JSON 검증, 렌더링.
 *
 * 맵 데이터는 "정적 데이터"다. 로드한 뒤에는 읽기만 하고 수정하지 않는다.
 * (게임 중에 바뀌는 값은 나중에 GameState에 둔다)
 */

import { loadJson } from './assets.ts'
import { TILE_SIZE } from './constants.ts'

// ---------------------------------------------------------------------------
// 타입
// ---------------------------------------------------------------------------

/** 타일 한 종류의 정의. 지금은 색만 있고, Phase 3에서 통행 가능 여부, 이후 이미지 영역이 추가된다. */
export interface TileDef {
  id: number
  name: string
  color: string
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

/** 맵 전체의 픽셀 크기 (월드 크기) */
export function getMapPixelSize(map: TileMap): { width: number; height: number } {
  return { width: map.width * TILE_SIZE, height: map.height * TILE_SIZE }
}

// ---------------------------------------------------------------------------
// 렌더링
// ---------------------------------------------------------------------------

/**
 * 레이어 하나를 그린다. 지금은 맵 전체를 그린다.
 * (화면에 보이는 칸만 그리는 최적화는 카메라를 만드는 단계에서 추가한다)
 */
export function drawLayer(
  ctx: CanvasRenderingContext2D,
  map: TileMap,
  layer: TileLayer,
  tileset: Tileset,
): void {
  for (let tileY = 0; tileY < map.height; tileY++) {
    for (let tileX = 0; tileX < map.width; tileX++) {
      const id = getTileId(map, layer, tileX, tileY)
      if (id === 0) continue

      // parseMap에서 모든 id가 타일셋에 있는지 검사했으므로 여기서는 반드시 존재한다.
      const tile = tileset.tiles.get(id)
      if (!tile) continue

      // 타일 좌표 → 월드 픽셀 좌표
      ctx.fillStyle = tile.color
      ctx.fillRect(tileX * TILE_SIZE, tileY * TILE_SIZE, TILE_SIZE, TILE_SIZE)
    }
  }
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
