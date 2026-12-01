/**
 * 대화창 (Phase 5 단독 버전).
 *
 * 대화의 "지금 상태"(몇 번째 페이지인가, 열린 지 얼마나 됐나)는 게임 중에 바뀌는 런타임 상태다.
 * 그래서 대사 데이터(이벤트의 text 명령)와 따로 Dialogue 객체에 둔다.
 * 대사 데이터는 참조만 하고 복사하거나 수정하지 않는다.
 *
 * "대화가 열려 있다"는 boolean 플래그가 아니라 "Dialogue 객체가 있다(null이 아니다)"로 표현한다.
 * 플래그와 데이터를 따로 두면 "열려 있는데 페이지가 없음" 같은 어긋난 상태가 생길 수 있다.
 *
 * 이 모듈은 입력도 맵 오브젝트도 모른다.
 *  - 대사는 문자열 배열로 받는다 (mapObjects도 events도 import하지 않는다 → 순환 없음)
 *  - 누가 대화를 여는지도 모른다. 6-2부터는 실행기의 요청을 받아 main.ts가 연다
 *  - 글자 그리기는 pixelText에 맡긴다
 *  - 5-3에서 진행 입력은 "확인 키가 눌렸는가" boolean으로 받는다 (플레이어가 방향을 인자로 받는 것과 같다)
 */

import { SCREEN_HEIGHT, SCREEN_WIDTH } from './constants.ts'
import { drawLine, LINE_HEIGHT, measureLine } from './pixelText.ts'
import { fail } from './validate.ts'

// ---------------------------------------------------------------------------
// 창 배치 (화면 좌표, 320×240 기준)
//
//   y=168 ┌──────────────────────────────┐  x=8, 폭 304, 높이 64
//         │ 1줄                           │  안쪽 여백 8, 줄 높이 16 × 3줄 = 48
//         │ 2줄                           │
//         │ 3줄                           │
//         └──────────────────────────────┘
// ---------------------------------------------------------------------------

/** 한 페이지의 최대 줄 수 */
export const MAX_LINES = 3

const MARGIN = 8
const PADDING = 8
const BOX_WIDTH = SCREEN_WIDTH - MARGIN * 2
const BOX_HEIGHT = PADDING * 2 + LINE_HEIGHT * MAX_LINES
const BOX_X = MARGIN
const BOX_Y = SCREEN_HEIGHT - MARGIN - BOX_HEIGHT

/** 글자가 들어갈 수 있는 폭 (288px = 한글 24자) */
export const TEXT_WIDTH = BOX_WIDTH - PADDING * 2

/** 타자기 효과: 초당 나타나는 글자 수 */
const CHARS_PER_SECOND = 30
/** 넘김 표시(▼)가 켜졌다 꺼지는 반주기(초) */
const BLINK_SECONDS = 0.4

const COLOR_BOX = '#1a1c2c'
const COLOR_BORDER = '#94b0c2'
const COLOR_TEXT = '#f4f4f4'

// ---------------------------------------------------------------------------
// 상태
// ---------------------------------------------------------------------------

export interface Dialogue {
  /** 대사 페이지들. 데이터를 참조만 한다 (readonly) */
  readonly pages: readonly string[]
  /** 지금 보여주는 페이지 */
  pageIndex: number
  /** 이 페이지를 연 뒤 흐른 시간(초). 5-4 타자기 효과가 여기서 "보이는 글자 수"를 계산한다 */
  elapsed: number
}

export function openDialogue(pages: readonly string[]): Dialogue {
  return { pages, pageIndex: 0, elapsed: 0 }
}

/**
 * 대화를 dt만큼 진행한다. 대화가 끝났으면 'closed'를 돌려준다.
 *
 * 닫는 일(dialogue = null)은 이 함수가 하지 않고 부르는 쪽(main.ts)에 결과로 알린다.
 * 이 모듈은 "대화가 어디에 저장되어 있는지"를 모르기 때문이다 (main.ts의 "잠깐" 상태다. 세이브 대상인 GameState에는 넣지 않는다).
 *
 * @param confirmPressed 확인 키가 "이번 프레임에 방금" 눌렸는가. 입력 모듈은 모르고 결과만 받는다.
 */
