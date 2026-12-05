import {currencies,upsertBatch} from './model.mjs'
import {kstDay} from '../core/time.mjs'
export const api='https://open.er-api.com/v6/latest/USD'
export const liveKey='sentinel-fx.live.usd.v1'
export function readLive(storage){
  return JSON.parse(storage.getItem(liveKey)??'{"rows":[],"days":{}}')
}
function instant(seconds){
  if(!Number.isSafeInteger(seconds)||seconds<=0||seconds>253402300799)throw Error('원천 갱신 시각 오류')
  return new Date(seconds*1000).toISOString()
}
export async function collectLive(storage,request=fetch,now=()=>new Date().toISOString()){
  const response=await request(api,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)})
  if(!response.ok)throw Error('HTTP '+response.status)
  const body=await response.text(), fetched_at=now()
  let raw
  try{raw=JSON.parse(body)}catch{throw Error('응답 JSON 형식 오류')}
  if(raw?.result!=='success'||raw.base_code!=='USD'||raw.rates?.USD!==1)throw Error('응답 결과 또는 USD 기준 오류')
  const source_time=instant(raw.time_last_update_unix),next=instant(raw.time_next_update_unix)
  if(next<=source_time)throw Error('다음 갱신 시각 오류')
  const rates={}
  for(const code of ['KRW',...currencies.map(c=>c.code)]){
    const value=raw.rates[code]
    if(!Number.isFinite(value)||value<=0)throw Error(code+' 원천 환율 누락 또는 형식 오류')
    rates[code]=value
  }
  const record_date=kstDay(fetched_at)
  const readings=currencies.map(c=>({signal_id:c.signal,normalized_value:c.quantity*rates.KRW/rates[c.code],unit:c.unit,source_name:'ExchangeRate-API',source_url:api,source_time,fetched_at,record_timezone:'Asia/Seoul',record_date}))
  const prior=readLive(storage)
  if(prior.days[record_date]?.fetched_at>=fetched_at)return prior
  const rows=upsertBatch(prior.rows,readings)
  const batch={http:response.status,result:raw.result,base_code:raw.base_code,rates,source_time,next,fetched_at,record_date}
  const state={rows,days:{...prior.days,[record_date]:batch}}
  storage.setItem(liveKey,JSON.stringify(state))
  return state
}

