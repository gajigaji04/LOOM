/**
 * 에셋 로딩.
 *
 * 이미지는 요청한 "다음에" 도착한다 (비동기).
 * new Image()에 src를 넣은 직후 drawImage를 하면 아직 데이터가 없어서 아무것도 그려지지 않는다.
 * 그래서 로딩을 Promise로 감싸고, 게임은 "전부 로드될 때까지 기다린 뒤" 시작한다.
 */

/**
 * public/ 기준 경로를 실제 URL로 바꾼다.
 *
 * '/assets/player.png'처럼 '/'로 시작하는 절대 경로를 쓰면 사이트 루트에 배포할 때만 동작한다.
 * GitHub Pages처럼 'https://아이디.github.io/LOOM/' 하위 경로에 배포하면 404가 난다.
 * import.meta.env.BASE_URL은 Vite 설정의 base 값(기본 '/')이라 어디에 배포하든 맞는 경로가 된다.
 */
function toUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`
}

/**
 * JSON 파일 하나를 로드한다.
 *
 * 반환 타입이 unknown인 이유: fetch한 JSON이 실제로 어떤 모양인지 TypeScript는 알 수 없다.
 * `as TileMap`처럼 단언하면 타입 검사는 통과하지만, 파일이 틀렸을 때 엉뚱한 곳에서 터진다.
 * 그래서 unknown으로 받고, 사용하는 쪽에서 모양을 검사한 뒤 타입을 붙인다. (tilemap.ts의 parse 함수들)
 */
export async function loadJson(path: string): Promise<unknown> {
  const url = toUrl(path)

  // fetch는 404여도 예외를 던지지 않는다. 네트워크 자체가 실패할 때만 던진다.
  // 그래서 응답 상태(ok)를 직접 확인해야 한다.
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`JSON 로드 실패 (${response.status}): ${url}`)
  }

  try {
    return await response.json()
  } catch {
    throw new Error(`JSON 형식 오류: ${url}`)
  }
}

/**
 * 이미지 하나를 로드한다.
 * @param path public/ 기준 경로. 예: 'assets/player.png'
 */
export function loadImage(path: string): Promise<HTMLImageElement> {
  const url = toUrl(path)

  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    // 브라우저의 기본 에러(Event)에는 어떤 파일이 실패했는지 정보가 없다. 경로를 메시지에 직접 넣는다.
    image.onerror = () => reject(new Error(`이미지 로드 실패: ${url}`))
    // 핸들러를 먼저 등록하고 src를 마지막에 넣는다. (src를 넣는 순간 로딩이 시작된다)
    image.src = url
  })
}

/**
 * 웹폰트 하나를 로드해서 문서에 등록한다. 등록한 뒤에는 ctx.font = '12px <family>'로 쓸 수 있다.
 *
 * 왜 미리 로드해야 하는가:
 * CSS의 @font-face는 "글자를 처음 그릴 때" 내려받기 시작한다. Canvas는 그 순간 폰트가 아직 없으면
 * 에러 없이 다른 글꼴(대체 폰트)로 그려버리고, 다시 그려주지도 않는다.
 * 그래서 이미지처럼 FontFace API로 직접 로드하고, 시작 순서에서 "로드 완료"를 기다린다.
 *
 * @param family ctx.font에서 쓸 이름 (예: 'Galmuri11')
 * @param path   public/ 기준 경로 (예: 'assets/fonts/Galmuri11.woff2')
 */
export async function loadFont(family: string, path: string): Promise<void> {
  const url = toUrl(path)
  const face = new FontFace(family, `url(${url})`)
  try {
    await face.load()
  } catch {
    // 기본 에러(DOMException: "A network error occurred")에는 어떤 파일인지 정보가 없다.
    throw new Error(`폰트 로드 실패: ${url}`)
  }
  document.fonts.add(face)
}
