"use strict";
// Legacy storage and lossless larger browser saves. Exported files remain ordinary JSON.
const CAREER_PACK_FORMAT='hockey-manager-lzw16-v4';
const CAREER_INTERN_PACK_FORMAT='hockey-manager-lzw16-v3';
const CAREER_RESET_PACK_FORMAT='hockey-manager-lzw16-v2';
const CAREER_LEGACY_PACK_FORMAT='hockey-manager-lzw16-v1';
const careerPackedKeys=new Set();
const CAREER_TEXT_LIMIT=96000000;
const careerLarge={db:null,opening:null,values:null,revision:null,queue:Promise.resolve()};
function careerOtherTabError(){return Object.assign(Error('En annan flik har en nyare sparning.'),{name:'CareerOtherTabError'});}
function careerDBRevisionKey(){return careerDBSlot('revision');}

function careerBrowserDB(){return typeof window!=='undefined'&&!window.hockeyDesktop&&globalThis.indexedDB;}
function careerDBMarker(){return iceCareerIsolation()+'hockey_manager_extended_storage_v1';}
function careerDBWasUsed(){return typeof window!=='undefined'&&!window.hockeyDesktop&&localStorage.getItem(careerDBMarker())==='1';}
function careerDBSlot(key){return iceCareerIsolation()+key;}
function careerDBOpen(){
 if(careerLarge.db)return Promise.resolve(careerLarge.db);
 if(careerLarge.opening)return careerLarge.opening;
 careerLarge.opening=new Promise((resolve,reject)=>{
  const req=indexedDB.open('hockey-manager-careers-v1',2);
  let settled=false;
  const fail=error=>{if(!settled){settled=true;reject(error||Error('Spelets större sparutrymme kunde inte öppnas.'));}};
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('careers'))req.result.createObjectStore('careers');};
  req.onblocked=()=>fail();
  req.onerror=()=>fail(req.error);
  req.onsuccess=()=>{
   if(settled){req.result.close();return;}
   settled=true;const db=req.result;
   db.onversionchange=()=>{db.close();if(careerLarge.db===db)careerLarge.db=null;};
   careerLarge.db=db;resolve(db);
  };
 }).finally(()=>{careerLarge.opening=null;});
 return careerLarge.opening;
}
function careerDBRead(){
 return careerDBOpen().then(db=>new Promise((resolve,reject)=>{
  const tx=db.transaction('careers'),store=tx.objectStore('careers');
  const current=store.get(careerDBSlot(CAREER_SAVE_KEY)),previous=store.get(careerDBSlot(PREVIOUS_CAREER_KEY));
  const revision=store.get(careerDBRevisionKey());
  tx.onabort=()=>reject(tx.error||Error('Kunde inte läsa sparutrymmet.'));
  tx.oncomplete=()=>{
   careerLarge.revision=revision.result??0;
   if(current.result!==undefined||previous.result!==undefined)careerLarge.values=new Map([[CAREER_SAVE_KEY,current.result??null],[PREVIOUS_CAREER_KEY,previous.result??null]]);
   resolve();
  };
 }));
}
function careerDBWrite(entries){
 // Before touching an extended save, reserve a marker. A tab that did not
 // load the database must not adopt a newer save's revision on its first write.
 if(!careerDBWasUsed()){
  localStorage.setItem(careerDBMarker(),'1');
  careerLarge.revision=0;
 }
 if(careerLarge.revision===null)throw careerOtherTabError();
 // Queue only this tab's writes in order. Other tabs still compare the
 // revision and write both slots inside one read/write transaction.
 const run=careerLarge.queue.then(()=>careerDBOpen()).then(db=>careerDBCommit(db,entries));
 careerLarge.queue=run.catch(()=>{});
 return run;
}
function careerDBCommit(db,entries){
 const updates=new Map(entries);
 const retain=!careerLarge.values?[CAREER_SAVE_KEY,PREVIOUS_CAREER_KEY].filter(key=>!updates.has(key)).map(key=>[key,careerStorageBackend().getItem(key)]):[];
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('careers','readwrite',{durability:'strict'}),store=tx.objectStore('careers');
  const check=store.get(careerDBRevisionKey()),expected=careerLarge.revision;
  let failure=null;
  tx.onabort=()=>reject(failure||tx.error||Error('Sparningen kunde inte slutföras.'));
  tx.oncomplete=()=>{
   careerLarge.revision=expected+1;careerLarge.values??=new Map();
   for(const [key,value] of updates)careerLarge.values.set(key,value);
   resolve(true);
  };
  check.onsuccess=()=>{
   if((check.result??0)!==expected){failure=careerOtherTabError();tx.abort();return;}
   store.put(expected+1,careerDBRevisionKey());
   for(const [key,value] of updates)store.put(value,careerDBSlot(key));
   for(const [key,legacy] of retain){
    const read=store.get(careerDBSlot(key));
    read.onsuccess=()=>{
     const value=read.result===undefined?legacy:read.result;updates.set(key,value);
     if(read.result===undefined)store.put(value,careerDBSlot(key));
    };
   }

  };
 });
}
function careerQuotaError(error){return ['QuotaExceededError','NS_ERROR_DOM_QUOTA_REACHED'].includes(error?.name)||error?.code===22||error?.code===1014;}
function careerPersist(write,entries){
 // Preserve the established synchronous desktop/legacy contract. A browser
 // already using the database writes only there, so stale copies cannot win.
 if(careerLarge.revision!==null||careerDBWasUsed())return careerDBWrite(entries);
 try{return write();}catch(error){
  if(!careerBrowserDB()||!careerQuotaError(error))throw error;
  return careerDBWrite(entries);
 }
}
// One storage interface. The browser keeps its existing keys/format; desktop
// writes the same career JSON through a narrow, sandboxed file bridge.
function iceCareerIsolation(){
 if(typeof window==='undefined'||!window.location)return '';
 if(window.hockeyDesktop)return window.hockeyDesktop.icePilot===true?'hm-ice-pilot-v1:':'';
 const u=window.location;
 return u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)&&/(?:^|[?&])icePilot=1(?:&|$)/.test(u.search||'')?'hm-ice-pilot-v1:':'';
}
const careerSpatialMarker='domestic-release-v1';
function careerSpatialReleaseAvailable(){return globalThis.HockeySpatialRelease?.ordinaryCareer===true;}
function careerCanReadIceSave(saved){
 if(!saved?.icePilotCareer)return true;
 const released=saved.icePilotKind===careerSpatialMarker;
 return released?!iceCareerIsolation()&&careerSpatialReleaseAvailable():Boolean(iceCareerIsolation());
}
function careerStorageBackend(){
 if(typeof window!=='undefined'&&window.hockeyDesktop)return window.hockeyDesktop.storage;
 const prefix=iceCareerIsolation();
 if(!prefix)return localStorage;
 return {getItem:k=>localStorage.getItem(prefix+k),setItem:(k,v)=>localStorage.setItem(prefix+k,v),removeItem:k=>localStorage.removeItem(prefix+k)};
}
const careerStorage={getItem:key=>careerLarge.values?careerLarge.values.get(key)??null:careerStorageBackend().getItem(key),setItem:(key,value)=>careerStorageBackend().setItem(key,value),removeItem:key=>careerStorageBackend().removeItem(key)};
function careerStorageHash(text){let hash=2166136261;for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619);}return hash>>>0;}
function careerIntern(text){
 const marker='\ue000',tokens=/"(?:\\.|[^"\\])*"/g,counts=new Map();
 for(const [token] of text.matchAll(tokens))if(token.length>=8)counts.set(token,(counts.get(token)||0)+1);
 const dictionary=[...counts].filter(([s,n])=>n>=3&&s.length*(n-1)>n*5+10)
  .sort((a,b)=>(b[0].length-5)*(b[1]-1)-(a[0].length-5)*(a[1]-1)).slice(0,2048).map(([s])=>s);
 const ids=new Map(dictionary.map((s,i)=>[s,i.toString(36)]));
 return {dictionary,text:text.replace(tokens,s=>ids.has(s)?marker+ids.get(s)+';':s.replaceAll(marker,marker+'!'))};
}
function careerExpand(text,dictionary,length){
 if(!Array.isArray(dictionary)||dictionary.length>2048||dictionary.some(s=>typeof s!=='string')||dictionary.reduce((n,s)=>n+s.length,0)>length)throw Error('Ogiltig textordlista i sparfilen.');
 let expanded=0;
 return text.replace(/\ue000(!|[0-9a-z]+;)/g,(_,id)=>{
  const value=id==='!'?'\ue000':dictionary[parseInt(id,36)];
  if(value===undefined||(expanded+=value.length)>length)throw Error('Skadad textordlista i sparfilen.');
  return value;
 });
}
function careerPack(original){
 const interned=careerIntern(original),text=interned.text;
 const dictionary=new Map(),codes=[];let next=256,prefix=null;
 const byte=value=>{
  if(prefix===null){prefix=value;return;}
  const key=prefix*256+value,found=dictionary.get(key);
  if(found!==undefined){prefix=found;return;}
  codes.push(prefix);
  if(next<65535)dictionary.set(key,next++);
  else {codes.push(65535);dictionary.clear();next=256;}
  prefix=value;
 };
 // JSON text is well-formed Unicode. UTF-8 avoids storing a zero byte after
 // every ASCII digit/key; no fields or historical records are discarded.
 for(const char of text){const c=char.codePointAt(0);
  if(c<128)byte(c);
  else if(c<2048){byte(192|(c>>6));byte(128|(c&63));}
  else if(c<65536){if(c>=55296&&c<=57343)throw Error('Ogiltig Unicode i spartext.');byte(224|(c>>12));byte(128|((c>>6)&63));byte(128|(c&63));}
  else {byte(240|(c>>18));byte(128|((c>>12)&63));byte(128|((c>>6)&63));byte(128|(c&63));}
 }
 if(prefix!==null)codes.push(prefix);
 const chunks=[];for(let i=0;i<codes.length;i+=8192)chunks.push(String.fromCharCode(...codes.slice(i,i+8192)));
 return JSON.stringify({format:CAREER_PACK_FORMAT,length:original.length,encodedLength:text.length,dictionary:interned.dictionary,hash:careerStorageHash(original),data:chunks.join('')});
}
function careerUnpack(value){
 const utf8=value?.format===CAREER_PACK_FORMAT,interned=utf8||value?.format===CAREER_INTERN_PACK_FORMAT;
 const resettable=interned||value?.format===CAREER_RESET_PACK_FORMAT;
 if(!resettable&&value?.format!==CAREER_LEGACY_PACK_FORMAT)return value;
 if(!Number.isInteger(value.length)||value.length<0||value.length>CAREER_TEXT_LIMIT||typeof value.data!=='string')throw Error('Ogiltig komprimerad sparfil.');
 const encodedLength=interned?value.encodedLength:value.length;
 if(!Number.isInteger(encodedLength)||encodedLength<0||encodedLength>value.length*2)throw Error('Ogiltig textlängd i sparfilen.');
 const dictionary=Array.from({length:256},(_,i)=>String.fromCharCode(i));let previous='',next=256,bytes=0,low=null,remaining=0,point=0,minimum=0;const chunks=[];let chunk='';
 for(let i=0;i<value.data.length;i++){
  const code=value.data.charCodeAt(i);
  // Old saves can use 65535 as data. Only v2 and newer reserve it to reset a full
  // dictionary, so later seasons compress as well as the start of a career.
  if(resettable&&code===65535){dictionary.length=256;previous='';next=256;continue;}
  const entry=dictionary[code]??(code===next&&previous?previous+previous[0]:null);
  if(entry===null||entry===undefined)throw Error('Skadad komprimerad sparfil.');
  bytes+=entry.length;if(bytes>encodedLength*(utf8?3:2))throw Error('Felaktig sparfilsstorlek.');
  for(let j=0;j<entry.length;j++){const b=entry.charCodeAt(j);
   if(utf8){
    if(remaining){if(b<128||b>191)throw Error('Skadad UTF-8 i sparfilen.');point=(point<<6)|(b&63);if(--remaining===0){if(point<minimum||point>1114111||point>=55296&&point<=57343)throw Error('Ogiltigt UTF-8-tecken.');chunk+=String.fromCodePoint(point);}}
    else if(b<128)chunk+=String.fromCharCode(b);
    else if(b>=194&&b<=223){point=b&31;remaining=1;minimum=128;}
    else if(b>=224&&b<=239){point=b&15;remaining=2;minimum=2048;}
    else if(b>=240&&b<=244){point=b&7;remaining=3;minimum=65536;}
    else throw Error('Ogiltig UTF-8-start.');
   }else if(low===null)low=b;else{chunk+=String.fromCharCode(low|(b<<8));low=null;}
   if(chunk.length>=8192){chunks.push(chunk);chunk='';}
  }
  if(previous&&next<(resettable?65535:65536))dictionary[next++]=previous+entry[0];previous=entry;
 }
 chunks.push(chunk);const encoded=chunks.join('');
 if(low!==null||remaining||encoded.length!==encodedLength)throw Error('Sparfilens textlängd stämmer inte.');
 const text=interned?careerExpand(encoded,value.dictionary,value.length):encoded;
 if(text.length!==value.length||careerStorageHash(text)!==value.hash)throw Error('Sparfilens kontrollsumma stämmer inte.');
 return JSON.parse(text);
}
function careerRead(raw){return careerUnpack(JSON.parse(raw));}
function careerStoreLocal(key,text){
 // Once this key needs compression, avoid repeated quota failures on every autosave.
 if(careerPackedKeys.has(key)){careerStorage.setItem(key,careerPack(text));return;}
 try{careerStorage.setItem(key,text);}
 catch(error){
  if(!careerQuotaError(error))throw error;
  const packed=careerPack(text);if(packed.length>=text.length)throw error;
  careerStorage.setItem(key,packed);careerPackedKeys.add(key);
 }
}
function careerStore(key,text){return careerPersist(()=>careerStoreLocal(key,text),[[key,text]]);}
function careerReplaceStored(text,previousText){
 const entries=[[CAREER_SAVE_KEY,text]];
 if(previousText!==null)entries.push([PREVIOUS_CAREER_KEY,previousText]);
 return careerPersist(()=>careerReplaceLocal(text,previousText),entries);
}
// Keep the active save authoritative until both preparations have succeeded.
// A failed backup must never replace the career that will load on refresh.
function careerReplaceLocal(text,previousText){
 const backup=careerStorage.getItem(PREVIOUS_CAREER_KEY);
 if(previousText!==null)careerStoreLocal(PREVIOUS_CAREER_KEY,previousText);
 try{careerStoreLocal(CAREER_SAVE_KEY,text);}
 catch(error){
  if(previousText!==null)try{
   if(backup===null)careerStorage.removeItem(PREVIOUS_CAREER_KEY);
   else careerStorage.setItem(PREVIOUS_CAREER_KEY,backup);
  }catch{error.careerBackupRestoreFailed=true;}
  throw error;
 }
}

