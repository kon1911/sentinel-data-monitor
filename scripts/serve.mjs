import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fetchSample } from '../src/adapters/live.mjs'
import { readState, saveSample } from '../src/storage/live.mjs'
const port = Number(process.env.SENTINEL_PORT || 4173)
const host = '127.0.0.1:' + port
const staticFiles = { '/':['index.html','text/html'], '/view.mjs':['view.mjs','text/javascript'], '/style.css':['style.css','text/css'] }
let pending
createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  try {
    if (req.headers.host !== host) { res.writeHead(403).end(); return }
    if (req.method === 'POST' && req.url === '/refresh') {
      if (req.headers.origin !== 'http://' + host || req.headers['x-sentinel-refresh'] !== '1') { res.writeHead(403).end(); return }
      pending ??= fetchSample().then(s => saveSample(s)).finally(() => {pending = undefined})
      await pending
    } else if (req.method === 'GET' && Object.hasOwn(staticFiles,req.url)) {
      const [file,type] = staticFiles[req.url]
      const content = await readFile(new URL('../src/ui/' + file,import.meta.url))
      res.writeHead(200,{'Content-Type':type+'; charset=utf-8'}).end(content); return
    } else if (req.method !== 'GET' || req.url !== '/state') { res.writeHead(404).end(); return }
    const state = await readState()
    res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(state))
  } catch (error) {
    res.writeHead(502,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify({error:error.message}))
  }
}).listen(port,'127.0.0.1',()=>console.log('http://' + host))
