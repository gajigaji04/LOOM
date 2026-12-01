import { loadFont, loadImage } from './assets.ts'
import { isSoundEnabled, playBlip, setSoundEnabled } from './audio.ts'
import { createCamera, followTarget } from './camera.ts'
import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from './constants.ts'
import {
  type BlockReason,
  drawGrid,
  initDebug,
  isGridVisible,
  isStatePanelVisible,
  recordFrame,
  showDebug,
  toggleGrid,
  toggleStatePanel,
} from './debug.ts'
import { loadDatabase } from './database.ts'
import {
  checkCondition,
  createGameState,
  describeGameState,
  type GameState,
  getItemCount,
} from './gameState.ts'
import { endInputFrame, initInput, isHeld, isPressed } from './input.ts'
import { startLoop } from './loop.ts'
import {
  type Dialogue,
  drawDialogue,
  openDialogue,
  pageCharAt,
  pageCharCount,
  updateDialogue,
  visibleCharCount,
} from './dialogue.ts'
import { DIRECTION_VECTORS, type Direction, oppositeDirection } from './direction.ts'
import type { Condition } from './events.ts'
import {
  describeInterpreter,
  type Interpreter,
  startInterpreter,
  stepInterpreter,
} from './interpreter.ts'
import {
  createMapObjects,
  drawMapObjects,
  findObjectAt,
  isBlockedByObject,
  type MapObject,
} from './mapObjects.ts'
import {
  describeMenu,
  drawMenu,
  type Menu,
  type MenuItemLine,
  openMenu,
  updateMenu,
} from './menu.ts'
import { FONT_FAMILY, FONT_PATH } from './pixelText.ts'
import { drawPlayer, getPixelPosition, placePlayer, updatePlayer } from './player.ts'
import {
  drawLayer,
  getMapPixelSize,
  getTileId,
  isPassable,
  type TileLayer,
  type TileMap,
  type Tileset,
} from './tilemap.ts'
import {
  drawTransition,
  startTransition,
  type Transition,
  transitionAlpha,
  updateTransition,
} from './transition.ts'
import { hasSave, parseSaveData, readSave, toSaveData, writeSave } from './saveData.ts'
import { loadSettings, saveSettings } from './settings.ts'
import { describeTitle, drawTitle, openTitle, setTitleMessage, type Title, updateTitle } from './title.ts'
import { checkWorld, getMapData, isWalkable, loadWorld } from './world.ts'

// querySelector와 getContext는 null을 반환할 수 있다.
// 함수 안에서 한 번 확인하고 null이 아닌 타입으로 돌려주면, 이후 코드는 null 검사가 필요 없다.
function getCanvas(): HTMLCanvasElement {
  const canvas = document.querySelector<HTMLCanvasElement>('#screen')
  if (!canvas) {
    throw new Error('#screen 캔버스를 찾을 수 없습니다')
  }
  return canvas
}

function getContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('2D 컨텍스트를 만들 수 없습니다')
  }
  return ctx
}

const canvas = getCanvas()
const ctx = getContext(canvas)

// 캔버스 "안에서" 이미지를 확대/축소해 그릴 때 픽셀을 보간하지 않는다.
// (CSS의 image-rendering: pixelated는 캔버스 "전체"를 화면에 확대할 때 적용되는 별개의 설정이다)
// 주의: canvas.width/height를 다시 설정하면 컨텍스트 상태가 초기화되어 이 값도 되돌아간다.
ctx.imageSmoothingEnabled = false

/**
 * 창 크기에 들어가는 가장 큰 "정수 배율"로 캔버스의 표시 크기와 위치를 정한다.
 *
 * 계산을 CSS 픽셀이 아니라 물리 픽셀(device pixel) 기준으로 하는 이유:
 * Windows 디스플레이 배율이 125%라면 CSS 1px = 물리 픽셀 1.25개다.
 * CSS 기준으로 3배(960px)를 맞춰도 물리 픽셀로는 3.75배가 되어 픽셀 크기가 들쭉날쭉해진다.
 * 그래서 물리 픽셀 기준으로 정수 배율을 구한 뒤, CSS 크기로 되돌려 환산한다.
 */
function fitCanvas(canvas: HTMLCanvasElement): number {
  const dpr = window.devicePixelRatio || 1

  const availableWidth = window.innerWidth * dpr
  const availableHeight = window.innerHeight * dpr

  const scale = Math.max(
    1,
    Math.floor(Math.min(availableWidth / SCREEN_WIDTH, availableHeight / SCREEN_HEIGHT)),
  )

  const displayWidth = SCREEN_WIDTH * scale
  const displayHeight = SCREEN_HEIGHT * scale

  // 가운데 정렬 위치도 물리 픽셀 경계에 맞춘다 (반 픽셀 위치에 놓이면 경계가 번진다)
  const left = Math.floor((availableWidth - displayWidth) / 2)
  const top = Math.floor((availableHeight - displayHeight) / 2)

  canvas.style.width = `${displayWidth / dpr}px`
  canvas.style.height = `${displayHeight / dpr}px`
  canvas.style.left = `${left / dpr}px`
  canvas.style.top = `${top / dpr}px`

  return scale
}

// 현재 배율. 디버그 표시용.
let currentScale = 1

function onResize(): void {
  currentScale = fitCanvas(canvas)
}

window.addEventListener('resize', onResize)
onResize()

// ---------------------------------------------------------------------------
// 게임 상태
// ---------------------------------------------------------------------------

