import {decode,lookupTitle,normalize,parsePost} from './catalog.mjs?v=5.8';

export const feeds = [
  ['dodi','DODI'],['kaoskrew','KaOsKrew'],['xatab','Xatab'],
  ['tinyrepacks','Tiny Repacks'],['steamrip','SteamRIP'],['gog','Free GOG']
].map(([key,name])=>({key,name,url:'https://hydralinks.cloud/sources/'+key+'.json'}));

function clean(value){
  return decode(value).replace(/[™®]/g,'').replace(/^\s*#\d+\s+[–-]\s+/,'')
    .replace(/\s*(?:\[|\()\s*(?:DODI|KaOs|Xatab|SteamRIP|Tiny ?Repacks|GOG|MULTI\d+|v\s*\d|Build\s+\d).*$/i,'')
    .replace(/[\s.]+(?:v\s*\d+\.\d|build[ .]\d+|MULTI\d+|REPACK-KaOs).*$/i,'')
    .replace(/\s+[–—-]\s+(?:v\s*\d|build\s+\d|update\s+\d|patch\s+(?:from|to|v?\s*\d)).*$/i,'')
    .replace(/\s+\+\s+(?:\d+\s+)?DLCs?\b.*$/i,'').trim();
}
const keyOf=value=>normalize(value).replace(/[’']/g,'').replace(/[^\p{L}\p{N}+]+/gu,' ').trim();
export const canonicalTitle=title=>clean(title);
export function identity(title){
  const cleaned=clean(title), base=keyOf(lookupTitle(cleaned));
  // Preserve distinct releases whose official identity can differ.
  const edition=cleaned.match(/\b(legacy|enhanced|remastered|remaster|remake)\b/i)?.[1]?.toLowerCase();
  return edition&&!base.split(' ').includes(edition)?base+' '+edition:base;
}
const genreAliases=new Map([
  ['role playing video game','rpg'],['role playing game','rpg'],['role playing','rpg'],
  ['action game','action'],['adventure game','adventure'],['strategy game','strategy'],
  ['simulation game','simulation'],['puzzle video game','puzzle'],['racing video game','racing'],
  ['platform game','platformer'],['fighting game','fighting'],['sports video game','sports'],
  ['survival horror game','survival horror'],['horror game','horror']
]);
const tagKey=value=>{const key=keyOf(value);return genreAliases.get(key)||key;};
function namedTags(item){
  const result=new Map();
  for(const field of ['genres','tags']){
    const values=Array.isArray(item[field])?item[field]:[];
    for(const v of values.slice(0,32)){
      const name=(typeof v==='string'?v:typeof v?.name==='string'?v.name:'').trim();
      if(!name||name.length>60||/[<>:]/.test(name))continue;
      const id=tagKey(name);if(id&&!result.has(id))result.set(id,name);
    }
  }
  return [...result.values()];
}
export function parseFeed(data){
  const entries = Array.isArray(data)?data:data?.downloads??data?.games;
  if(!Array.isArray(entries)||entries.length>100000)throw Error('Format JSON incompatible');
  const rows=[];
  for(const item of entries){
    if(typeof item?.title!=='string'||item.title.length>600)continue;
    const title=clean(item.title),match=identity(title);
    if(!title||!match)continue;
    const stamp=Date.parse(item.uploadDate??item.date);
    const date=Number.isFinite(stamp)?new Date(stamp).toISOString():'';
    // Explicit metadata projection. Never persist addresses or remote markup.
    rows.push({title,release:decode(item.title),date,modified:date,match,
      size:typeof item.fileSize==='string'?item.fileSize.slice(0,40):'',tags:[],tagNames:namedTags(item),categories:[]});
  }
  if(!rows.length)throw Error('Catalogue vide ou invalide');
  return rows;
}

export function combine(groups){
  const games=new Map();let id=-1;
  // WordPress is the canonical provider for numeric IDs and original publication metadata.
  const patchRelease=row=>/\s+[–—-]\s+patch\s+(?:from|to|v?\s*\d)/i.test(row.release||row.title);
  const ordered=[...groups].sort((a,b)=>Number(b.key==='wp')-Number(a.key==='wp'));
  for(const {key,name,rows} of ordered)for(const row of rows){
    const match=identity(row.title)||key+':'+row.id;
    let entry=games.get(match);
    if(!entry){
      const game={...row,title:patchRelease(row)?clean(row.title):row.title,id:row.id??id--,external:key!=='wp',wpModified:key==='wp'?row.modified:null,wpDate:key==='wp'?row.date||'':'',wpPatch:key==='wp'&&patchRelease(row),match,variants:[],tags:[],tagNames:[]};
      entry={game,variants:new Map(),tags:new Set(),names:new Map()};games.set(match,entry);
    }
    const {game,tags,names,variants}=entry;
    // Select the latest real WordPress publication as representative, independently of other provider dates.
    if(key==='wp'&&((!patchRelease(row)&&game.wpPatch)||(patchRelease(row)===game.wpPatch&&((row.date||'')>(game.wpDate||'')||((row.date||'')===(game.wpDate||'')&&(row.modified||'')>(game.wpModified||''))))||game.external)){game.id=row.id;game.title=patchRelease(row)?clean(row.title):row.title;game.wpPatch=patchRelease(row);game.wpDate=row.date||'';game.wpModified=row.modified;game.external=false;game.categories=row.categories||[];}
    for(const tag of row.tags||[])if(Number.isSafeInteger(tag)&&tag>0)tags.add(tag);
    for(const name of row.tagNames||[])if(typeof name==='string'&&name.length<=60&&tagKey(name))names.set(tagKey(name),name);
    let variant=variants.get(key);if(!variant){variant={key,name,releases:new Map()};variants.set(key,variant)}
    const release={release:row.release||row.title,date:row.date||'',size:row.size||''};
    const releaseKey=JSON.stringify([release.release,release.date,release.size]);
    if(!variant.releases.has(releaseKey))variant.releases.set(releaseKey,release);
    if(row.date>game.date)game.date=row.date;
    if(row.modified>game.modified)game.modified=row.modified;
  }
  return [...games.values()].map(({game,variants,tags,names})=>{
    game.tags=[...tags];game.tagNames=[...names.values()];
    game.variants=[...variants.values()].map(({key,name,releases})=>{
      const values=[...releases.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.release.localeCompare(b.release));
      return {key,name,...values[0],releases:values};
    });return game;
  });
}
// Names are mapped to known WordPress terms when exact; unmatched names get opaque,
// deterministic local IDs. No guessed genres or dynamic source-specific taxonomies.
export function catalogueTaxonomy(games,known=[]){
  const byName=new Map(),byId=new Map(),unknown=new Map();
  for(const term of known){if(!Number.isSafeInteger(term.id)||term.id<=0||typeof term.name!=='string'||!tagKey(term.name))continue;byId.set(term.id,{id:term.id,name:term.name,count:0});if(!byName.has(tagKey(term.name)))byName.set(tagKey(term.name),term.id);}
  for(const game of games)for(const name of game.tagNames||[]){const key=tagKey(name);if(key&&!byName.has(key)&&!unknown.has(key))unknown.set(key,name);}
  const base=2**40;for(const [key,name] of [...unknown].sort(([a],[b])=>a.localeCompare(b))){let hash=2166136261;for(const char of key)hash=Math.imul(hash^char.codePointAt(0),16777619)>>>0;let id=base+hash;while(byId.has(id))id++;byName.set(key,id);byId.set(id,{id,name,count:0});}
  const missingId=Number.MAX_SAFE_INTEGER;
  for(const game of games){const ids=new Set((game.tags||[]).filter(id=>byId.has(id)));for(const name of game.tagNames||[]){const id=byName.get(tagKey(name));if(id)ids.add(id);}
    if(!ids.size){ids.add(missingId);if(!byId.has(missingId))byId.set(missingId,{id:missingId,name:'Genre non renseigné',count:0});}
    game.tags=[...ids];for(const id of ids)byId.get(id).count++;
  }
  return [...byId.values()].filter(term=>term.count>0);
}
// Match only unambiguous canonical names from the existing official chart snapshot.
export function steamChartRows(games,snapshot,sort){
  const matches=new Map();for(const row of snapshot?.rows||[]){const p=row.popularity;if(!p||!Number.isSafeInteger(p.appid)||p.appid<=0)continue;const key=identity(p.name);if(!key)continue;
    if(matches.has(key)&&matches.get(key)?.appid!==p.appid)matches.set(key,null);else if(!matches.has(key))matches.set(key,p);
  }
  const entries=[];for(const game of games){const p=matches.get(game.match||identity(game.title));if(p)entries.push({...game,popularity:p});}
  const field=sort==='peak-desc'?'peak24h':'players';return entries.sort((a,b)=>b.popularity[field]-a.popularity[field]||a.popularity.rank-b.popularity.rank||a.title.localeCompare(b.title));
}
// The first-party published index is shared by the existing scheduled metadata job.
export function validatePublishedIndex(data,now=Date.now()){
  const checkedAt=Date.parse(data?.checkedAt),fullAt=Date.parse(data?.fullAt);
  if(!Number.isFinite(checkedAt)||!Number.isFinite(fullAt)||checkedAt>now+300000||fullAt>checkedAt||now-fullAt>86400000||!Array.isArray(data.posts)||!data.posts.length||data.posts.length>50000)throw Error('Index publié indisponible');
  const seen=new Set(),rows=[];for(const p of data.posts){if(!p||!Number.isSafeInteger(p.id)||p.id<=0||seen.has(p.id)||typeof p.title?.rendered!=='string'||!Array.isArray(p.tags)||!Array.isArray(p.categories)||!Number.isFinite(Date.parse(p.modified)))throw Error('Index publié invalide');seen.add(p.id);const r=parsePost(p);if(!r.title)throw Error('Index publié invalide');rows.push({...r,release:decode(p.title.rendered)});}
  return {rows,fullAt,checkedAt};
}
export async function seededWordpressIndex(base,read,old,progress,readPublished,{force=false,now=Date.now()}={}){
  if(old?.rows?.length)return wordpressIndex(base,read,old,progress);
  let seed=null;try{seed=validatePublishedIndex(await readPublished(),now);}catch{/* fallback to normal supported API */}
  if(seed&&!force&&now-seed.checkedAt<1800000)return seed;
  try{return await wordpressIndex(base,read,seed,progress);}catch(e){if(!seed)throw e;return {...seed,stale:true};}
}

// A full index is necessary for cross-page matches. Reuse unchanged entries
// on subsequent passes, reconciling deletions and backdated posts daily.
export async function wordpressIndex(base,read,old,progress){
  const incremental=old?.fullAt>Date.now()-86400000 && old.rows.length;
  const previous=new Map(incremental?old.rows.map(r=>[r.id,r]):[]);
  const rows=new Map();
  for(let page=1;page<=500;page++){
    const url=base+'/posts?per_page=100&orderby=modified&order=desc&_fields=id,title,date,modified,categories,tags&page='+page;
    const {data,pages,total}=await read(url);
    if(!data.length&&page===1)throw Error('Index vide');
    for(const post of data){
      const row=parsePost(post);
      if(!row.title||!Number.isSafeInteger(row.id))throw Error('Article invalide');
      rows.set(row.id,{...row,release:decode(post.title.rendered)});
    }
    progress(rows.size,total);
    if(incremental && data.some(p=>previous.get(p.id)?.modified===p.modified) && total>=old.rows.length){
      for(const [id,row] of previous)if(!rows.has(id))rows.set(id,row);
      if(rows.size===total)return {rows:[...rows.values()],fullAt:old.fullAt};
      previous.clear();
      // A deletion needs a complete pass, without resurrecting old rows.
      rows.clear();
      return wordpressIndex(base,read,null,progress);
    }
    if(page>=pages){
      if(rows.size!==total||(!total)||(!Number.isFinite(pages))||(page===1&&pages===1&&data.length===100&&total===100))throw Error('Index incomplet');
      return {rows:[...rows.values()],fullAt:Date.now()};
    }
  }
  throw Error('Index trop volumineux');
}

export function cachedReader(storage){
  const memory=new Map(),pending=new Map();
  return async function read(key,fetchRows,force=false){
    if(pending.has(key))return pending.get(key);
    const task=(async()=>{
      const saved=memory.get(key)??await storage(key).catch(()=>null);
      const old=saved?.rows?.length?saved:null;
      if(old)memory.set(key,old);
      if(!force&&old&&Date.now()-old.at<1800000)return {...old,state:old.stale?'stale':'cache'};
      try{
        const fresh={...await fetchRows(old),at:Date.now()};
        memory.set(key,fresh);
        await storage(key,fresh).catch(()=>{});
        return {...fresh,state:fresh.stale?'stale':'ok'};
      }catch(error){
        if(!old)throw error;
        return {...old,state:'stale'};
      }
    })();
    pending.set(key,task);
    try{return await task;}finally{pending.delete(key);}
  };
}

