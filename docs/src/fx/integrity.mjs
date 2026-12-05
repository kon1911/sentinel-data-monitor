export async function checkAssetIntegrity(){
  const manifest=await fetch('assets/asset-manifest.json',{cache:'no-store'})
  if(!manifest.ok)throw Error('manifest 읽기 실패')
  const {files:entries}=await manifest.json()
  const files=await Promise.all(entries.map(async entry=>{
    if(!/^(?:fixtures\/)?[\w-]+(?:\.[\w-]+)+$/.test(entry.path))throw Error('자산 경로 오류')
    const response=await fetch('assets/'+entry.path,{cache:'no-store'})
    if(!response.ok)return {path:entry.path,ok:false}
    const bytes=await response.arrayBuffer()
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
    const sha=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')
    return {path:entry.path,ok:bytes.byteLength===entry.bytes&&sha===entry.sha256}
  }))
  return {files,checked_at:new Date().toISOString()}
}
