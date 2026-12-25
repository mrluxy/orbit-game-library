// Independent, factual metadata from the licensed Game Gauntlets data snapshot.
import {canonicalTitle,identity} from './game-identity.mjs?v=7.4';
import {normalize} from './catalog.mjs?v=7.4';
import {referenceGenres,decodeReferenceResponse,officialCoverURLs} from './reference-metadata.mjs?v=7.4';
export const STEAM_SNAPSHOT='2026-12-24';
const norm=s=>normalize(s).replace(/[™®©]/g,'').replace(/[’']/g,'').replace(/[^\p{L}\p{N}+]+/gu,' ').trim();
const validSteam=x=>Number.isSafeInteger(x)&&x>0&&x<1e9;
const validGog=x=>Number.isSafeInteger(x)&&x>0&&x<1e12;
export function safeStoreCover(steam,gog,cover){if(!cover||typeof cover!=='string')return null;
 if(validSteam(steam)){const m=cover.match(/^s:([0-9a-f]{32,64})\/(header\.(?:jpg|jpeg|png|webp))$/i);return m?'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/'+steam+'/'+m[1]+'/'+m[2]:null;}
 if(validGog(gog)){try{const u=new URL(cover);return u.protocol==='https:'&&/^images(?:-[1-4])?\.gog-statics\.com$/.test(u.hostname)&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/[0-9a-f]{32,100}\.(?:jpg|jpeg|png|webp)$/i.test(u.pathname)?u.href:null;}catch{return null;}}
 return null;
}
// Release packaging is not itself a different storefront title. Remove only explicit
// trailing versions/collection qualifiers; do not strip named sequels, remasters or DLC.
export function metadataTitles(title){
 const clean=canonicalTitle(title),out=[clean];let value=clean;
 for(let n=0;n<3;n++){
  const next=value.replace(/\s*\((?:v?\s*\d+(?:\.\d+){1,5})(?:\s*\+[^)]*)?\)?\s*$/i,'')
   .replace(/\s*[–—:-]\s*(?:(?:super|premium|digital|collector'?s)\s+)?(?:deluxe|ultimate|complete|gold|standard|collection|game of the year|goty|collector'?s)(?:\s+edition)?\s*$/i,'')
   .replace(/\s*\(PC Recompiled\)\s*$/i,'').replace(/\s*\(GTA\s+6\)\s*$/i,'').trim();
  if(!next||next===value)break;out.push(next);value=next;
 }return [...new Set(out)];
}
function add(map,key,entry){if(!key)return;if(!map.has(key))map.set(key,entry);else if(map.get(key)?.token!==entry.token)map.set(key,null);}
export function createStoreIndex(){const exact=new Map(),base=new Map(),supplement=new Map(),parts=new Set();let count=0;
 function addPart(name,part){if(parts.has(name))return;if(part?.version!==1||part.source!=='Game Gauntlets factual projection (GPL-3.0)'||part.generatedAt!==STEAM_SNAPSHOT||!Array.isArray(part.tagDictionary)||part.tagDictionary.length>8000||!part.tagDictionary.every(x=>typeof x==='string'&&x.length<=70&&!/[<>:]/.test(x))||!Array.isArray(part.rows)||part.rows.length>60000)throw Error('Index boutique invalide');
  const entries=[];for(const row of part.rows){if(!Array.isArray(row)||row.length!==8)throw Error('Ligne boutique invalide');const [title,steam,gog,cover,genreIds,tagIds,alias,flags]=row;
   if(typeof title!=='string'||!title||title.length>250||!(validSteam(steam)||validGog(gog))||!Array.isArray(genreIds)||!Array.isArray(tagIds)||genreIds.length>12||tagIds.length>6||![1,2,3].includes(flags)||alias!==null&&(typeof alias!=='string'||alias.length>300)||![...genreIds,...tagIds].every(i=>Number.isSafeInteger(i)&&i>=0&&i<part.tagDictionary.length))throw Error('Ligne boutique invalide');
   const key=norm(title);if(!key)continue;const entry={token:steam?'s:'+steam:'g:'+gog,title,appid:validSteam(steam)?steam:null,gogId:validGog(gog)?gog:null,header:safeStoreCover(steam,gog,cover),genres:referenceGenres(genreIds.map(i=>part.tagDictionary[i])),tags:referenceGenres(tagIds.map(i=>part.tagDictionary[i]))};entries.push({key,alias,flags,entry});
  }for(const {key,alias,flags,entry} of entries){if(flags&1)add(exact,key,entry);if(flags&2)add(base,alias||key,entry);}parts.add(name);count+=entries.length;
 }
 function addOfficial(part){if(parts.has('official-supplement'))return;if(part?.version!==1||part.source!=='Steam storefront metadata'||!Number.isFinite(Date.parse(part.generatedAt))||!Array.isArray(part.rows)||part.rows.length>10000)throw Error('Complément Steam invalide');const entries=[];for(const row of part.rows){if(typeof row?.title!=='string'||row.title.length>250||!validSteam(row.appid)||!Array.isArray(row.genres))throw Error('Ligne Steam invalide');const key=norm(row.title),entry={token:'s:'+row.appid,title:row.title,appid:row.appid,gogId:null,official:true,header:safeStoreCover(row.appid,0,row.cover),genres:referenceGenres(row.genres),tags:[]};if(key)entries.push({key,entry});}for(const {key,entry}of entries)add(supplement,key,entry);parts.add('official-supplement');}
 function find(title){if(typeof title!=='string')return null;for(const [i,candidate] of metadataTitles(title).entries()){const key=norm(candidate);if(supplement.has(key)){const hit=supplement.get(key);if(hit)return {...hit,match:i?'base':'exact'};return null;}if(exact.has(key)){const hit=exact.get(key);if(hit)return {...hit,match:i?'base':'exact'};return null;}const hit=base.get(identity(candidate));if(hit)return {...hit,match:'base'};}return null;}

 return {addPart,addOfficial,find,get count(){return count},hasPart:name=>parts.has(name)};
}
export function storeCovers(meta){if(!meta)return [];const official=officialCoverURLs(meta.appid);return [...new Set((meta.appid&&meta.appid<3000000&&!meta.official?[official[0],meta.header,...official.slice(1)]:[meta.header,...official]).filter(Boolean))];}
// Loading is progressive, same-origin and versioned; no Steam API key or third-party request for each card.
export function createStoreLoader({fetchPart,index=createStoreIndex(),parallel=3}={}){const pending=new Map(),retry=new Map();let hotTask=null,coldTask=null;
 async function part(name){if(index.hasPart(name))return true;if(pending.has(name))return pending.get(name);if(Date.now()<(retry.get(name)||0))return false;
  const task=(async()=>{try{const data=await fetchPart(name);if(name==='official-supplement')index.addOfficial(data);else index.addPart(name,data);return true;}catch{retry.set(name,Date.now()+300000);return false;}finally{pending.delete(name);}})();pending.set(name,task);return task;
 }
 function group(names){let next=0;return Promise.all(Array.from({length:Math.min(parallel,names.length)},async()=>{while(next<names.length)await part(names[next++]);})).then(()=>index);}
 return {index,hot(){return hotTask??=group([...([0,1,2].map(n=>'hot-'+n)),'official-supplement']).finally(()=>{hotTask=null;});},cold(){return coldTask??=group(Array.from({length:12},(_,i)=>'cold-'+i)).finally(()=>{coldTask=null;});}};
}
export async function fetchStorePart(name){if(name==='official-supplement')return decodeReferenceResponse(await fetch('./steam-data/official-supplement.json?v=7.5',{credentials:'omit',cache:'force-cache',signal:AbortSignal.timeout(12000)}));if(!/^(?:hot-[0-2]|cold-(?:[0-9]|1[01]))$/.test(name))throw Error('Partie inconnue');return decodeReferenceResponse(await fetch('./steam-data/'+name+'.json.gz?v='+STEAM_SNAPSHOT,{credentials:'omit',cache:'force-cache',signal:AbortSignal.timeout(20000)}));}
export function enrichFromStore(game,index){const meta=index.find(game.title);if(!meta)return null;game.storeMeta=meta;game.tagNames=[...new Set([...(game.tagNames||[]),...meta.genres,...meta.tags])];return meta;}
