'use client'

import { useEffect, useState } from 'react'
import { cropImageFile } from '../lib/images'
import { Icon } from './ui'

export function ImageCropModal({ file, shape='circle', onClose, onSave }) {
  const [url, setUrl] = useState('')
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({x:0,y:0})
  const [drag, setDrag] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { const next=URL.createObjectURL(file); setUrl(next); return () => URL.revokeObjectURL(next) }, [file])
  function move(e) { if(!drag) return; setOffset({x:drag.ox + e.clientX-drag.x, y:drag.oy + e.clientY-drag.y}) }
  async function save() { setBusy(true); try { const blob=await cropImageFile(file,{shape,zoom,offset,maxBytes:shape==='circle'?100*1024:300*1024}); await onSave(blob) } finally { setBusy(false) } }
  return <div className="modal-backdrop crop-backdrop" onMouseDown={e => { if(e.target===e.currentTarget) onClose() }}><section className="crop-modal"><header><div><p className="eyebrow orange">FOTO AANPASSEN</p><h2>{shape==='circle'?'Profielfoto uitlijnen':'Teamfoto uitlijnen'}</h2></div><button className="sheet-icon-button" onClick={onClose}><Icon name="close"/></button></header><div className={`crop-stage ${shape}`} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setDrag({x:e.clientX,y:e.clientY,ox:offset.x,oy:offset.y}) }} onPointerMove={move} onPointerUp={() => setDrag(null)}>{url && <img src={url} alt="Foto uitsnijden" draggable="false" style={{transform:`translate(${offset.x}px, ${offset.y}px) scale(${zoom})`}}/>}<div className="crop-mask"/></div><label className="crop-zoom"><span>Zoom</span><input type="range" min="1" max="2.5" step="0.05" value={zoom} onChange={e => setZoom(Number(e.target.value))}/></label><p className="crop-help">Sleep de foto om hem goed uit te lijnen.</p><div className="crop-actions"><button className="secondary" onClick={onClose}>Annuleren</button><button className="primary" disabled={busy} onClick={save}>{busy?'Verwerken…':'Opslaan'}</button></div></section></div>
}