// Only periodic match saves use this queue. Explicit save, pause, import and
// close retain their synchronous contract and invalidate every older snapshot.
const careerAutosave={worker:null,id:0,timer:null,busy:false,again:false,disabled:false,completed:0,cancelled:0,fallbacks:0,last:null};
function careerCancelAutosave(){
 careerAutosave.id++;careerAutosave.again=false;careerAutosave.busy=false;
 if(careerAutosave.timer!==null)clearTimeout(careerAutosave.timer);
 careerAutosave.timer=null;
 if(careerAutosave.worker)careerAutosave.worker.terminate();careerAutosave.worker=null;
 careerAutosave.cancelled++;
}
function careerAutosaveSample(name,value){
 if(typeof performanceProfile==='undefined'||!Number.isFinite(value))return;
 const samples=performanceProfile.samples[name]??=[];samples.push(value);if(samples.length>30)samples.shift();
}
function careerAutosaveDiagnostics(){return {busy:careerAutosave.busy,queued:careerAutosave.timer!==null||careerAutosave.again,worker:!!careerAutosave.worker,completed:careerAutosave.completed,cancelled:careerAutosave.cancelled,fallbacks:careerAutosave.fallbacks,last:careerAutosave.last};}
function careerRequestAutosave(){
 if(careerLoadIssue||careerSlotBusy)return false;
 if(careerAutosave.busy){careerAutosave.again=true;return true;}
 if(careerAutosave.timer!==null)return true;
 careerAutosave.timer=setTimeout(()=>{careerAutosave.timer=null;careerStartAutosave();},0);
 return true;
}
function careerStartAutosave(){
 if(careerLoadIssue||careerSlotBusy)return;
 if(typeof Worker==='undefined'||careerAutosave.disabled){careerAutosave.fallbacks++;save({normalize:false});return;}
 const id=++careerAutosave.id,career=state,started=performanceNow();careerAutosave.busy=true;
 const finish=(ok,code='')=>{
  if(id!==careerAutosave.id||state!==career)return;
  careerAutosave.busy=false;careerSaveError=!ok;careerSaveErrorCode=code;
  if(ok)careerAutosave.completed++;renderSaveStatus();
  if(careerAutosave.again){careerAutosave.again=false;careerRequestAutosave();}
 };
 try{
  if(!careerAutosave.worker)careerAutosave.worker=new Worker('career-save-worker.js');
  const worker=careerAutosave.worker;
  worker.onerror=()=>{
   if(id!==careerAutosave.id)return;
   careerAutosave.disabled=true;worker.terminate();careerAutosave.worker=null;careerAutosave.busy=false;
   // Unsupported workers retain the old persistence path outside the RAF task.
   careerAutosave.fallbacks++;save({normalize:false});
  };
  worker.onmessage=async({data})=>{
   if(data.id!==careerAutosave.id||state!==career)return;
   if(data.error){finish(false,data.code);return;}
   const startWrite=performanceNow();
   try{
    const backend=careerStorageBackend();
    if(typeof backend.setItemAsync==='function')await backend.setItemAsync(CAREER_SAVE_KEY,data.value);
    else {const write=careerPersist(()=>backend.setItem(CAREER_SAVE_KEY,data.value),[[CAREER_SAVE_KEY,data.value]]);if(write?.then)await write;}
    if(id!==careerAutosave.id||state!==career)return;
    if(data.packed)careerPackedKeys.add(CAREER_SAVE_KEY);
    const writeMS=performanceNow()-startWrite;
    careerAutosaveSample('autosaveSerialize',data.serializeMS);careerAutosaveSample('autosavePack',data.packMS);careerAutosaveSample('autosaveWrite',writeMS);
    careerAutosave.last={serializeMS:data.serializeMS,packMS:data.packMS,writeMS,characters:data.characters,packed:data.packed};
    finish(true);
   }catch(error){finish(false,error.name);}
  };
  worker.postMessage({id,state:career,pack:!careerLarge.values&&!(typeof window!=='undefined'&&window.hockeyDesktop)});
  careerAutosaveSample('autosaveSnapshot',performanceNow()-started);
 }catch(error){careerAutosave.disabled=true;careerCancelAutosave();careerAutosave.fallbacks++;save({normalize:false});}
}
