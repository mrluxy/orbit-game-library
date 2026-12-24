// A public, explicitly scoped Steam chart snapshot. No visitor telemetry or torrent availability.
import {DEFAULT_SOURCE, normalize, lookupTitle, localFilter, parsePost} from './catalog.mjs?v=5.0';
export const DATA_URL='https://raw.githubusercontent.com/mrluxy/orbit-game-library/popularity-data/popularity.json';
export const MAX_AGE_MS=48*60*60*1000;
const int=v=>Number.isSafeInteger(v)&&v>=0;
const key=s=>normalize(s).replace(/[™®©]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function matchKey(title){
  // The Legacy and Enhanced apps are distinct. Never strip that distinction.
  const edition=title.match(/\b(legacy|enhanced)\b/i);
  if(/^Grand Theft Auto V\b/i.test(title)&&edition)return key('Grand Theft Auto V '+edition[1]);
  return key(lookupTitle(title));
}
export function buildSnapshot(posts,chart){
  const byKey=new Map();
  for(const game of chart.games){const k=key(game.name);if(!byKey.has(k))byKey.set(k,[]);byKey.get(k).push(game);}
  const rows=[];
  for(const post of posts){const game=parsePost(post);if(!game.title||game.announcement)continue;const candidates=byKey.get(matchKey(game.title))||[];if(candidates.length!==1)continue;const stat=candidates[0];rows.push({...game,popularity:{appid:stat.appid,name:stat.name,rank:stat.rank,players:stat.players,peak24h:stat.peak24h}});}
  return {version:1,source:DEFAULT_SOURCE,metric:'steam-mostplayed',observedAt:chart.observedAt,generatedAt:new Date().toISOString(),chartCount:chart.games.length,catalogCount:posts.length,matchedApps:new Set(rows.map(r=>r.popularity.appid)).size,rows};
}
export function validateSnapshot(d){
  if(d?.version!==1||d.source!==DEFAULT_SOURCE||d.metric!=='steam-mostplayed'||d.chartCount!==100||!int(d.catalogCount)||!int(d.matchedApps)||!Number.isFinite(Date.parse(d.observedAt))||Date.parse(d.observedAt)>Date.now()+5*60000||!Array.isArray(d.rows)||d.rows.length>d.catalogCount)throw new Error('Index de popularité invalide');
  const ids=new Set(), apps=new Set();
  for(const r of d.rows){const p=r?.popularity;if(!int(r.id)||!r.id||ids.has(r.id)||typeof r.title!=='string'||typeof r.date!=='string'||typeof r.modified!=='string'||!Array.isArray(r.tags)||!r.tags.every(int)||!Array.isArray(r.categories)||!r.categories.every(int)||typeof r.announcement!=='boolean'||!p||!int(p.appid)||!p.appid||!int(p.rank)||p.rank<1||p.rank>100||!int(p.players)||!int(p.peak24h)||typeof p.name!=='string')throw new Error('Ligne de popularité invalide');ids.add(r.id);apps.add(p.appid);}
  if(apps.size!==d.matchedApps||apps.size>100)throw new Error('Couverture incohérente');
  return d;
}
export function popularityRows(snapshot,prefs,allowedIds=null){
  const source=snapshot.rows.filter(r=>!allowedIds||allowedIds.has(r.id));
  const rows=localFilter(source,{...prefs,sort:'title-asc'});
  const field=prefs.sort==='peak-desc'?'peak24h':'players';
  return rows.sort((a,b)=>b.popularity[field]-a.popularity[field]||a.popularity.rank-b.popularity.rank||a.title.localeCompare(b.title,'fr',{numeric:true})||a.id-b.id);
}
