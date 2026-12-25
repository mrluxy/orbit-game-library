// Independently licensed reference: Wikidata structured metadata (CC0).
import {identity,canonicalTitle} from './game-identity.mjs?v=7.2';
import {normalize} from './catalog.mjs?v=7.2';
const validApp=id=>Number.isSafeInteger(id)&&id>0&&id<1e9;
const normalized=value=>normalize(value).replace(/[’']/g,'').replace(/[^\p{L}\p{N}+]+/gu,' ').trim();
const aliases=new Map([
 ['action role-playing game',['Action RPG','RPG']],['action role-playing video game',['Action RPG','RPG']],['role-playing video game',['RPG']],['role-playing game',['RPG']],
 ['action-adventure game',['Action','Adventure']],['action-adventure video game',['Action','Adventure']],['turn-based strategy video game',['Strategy','Turn-based']],['real-time strategy video game',['Strategy','Real-time']],
 ['first-person shooter',['Shooter','First-person']],['third-person shooter',['Shooter','Third-person']],['platform game',['Platformer']],['racing video game',['Racing']],['simulation video game',['Simulation']],['puzzle video game',['Puzzle']],['action game',['Action']],['adventure game',['Adventure']],['strategy video game',['Strategy']],['fighting game',['Fighting']],['survival horror game',['Survival horror','Horror']],['sports video game',['Sports']],['collectible card video game',['Card game']],['fantasy video game',['Fantasy']],['open-world video game',['Open world']]
]);
export function referenceGenres(genres){const names=new Map();for(const name of genres||[]){if(typeof name!=='string'||!name.trim()||name.length>80||/[<>:]/.test(name))continue;for(const label of aliases.get(name.toLowerCase())||[name[0].toUpperCase()+name.slice(1)]){const key=normalized(label);if(key&&!names.has(key))names.set(key,label);}}return [...names.values()].slice(0,20);}
function add(map,key,row){if(!key)return;const list=map.get(key)||[];list.push(row);map.set(key,list);}
export function buildReferenceIndex(data){
 if(![1,2,3].includes(data?.version)||data.source!=='Wikidata CC0'||!Array.isArray(data.genres)||data.genres.length>8000||!Array.isArray(data.rows)||!data.rows.length||data.rows.length>150000||!Number.isFinite(Date.parse(data.generatedAt)))throw Error('Index de référence invalide');
 if(data.genres.some(x=>typeof x!=='string'||!x||x.length>80||/[<>:]/.test(x)))throw Error('Genres invalides');
 const exact=new Map(),base=new Map(),expanded=data.genres.map(g=>referenceGenres([g]));
 for(const entry of data.rows){if(!Array.isArray(entry)||entry.length!==(data.version===2?6:data.version===3?5:4))throw Error('Ligne invalide');const [title,qid,ids,indices,exactKey,baseKey]=entry;
  if(typeof title!=='string'||!title||title.length>250||!/^Q\d+$/.test(qid)||!Array.isArray(ids)||!ids.length||ids.length>30||!ids.every(validApp)||!Array.isArray(indices)||indices.length>80||!indices.every(i=>Number.isSafeInteger(i)&&i>=0&&i<data.genres.length))throw Error('Identifiant de référence invalide');
  const row={title,qid,ids:[...new Set(ids)],genres:[...new Set(indices.flatMap(i=>expanded[i]))].slice(0,20)};if(data.version===2&&(typeof exactKey!=='string'||typeof baseKey!=='string'||exactKey.length>300||baseKey.length>300))throw Error('Clé de référence invalide');const key=data.version===2?exactKey:normalized(title);if(data.version===3&&exactKey!==null&&(typeof exactKey!=='string'||exactKey.length>300))throw Error('Clé de référence invalide');add(exact,key,row);add(base,data.version===2?baseKey:data.version===3?(exactKey||key):identity(title),row);
 }return {exact,base,generatedAt:data.generatedAt,partial:!!data.partial,count:data.rows.length};
}
function choose(rows,match){if(!rows?.length)return null;const entities=new Set(rows.map(r=>r.qid)),ids=new Set(rows.flatMap(r=>r.ids));if(entities.size>1&&ids.size!==1)return null;const first=rows[0];return {title:first.title,qid:first.qid,appid:ids.size===1?[...ids][0]:null,genres:[...new Set(rows.flatMap(r=>r.genres))].slice(0,20),match};}
export function referenceFor(index,title){if(!index||typeof title!=='string')return null;const exactKey=normalized(canonicalTitle(title));if(index.exact.has(exactKey))return choose(index.exact.get(exactKey),'exact');const baseKey=identity(title);if(index.base.has(baseKey))return choose(index.base.get(baseKey),'base');
 if(/\benhanced\s+edition\s*[–—-]?\s*director(?:s|’s|'s)\s+cut\b/i.test(title)){const short=title.replace(/\s*[–—-]?\s*director(?:s|’s|'s)\s+cut\b/i,'').trim();const key=normalized(canonicalTitle(short));if(index.exact.has(key))return choose(index.exact.get(key),'base');}return null;
}
export function enrichFromReference(game,index){const meta=referenceFor(index,game.title);if(!meta)return null;game.referenceMeta=meta;game.tagNames=[...new Set([...(game.tagNames||[]),...meta.genres])];return meta;}
export function officialCoverURLs(appid){if(!validApp(Number(appid)))return [];const base='https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/'+Number(appid)+'/';return [base+'library_600x900.jpg',base+'header.jpg'];}
export async function decodeReferenceResponse(response){if(!response?.ok)throw Error('Index de référence indisponible');const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length>10_000_000)throw Error('Index trop volumineux');if(bytes[0]===31&&bytes[1]===139){if(typeof DecompressionStream==='undefined')throw Error('Décompression indisponible');return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();}return JSON.parse(new TextDecoder().decode(bytes));}
