import { zone } from '../config/live.mjs'
export function kstDay(timestamp) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(timestamp))
}
export function sourceTime(local, offset) {
  if (offset !== 32400 || typeof local !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(local)) throw Error('서울 원천 시각 또는 오프셋 오류')
  const full = local.length === 16 ? local + ':00' : local
  const instant = new Date(full + '+09:00')
  if (new Date(instant.getTime() + offset * 1000).toISOString().slice(0,19) !== full) throw Error('원천 날짜 오류')
  return instant.toISOString()
}
