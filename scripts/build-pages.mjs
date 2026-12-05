import {readFile,copyFile,mkdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join,dirname,resolve} from 'node:path'
const root=fileURLToPath(new URL('../',import.meta.url))
const dest=resolve(process.argv[2]??join(root,'dist'))
const assets='official-assets/t04-real-information-board-public-v1/'
const manifest=JSON.parse(await readFile(join(root,assets,'asset-manifest.json')))
const files=new Map([['index.html','src/fx/index.html'],['audit/tests.json','reports/tests.json']])
for(const name of ['style.css','view.mjs','model.mjs','lab.mjs','audit.mjs','live-rates.mjs','integrity.mjs'])files.set('src/fx/'+name,'src/fx/'+name)
for(const path of ['src/core/time.mjs','src/config/live.mjs','data/fx/chart.json'])files.set(path,path)
for(const path of ['asset-manifest.json',...manifest.files.map(f=>f.path)])files.set('assets/'+path,assets+path)
for(const [to,from] of files){
  await mkdir(dirname(join(dest,to)),{recursive:true})
  await copyFile(join(root,from),join(dest,to))
}
await writeFile(join(dest,'.nojekyll'),'')
console.log(files.size+1,'static files')
