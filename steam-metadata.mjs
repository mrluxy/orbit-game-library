// Independent, factual metadata from the licensed Game Gauntlets data snapshot.
import {canonicalTitle,identity} from './sources.mjs?v=7.4';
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
function add(map,key,entry){if(!key)return;if(!map.has(key))map.set(key,entry);else if(map.get(key)?.token!==entry.token)map.set(key,null);}
export function createStoreIndex(){const exact=new Map(),base=new Map(),parts=new Set();let count=0;
 function addPart(name,part){if(parts.has(name))return;if(part?.version!==1||part.source!=='Game Gauntlets factual projection (GPL-3.0)'||part.generatedAt!==STEAM_SNAPSHOT||!Array.isArray(part.tagDictionary)||part.tagDictionary.length>8000||!part.tagDictionary.every(x=>typeof x==='string'&&x.length<=70&&!/[<>:]/.test(x))||!Array.isArray(part.rows)||part.rows.length>60000)throw Error('Index boutique invalide');
  const entries=[];for(const row of part.rows){if(!Array.isArray(row)||row.length!==8)throw Error('Ligne boutique invalide');const [title,steam,gog,cover,genreIds,tagIds,alias,flags]=row;
   if(typeof title!=='string'||!title||title.length>250||!(validSteam(steam)||validGog(gog))||!Array.isArray(genreIds)||!Array.isArray(tagIds)||genreIds.length>12||tagIds.length>6||![1,2,3].includes(flags)||alias!==null&&(typeof alias!=='string'||alias.length>300)||![...genreIds,...tagIds].every(i=>Number.isSafeInteger(i)&&i>=0&&i<part.tagDictionary.length))throw Error('Ligne boutique invalide');
   const key=norm(title);if(!key)continue;const entry={token:steam?'s:'+steam:'g:'+gog,title,appid:validSteam(steam)?steam:null,gogId:validGog(gog)?gog:null,header:safeStoreCover(steam,gog,cover),genres:referenceGenres(genreIds.map(i=>part.tagDictionary[i])),tags:referenceGenres(tagIds.map(i=>part.tagDictionary[i]))};entries.push({key,alias,flags,entry});
  }for(const {key,alias,flags,entry} of entries){if(flags&1)add(exact,key,entry);if(flags&2)add(base,alias||key,entry);}parts.add(name);count+=entries.length;
 }
 function find(title){if(typeof title!=='string')return null;const key=norm(canonicalTitle(title));if(exact.has(key)){const hit=exact.get(key);return hit?{...hit,match:'exact'}:null;}const hit=base.get(identity(title));return hit?{...hit,match:'base'}:null;}
 return {addPart,find,get count(){return count},hasPart:name=>parts.has(name)};
}
export function storeCovers(meta){if(!meta)return [];const official=officialCoverURLs(meta.appid);return [...new Set((meta.appid&&meta.appid<3000000?[official[0],meta.header,...official.slice(1)]:[meta.header,...official]).filter(Boolean))];}
// Loading is progressive, same-origin and versioned; no Steam API key or third-party request for each card.
export function createStoreLoader({fetchPart,index=createStoreIndex(),parallel=3}={}){const pending=new Map(),retry=new Map();let hotTask=null,coldTask=null;
 async function part(name){if(index.hasPart(name))return true;if(pending.has(name))return pending.get(name);if(Date.now()<(retry.get(name)||0))return false;
  const task=(async()=>{try{index.addPart(name,await fetchPart(name));return true;}catch{retry.set(name,Date.now()+300000);return false;}finally{pending.delete(name);}})();pending.set(name,task);return task;
 }
 function group(names){let next=0;return Promise.all(Array.from({length:Math.min(parallel,names.length)},async()=>{while(next<names.length)await part(names[next++]);})).then(()=>index);}
 return {index,hot(){return hotTask??=group([0,1,2].map(n=>'hot-'+n)).finally(()=>{hotTask=null;});},cold(){return coldTask??=group(Array.from({length:12},(_,i)=>'cold-'+i)).finally(()=>{coldTask=null;});}};
}
export async function fetchStorePart(name){if(!/^(?:hot-[0-2]|cold-(?:[0-9]|1[01]))$/.test(name))throw Error('Partie inconnue');return decodeReferenceResponse(await fetch('./steam-data/'+name+'.json.gz?v='+STEAM_SNAPSHOT,{credentials:'omit',cache:'force-cache',signal:AbortSignal.timeout(20000)}));}
export function enrichFromStore(game,index){const meta=index.find(game.title);if(!meta)return null;game.storeMeta=meta;game.tagNames=[...new Set([...(game.tagNames||[]),...meta.genres,...meta.tags])];return meta;}
