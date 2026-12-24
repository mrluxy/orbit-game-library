// Pure ranking and validation of local, explicitly authorized OCR observations.
// Never guesses counts, requests trackers, or publishes raw images/identifiers.
import {DEFAULT_SOURCE,parsePost,localFilter} from './catalog.mjs?v=5.2';
const HOUR=3600000,DAY=24*HOUR;
export const HISTORICAL_MAX_AGE=14*DAY;
export const ACTIVE_MAX_AGE=48*HOUR;
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const bounded=x=>integer(x)&&x<=100_000_000;
export function buildSourceSnapshot(posts,cache,now=new Date()){
  const records=cache.records??{},rows=[];
  let examined=0;
  for(const p of posts){
    const row=parsePost(p),record=records[String(row.id)];
    if(!record||record.modified!==row.modified)continue;
    examined++;
    const s=record.sample;
    if(!s||!['validated','uncertain'].includes(record.status)||!row.title||row.announcement)continue;
    // Explicit projection: no images, URLs, fingerprints, OCR text, or private state.
    rows.push({...row,sourceStats:{completed:s.completed,seeds:s.seeds,peers:s.peers,trackers:s.trackers,observedAt:s.observedAt,capturedAt:s.capturedAt}});
  }
  return {version:1,source:DEFAULT_SOURCE,metric:'source-reported-ocr',generatedAt:now.toISOString(),catalogCount:posts.length,examined,rows};
}
export function validateSourceSnapshot(d,now=Date.now()){
  if(d?.version!==1||d.source!==DEFAULT_SOURCE||d.metric!=='source-reported-ocr'||!date(d.generatedAt)||Date.parse(d.generatedAt)>now+5*60000||!integer(d.catalogCount)||!integer(d.examined)||d.examined>d.catalogCount||!Array.isArray(d.rows)||d.rows.length>d.examined||d.rows.length>20000)throw new Error('Index source invalide');
  const ids=new Set();
  for(const r of d.rows){
    const s=r?.sourceStats;
    if(!integer(r.id)||!r.id||ids.has(r.id)||typeof r.title!=='string'||!r.title||r.title.length>800||typeof r.date!=='string'||typeof r.modified!=='string'||!Array.isArray(r.tags)||!r.tags.every(integer)||!Array.isArray(r.categories)||!r.categories.every(integer)||typeof r.announcement!=='boolean'||!s||!bounded(s.completed)||!bounded(s.seeds)||!bounded(s.peers)||!integer(s.trackers)||s.trackers<1||s.trackers>99||!date(s.observedAt)||!date(s.capturedAt)||Date.parse(s.observedAt)>Date.parse(s.capturedAt)||Date.parse(s.capturedAt)>Date.parse(d.generatedAt)+5*60000)throw new Error('Observation source invalide');
    ids.add(r.id);
  }
  return d;
}
export function eligibleSourceRows(snapshot,sort,now=Date.now()){
  const maxAge=sort==='source-activity-desc'?ACTIVE_MAX_AGE:HISTORICAL_MAX_AGE;
  return snapshot.rows.filter(r=>now-Date.parse(r.sourceStats.observedAt)<=maxAge&&Date.parse(r.sourceStats.observedAt)<=now+5*60000);
}
export function sourcePopularityRows(snapshot,prefs,allowedIds=null,now=Date.now()){
  const list=eligibleSourceRows(snapshot,prefs.sort,now).filter(r=>!allowedIds||allowedIds.has(r.id));
  const rows=localFilter(list,{...prefs,sort:'title-asc'});
  const activity=s=>s.peers+s.seeds;
  return rows.sort((a,b)=>{
    const x=a.sourceStats,y=b.sourceStats;
    const c=prefs.sort==='source-activity-desc'?activity(y)-activity(x)||y.completed-x.completed:y.completed-x.completed||activity(y)-activity(x);
    return c||Date.parse(y.observedAt)-Date.parse(x.observedAt)||a.title.localeCompare(b.title,'fr',{numeric:true})||a.id-b.id;
  });
}

// Rank across the entire currently eligible catalogue, before search, genres or pagination.
export function sourceRankMap(snapshot,sort='source-completed-desc',categories=new Map(),now=Date.now()){
  const ordered=sourcePopularityRows(snapshot,{sort,gamesOnly:true,categories},null,now);
  return new Map(ordered.map((row,i)=>[row.id,{rank:i+1,total:ordered.length,modified:row.modified}]));
}
export function sourceGameRank(snapshot,game,sort='source-completed-desc',categories=new Map(),now=Date.now()){
  if(!snapshot)return null;
  const entry=sourceRankMap(snapshot,sort,categories,now).get(game.id);
  return entry&&entry.modified===game.modified?{rank:entry.rank,total:entry.total}:null;
}
