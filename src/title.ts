/**
 * 타이틀 화면 (8-2): 새 게임 / 이어하기.
 *
 * menu.ts와 같은 모양이다.
 *  - "타이틀이 떠 있다"는 Title 객체가 있는가(main의 title !== null)로 표현한다.
 *  - update는 입력을 boolean 묶음으로 받고 결과(요청)를 돌려준다. 게임을 만드는 일은 결과를 받은 main이 한다.
 *  - 이 모듈은 세이브도 gameState도 모른다. "이어하기를 고를 수 있는가"를 열 때 boolean으로 받을 뿐이다.
 *    세이브를 읽다 실패하면 main이 문구를 넘겨 보여 달라고 한다(setTitleMessage).
 *
 * 타이틀은 게임이 "아직 없는" 상태다. 이 화면 동안에는 gameState·session이 없으므로,
 * main은 타이틀이 있으면 update와 render 맨 앞에서 타이틀만 처리하고 끝낸다.
 */

import { choicesHeight, drawChoices, moveCursor } from './choiceList.ts'
import { SCREEN_WIDTH } from './constants.ts'
import { drawLine, LINE_HEIGHT, measureLine } from './pixelText.ts'
import { COLOR_TEXT, drawWindow, WINDOW_PADDING } from './uiWindow.ts'

/** 임시 제목. 게임 이름은 Phase 9에서 정한다. */
const GAME_TITLE = 'LOOM'

const ENTRIES = ['newGame', 'continue'] as const
type TitleEntry = (typeof ENTRIES)[number]

const LABELS: Record<TitleEntry, string> = {
  newGame: '새 게임',
  continue: '이어하기',
}

export interface Title {
  /** 세이브가 있는가. 없으면 "이어하기"를 흐리게 그리고 확인 키를 무시한다. */
  readonly canContinue: boolean
  /** 커서 (ENTRIES의 인덱스) */
  cursor: number
  /** 화면 아래에 보여 줄 짧은 문구 (불러오기 실패 등). 없으면 null. 자세한 이유는 main이 콘솔에 남긴다. */
  message: string | null
}

export function openTitle(canContinue: boolean): Title {
  // 세이브가 있으면 커서를 "이어하기"에 둔다. 다시 켠 사람은 대부분 이어서 하려는 사람이다.
  return { canContinue, cursor: canContinue ? ENTRIES.indexOf('continue') : 0, message: null }
}

/** 문구를 띄운다. 다음에 확인 키를 누를 때 지운다. */
export function setTitleMessage(title: Title, message: string): void {
  title.message = message
}

export interface TitleInput {
  readonly up: boolean
  readonly down: boolean
  readonly confirm: boolean
}

/**
 * 타이틀을 한 프레임 진행한다.
 *  - 'none': 아무 일도 없다 (커서만 움직였거나, 고를 수 없는 항목에서 확인)
 *  - 'newGame' / 'continue': 그 항목을 골랐다. 게임을 시작하는 것은 main이다.
 * 취소 키는 쓰지 않는다 (돌아갈 곳이 없다).
 */
export function updateTitle(title: Title, input: TitleInput): 'none' | TitleEntry {
  title.cursor = moveCursor(title.cursor, ENTRIES.length, input.up, input.down)
  if (!input.confirm) return 'none'

  title.message = null
  const entry = ENTRIES[title.cursor]
  // 비활성 항목은 커서는 올라가지만 고를 수 없다 (8-2 결정 3)
  if (!isEnabled(title, entry)) return 'none'
  return entry
}

function isEnabled(title: Title, entry: TitleEntry): boolean {
  return entry !== 'continue' || title.canContinue
}

/** 디버그용 한 줄 요약 */
export function describeTitle(title: Title): string {
  return `커서 ${ENTRIES[title.cursor]}, 이어하기 ${title.canContinue ? '가능' : '불가'}${title.message ? `, 문구 "${title.message}"` : ''}`
}

// ---------------------------------------------------------------------------
// 그리기 (화면 좌표. 검은 바탕은 render가 이미 칠해 둔다)
//
//              LOOM                y=72
//          ┌──────────────┐        y=112, 폭 112, 가운데
//          │ ▶ 새 게임     │
//          │   이어하기    │
//          └──────────────┘
//       ┌──────────────────────┐   y=184, 문구가 있을 때만 (폭은 문구에 맞춤)
//       │ 세이브를 불러올 수 없습니다 │
//       └──────────────────────┘
// ---------------------------------------------------------------------------

const TITLE_Y = 72
/** 선택 창 폭: 커서 자리 10 + 가장 긴 "이어하기" 48 + 여백. 넉넉하게. */
const CHOICES_WIDTH = 112
const CHOICES_X = (SCREEN_WIDTH - CHOICES_WIDTH) / 2
const CHOICES_Y = 112
const CHOICES_HEIGHT = WINDOW_PADDING * 2 + choicesHeight(ENTRIES.length)
const MESSAGE_Y = 184

export function drawTitle(ctx: CanvasRenderingContext2D, title: Title): void {
  // 제목도 12px다 (폰트 규칙: Galmuri11 12px만. 크게 키우면 픽셀이 격자에서 어긋난다).
  drawLine(ctx, GAME_TITLE, centerX(GAME_TITLE), TITLE_Y, COLOR_TEXT)

  drawWindow(ctx, CHOICES_X, CHOICES_Y, CHOICES_WIDTH, CHOICES_HEIGHT)
  const choices = ENTRIES.map((entry) => ({ label: LABELS[entry], enabled: isEnabled(title, entry) }))
  drawChoices(ctx, CHOICES_X + WINDOW_PADDING, CHOICES_Y + WINDOW_PADDING, choices, title.cursor)

  if (title.message) {
    // 문구 폭에 맞춘 창. 문구는 한 줄로 짧게 쓴다 (긴 이유는 콘솔로. 8-2 결정 4)
    const width = measureLine(title.message) + WINDOW_PADDING * 2
    const x = Math.floor((SCREEN_WIDTH - width) / 2)
    drawWindow(ctx, x, MESSAGE_Y, width, LINE_HEIGHT + WINDOW_PADDING * 2)
    drawLine(ctx, title.message, x + WINDOW_PADDING, MESSAGE_Y + WINDOW_PADDING, COLOR_TEXT)
  }
}

/** 한 줄을 화면 가운데에 놓을 x (정수) */
function centerX(text: string): number {
  return Math.floor((SCREEN_WIDTH - measureLine(text)) / 2)
}
