import {decode,lookupTitle,normalize,parsePost} from './catalog.mjs?v=5.8';

export const feeds = [
  ['dodi','DODI'],['kaoskrew','KaOsKrew'],['xatab','Xatab'],
  ['tinyrepacks','Tiny Repacks'],['steamrip','SteamRIP'],['gog','Free GOG']
].map(([key,name])=>({key,name,url:'https://hydralinks.cloud/sources/'+key+'.json'}));

function clean(value){
  return decode(value).replace(/[™®]/g,'').replace(/^\s*#\d+\s+[–-]\s+/,'')
    .replace(/\s*(?:\[|\()\s*(?:DODI|KaOs|Xatab|SteamRIP|Tiny ?Repacks|GOG|MULTI\d+|v\d|Build \d).*$/i,'')
    .replace(/[\s.]+(?:v\d+\.\d|build[ .]\d+|MULTI\d+|REPACK-KaOs).*$/i,'')
    .replace(/\s+[–—-]\s+(?:v\d|build \d|update \d).*$/i,'')
    .replace(/\s+\+\s+(?:\d+\s+)?DLCs?\b.*$/i,'').trim();
}
export function identity(title){
  return normalize(lookupTitle(clean(title))).replace(/[’']/g,'').replace(/[^\p{L}\p{N}+]+/gu,' ').trim();
}

export function parseFeed(data){
  const entries = Array.isArray(data)?data:data?.downloads??data?.games;
  if(!Array.isArray(entries)||entries.length>100000)throw Error('Format JSON incompatible');
  const rows=[];
  for(const item of entries){
    if(typeof item?.title!=='string'||item.title.length>600)continue;
    const title=clean(item.title);
    if(!title||!identity(title))continue;
    const stamp=Date.parse(item.uploadDate??item.date);
    const date=Number.isFinite(stamp)?new Date(stamp).toISOString():'';
    // Explicit projection. Never persist download addresses or remote markup.
    rows.push({title,release:decode(item.title),date,modified:date,
      size:typeof item.fileSize==='string'?item.fileSize.slice(0,40):'',tags:[],categories:[]});
  }
  if(!rows.length)throw Error('Catalogue vide ou invalide');
  return rows;
}

export function combine(groups){
  const games=new Map();
  let id=-1;
  for(const {key,name,rows} of groups){
    for(const row of rows){
      const match=identity(row.title)||key+':'+row.id;
      let game=games.get(match);
      if(!game){
        game={...row,id:row.id??id--,external:key!=='wp',wpModified:row.modified,match,variants:[]};
        games.set(match,game);
      }
      const variant={key,name,release:row.release||row.title,date:row.date,size:row.size||''};
      const index=game.variants.findIndex(v=>v.key===key);
      if(index<0)game.variants.push(variant);
      else if(game.variants[index].date<row.date)game.variants[index]=variant;
      if(row.date>game.date)game.date=row.date;
      if(row.modified>game.modified)game.modified=row.modified;
    }
  }
  return [...games.values()];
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
      if(!force&&old&&Date.now()-old.at<1800000)return {...old,state:'cache'};
      try{
        const fresh={...await fetchRows(old),at:Date.now()};
        memory.set(key,fresh);
        await storage(key,fresh).catch(()=>{});
        return {...fresh,state:'ok'};
      }catch(error){
        if(!old)throw error;
        return {...old,state:'stale'};
      }
    })();
    pending.set(key,task);
    try{return await task;}finally{pending.delete(key);}
  };
}