export function updateDialogue(
  dialogue: Dialogue,
  dt: number,
  confirmPressed: boolean,
): 'open' | 'closed' {
  dialogue.elapsed += dt

  if (!confirmPressed) return 'open'

  // 글자가 아직 나오는 중이면 → 이 페이지를 전부 보여주기만 하고 넘기지 않는다.
  // (읽는 속도가 빠른 사람이 기다리지 않게. 대신 한 번 더 눌러야 넘어간다)
  // 별도의 "건너뜀" 플래그를 두지 않고 시간을 "다 나온 시점"으로 옮긴다.
  // 그래서 보이는 글자 수는 언제나 elapsed 하나에서 계산된다.
  if (!isPageComplete(dialogue)) {
    dialogue.elapsed = completeTime(dialogue)
    return 'open'
  }

  if (dialogue.pageIndex < dialogue.pages.length - 1) {
    dialogue.pageIndex++
    dialogue.elapsed = 0 // 페이지마다 처음부터 (타자기 효과의 기준 시간)
    return 'open'
  }
  return 'closed'
}

// ---------------------------------------------------------------------------
// 타자기 효과
//
// 보이는 글자 수를 별도 타이머로 세지 않고 elapsed(페이지를 연 뒤 흐른 시간)에서 계산한다.
// 걷기 애니메이션 프레임을 이동 진행도에서 계산한 것과 같은 방식이다.
// 상태가 elapsed 하나라서 "글자 수와 시간이 어긋나는" 일이 없고, 건너뛰기도 시간을 옮기는 것으로 끝난다.
//
// 글자 수는 줄바꿈을 빼고 센다. 줄바꿈은 화면에 나타나는 글자가 아니므로 시간을 쓰지 않는다.
// 문자열 길이는 UTF-16 단위다. 한글 완성형은 한 글자가 한 단위라 문제없다 (이모지는 쓰지 않는다).
// ---------------------------------------------------------------------------

function currentPage(dialogue: Dialogue): string {
  return dialogue.pages[dialogue.pageIndex]
}

/** 지금 페이지의 전체 글자 수 (줄바꿈 제외) */
export function pageCharCount(dialogue: Dialogue): number {
  return currentPage(dialogue).replaceAll('\n', '').length
}

/** 지금 보여야 하는 글자 수 */
export function visibleCharCount(dialogue: Dialogue): number {
  return Math.min(pageCharCount(dialogue), Math.floor(dialogue.elapsed * CHARS_PER_SECOND))
}

/**
 * 지금 페이지의 index번째 글자 (줄바꿈 제외, visibleCharCount와 같은 기준). 범위 밖이면 ''.
 * 비트음처럼 "방금 나타난 글자가 무엇인가"를 알아야 하는 쪽을 위한 읽기 함수다.
 */
export function pageCharAt(dialogue: Dialogue, index: number): string {
  return currentPage(dialogue).replaceAll('\n', '')[index] ?? ''
}

function isPageComplete(dialogue: Dialogue): boolean {
  return visibleCharCount(dialogue) >= pageCharCount(dialogue)
}

/**
 * 페이지의 글자가 모두 나오는 시점(초).
 * (글자 수 + 1)로 계산하는 이유: 글자 수 / 속도 × 속도가 부동소수점 오차로 6.9999…가 되면
 * floor에서 한 글자가 모자라 "건너뛰었는데 마지막 글자가 안 나오는" 일이 생긴다. 한 글자분 여유를 둔다.
 */
function completeTime(dialogue: Dialogue): number {
  return (pageCharCount(dialogue) + 1) / CHARS_PER_SECOND
}

// ---------------------------------------------------------------------------
// 검증: 대사가 창에 들어가는가
// ---------------------------------------------------------------------------

