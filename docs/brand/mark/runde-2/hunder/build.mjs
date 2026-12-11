// Inlines the engine into the page, so index.html is one self-contained file.
import { readFileSync, writeFileSync } from 'node:fs'
const dir = new URL('.', import.meta.url).pathname
const page = readFileSync(dir + 'page.src.html', 'utf8').replace('/*ENGINE*/', () => readFileSync(dir + 'engine.part.js', 'utf8'))
writeFileSync(dir + 'index.html', page)
console.log('built', page.length)
