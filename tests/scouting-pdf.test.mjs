import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fitScoutingPage,scoutingRasterScale,scopeScoutingCss} from '../lib/scouting-pdf.mjs'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('A4 output fits each scouting card with eight millimetres of whitespace',()=>{
  for(const [w,h] of [[733,1050],[733,2400],[500,400],[100,10000]]){
    const p=fitScoutingPage(w,h)
    assert.ok(p.x>=8-1e-8&&p.y===8&&p.x+p.w<=202+1e-8&&p.y+p.h<=289+1e-8)
    assert.ok(Math.abs(p.w/p.h-w/h)<1e-9)
  }
  assert.throws(()=>fitScoutingPage(0,100))
})
test('raster allocation stays within bounded canvas dimensions',()=>{
  for(const [w,h] of [[733,1050],[733,4000],[733,15000]]){
    const s=scoutingRasterScale(w,h)
    assert.ok(s<=2.5&&w*s<=4096&&h*s<=4096&&w*h*s*s<=10000000+1e-7)
  }
})
test('print card css is scoped and contains no page globals or print styles',()=>{
  const css=scopeScoutingCss('@page{size:A4}*{box-sizing:border-box}body{color:black}header p, h1{margin:0}@media print{body{display:none}}')
  assert.equal(css,'.scout-render,.scout-render *{box-sizing:border-box}.scout-render{color:black}.scout-render header p,.scout-render h1{margin:0}')
})
test('scouting export does not depend on a new tab; creates a PDF and restores preview',()=>{
  const jsx=read('app/boxscore/scouting-export.js'), pdf=read('app/boxscore/scouting-pdf.js')
  assert.doesNotMatch(jsx,/window\.open|win\.closed|Sta pop-ups toe/)
  assert.match(jsx,/createScoutingPdf\(cards,scoutingCardCss/)
  assert.match(jsx,/AbortController/)
  assert.match(pdf,/pdf\.addPage\('a4','portrait'\)/)
  assert.match(pdf,/pdf\.output\('blob'\)/)
  assert.match(pdf,/download=\{result.name\}/)
  assert.match(pdf,/navigator\.share\(\{files:/)
  assert.match(pdf,/URL\.revokeObjectURL/)
})
