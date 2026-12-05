import { sourceUrl } from '../config/live.mjs'
export async function fetchSample() {
  const start = performance.now()
  const response = await fetch(sourceUrl, { signal:AbortSignal.timeout(15000), redirect:'error', cache:'no-store' })
  if (!response.ok) throw Error('Open-Meteo HTTP ' + response.status)
  const body = await response.text()
  return { body, url:response.url, status:response.status, fetched_at:new Date().toISOString(), duration_ms:performance.now()-start }
}