// 상태는 "얼마나 오래 사는가"로 나눠 둔다 (7-1).
//   게임 내내:   gameState (스위치·변수·아이템, 현재 맵 ID, 플레이어) — 세이브 단위. 타이틀에서 고른 뒤 startGame이 만든다.
//   정적 데이터: database, world (모든 맵) — 읽기 전용
//   현재 맵 동안: session — 맵에 들어갈 때마다 새로 만든다
//   잠깐:        dialogue, interpreter, transition, menu — 실행 중에는 세이브하지 않는다

/**
 * 지금 있는 맵의 세션. 맵·타일셋은 world의 정적 데이터를 "가리키기만" 하고,
 * 오브젝트 런타임(위치·방향)은 들어올 때마다 정의로부터 새로 만든다.
 * 그래서 맵을 나갔다 다시 들어오면 NPC 방향 같은 값은 처음으로 돌아간다. 상자가 열린 것 같은 "진행"은
 * 스위치에 있으므로(조건부 페이지) 잃지 않는다.
 */
interface MapSession {
  readonly mapId: string
  readonly map: TileMap
  readonly tileset: Tileset
  readonly objects: MapObject[]
}

function createSession(mapId: string): MapSession {
  const { map, tileset } = getMapData(world, mapId)
  return { mapId, map, tileset, objects: createMapObjects(map.objects) }
}

// 게임 상태와 지금 맵 세션. 타이틀에서 고른 뒤(startGame) 처음 생기고, session은 맵 이동(enterMap)에서 바뀐다.
//
// 타이틀 동안에는 둘 다 "아직 없다". 그래도 null을 허용하는 타입으로 두지 않았다 (8-2 결정 1).
// 그러면 게임 코드 수십 곳에 null 검사가 붙는데, 실제로 없는 때는 타이틀뿐이다.
// 대신 update·render 맨 앞의 "타이틀이면 타이틀만 하고 끝" 분기 하나가, 타이틀 동안 이 둘을 읽는 코드가 돌지 않게 막는다.
// (입력 잠금을 분기 하나로 한 것과 같은 방식. 이 분기를 지나 이 둘을 읽으면 undefined 오류로 바로 드러난다)
let gameState: GameState
let session: MapSession

// 타이틀 화면. 있으면 게임은 아직 시작 전이다. 시작 순서에서 열고, 게임을 시작하면 null.
let title: Title | null = null

/**
 * 게임을 시작한다: 이 GameState로 맵 세션을 만들고 타이틀을 닫는다.
 * 새 게임과 이어하기가 이 함수 하나를 쓴다. 다른 점은 "어떤 GameState를 넘기는가"뿐이다
 * (새 게임 = createGameState, 이어하기 = 세이브를 검증해 만든 상태). 이것이 7-1에서 상태를 GameState 하나로 모은 이유다.
 */
function startGame(state: GameState): void {
  gameState = state
  session = createSession(state.mapId)
  title = null
}

/**
 * 세이브를 읽고 검증해 GameState를 만든다. 실패하면 null (이유는 콘솔에).
 * 화면에는 짧은 문구만 띄운다 (8-2 결정 4). 이유 문장은 개발자용이라 길고, 맵 좌표 같은 내용이 들어 있다.
 */
function loadSavedGame(): GameState | null {
  try {
    const raw = readSave()
    // 타이틀을 연 뒤에 세이브가 지워졌을 수 있다 (다른 탭 등). 없으면 실패로 다룬다.
    if (raw === null) throw new Error('세이브가 없습니다')
    const { state, warnings } = parseSaveData(raw, database, (mapId, x, y) => isWalkable(world, mapId, x, y))
    // 버린 ID는 게임을 막지 않는다. 개발 중에 진행이 사라진 것을 알 수 있게 경고로 남긴다.
    for (const warning of warnings) console.warn(warning)
    return state
  } catch (error) {
    console.error('세이브를 불러오지 못했습니다:', error instanceof Error ? error.message : error)
    return null
  }
}

/**
 * 지금 게임을 저장하고, 결과를 알릴 대사 한 줄을 돌려준다 (8-3). 메뉴의 'save' 요청에서 부른다.
 *
 * 메뉴는 필드에서 멈춰 있을 때만 열리므로, 여기 올 때는 언제나 "이벤트 실행 중 아님 + 칸 위에 서 있음"이다.
 * 그래서 GameState만 저장하면 되고 잠깐 상태(대화·실행기·전환)는 신경 쓰지 않는다.
 * 실패(저장소 막힘, 용량 초과)해도 게임은 계속된다. 화면엔 짧게, 이유는 콘솔에 (불러오기 실패와 같은 규칙).
 */
function saveGame(): string {
  try {
    writeSave(toSaveData(gameState))
    return '저장했습니다.'
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    return '저장하지 못했습니다.'
  }
}

/** 타이틀 한 프레임. update 맨 앞 분기에서 부른다. */
function updateTitleScreen(screen: Title): void {
  const result = updateTitle(screen, {
    up: isPressed('ArrowUp'),
    down: isPressed('ArrowDown'),
    confirm: isConfirmPressed(),
  })
  if (result === 'newGame') {
    startGame(createGameState(database))
  } else if (result === 'continue') {
    const loaded = loadSavedGame()
    if (loaded) startGame(loaded)
    else setTitleMessage(screen, '세이브를 불러올 수 없습니다')
  }
}

