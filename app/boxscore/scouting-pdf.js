'use client'

import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {DialogFocus} from '../../components/dialog-focus'
import {A4,fitScoutingPage,scoutingRasterScale,scopeScoutingCss} from '../../lib/scouting-pdf.mjs'
import './scouting-pdf.css'

function jpegBlob(canvas){
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('De scoutingkaart kon niet als afbeelding worden opgeslagen.')),'image/jpeg',.94))
}

// Generate entirely on-device. No pop-ups, no PDF service, one PDF page per card.
export async function createScoutingPdf(cards,cardCss,{signal,onProgress}={}){
  if(!cards.length)throw new Error('Selecteer minimaal één speelster.')
  signal?.throwIfAborted()
  const [{default:html2canvas},{jsPDF}]=await Promise.all([import('html2canvas'),import('jspdf')])
  signal?.throwIfAborted()
  const pdf=new jsPDF({orientation:'portrait',unit:'mm',format:'a4',compress:true,precision:4})
  pdf.setProperties({title:'Mijn OG – Scoutingkaarten',creator:'Mijn OG'})
  const host=document.createElement('div')
  host.className='scout-render'
  host.setAttribute('aria-hidden','true')
  host.style.cssText='position:absolute;left:-10000px;top:0;width:194mm;pointer-events:none;z-index:-1'
  const style=document.createElement('style')
  style.textContent=scopeScoutingCss(cardCss)
  document.head.append(style)
  document.body.append(host)
  const pages=[]
  try{
    await document.fonts?.ready
    for(let i=0;i<cards.length;i++){
      signal?.throwIfAborted()
      host.innerHTML=cards[i]
      const sheet=host.querySelector('.sheet')
      if(!sheet)throw new Error('Scoutingkaart '+(i+1)+' ontbreekt.')
      const {width,height}=sheet.getBoundingClientRect()
      const fit=fitScoutingPage(width,height)
      const canvas=await html2canvas(sheet,{scale:scoutingRasterScale(width,height),backgroundColor:'#ffffff',logging:false,removeContainer:true,windowWidth:Math.max(800,Math.ceil(width)),windowHeight:Math.max(1100,Math.ceil(height)),width:Math.ceil(width),height:Math.ceil(height)})
      let blob
      try{
        signal?.throwIfAborted()
        blob=await jpegBlob(canvas)
      }finally{canvas.width=0;canvas.height=0}
      signal?.throwIfAborted()
      if(i)pdf.addPage('a4','portrait')
      pdf.addImage(new Uint8Array(await blob.arrayBuffer()),'JPEG',fit.x,fit.y,fit.w,fit.h,undefined,'FAST')
      pages.push({blob,...fit})
      onProgress?.(i+1,cards.length)
      // Let the browser paint progress and respond to cancellation between pages.
      await new Promise(resolve=>setTimeout(resolve,0))
    }
    signal?.throwIfAborted()
    const blob=pdf.output('blob')
    const name='Mijn-OG-scoutingkaarten-'+new Date().toISOString().slice(0,10)+'.pdf'
    return {blob,name,pages}
  }finally{host.remove();style.remove()}
}

export function ScoutingPdfPreview({result,onClose}){
  const [assets,setAssets]=useState(null),[notice,setNotice]=useState('')
  useEffect(()=>{
    const pdf=URL.createObjectURL(result.blob)
    const pages=result.pages.map(page=>({...page,url:URL.createObjectURL(page.blob)}))
    const file=new File([result.blob],result.name,{type:'application/pdf'})
    setAssets({pdf,pages,file})
    return ()=>{URL.revokeObjectURL(pdf);pages.forEach(page=>URL.revokeObjectURL(page.url))}
  },[result])
  const canShare=!!(assets&&typeof navigator!=='undefined'&&navigator.share&&navigator.canShare?.({files:[assets.file]}))
  async function share(){
    if(!canShare)return
    setNotice('')
    try{await navigator.share({files:[assets.file],title:'Mijn OG scoutingkaarten'})}
    catch(e){if(e.name!=='AbortError')setNotice('Delen is niet gelukt. Download de PDF en voeg deze toe in WhatsApp.')}
  }
  return createPortal(<div className="scout-pdf-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
    <section className="scout-pdf-modal" role="dialog" aria-modal="true" aria-label="Scoutingkaarten PDF">
      <DialogFocus onClose={onClose}/>
      <style media="print">{'@page{size:A4 portrait;margin:0}'}</style>
      <header className="scout-pdf-header"><div><h2>Scoutingkaarten</h2><p>{result.pages.length} {result.pages.length===1?'pagina':'pagina’s'} · A4</p></div><button type="button" className="scout-pdf-close" onClick={onClose} aria-label="Sluiten">×</button></header>
      <div className="scout-pdf-actions">
        {assets&&<a href={assets.pdf} download={result.name} className="primary scout-pdf-download">Download PDF</a>}
        {canShare&&<button className="secondary" type="button" onClick={share}>Deel PDF</button>}
        <button className="secondary" type="button" disabled={!assets} onClick={()=>window.print()}>Afdrukken</button>
      </div>
      {notice&&<p role="status" className="scout-pdf-message">{notice}</p>}
      <div className="scout-pdf-pages" aria-label="PDF-voorbeeld">
        {assets?assets.pages.map((page,i)=><div className="scout-pdf-page" key={i}><img src={page.url} alt={'Scoutingkaart '+(i+1)+' van '+assets.pages.length} style={{left:(page.x/A4.width*100)+'%',top:(page.y/A4.height*100)+'%',width:(page.w/A4.width*100)+'%',height:(page.h/A4.height*100)+'%'}}/></div>):<p role="status">PDF laden…</p>}
      </div>
    </section>
  </div>,document.body)
}
