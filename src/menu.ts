/**
 * 최소 메뉴 (7-3): 아이템 보기, 소리 켜기/끄기, 닫기.
 *
 * dialogue.ts와 같은 모양이다.
 *  - "메뉴가 열려 있다"는 플래그가 아니라 Menu 객체가 있는가(main의 menu !== null)로 표현한다.
 *  - update는 입력을 boolean 묶음으로 받고, 결과를 돌려준다. 닫기·소리 바꾸기는 결과를 받은 main이 한다.
 *  - 이 모듈은 입력도, gameState도, audio도 모른다.
 *    아이템 목록은 열 때 main이 만들어 넘기고(openMenu), 소리 상태는 그릴 때 boolean으로 받는다.
 *    그래서 메뉴는 "무엇을 보여주고 어떤 요청을 할지"만 안다.
 *
 * 아이템 목록을 열 때 한 번만 받아도 되는 이유: 메뉴가 열려 있는 동안에는 이벤트가 돌지 않으므로
 * (update 분기가 메뉴만 실행) 아이템 개수가 바뀔 수 없다.
 */

import { SCREEN_HEIGHT, SCREEN_WIDTH } from './constants.ts'
import { drawLine, LINE_HEIGHT, measureLine } from './pixelText.ts'
import { COLOR_TEXT, drawWindow, WINDOW_MARGIN, WINDOW_PADDING } from './uiWindow.ts'

// ---------------------------------------------------------------------------
// 상태
// ---------------------------------------------------------------------------

/** 메뉴에 보여줄 아이템 한 줄. main이 GameState(개수)와 database(이름)에서 만든다. */
export interface MenuItemLine {
  readonly name: string
  readonly count: number
}

/** 메인 메뉴 항목. 순서 = 화면 순서. */
const ENTRIES = ['items', 'sound', 'close'] as const
type MenuEntry = (typeof ENTRIES)[number]

export interface Menu {
  /** 가진 아이템(개수 1 이상)만, 선언 순서대로. 열 때 받은 값을 보기만 한다. */
  readonly items: readonly MenuItemLine[]
  /** 메인 메뉴 커서 (ENTRIES의 인덱스) */
  cursor: number
  /**
   * 지금 보이는 화면. 아이템 창이 열려 있으면 'items'.
   * boolean(itemsOpen) 대신 이름을 붙인 값으로 둔다. 화면이 하나 더 생겨도 같은 자리에 값만 늘린다.
   */
  screen: 'main' | 'items'
}

export function openMenu(items: readonly MenuItemLine[]): Menu {
  // 열 때마다 커서는 맨 위. 마지막 위치를 기억하는 편의는 필요해지면.
  return { items, cursor: 0, screen: 'main' }
}

/** 이번 프레임에 "방금 누른" 키들. 어떤 키가 확인·취소인지는 main이 정한다. */
export interface MenuInput {
  readonly up: boolean
  readonly down: boolean
  readonly confirm: boolean
  readonly cancel: boolean
}

/**
 * 메뉴를 한 프레임 진행한다.
 *  - 'open': 그대로 열려 있다
 *  - 'closed': 닫아라 (main이 menu = null)
 *  - 'toggleSound': 소리 설정을 뒤집어라 (메뉴는 audio를 모르므로 요청만 한다. 메뉴는 열린 채로)
 *
 * 실행기가 대사를 직접 열지 않고 요청을 돌려주는 것과 같은 방식이다.
 */
export function updateMenu(menu: Menu, input: MenuInput): 'open' | 'closed' | 'toggleSound' {
  if (menu.screen === 'items') {
    // 아이템 창은 보기 전용이다. 확인이든 취소든 메인 메뉴로 돌아간다 (메뉴 전체를 닫지 않는다).
    if (input.confirm || input.cancel) menu.screen = 'main'
    return 'open'
  }

  if (input.cancel) return 'closed'

  // 커서는 끝에서 반대쪽 끝으로 넘어간다 (항목이 셋뿐이라 한 번에 닿는 편이 빠르다).
  // + ENTRIES.length: 음수의 % 결과가 음수가 되지 않게.
  if (input.up) menu.cursor = (menu.cursor - 1 + ENTRIES.length) % ENTRIES.length
  if (input.down) menu.cursor = (menu.cursor + 1) % ENTRIES.length

  if (input.confirm) {
    const entry: MenuEntry = ENTRIES[menu.cursor]
    switch (entry) {
      case 'items':
        menu.screen = 'items'
        return 'open'
      case 'sound':
        return 'toggleSound'
      case 'close':
        return 'closed'
    }
  }
  return 'open'
}

/** 디버그용 한 줄 요약 */
export function describeMenu(menu: Menu): string {
  return `${menu.screen} 커서 ${ENTRIES[menu.cursor]}, 아이템 ${menu.items.length}종`
}

// ---------------------------------------------------------------------------
// 창 배치 (화면 좌표, 320×240 기준)
//
//   ┌ 아이템 창 (x=8, 폭 204) ─────────┐ ┌ 메인 (x=216, 폭 96) ┐
//   │ 녹슨 열쇠                  ×1 │ │ ▶ 아이템          │
//   │                              │ │   소리  켜짐       │
//   └──────────────────────────────┘ │   닫기            │
//                                    └──────────────────┘
// 대화창이 화면 아래에 있으므로 메뉴는 위에 둔다 (둘이 같이 열리지는 않지만, 같은 자리를 피하면 헷갈리지 않는다).
// ---------------------------------------------------------------------------