/** 맵 이동의 목적지. 실행기의 transfer 요청에서 만들어져 전환이 끝날 때까지 들고 있는다. */
interface MapTarget {
  readonly map: string
  readonly x: number
  readonly y: number
  /** null이면 지금 방향 유지 */
  readonly facing: Direction | null
}

/**
 * 맵을 바꾼다. 전환(페이드)이 화면을 완전히 덮은 순간에 한 번 불린다.
 *
 * 바뀌는 것은 세 가지뿐이다: 현재 맵 ID와 플레이어 위치(GameState), 현재 맵 세션.
 * 대화·실행기는 건드리지 않는다. 실행기는 맵을 넘어 살아서, 이동 뒤에 같은 이벤트의 다음 명령을 이어간다.
 *
 * 플레이어를 "놓는" 것은 걸어서 도착하는 것이 아니므로, 도착 칸에 밟기 이벤트가 있어도 실행되지 않는다.
 * (밟기는 updatePlayer의 도착에서만 판정한다) 출구 칸에 놓여도 다시 이동하는 무한 왕복이 생기지 않는다.
 */
function enterMap(target: MapTarget): void {
  const player = gameState.player
  gameState.mapId = target.map
  placePlayer(player, target.x, target.y, target.facing ?? player.facing)
  session = createSession(target.map)
}

// 카메라는 세션에 넣지 않는다. 매 프레임 플레이어와 맵 크기에서 다시 계산되는 값이라 맵에 따로 남길 것이 없다.
const camera = createCamera()

/**
 * 방향키 입력을 방향 하나로 정한다.
 * 여러 키가 동시에 눌려 있으면 위 → 아래 → 왼쪽 → 오른쪽 순서로 우선한다 (고정 우선순위).
 * 칸 이동에는 대각선이 없으므로 항상 하나만 고른다.
 */
function readDirection(): Direction | null {
  if (isHeld('ArrowUp')) return 'up'
  if (isHeld('ArrowDown')) return 'down'
  if (isHeld('ArrowLeft')) return 'left'
  if (isHeld('ArrowRight')) return 'right'
  return null
}

/**
 * 그 칸이 막혀 있다면 "무엇이" 막는가. 막히지 않았으면 null.
 *
 * 충돌 판정(canEnter)과 디버그 표시(F2 격자, 앞 칸 정보)가 모두 이 함수 하나를 쓴다.
 * 디버그용 판정을 따로 만들면, 둘 중 하나만 고쳤을 때 "격자에는 비어 보이는데 막히는" 일이 생긴다.
 *
 * 타일을 먼저 본다. 벽 위에 표지판이 있으면 "tile"로 보고된다 (어느 쪽이든 막힌다는 결론은 같다).
 * 오브젝트는 정의(map.objects)가 아니라 런타임 상태(objects)의 위치와 활성 페이지의 solid로 판정한다.
 * 문이 열리면(door_open) 활성 페이지가 바뀌어 여기 결과도 바뀐다. 격자 표시도 같은 함수라 함께 바뀐다.
 */
function getBlockReason(tileX: number, tileY: number): BlockReason | null {
  const { map, tileset, objects } = session
  if (!isPassable(map, tileset, tileX, tileY)) return 'tile'
  if (isBlockedByObject(objects, tileX, tileY, isConditionMet)) return 'object'
  return null
}

/**
 * 조건이 지금 참인가. mapObjects에 넘기는 판정 함수.
 * mapObjects는 gameState를 모르고 이 함수만 받는다 (player가 canEnter만 받는 것과 같다).
 */
function isConditionMet(condition: Condition): boolean {
  return checkCondition(gameState, condition)
}

/**
 * 그 칸에 들어갈 수 있는가. 타일 충돌 + 오브젝트 충돌.
 * 플레이어 모듈은 이 함수만 알고, 무엇이 막는지는 모른다.
 * 그래서 오브젝트 충돌을 더하는 데 player.ts는 한 줄도 바뀌지 않았다.
 */
function canEnter(tileX: number, tileY: number): boolean {
  return getBlockReason(tileX, tileY) === null
}

/** 바라보는 방향의 바로 앞 칸. 조사 대상과 디버그 표시에 쓴다. */
function getFacingTile(): { x: number; y: number } {
  const player = gameState.player
  const { dx, dy } = DIRECTION_VECTORS[player.facing]
  return { x: player.tileX + dx, y: player.tileY + dy }
}

/**
 * (x, y) 칸에 밟기(touch) 이벤트가 있는가. updatePlayer에 넘기는 "여기서 멈춰라" 판정 함수.
 * 활성 페이지가 touch이고 명령이 있을 때만 참이다. 문이 잠긴 동안(페이지 0, action)은 밟기 칸이 아니다.
 */
function hasTouchEventAt(tileX: number, tileY: number): boolean {
  const found = findObjectAt(session.objects, tileX, tileY, isConditionMet)
  return found !== undefined && found.page.trigger === 'touch' && found.page.commands !== null
}

/** 플레이어가 서 있는 칸의 밟기 이벤트를 시작한다. updatePlayer가 "멈췄다"고 알려준 프레임에 부른다. */
function startTouchEvent(): void {
  const { tileX, tileY } = gameState.player
  const found = findObjectAt(session.objects, tileX, tileY, isConditionMet)
  if (found && found.page.trigger === 'touch' && found.page.commands) {
    interpreter = startInterpreter(found.page.commands)
  }
}

