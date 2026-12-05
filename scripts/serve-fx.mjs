import {createServer} from 'node:http'
import {readFile,stat} from 'node:fs/promises'
import {extname,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import './build-pages.mjs'
const root=fileURLToPath(new URL('../dist/',import.meta.url))
const port=Number(process.env.SENTINEL_PORT||4183)
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.md':'text/plain'}
createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    const local=pathname.replace(/^\/sentinel-data-monitor(?=\/)/,'')
    const file=resolve(root,'.'+(local==='/'?'/index.html':local))
    if(req.method!=='GET'||!file.startsWith(resolve(root)+sep)||!(await stat(file)).isFile())throw Error()
    res.writeHead(200,{'Content-Type':(types[extname(file)]??'application/octet-stream')+'; charset=utf-8','Cache-Control':'no-store'}).end(await readFile(file))
  }catch{res.writeHead(404).end()}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/sentinel-data-monitor/'))
