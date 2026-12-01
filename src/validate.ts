/**
 * JSON 검증 도우미.
 *
 * loadJson은 unknown을 돌려준다. 각 데이터 모듈(tilemap, mapObjects)은 이 함수들로 모양을 하나씩 확인하고
 * 타입이 붙은 값을 만든다. 잘못된 파일이면 "어느 파일의 어느 필드가 왜 틀렸는지" 메시지와 함께 즉시 실패한다.
 * 맵을 손으로 작성하는 동안(Phase 9까지) 이 메시지가 가장 많이 보게 될 에러다.
 *
 * 왜 별도 파일인가:
 * 원래 tilemap.ts 안에 있었지만, mapObjects.ts도 같은 함수가 필요하다.
 * mapObjects가 tilemap에서 가져오면 "tilemap → mapObjects(parseObjects) → tilemap(검증 함수)" 순환이 생긴다.
 * 공통 부품을 아무것도 import하지 않는 모듈로 빼면, 양쪽 모두 이 모듈만 바라보게 되어 순환이 사라진다.
 */

export type JsonObject = Record<string, unknown>

export function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 반환 타입 never: 이 함수를 호출한 뒤의 코드는 실행되지 않는다고 TypeScript가 안다 (타입 좁히기에 쓰인다) */
export function fail(source: string, message: string): never {
  throw new Error(`${source}: ${message}`)
}

export function readString(obj: JsonObject, key: string, source: string): string {
  const value = obj[key]
  if (typeof value !== 'string') fail(source, `"${key}"는 문자열이어야 합니다`)
  return value
}

export function readBoolean(obj: JsonObject, key: string, source: string): boolean {
  const value = obj[key]
  if (typeof value !== 'boolean') fail(source, `"${key}"는 true 또는 false여야 합니다`)
  return value
}

/** 정수. 범위 검사는 부르는 쪽에서 한다 (맵 크기처럼 범위가 상황마다 다르기 때문) */
export function readInteger(obj: JsonObject, key: string, source: string): number {
  const value = obj[key]
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    fail(source, `"${key}"는 정수여야 합니다`)
  }
  return value
}

export function readPositiveInt(obj: JsonObject, key: string, source: string): number {
  const value = obj[key]
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    fail(source, `"${key}"는 1 이상의 정수여야 합니다`)
  }
  return value
}
