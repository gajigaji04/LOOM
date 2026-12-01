/**
 * 월드: 게임에 있는 모든 맵의 정적 데이터 (읽기 전용).
 *
 * system.json "maps"에 선언된 맵을 시작할 때 "전부" 미리 로드하고 검사한다.
 * database가 ID 선언의 묶음이라면, world는 맵 데이터의 묶음이다. 둘 다 게임 중에 바뀌지 않는다.
 *
 * 왜 전부 미리 로드하는가 (게임 중에 필요할 때 로드하는 대신):
 *  1) 검사를 시작할 때 전부 할 수 있다. 맵 B의 대사가 창을 넘거나 스위치 이름이 틀렸다면,
 *     "맵 B에 처음 들어가는 순간"이 아니라 게임을 켜는 순간 알 수 있다 (Phase 6의 "실행 전에 전부 검사"와 같은 원칙).
 *  2) 게임 중 비동기 처리가 없다. 맵 이동(7-2)이 fetch를 기다리는 동안의 상태를 따로 만들 필요가 없다.
 * 이 프로젝트의 게임(Phase 9)은 맵이 몇 개뿐이라 메모리 부담이 없다. 맵이 수십 개가 되면 그때 바꾼다.
 *
 * 게임 중에 바뀌는 것(오브젝트 위치·방향)은 여기 없다. 맵에 들어갈 때 main이 정의로부터 새로 만든다.
 */

import type { Database } from './database.ts'
import { checkPagesFit } from './dialogue.ts'
import { checkCommandRefs, checkConditionRefs, forEachCommand } from './events.ts'
import { loadObjectSprites, type SpriteSheets } from './mapObjects.ts'
import { isPassable, loadMap, type TileMap, type Tileset } from './tilemap.ts'
import { fail } from './validate.ts'

/** 맵 하나와 그 맵이 쓰는 타일셋 */
export interface MapData {
  readonly map: TileMap
  readonly tileset: Tileset
}

export interface World {
  /** 맵 ID → 데이터. 선언(db.maps)에 있는 맵이 전부 들어 있다. */
  readonly maps: ReadonlyMap<string, MapData>
  /** 모든 맵의 오브젝트가 쓰는 스프라이트 시트 (어느 맵에 들어가도 이미 로드되어 있다) */
  readonly sheets: SpriteSheets
}

/**
 * 선언된 맵을 모두 로드한다. 맵끼리는 서로 의존하지 않으므로 동시에(Promise.all) 요청한다.
 *
 * 스프라이트 시트는 맵을 읽어야 어떤 이미지가 필요한지 알 수 있으므로 맵 로딩 "다음에" 요청한다.
 * 여러 맵이 같은 타일셋을 쓰면 타일셋 파일을 맵마다 한 번씩 읽는다. 브라우저 캐시가 있고 파일이 작아서 그대로 둔다.
 */
export async function loadWorld(db: Database): Promise<World> {
  const ids = [...db.maps]
  const loaded = await Promise.all(ids.map((id) => loadMap(id)))
  const maps = new Map(ids.map((id, i) => [id, loaded[i]] as const))

  const sheets = await loadObjectSprites(loaded.flatMap(({ map }) => map.objects))
  return { maps, sheets }
}

/** 맵 ID로 데이터를 찾는다. 선언되지 않은 ID는 예외 (검사를 거쳤다면 생기지 않는다) */
export function getMapData(world: World, mapId: string): MapData {
  const data = world.maps.get(mapId)
  if (!data) throw new Error(`알 수 없는 맵 ID: "${mapId}"`)
  return data
}

/**
 * 월드 전체를 "실행하기 전에" 검사한다. 하나라도 틀리면 위치가 담긴 에러로 멈춘다.
 * 대사 폭은 폰트로 재야 하므로, 폰트 로드가 끝난 뒤에 부른다.
 *
 * 모든 맵, 모든 오브젝트, 모든 페이지, 명령 트리의 모든 분기를 본다.
 * 지금 활성이 아닌 페이지나 실행되지 않을 분기도 언젠가 실행될 수 있기 때문이다.
 *  1) ID 참조: 스위치·변수·아이템 ID가 선언(database)에 있는가
 *  2) 대사 폭: 창에 들어가는가
 *  3) 시작 위치: 맵 안이고 걸을 수 있는 칸인가
 */
export function checkWorld(world: World, db: Database): void {
  for (const [mapId, { map }] of world.maps) {
    for (const def of map.objects) {
      def.pages.forEach((page, index) => {
        const source = `data/maps/${mapId}.json objects "${def.id}" pages[${index}]`
        if (page.condition) checkConditionRefs(page.condition, db, `${source} condition`)
        if (!page.commands) return
        checkCommandRefs(page.commands, db, source)
        forEachCommand(page.commands, 'commands', (command, path) => {
          if (command.type === 'text') checkPagesFit(command.pages, `${source} ${path} pages`)
          // 맵 선언 여부는 checkCommandRefs가 이미 봤다. 여기서는 도착 칸을 본다 (맵 데이터가 있어야 알 수 있다).
          if (command.type === 'transfer') {
            checkWalkable(world, command.map, command.x, command.y, `${source} ${path}`)
          }
        })
      })
    }
  }

  const { start } = db
  checkWalkable(world, start.map, start.x, start.y, 'data/system.json "start"')
}

/**
 * 플레이어를 "놓는" 칸(시작 위치, 맵 이동 도착 칸)이 맵 안이고 걸을 수 있는 타일인가.
 * 벽 속이나 맵 밖에 놓이면 움직일 수 없다.
 * 오브젝트가 있는지는 보지 않는다. 오브젝트는 페이지에 따라 생기고 사라지므로 시작할 때 판단할 수 없다.
 */
function checkWalkable(world: World, mapId: string, x: number, y: number, where: string): void {
  if (!isWalkable(world, mapId, x, y)) {
    fail(
      where,
      `(${x}, ${y})는 맵 "${mapId}"에서 걸을 수 있는 칸이 아닙니다 (맵 밖이거나 통행 불가 타일)`,
    )
  }
}

/**
 * 플레이어를 이 칸에 놓을 수 있는가 (맵 안 + 통행 가능 타일). 시작 위치·이동 도착 칸 검사와 세이브 불러오기(8)가 같은 기준을 쓴다.
 * 선언되지 않은 맵이면 false (세이브에는 무엇이든 들어 있을 수 있으므로 예외 대신).
 */
export function isWalkable(world: World, mapId: string, x: number, y: number): boolean {
  const data = world.maps.get(mapId)
  return data !== undefined && isPassable(data.map, data.tileset, x, y)
}