/** 메인 메뉴 폭. 가장 긴 항목 "소리  꺼짐"(약 60px) + 커서 자리 + 여백. 항목이 길어지면 늘린다. */
const MAIN_WIDTH = 96
const MAIN_X = SCREEN_WIDTH - WINDOW_MARGIN - MAIN_WIDTH
const MAIN_Y = WINDOW_MARGIN
const MAIN_HEIGHT = WINDOW_PADDING * 2 + LINE_HEIGHT * ENTRIES.length

/** 커서(▶)가 차지하는 폭. 글자는 이만큼 오른쪽에서 시작한다. */
const CURSOR_SPACE = 10

/** 두 창 사이 간격 */
const GAP = 4
const ITEMS_X = WINDOW_MARGIN
const ITEMS_Y = WINDOW_MARGIN
const ITEMS_WIDTH = MAIN_X - GAP - ITEMS_X

/**
 * 아이템 창에 들어가는 최대 줄 수 (화면 높이에서 계산하면 13줄).
 * 이보다 많으면 뒤쪽은 그리지 않는다. 지금 게임의 아이템은 하나뿐이라 스크롤은 필요해질 때 만든다.
 */
const ITEMS_MAX_ROWS = Math.floor((SCREEN_HEIGHT - WINDOW_MARGIN * 2 - WINDOW_PADDING * 2) / LINE_HEIGHT)

// ---------------------------------------------------------------------------
// 그리기 (화면 좌표. 월드를 다 그리고 ctx.restore()한 뒤 호출한다)
// ---------------------------------------------------------------------------

/**
 * @param soundEnabled 지금 소리가 켜져 있는가. 메뉴는 audio를 모르므로 값만 받는다 (그리는 순간의 값).
 */
export function drawMenu(ctx: CanvasRenderingContext2D, menu: Menu, soundEnabled: boolean): void {
  drawWindow(ctx, MAIN_X, MAIN_Y, MAIN_WIDTH, MAIN_HEIGHT)
  ENTRIES.forEach((entry, i) => {
    const y = MAIN_Y + WINDOW_PADDING + i * LINE_HEIGHT
    drawLine(ctx, entryLabel(entry, soundEnabled), MAIN_X + WINDOW_PADDING + CURSOR_SPACE, y, COLOR_TEXT)
  })
  // 아이템 창이 열려 있어도 메인 커서는 그대로 둔다. "어느 항목에서 열었는지"가 보인다.
  // 커서 세로 위치: 글자 줄(16px) 안에서 5px 높이 화살표를 가운데쯤(위에서 5px)에 둔다.
  drawCursor(ctx, MAIN_X + WINDOW_PADDING, MAIN_Y + WINDOW_PADDING + menu.cursor * LINE_HEIGHT + 5)

  if (menu.screen === 'items') {
    drawItemsWindow(ctx, menu.items)
  }
}

function entryLabel(entry: MenuEntry, soundEnabled: boolean): string {
  switch (entry) {
    case 'items':
      return '아이템'
    case 'sound':
      // 지금 상태를 보여준다. 확인 키를 누르면 반대로 바뀐다.
      return soundEnabled ? '소리  켜짐' : '소리  꺼짐'
    case 'close':
      return '닫기'
  }
}

function drawItemsWindow(ctx: CanvasRenderingContext2D, items: readonly MenuItemLine[]): void {
  const rows = Math.min(Math.max(items.length, 1), ITEMS_MAX_ROWS)
  const height = WINDOW_PADDING * 2 + LINE_HEIGHT * rows
  drawWindow(ctx, ITEMS_X, ITEMS_Y, ITEMS_WIDTH, height)

  const textX = ITEMS_X + WINDOW_PADDING
  if (items.length === 0) {
    drawLine(ctx, '가진 것이 없다', textX, ITEMS_Y + WINDOW_PADDING, COLOR_TEXT)
    return
  }
  items.slice(0, rows).forEach((item, i) => {
    const y = ITEMS_Y + WINDOW_PADDING + i * LINE_HEIGHT
    drawLine(ctx, item.name, textX, y, COLOR_TEXT)
    // 개수는 오른쪽 정렬. 폭은 폰트로 재야 하므로 그릴 때 계산한다 (measureLine은 폰트 로드 뒤에만 정확).
    const countText = `×${item.count}`
    const countX = ITEMS_X + ITEMS_WIDTH - WINDOW_PADDING - measureLine(countText)
    drawLine(ctx, countText, countX, y, COLOR_TEXT)
  })
}

/** 3×5 픽셀 오른쪽 화살표(▶). 대화창의 ▼처럼 글자 대신 fillRect로 찍는다. */
function drawCursor(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = COLOR_TEXT
  ctx.fillRect(x, y, 1, 5)
  ctx.fillRect(x + 1, y + 1, 1, 3)
  ctx.fillRect(x + 2, y + 2, 1, 1)
}
