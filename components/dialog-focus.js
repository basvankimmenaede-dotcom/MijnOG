'use client'
import {useEffect,useRef} from 'react'
const focusable='button:not([disabled]),a[href],input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
const stack=[]
let previousOverflow=''
function visible(el){return !!(el&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden'&&!el.closest('[hidden],[inert]'))}
function topDialog(){
  const nodes=[...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].filter(visible)
  return nodes[nodes.length-1]
}
export function DialogFocus({onClose,closeOnEscape=true}){
  const anchor=useRef(null),closeRef=useRef(onClose),escapeRef=useRef(closeOnEscape)
  closeRef.current=onClose;escapeRef.current=closeOnEscape
  useEffect(()=>{
    const dialog=anchor.current?.closest('[role="dialog"]')
    if(!dialog)return
    const before=document.activeElement,oldTab=dialog.getAttribute('tabindex')
    dialog.tabIndex=-1
    if(!stack.length){previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden'}
    stack.push(dialog)
    const frame=requestAnimationFrame(()=>{if(topDialog()===dialog&&!dialog.contains(document.activeElement))dialog.focus({preventScroll:true})})
    function key(e){
      if(topDialog()!==dialog)return
      if(e.key==='Escape'&&escapeRef.current&&closeRef.current){e.preventDefault();e.stopPropagation();closeRef.current();return}
      if(e.key!=='Tab')return
      const items=[...dialog.querySelectorAll(focusable)].filter(visible)
      if(!items.length){e.preventDefault();dialog.focus();return}
      const first=items[0],last=items[items.length-1],active=document.activeElement
      if(e.shiftKey&&(active===first||active===dialog||!dialog.contains(active))){e.preventDefault();last.focus()}
      else if(!e.shiftKey&&(active===last||active===dialog||!dialog.contains(active))){e.preventDefault();first.focus()}
    }
    document.addEventListener('keydown',key,true)
    return()=>{
      cancelAnimationFrame(frame);document.removeEventListener('keydown',key,true)
      const idx=stack.indexOf(dialog);if(idx>=0)stack.splice(idx,1)
      if(!stack.length)document.body.style.overflow=previousOverflow
      if(oldTab===null)dialog.removeAttribute('tabindex');else dialog.setAttribute('tabindex',oldTab)
      requestAnimationFrame(()=>{if(before?.isConnected&&visible(before)&&(!topDialog()||topDialog().contains(before)))before.focus({preventScroll:true})})
    }
  },[])
  return <span ref={anchor} className="og-focus-anchor" aria-hidden="true"/>
}