/**
 * 확인 키가 "이번 프레임에 방금" 눌렸는가.
 *
 * isHeld가 아니라 isPressed를 쓴다. isHeld면 키를 누르고 있는 동안 매 프레임 조사가 반복된다
 * (Phase 5에서는 대화가 끝나자마자 다시 시작되는 버그가 된다).
 * input.ts가 OS의 자동 반복(event.repeat)을 무시하므로, 꾹 누르고 있어도 한 번만 true가 된다.
 *
 * 어떤 키가 "확인"인지는 게임의 규칙이라 input.ts가 아니라 여기서 정한다. (input.ts는 키의 의미를 모른다)
 * Phase 5에서 대화를 넘기는 키도 이 함수를 쓴다.
 */
function isConfirmPressed(): boolean {
  return isPressed('KeyZ') || isPressed('Space') || isPressed('Enter')
}

/**
 * 취소 키가 "이번 프레임에 방금" 눌렸는가 (7-3). 메뉴를 열고, 메뉴 안에서 한 단계 돌아가고, 닫는다.
 * X는 Z 옆이라 한 손으로 확인·취소를 누를 수 있다. Esc는 "닫기"로 익숙한 키다.
 * 확인 키처럼 키의 의미는 여기서 정한다 (input.ts는 모른다).
 */
function isCancelPressed(): boolean {
  return isPressed('KeyX') || isPressed('Escape')
}

/**
 * 메뉴를 열 때 보여줄 아이템 목록: 가진 것(1개 이상)만, items.json의 선언 순서대로.
 * gameState(개수)와 database(이름)를 둘 다 아는 곳이 main이라 여기서 만든다. 메뉴는 결과 목록만 받는다.
 */
function ownedItems(): MenuItemLine[] {
  const lines: MenuItemLine[] = []
  for (const [id, def] of database.items) {
    const count = getItemCount(gameState, id)
    if (count > 0) lines.push({ name: def.name, count })
  }
  return lines
}

/**
 * 필드에서 메뉴 열기를 시도한다. 열었으면 true.
 * 멈춰 있을 때만 연다. 이동 중에 열면 플레이어가 칸 사이에 멈춘 채로 남는다
 * (그 상태로 세이브하는 것을 Phase 8에서 막기도 쉬워진다: 메뉴가 열려 있다 = 칸 위에 서 있다).
 */
function tryOpenMenu(): boolean {
  if (gameState.player.moving || !isCancelPressed()) return false
  menu = openMenu(ownedItems())
  return true
}

/**
 * 조사: 앞 칸의 오브젝트에 반응한다. 반응했으면 true.
 *
 * 멈춰 있을 때만 조사한다. 이동 중에는 논리 위치(tileX, tileY)가 이미 "도착할 칸"이라,
 * 화면에 보이는 위치보다 한 칸 앞을 조사하게 된다. (이동 중에 누른 키는 버려진다. 한 칸은 0.25초라 체감이 거의 없다)
 *
 * 대상은 런타임 상태의 위치로 찾고, 반응도 런타임 상태(facing)만 바꾼다. 정의(def)는 건드리지 않는다.
 */
function tryInteract(): boolean {
  const player = gameState.player
  if (player.moving || !isConfirmPressed()) return false

  const front = getFacingTile()
  // 활성 페이지가 없는 오브젝트는 찾아지지 않는다 (없는 것으로 친다).
  const target = findObjectAt(session.objects, front.x, front.y, isConditionMet)
  // 조사로 반응하는 것은 "action 페이지 + 명령 있음"뿐이다 (7-2).
  // 명령 없는 페이지(열린 문)나 밟기 페이지(출구)는 조사해도 반응하지 않는다. 돌아보지도, 그 프레임 이동을 막지도 않는다.
  if (!target || target.page.trigger !== 'action' || !target.page.commands) return false

  // 말을 건 플레이어 쪽으로 돌아본다. 플레이어가 오른쪽을 보고 말을 걸었다면 대상은 왼쪽을 봐야 한다.
  // color 오브젝트(표지판)도 facing 값은 바뀌지만, 그리기가 방향을 쓰지 않으므로 겉모습은 그대로다.
  // (방향이 고정되어야 하는 오브젝트가 필요해지면 그때 정의에 속성을 더한다)
  target.object.facing = oppositeDirection(player.facing)

  // 실행기를 만들기만 한다. 실행은 다음 프레임부터 update의 "실행 중" 분기가 한다.
  // 여기서 바로 실행하지 않는 이유: 명령을 실행하는 곳을 update 분기 한 곳으로 모으기 위해서다.
  // (조사 프레임과 첫 대사 사이에 한 프레임이 생기지만, 16ms라 눈에 보이지 않는다)
  //
  // 실행기는 "지금 페이지의 명령 목록"을 받아 끝까지 실행한다. 실행 도중 스위치가 바뀌어
  // 페이지가 넘어가도(상자가 열린 모습으로 바뀌어도) 이미 시작한 명령은 그대로 이어진다.
  interpreter = startInterpreter(target.page.commands)

  lastInteraction = { id: target.object.def.id, count: (lastInteraction?.count ?? 0) + 1 }
  return true
}

// 지금 열려 있는 대화. 없으면 null. ("잠깐" 상태라 GameState에 넣지 않는다. 대화 중에는 세이브하지 않는다)
let dialogue: Dialogue | null = null

// 지금 실행 중인 이벤트. 없으면 null. "실행 중"도 플래그가 아니라 객체가 있는지로 표현한다 (dialogue와 같은 규칙).
// 실행기가 대사를 요청하면 dialogue와 interpreter가 동시에 있다. 이때는 대화가 우선한다 (update 분기 순서).
let interpreter: Interpreter | null = null