/**
 * 모든 페이지가 창에 들어가는지 확인하고, 넘치면 위치가 담긴 에러로 실패한다.
 *
 * JSON 모양 검사(배열인가, 문자열인가)는 events.ts의 parseCommands가 맵을 읽을 때 한다.
 * 여기서는 "창에 들어가는가"를 본다. 창의 크기를 아는 것은 이 모듈이기 때문이다.
 * 폭은 폰트로 재야 하므로, 폰트 로드가 끝난 뒤에 호출해야 한다.
 *
 * @param where 에러 메시지에 붙일 위치 (예: 'data/maps/field.json objects "villager" commands[0] pages')
 */
export function checkPagesFit(pages: readonly string[], where: string): void {
  pages.forEach((page, pageIndex) => {
    const lines = page.split('\n')
    if (lines.length > MAX_LINES) {
      fail(`${where}[${pageIndex}]`, `${lines.length}줄입니다. 한 페이지는 ${MAX_LINES}줄까지입니다`)
    }
    lines.forEach((line, lineIndex) => {
      const width = measureLine(line)
      if (width > TEXT_WIDTH) {
        fail(
          `${where}[${pageIndex}]`,
          `${lineIndex + 1}번째 줄이 창 폭을 넘습니다 (${width}px > ${TEXT_WIDTH}px): "${line}"`,
        )
      }
    })
  })
}

// ---------------------------------------------------------------------------
// 그리기 (화면 좌표. render에서 월드를 다 그리고 ctx.restore()한 뒤 호출한다)
// ---------------------------------------------------------------------------

export function drawDialogue(ctx: CanvasRenderingContext2D, dialogue: Dialogue): void {
  // 창 배경과 1px 테두리 (선은 stroke 대신 fillRect로: 반 픽셀 번짐 방지)
  ctx.fillStyle = COLOR_BOX
  ctx.fillRect(BOX_X, BOX_Y, BOX_WIDTH, BOX_HEIGHT)
  ctx.fillStyle = COLOR_BORDER
  ctx.fillRect(BOX_X, BOX_Y, BOX_WIDTH, 1)
  ctx.fillRect(BOX_X, BOX_Y + BOX_HEIGHT - 1, BOX_WIDTH, 1)
  ctx.fillRect(BOX_X, BOX_Y, 1, BOX_HEIGHT)
  ctx.fillRect(BOX_X + BOX_WIDTH - 1, BOX_Y, 1, BOX_HEIGHT)

  // 보이는 글자 수를 줄마다 나눠 쓴다. 앞 줄을 다 채운 만큼만 다음 줄로 넘어간다.
  let remaining = visibleCharCount(dialogue)
  currentPage(dialogue)
    .split('\n')
    .forEach((line, i) => {
      const y = BOX_Y + PADDING + i * LINE_HEIGHT
      drawLine(ctx, line, BOX_X + PADDING, y, COLOR_TEXT, remaining)
      remaining = Math.max(0, remaining - line.length)
    })

  // 넘김 표시(▼): 글자가 다 나온 뒤에만, 깜빡이게.
  // 깜빡임도 타이머 없이 "다 나온 뒤 흐른 시간"에서 계산한다. 다 나온 순간부터 항상 "켜짐"으로 시작한다.
  if (isPageComplete(dialogue)) {
    const sinceComplete = dialogue.elapsed - pageCharCount(dialogue) / CHARS_PER_SECOND
    if (Math.floor(sinceComplete / BLINK_SECONDS) % 2 === 0) {
      drawNextMark(ctx, BOX_X + BOX_WIDTH - PADDING - 5, BOX_Y + BOX_HEIGHT - PADDING - 3)
    }
  }
}

/** 5×3 픽셀 아래 화살표. 글자(▼)를 쓰지 않고 fillRect로 찍는다 (폰트 글자는 크기와 위치를 맞추기 어렵다) */
function drawNextMark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = COLOR_TEXT
  ctx.fillRect(x, y, 5, 1)
  ctx.fillRect(x + 1, y + 1, 3, 1)
  ctx.fillRect(x + 2, y + 2, 1, 1)
}
