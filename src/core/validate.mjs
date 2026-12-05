import { zone } from '../config/live.mjs'
export function validateResponse(data) {
  if (!Number.isFinite(data?.current?.temperature_2m)) throw Error('원천 기온이 유한한 숫자가 아닙니다.')
  if (data.current_units?.temperature_2m !== '°C') throw Error('원천 단위 오류')
  if (data.timezone !== zone || data.utc_offset_seconds !== 32400) throw Error('원천 시간대 오류')
}