// 맵 전환(페이드) 중이면 그 전환. 없으면 null. 전환 중에는 아무도 입력을 받지 않는다 (update 분기 맨 앞).
let transition: Transition<MapTarget> | null = null

// 열린 메뉴. 없으면 null (dialogue와 같은 규칙). 필드에서 멈춰 있을 때만 열리므로 대화·실행기·전환과 겹치지 않는다.
let menu: Menu | null = null

// 직전 update가 받은 dt. 디버그 표시용 (상한이 걸린 값이 실제로 얼마였는지 보기 위해).
let lastDt = 0

// 마지막 조사 결과. 디버그 표시용. count는 "키를 누르고 있어도 한 번만 반응하는지" 확인하는 데 쓴다.
let lastInteraction: { id: string; count: number } | null = null

/** 비트음 간격: 글자 위치가 이 수의 배수일 때만 울린다. 30자/초에 매 글자 울리면 너무 시끄럽다 (2 → 초당 약 15번). */
const BLIP_EVERY = 2

/** 소리 나는 글자: 문자(한글, 영문)와 숫자. 공백, 문장부호(. , ! ?), 기호(← →)는 조용히 지나간다. */
const BLIP_CHAR = /^[\p{L}\p{N}]$/u

/**
 * 이번 프레임에 새로 나타난 글자(beforeCount ~ afterCount-1) 중 울릴 글자가 있으면 한 번 울린다.
 *
 * 프레임이 느리면(dt 최대 0.1초) 한 프레임에 글자가 3개쯤 나올 수 있다. 그래도 소리는 프레임당 한 번이다.
 * 어떤 글자가 나왔는지는 dialogue에 묻고, 소리는 audio에 맡긴다. 두 모듈은 서로를 모르고 main이 잇는다.
 * ("..."처럼 문장부호만 있는 대사는 조용히 나온다. 말줄임표가 침묵처럼 느껴지는 효과다)
 */
function blipForNewChars(dialogue: Dialogue, beforeCount: number, afterCount: number): void {
  for (let i = beforeCount; i < afterCount; i++) {
    if (i % BLIP_EVERY === 0 && BLIP_CHAR.test(pageCharAt(dialogue, i))) {
      playBlip()
      return
    }
  }
}

