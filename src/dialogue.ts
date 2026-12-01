/**
 * 대화창 (Phase 5 단독 버전).
 *
 * 대화의 "지금 상태"(몇 번째 페이지인가, 열린 지 얼마나 됐나)는 게임 중에 바뀌는 런타임 상태다.
 * 그래서 대사 데이터(MapObjectDef.message)와 따로 Dialogue 객체에 둔다.
 * 대사 데이터는 참조만 하고 복사하거나 수정하지 않는다.
 *
 * "대화가 열려 있다"는 boolean 플래그가 아니라 "Dialogue 객체가 있다(null이 아니다)"로 표현한다.
 * 플래그와 데이터를 따로 두면 "열려 있는데 페이지가 없음" 같은 어긋난 상태가 생길 수 있다.
 *
 * 이 모듈은 입력도 맵 오브젝트도 모른다.
 *  - 대사는 문자열 배열로 받는다 (mapObjects를 import하지 않는다 → 순환 없음)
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
 * 이 모듈은 "대화가 어디에 저장되어 있는지"를 모르기 때문이다 (지금은 main.ts의 변수, Phase 7에서는 GameState).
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

  // 5-4에서 여기에 "글자가 아직 다 나오지 않았으면 → 전부 보여주기만 하고 넘기지 않음"이 들어간다.

  if (dialogue.pageIndex < dialogue.pages.length - 1) {
    dialogue.pageIndex++
    dialogue.elapsed = 0 // 페이지마다 처음부터 (타자기 효과의 기준 시간)
    return 'open'
  }
  return 'closed'
}

// ---------------------------------------------------------------------------
// 검증: 대사가 창에 들어가는가
// ---------------------------------------------------------------------------

/**
 * 모든 페이지가 창에 들어가는지 확인하고, 넘치면 위치가 담긴 에러로 실패한다.
 *
 * JSON 모양 검사(배열인가, 문자열인가)는 mapObjects의 parseObjects가 맵을 읽을 때 한다.
 * 여기서는 "창에 들어가는가"를 본다. 창의 크기를 아는 것은 이 모듈이기 때문이다.
 * 폭은 폰트로 재야 하므로, 폰트 로드가 끝난 뒤에 호출해야 한다.
 *
 * @param where 에러 메시지에 붙일 위치 (예: 'data/maps/field.json objects "villager" message')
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

  const page = dialogue.pages[dialogue.pageIndex]
  page.split('\n').forEach((line, i) => {
    drawLine(ctx, line, BOX_X + PADDING, BOX_Y + PADDING + i * LINE_HEIGHT, COLOR_TEXT)
  })
}
