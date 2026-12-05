import { fetchSample } from '../src/adapters/live.mjs'
import { saveSample } from '../src/storage/live.mjs'
console.log(JSON.stringify(await saveSample(await fetchSample()),null,2))