// update: 상태만 바꾼다. 그리지 않는다.
function update(dt: number): void {
  recordFrame()
  lastDt = dt

  // ── 타이틀: 게임이 아직 없다 ──
  // 아래 코드는 모두 gameState·session을 읽는다. 타이틀이면 타이틀만 처리하고 여기서 끝낸다 (8-2).
  // 게임을 시작한 프레임도 여기서 끝난다. 시작을 고른 확인 키가 같은 프레임에 필드에서 다시 쓰이지 않는다
  // (다음 프레임에는 isPressed가 비워져 있다). 디버그 키(F2/F3)도 게임 화면용이라 타이틀에서는 받지 않는다.
  if (title) {
    updateTitleScreen(title)
    endInputFrame()
    return
  }

  // ── 입력 잠금: 이번 프레임의 입력을 "누가" 가져갈지 여기서 한 번만 정한다 ──
  //
  // 대화 중이면 대화만 입력을 받는다. 조사와 이동은 실행조차 하지 않는다.
  // 시스템마다 "대화 중이 아니면" 검사를 붙이는 방식은 새 시스템을 더할 때마다 하나씩 빠뜨리게 된다.
  //
  // 이 분기 하나로 "같은 확인 키가 두 번 쓰이는" 버그도 막힌다.
  //  - 대화를 여는 Z: 필드 쪽에서 처리된다. 대화 쪽은 다음 프레임부터 돌고, 그때는 isPressed가 이미 비워져 있다.
  //    → 여는 Z가 첫 페이지를 넘기지 않는다.
  //  - 대화를 닫는 Z: 대화 쪽에서 처리되고, 같은 프레임에 조사는 실행되지 않는다.
  //    → 닫자마자 같은 NPC에게 다시 말을 거는 일이 없다. 닫는 프레임에는 이동도 하지 않는다.
  //    (방향키를 계속 누르고 있으면 다음 프레임부터 걷는다)
  //
  // 6-2부터 분기가 셋이다: 대화 중 → 대화 / 이벤트 실행 중 → 실행기 / 그 외 → 조사, 이동.
  // (7-2에서 맨 앞에 전환, 7-3에서 필드 앞에 메뉴가 붙어 다섯이 되었다)
  // 순서가 곧 우선순위다. 실행기가 대사를 요청해서 대화가 열리면, 대화가 닫힐 때까지 실행기는 불리지 않는다(= 기다림).
  // 실행기를 위해 "대화 중이면 기다려라" 같은 검사를 따로 둘 필요가 없다. 분기 순서가 그 일을 한다.
  //
  // 7-2부터 맨 앞에 "전환 중"이 붙는다. 전환은 화면 전체를 덮는 연출이라 그동안 대화·실행기·이동 모두 멈춘다.
  // 실행기가 transfer를 요청하면 transition과 interpreter가 동시에 있고, 전환이 끝나면 실행기가 다음 명령을 이어간다.
  if (transition) {
    const result = updateTransition(transition, dt)
    if (result === 'swap') {
      // 화면이 완전히 검은 순간에 맵을 바꾼다. 바뀌는 장면이 플레이어 눈에 보이지 않는다.
      enterMap(transition.target)
    } else if (result === 'done') {
      transition = null
    }
  } else if (dialogue) {
    // 비트음 판정용으로 update "전"의 위치를 기억한다. 소리는 부수 효과라 render가 아니라 update에서 낸다.
    const beforePage = dialogue.pageIndex
    const beforeCount = visibleCharCount(dialogue)
    const confirm = isConfirmPressed()
    const result = updateDialogue(dialogue, dt, confirm)
    // 확인 키를 누른 프레임은 울리지 않는다. "전부 보이기"로 글자가 한꺼번에 나올 때 소리가 몰리지 않게.
    if (result === 'open' && !confirm && dialogue.pageIndex === beforePage) {
      blipForNewChars(dialogue, beforeCount, visibleCharCount(dialogue))
    }
    if (result === 'closed') {
      dialogue = null
      // 실행기는 이 프레임이 아니라 다음 프레임에 이어간다 (분기는 프레임마다 하나).
      // 그래서 text → text가 연달아 있으면 대화창이 1프레임 사라졌다 다시 열린다. (브라우저에서 확인할 점)
    }
  } else if (interpreter) {
    // 실행기는 입력을 읽지 않는다. 이 프레임의 확인 키는 아무도 쓰지 않고 버려지므로, 닫은 Z가 다시 쓰일 수 없다.
    // 즉시 명령(setSwitch 등)은 이 호출 안에서 gameState를 바꾸고, 대사를 만나거나 끝나면 돌아온다.
    const result = stepInterpreter(interpreter, gameState)
    if (result === 'done') {
      // 닫기는 결과를 받은 쪽이 한다. 다음 프레임부터 조사·이동이 다시 동작한다.
      interpreter = null
    } else {
      // 실행기가 "대사를 보여 달라"고 요청했다. 대화를 여는 것은 main의 일이다 (실행기는 dialogue를 모른다).
      switch (result.kind) {
        case 'text':
          dialogue = openDialogue(result.pages)
          break
        case 'transfer':
          // 맵 이동도 요청이다. 전환을 시작하면 다음 프레임부터 "전환 중" 분기가 잡는다 (= 실행기는 기다린다).
          transition = startTransition({
            map: result.map,
            x: result.x,
            y: result.y,
            facing: result.facing,
          })
          break
      }
    }
  } else if (menu) {
    // 7-3: 메뉴는 실행기 다음, 필드 앞. 메뉴는 필드에서만 열리므로 실제로 앞의 분기들과 겹치지는 않는다.
    // 메뉴를 여는 X는 필드 분기에서 처리되고, 메뉴 분기는 다음 프레임부터 돈다 → 여는 X가 바로 닫지 않는다.
    // 메뉴를 닫는 X는 여기서 처리되고 같은 프레임에 필드는 돌지 않는다 → 닫자마자 다시 열리지 않는다.
    // (대화를 여닫는 Z와 같은 이유. 분기 하나가 프레임의 입력을 가져간다)
    const result = updateMenu(menu, {
      up: isPressed('ArrowUp'),
      down: isPressed('ArrowDown'),
      confirm: isConfirmPressed(),
      cancel: isCancelPressed(),
    })
    if (result === 'closed') {
      menu = null
    } else if (result === 'save') {
      // 저장하고 메뉴를 닫은 뒤, 결과를 대사로 보여 준다 (8-3 결정 2).
      // 실행기 없이 대화만 여는 경로다 (Phase 5 단독 대화와 같다). 대화가 닫히면 실행기가 없으므로 바로 필드로 돌아간다.
      // 대사는 코드에 있는 짧은 문장이라 checkPagesFit을 거치지 않는다 (한 줄, 창 폭의 절반도 안 된다).
      menu = null
      dialogue = openDialogue([saveGame()])
    } else if (result === 'toggleSound') {
      setSoundEnabled(!isSoundEnabled())
      // 바꿀 때마다 바로 저장한다 (8-3 결정 5). audio와 settings는 서로를 모르고 main이 잇는다.
      saveSettings({ soundEnabled: isSoundEnabled() })
      // 켰을 때 한 번 울려서 "켜졌다"를 귀로 확인시킨다. 껐을 때는 playBlip이 알아서 조용하다.
      playBlip()
    }
  } else {
    // 조사를 이동보다 먼저 처리한다. 조사가 일어난 프레임에는 이동하지 않는다.
    // (방향키와 확인 키를 같은 프레임에 누르면, 말을 걸자마자 걸어가 버리지 않게)
    // 멈춰 있을 때만 조사하므로, 이동을 건너뛰어도 잃는 이동 시간은 없다.
    // 메뉴 열기도 같은 규칙이다: 조사 → 메뉴 → 이동. 연 프레임에는 걷지 않는다.
    const interacted = tryInteract() || tryOpenMenu()
    if (!interacted) {
      // 밟기 이벤트 칸에 걸어서 도착하면 updatePlayer가 그 칸에서 멈추고 true를 돌려준다.
      // 이벤트는 실행기를 만들기만 하고, 다음 프레임부터 실행된다 (조사와 같은 규칙).
      const stopped = updatePlayer(
        gameState.player,
        dt,
        readDirection(),
        canEnter,
        hasTouchEventAt,
      )
      if (stopped) startTouchEvent()
    }
  }

  // 카메라는 플레이어가 "움직인 다음에" 표시 위치를 따라간다.
  const mapSize = getMapPixelSize(session.map)
  const pos = getPixelPosition(gameState.player)
  followTarget(camera, pos.x + TILE_SIZE / 2, pos.y + TILE_SIZE / 2, mapSize.width, mapSize.height)

  // 디버그 키
  if (isPressed('F2')) {
    toggleGrid()
  }
  if (isPressed('F3')) {
    toggleStatePanel()
  }

  // 이번 프레임의 입력을 모두 읽었으므로 "방금 누름"을 비운다. 반드시 update의 마지막에 둔다.
  endInputFrame()
}

