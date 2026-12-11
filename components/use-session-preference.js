'use client'
import {useEffect,useState} from 'react'
// Store harmless screen choices per account, not profile data or credentials.
export function useSessionPreference(userId,name,initial){
  const key=userId?'mijn-og:ui:'+userId+':'+name:null
  const [stored,setStored]=useState(null)
  const value=stored?.key===key?stored.value:(typeof initial==='function'?initial():initial)
  useEffect(()=>{
    if(!key){setStored(null);return}
    try{const item=sessionStorage.getItem(key);setStored({key,value:item===null?(typeof initial==='function'?initial():initial):item})}
    catch{setStored({key,value:typeof initial==='function'?initial():initial})}
  },[key])
  function setValue(next){
    const v=typeof next==='function'?next(value):next
    setStored({key,value:v})
    if(key)try{sessionStorage.setItem(key,String(v))}catch{}
  }
  return [value,setValue]
}
