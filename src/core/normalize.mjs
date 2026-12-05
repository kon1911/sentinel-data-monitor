import { sourceUrl, zone } from '../config/live.mjs'
import { validateResponse } from './validate.mjs'
import { kstDay, sourceTime } from './time.mjs'
export function normalize(sample) {
  if (sample.url !== sourceUrl || sample.status !== 200) throw Error('정상 원천 응답이 필요합니다.')
  const data = JSON.parse(sample.body)
  validateResponse(data)
  const fetched = new Date(sample.fetched_at).toISOString()
  return { signal_id:'seoul-temperature', normalized_value:data.current.temperature_2m,
    unit:data.current_units.temperature_2m, source_name:'Open-Meteo', source_url:sample.url,
    source_time:sourceTime(data.current.time, data.utc_offset_seconds), fetched_at:fetched,
    record_timezone:zone, record_date:kstDay(fetched) }
}
export function receiptFields(reading) {
  return { source_url:reading.source_url, source_observed_at:reading.source_time,
    normalized_value:reading.normalized_value, unit:reading.unit }
}
