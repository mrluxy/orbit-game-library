/**
 * Multi-source catalog contract. Metadata only; a source is not enabled until
 * its access, identity, freshness and coverage have been qualified.
 */
import {decode,normalize} from './catalog.mjs';
export const SOURCE_IDS=Object.freeze(['fitgirl','skidrow-reloaded']);
const SOURCE_SET=new Set(SOURCE_IDS);
const STATES=new Set(['complete','partial','stale','unavailable']);
const TYPES=new Set(['game','news','upcoming']);
const versionPattern=/(?:\s*[,–—-]\s*|\s+)(?:(?:v(?:ersion)?\s*|build\s+|rev\.?\s*)(\d[\d.a-z-]*))(?:\s*\+.*)?\s*$/i;
const genericEdition=/(?:\s*[:–—-]\s*|\s+)(complete|deluxe|gold|ultimate|standard|premium|supporter|collector['’]?s|game of the year|goty)\s+edition\s*$/i;
const sceneLabel=/-\s*(?:RUNE|TENOKE|FLT|CODEX|SKIDROW|RELOADED|GOG|P2P)\s*$/i;
const textKey=s=>normalize(decode(s)).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const numericDate=s=>{const t=Date.parse(s);return Number.isFinite(t)?t:0;};
const keyOf=(source,id)=>source+':'+String(id);
const supportedIdentity={steam:/^[1-9]\d{0,9}$/,gog:/^game\/[a-z\d_]+$/i,wikidata:/^Q[1-9]\d*$/};
function identityMap(raw){
 const map=new Map();let conflicted=false;
 for(const item of Array.isArray(raw)?raw:[]){
  const ns=item?.namespace,id=String(item?.id??'');
  if(item?.verified!==true||!Object.hasOwn(supportedIdentity,ns)||!supportedIdentity[ns].test(id))continue;
  if(!map.has(ns))map.set(ns,new Set());
  map.get(ns).add(id.toLowerCase());
 }
 // Multiple conflicting identifiers in a namespace are not evidence of one identity.
 for(const [ns,ids] of map)if(ids.size!==1){map.delete(ns);conflicted=true;}
 return {map,conflicted};
}
const mergeMaps=(a,b)=>{const out=new Map([...a].map(([k,v])=>[k,new Set(v)]));for(const [ns,ids] of b){if(!out.has(ns))out.set(ns,new Set());for(const id of ids)out.get(ns).add(id);}return out;};
const compatible=(a,b)=>{for(const [ns,ids] of a){if(b.has(ns)&&[...ids].some(x=>!b.get(ns).has(x)))return false;}return true;};

export function describeRelease(source,rawTitle){
 let title=decode(rawTitle),candidate=title,releaseGroup='',version='',edition='';
 if(source==='skidrow-reloaded'){
  const group=candidate.match(sceneLabel);if(group){releaseGroup=group[0].replace(/^[-\s]+/,'');candidate=candidate.slice(0,group.index).trim();}
 }
 const ver=candidate.match(versionPattern);
 if(ver){version=ver[1];candidate=candidate.slice(0,ver.index).trim();}
 candidate=candidate.replace(/\s+[–—-]\s+(?:GOG(?:\/Steam)?|Steam|Epic)\s*$/i,'').trim();
 // Bundle suffixes are packaging, never a reason to discard a named DLC subtitle.
 candidate=candidate.replace(/\s+\+\s+(?:all dlcs?|bonus content|bonus ost)(?:\s*\+.*)?$/i,'').trim();
 const generic=candidate.match(genericEdition);
 if(generic){edition=generic[1]+' Edition';candidate=candidate.slice(0,generic.index).trim();}
 // Legacy / Enhanced are distinct catalog identities; do not strip these labels.
 let protectedEdition='';
 const gta=candidate.match(/^(?:Grand Theft Auto (?:V|5)|GTA\s*(?:V|5))(?:\s*\/\s*GTA\s*(?:V|5))?\s*(?:\((Legacy|Enhanced)\)|(Legacy|Enhanced))?$/i);
 if(gta){protectedEdition=(gta[1]||gta[2]||'').toLowerCase();candidate='Grand Theft Auto V'+(protectedEdition?' '+protectedEdition:'');}
 return {title,displayTitle:candidate||title,titleKey:textKey(candidate||title),edition,version,releaseGroup,protectedEdition};
}

export function qualifySnapshot(value){
 if(!value||!SOURCE_SET.has(value.source)||!STATES.has(value.status)||!Array.isArray(value.entries))throw Error('Invalid source snapshot');
 const {source,status}=value;
 const observedAt=typeof value.observedAt==='string'&&Number.isFinite(Date.parse(value.observedAt))?value.observedAt:null;
 if((status==='complete'||status==='partial')&&!observedAt)throw Error('Available snapshot requires observation date');
 const records=new Map();
 // Stale or unavailable providers are explicitly inactive. Their data cannot silently
 // become a current catalog, even if an old cache still exists.
 if(status==='complete'||status==='partial'){
  for(const raw of value.entries){
   if(!raw||typeof raw.title!=='string'||!raw.title.trim()||raw.title.length>500||!TYPES.has(raw.kind||'game'))continue;
   if(!['string','number'].includes(typeof raw.id)||!String(raw.id).trim()||String(raw.id).length>300)continue;
   const id=String(raw.id),release=describeRelease(source,raw.title);if(!release.titleKey)continue;
   const identity=identityMap(raw.identities);
   const record={source,id,recordKey:keyOf(source,id),kind:raw.kind||'game',...release,
     published:typeof raw.published==='string'?raw.published:'',
     modified:typeof raw.modified==='string'?raw.modified:'',
     genres:[...new Set((Array.isArray(raw.genres)?raw.genres:[]).filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()))],
     identities:identity.map,identityConflict:identity.conflicted};
   const old=records.get(record.recordKey);
   if(!old||Math.max(numericDate(record.modified),numericDate(record.published))>=Math.max(numericDate(old.modified),numericDate(old.published)))records.set(record.recordKey,record);
  }
 }
 return {source,status,observedAt,reason:typeof value.reason==='string'?value.reason:'',entries:[...records.values()]};
}

const recordSort=(a,b)=>numericDate(b.published)-numericDate(a.published)||numericDate(b.modified)-numericDate(a.modified)||a.recordKey.localeCompare(b.recordKey);
const editionCompatible=(a,b)=>{const x=new Set(a.map(e=>e.protectedEdition).filter(Boolean)),y=new Set(b.map(e=>e.protectedEdition).filter(Boolean));return !x.size||!y.size||[...x].every(e=>y.has(e));};
const groupCompatible=(a,b)=>!a.members.some(e=>e.identityConflict)&&!b.members.some(e=>e.identityConflict)&&compatible(a.ids,b.ids)&&editionCompatible(a.members,b.members);
const makeGroup=record=>({members:[record],ids:record.identities});
function join(a,b){return {members:a.members.concat(b.members),ids:mergeMaps(a.ids,b.ids)};}
function sharedID(a,b){for(const [ns,ids] of a.ids)if(b.ids.has(ns)&&[...ids].some(id=>b.ids.get(ns).has(id)))return true;return false;}
function groupKeys(group){return new Set(group.members.map(e=>e.titleKey));}
function allCompatible(groups){return groups.every((a,i)=>groups.slice(i+1).every(b=>groupCompatible(a,b)));}

export function mergeCatalog(snapshots){
 const qualified=snapshots.map(qualifySnapshot);
 if(new Set(qualified.map(s=>s.source)).size!==qualified.length)throw Error('Source snapshot duplicated');
 const records=qualified.flatMap(s=>s.entries).filter(e=>e.kind==='game').sort((a,b)=>a.recordKey.localeCompare(b.recordKey));
 let groups=records.map(makeGroup);
 // Strong verified identity first, including verified aliases.
 // Bucket by namespace+ID instead of comparing every game against all others.
 const identityBuckets=new Map();
 for(const record of records)for(const [ns,ids] of record.identities)for(const id of ids){
  const key=ns+':'+id;if(!identityBuckets.has(key))identityBuckets.set(key,[]);
  identityBuckets.get(key).push(record.recordKey);
 }
 const members=new Map(groups.map(g=>[g.members[0].recordKey,g]));
 function mergeSet(candidates){
  if(candidates.length<2||!allCompatible(candidates))return;
  const combined=candidates.reduce(join);
  for(const record of combined.members)members.set(record.recordKey,combined);
 }
 for(const ids of [...identityBuckets.values()]){
  const candidates=[...new Set(ids.map(id=>members.get(id)))];
  // Never combine contradictory verified records.
  if(candidates.some((a,i)=>candidates.slice(i+1).some(b=>!sharedID(a,b))))continue;
  mergeSet(candidates);
 }
 const titleBuckets=new Map();
 for(const record of records){
  if(!titleBuckets.has(record.titleKey))titleBuckets.set(record.titleKey,[]);
  titleBuckets.get(record.titleKey).push(record.recordKey);
 }
 for(const ids of titleBuckets.values()){
  const candidates=[...new Set(ids.map(id=>members.get(id)))];
  // An unverified title is not a bridge between conflicting verified game IDs.
  // Keep the entire ambiguous bucket separate rather than guessing.
  mergeSet(candidates);
 }
 groups=[...new Set(members.values())];
 const used=new Map();
 const result=groups.map(group=>{
  const variants=[...group.members].sort(recordSort);
  const titleKeys=[...groupKeys(group)].sort();
  const ids=[...group.ids].sort(([a],[b])=>a.localeCompare(b)).flatMap(([ns,values])=>[...values].sort().map(id=>ns+':'+id));
  const distinctEdition=[...new Set(variants.map(v=>v.protectedEdition).filter(Boolean))].sort().join('+');
  const sharedByAll=ids.some(key=>{const [ns,...rest]=key.split(':');return variants.every(v=>v.identities.get(ns)?.has(rest.join(':')));});
  const bestKey=ids[0]?'identity:'+ids[0]+(distinctEdition?':'+distinctEdition:''):'title:'+titleKeys[0];
  return {key:bestKey,gameTitle:variants[0].displayTitle,variants,match:variants.length===1?'single':sharedByAll?'verified-identity':'exact-title',sources:[...new Set(variants.map(v=>v.source))].sort(),identities:ids};
 });
 // Ambiguous groups with equal provisional keys get stable source-record suffixes.
 for(const game of result)used.set(game.key,(used.get(game.key)||0)+1);
 for(const game of result)if(used.get(game.key)>1)game.key+=':'+game.variants.map(v=>v.recordKey).sort()[0];
 return {groups:result,sources:SOURCE_IDS.map(source=>{const data=qualified.find(s=>s.source===source);return data?{source,status:data.status,observedAt:data.observedAt,reason:data.reason,entryCount:data.entries.length}:{source,status:'unavailable',observedAt:null,reason:'Source not configured',entryCount:0};})};
}
export function catalogPage(catalog,{selectedSources=SOURCE_IDS,search='',genres=[],genreMode='and',sort='date-desc',page=1,pageSize=24}={}){
 const chosen=new Set(selectedSources.filter(s=>SOURCE_SET.has(s)));
 const query=textKey(search),tags=genres.map(textKey).filter(Boolean);
 const result=[];
 for(const group of catalog.groups){
  const variants=group.variants.filter(r=>chosen.has(r.source)).sort(recordSort);if(!variants.length)continue;
  if(query&&!variants.some(v=>textKey(v.title).includes(query)||v.titleKey.includes(query)))continue;
  if(tags.length&&!variants.some(v=>{const set=new Set(v.genres.map(textKey));return genreMode==='or'?tags.some(t=>set.has(t)):tags.every(t=>set.has(t));}))continue;
  result.push({...group,gameTitle:variants[0].displayTitle,variants,sources:[...new Set(variants.map(v=>v.source))],latest:variants[0].published});
 }
 result.sort((a,b)=>{
  const byTitle=a.gameTitle.localeCompare(b.gameTitle,'en',{numeric:true,sensitivity:'base'});
  const byDate=numericDate(b.latest)-numericDate(a.latest);
  return (sort==='title-asc'?byTitle:sort==='title-desc'?-byTitle:sort==='date-asc'?-byDate:byDate)||byTitle||a.key.localeCompare(b.key);
 });
 const perPage=Math.min(100,Math.max(1,Number.isInteger(pageSize)?pageSize:24)),pages=Math.max(1,Math.ceil(result.length/perPage)),actualPage=Math.min(pages,Math.max(1,Number.isInteger(page)?page:1));
 const selected=catalog.sources.filter(s=>chosen.has(s.source));
 return {rows:result.slice((actualPage-1)*perPage,actualPage*perPage),total:result.length,pages,page:actualPage,sources:selected,incomplete:selected.some(s=>s.status!=='complete')};
}
