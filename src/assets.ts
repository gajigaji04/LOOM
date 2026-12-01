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
 * '/assets/test.png'처럼 '/'로 시작하는 절대 경로를 쓰면 사이트 루트에 배포할 때만 동작한다.
 * GitHub Pages처럼 'https://아이디.github.io/LOOM/' 하위 경로에 배포하면 404가 난다.
 * import.meta.env.BASE_URL은 Vite 설정의 base 값(기본 '/')이라 어디에 배포하든 맞는 경로가 된다.
 */
function toUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`
}

/**
 * 이미지 하나를 로드한다.
 * @param path public/ 기준 경로. 예: 'assets/test.png'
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
