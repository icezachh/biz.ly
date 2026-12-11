import { createInitialState, clone } from './domain.js';
const DB_NAME='bizly-local', STORE='app';
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,1);req.onupgradeneeded=()=>req.result.createObjectStore(STORE);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
export async function loadState(){
  try{const db=await openDB();const value=await new Promise((resolve,reject)=>{const req=db.transaction(STORE,'readonly').objectStore(STORE).get('state');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});db.close();if(value)return value;}catch(error){console.warn('IndexedDB unavailable; using local fallback.',error);}
  try{const raw=localStorage.getItem('bizly-state');if(raw)return JSON.parse(raw);}catch{}
  return createInitialState();
}
export async function saveState(state){
  try{const db=await openDB();await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(clone(state),'state');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();}
  catch(error){console.warn('IndexedDB save failed; trying local fallback.',error);try{localStorage.setItem('bizly-state',JSON.stringify(state));}catch(e){throw new Error('Storage is full or unavailable. Export a backup and free device storage.');}}
}
export function downloadBackup(state){const blob=new Blob([JSON.stringify({format:'bizly-backup',version:1,exportedAt:new Date().toISOString(),data:state},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`Bizly-backup-${new Date().toISOString().slice(0,10)}.bizly`;a.style.display='none';document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url);},1000);}
export async function restoreBackup(file){const text=await file.text();let parsed;try{parsed=JSON.parse(text);}catch{throw new Error('This backup file is not valid JSON.');}const value=parsed.data||parsed;if(!value||!Array.isArray(value.items)||!Array.isArray(value.invoices)||!value.business)throw new Error('This file does not look like a Biz.ly backup.');return value;}