// render: 상태를 읽어서 그리기만 한다. 상태를 바꾸지 않는다.
// Canvas는 이전에 그린 것을 "물체"로 기억하지 않으므로 매 프레임 화면 전체를 처음부터 다시 그린다.
function render(): void {
  // 맵이 없는 영역의 배경 (타이틀의 바탕이기도 하다)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT)

  // 타이틀이면 타이틀만 그리고 끝 (update와 같은 이유: 아래는 gameState·session을 읽는다)
  if (title) {
    drawTitle(ctx, title)
    showDebug([
      `dt  ${(lastDt * 1000).toFixed(2)} ms`,
      `타이틀 ${describeTitle(title)}`,
      `배율 ${currentScale}x (dpr ${window.devicePixelRatio})`,
    ])
    return
  }

  const player = gameState.player
  const { map, tileset, objects } = session

  // 카메라 위치도 정수로 반올림한다. 소수면 모든 타일 경계가 번진다.
  const view = { x: Math.round(camera.x), y: Math.round(camera.y) }

  // ── 월드 그리기 시작 ──
  // translate로 좌표계 원점을 옮긴다. 이후 그리기 명령에는 월드 좌표를 그대로 넣으면
  // Canvas가 알아서 "월드 좌표 - 카메라 좌표" 위치에 그린다.
  // save/restore로 감싸서, 월드를 다 그린 뒤에는 원래 좌표계(화면 좌표)로 돌아온다.
  ctx.save()
  ctx.translate(-view.x, -view.y)

  // 그리는 순서 = 겹치는 순서. 먼저 그린 것이 아래에 깔린다.
  //   1) lower 레이어 (땅, 벽, 나무 밑동)
  //   2) 맵 위의 물체와 캐릭터
  //   3) upper 레이어 (나무 잎, 아치) — 캐릭터를 덮는다
  // Canvas에는 z-index가 없다. "앞에 보이게" 하려면 "나중에 그리는" 수밖에 없다.
  const lowerDrawn = drawLayer(ctx, map, map.lower, tileset, view)

  // 오브젝트 → 플레이어 고정 순서. 스프라이트가 16×16이라 캐릭터끼리 겹치지 않으므로 y 정렬이 필요 없다.
  // (지나갈 수 있는 오브젝트 위에 플레이어가 서면 플레이어가 위에 보여야 하므로, 오브젝트를 먼저 그린다)
  // 정의(map.objects)가 아니라 런타임 상태(objects)를 그린다. 위치와 방향은 게임 중에 바뀔 수 있다.
  // 겉모습은 활성 페이지에서 읽는다. 상자가 열리면(chest_opened) 다음 프레임부터 열린 모습으로 그려진다.
  drawMapObjects(ctx, objects, world.sheets, isConditionMet)

  drawPlayer(ctx, player, playerSprite)

  const upperDrawn = drawLayer(ctx, map, map.upper, tileset, view)

  // 디버그 격자는 게임 화면의 맨 위에 그린다 (upper 레이어보다도 나중에)
  // 강조 칸은 플레이어의 "논리 위치"다. 이동 중에는 이미 도착할 칸이 강조된다 (칸 예약 확인용).
  const mapSize = getMapPixelSize(map)
  drawGrid(ctx, view, mapSize.width, mapSize.height, player.tileX, player.tileY, getBlockReason)

  ctx.restore()
  // ── 월드 그리기 끝. 여기부터는 화면 좌표 ──

  // 화면 고정 UI. upper 레이어와 디버그 격자보다 위에, 카메라와 상관없이 같은 자리에 그린다.
  // 이름 창이나 선택지가 생기면 이 자리에 이어서 그린다.
  if (dialogue) {
    drawDialogue(ctx, dialogue)
  }
  if (menu) {
    // 소리 상태는 그리는 순간 audio에 묻는다. 메뉴에 복사해 두면 바꿀 때 두 곳을 맞춰야 한다.
    drawMenu(ctx, menu, isSoundEnabled())
  }

  // 전환 페이드는 맨 마지막. 대화창까지 함께 덮는다 (이동 직후 대사가 있으면 밝아지면서 함께 보인다).
  if (transition) {
    drawTransition(ctx, transition, SCREEN_WIDTH, SCREEN_HEIGHT)
  }

  const facing = getFacingTile()
  showDebug([
    `dt  ${(lastDt * 1000).toFixed(2)} ms`,
    `map ${session.mapId} "${map.name}" (${map.width}×${map.height})`,
    `player 타일 (${player.tileX}, ${player.tileY}) ← (${player.fromTileX}, ${player.fromTileY})`,
    `  ${player.moving ? '이동 중' : '멈춤'} ${player.progress.toFixed(2)}, 방향 ${player.facing}`,
    `  lower: ${describeTile(map.lower, player.tileX, player.tileY)}`,
    `  upper: ${describeTile(map.upper, player.tileX, player.tileY)}`,
    `  앞 칸 (${facing.x}, ${facing.y}): ${describeTile(map.lower, facing.x, facing.y)} ${describeBlock(facing.x, facing.y)}`,
    `    오브젝트: ${describeObject(facing.x, facing.y)}`,
    `조사 ${lastInteraction ? `${lastInteraction.id} (누적 ${lastInteraction.count}회)` : '없음'}  [Z/Space/Enter]`,
    `대화 ${dialogue ? `${dialogue.pageIndex + 1}/${dialogue.pages.length} 페이지, 글자 ${visibleCharCount(dialogue)}/${pageCharCount(dialogue)}` : '없음'}`,
    `실행기 ${interpreter ? describeInterpreter(interpreter) : '없음'}`,
    `전환 ${transition ? `→ ${transition.target.map} (${transition.target.x}, ${transition.target.y}) ${transition.swapped ? '들어오기' : '나가기'} ${transitionAlpha(transition).toFixed(2)}` : '없음'}`,
    `메뉴 ${menu ? describeMenu(menu) : '없음'}  [X/Esc]  소리 ${isSoundEnabled() ? 'ON' : 'OFF'}`,
    `cam ${camera.x.toFixed(2)}, ${camera.y.toFixed(2)}`,
    `그린 타일 lower ${lowerDrawn} + upper ${upperDrawn} / 맵 ${map.width * map.height}칸`,
    `배율 ${currentScale}x (dpr ${window.devicePixelRatio})`,
    `[F2] 격자 ${isGridVisible() ? 'ON' : 'OFF'}  [F3] 상태 ${isStatePanelVisible() ? 'ON' : 'OFF'}`,
    // 상태 패널: 켜져 있을 때만 GameState를 글자로 만든다 (꺼져 있으면 문자열 조립 비용도 들지 않게)
    ...(isStatePanelVisible() ? describeGameState(gameState, database) : []),
  ])
}

/** 디버그용: 칸의 통행 상태 */
function describeBlock(tileX: number, tileY: number): string {
  switch (getBlockReason(tileX, tileY)) {
    case 'tile':
      return '막힘(타일)'
    case 'object':
      return '막힘(오브젝트)'
    case null:
      return '통행 가능'
  }
}

/** 디버그용: 칸에 있는 오브젝트를 "id solid 방향"으로 (런타임 상태 기준) */
function describeObject(tileX: number, tileY: number): string {
  const found = findObjectAt(session.objects, tileX, tileY, isConditionMet)
  if (!found) return '없음'
  const { object, page, pageIndex } = found
  return `${object.def.id} 페이지 ${pageIndex}/${object.def.pages.length} ${page.trigger} ${page.solid ? 'solid' : '통과'} (${object.tileX}, ${object.tileY}) ${object.facing}`
}

/** 디버그용: 레이어의 (x, y) 칸에 있는 타일을 "id 이름"으로 */
function describeTile(layer: TileLayer, tileX: number, tileY: number): string {
  const id = getTileId(session.map, layer, tileX, tileY)
  if (id === 0) return '0 (빈 칸)'
  return `${id} ${session.tileset.tiles.get(id)?.name ?? '?'}`
}

// ---------------------------------------------------------------------------
// 시작 순서: 에셋 로드 → (완료 후) 입력과 루프 시작
// ---------------------------------------------------------------------------

// 1) 서로 의존하지 않는 로딩은 Promise.all로 동시에 요청한다.
//    하나라도 실패하면 예외가 나서 루프가 시작되지 않고, 콘솔에 실패한 파일과 이유가 찍힌다.
//    폰트도 이미지처럼 "다 받은 뒤에" 시작한다. 로드 전에 그리면 canvas는 조용히 다른 글꼴로 그린다.
const [playerSprite, , database] = await Promise.all([
  loadImage('assets/player.png'),
  loadFont(FONT_FAMILY, FONT_PATH),
  loadDatabase(),
])

// 2) 어떤 맵이 있는지는 선언(system.json "maps")을 읽어야 알 수 있으므로 database "다음에" 로드한다.
//    선언된 맵 전부와 그 맵들이 쓰는 스프라이트를 미리 로드한다 (게임 중에는 로딩이 없다).
const world = await loadWorld(database)

// 3) 실행하기 전에 월드 전체를 검사한다: 모든 맵의 ID 참조와 대사 폭(폰트가 필요), 시작 위치.
//    하나라도 틀리면 게임을 시작하지 않고 위치가 담긴 에러로 멈춘다.
checkWorld(world, database)

// 4) 환경 설정(소리)을 읽어 적용한다. 세이브와 따로라서 새 게임이든 이어하기든 같은 값이다 (8-3).
//    소리는 타이틀 뒤에야 나지만, 타이틀 전에 맞춰 두면 "언제 적용되는가"를 따질 필요가 없다.
setSoundEnabled(loadSettings().soundEnabled)

// 5) 타이틀을 연다. 게임 상태와 맵 세션은 여기서 만들지 않고, 타이틀에서 고른 뒤 startGame이 만든다 (8-2).
//    세이브가 있는지만 먼저 본다 ("이어하기"를 켤지). 읽고 검증하는 것은 고른 순간에 한다.
//    타이틀에서의 첫 키 입력이 브라우저의 "사용자 상호작용"이 되므로, 그 뒤의 소리는 자동 재생 정책에 걸리지 않는다.
title = openTitle(hasSave())

initDebug()
initInput()
startLoop(update, render)
