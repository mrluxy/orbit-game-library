// Adapt already-authorized metadata snapshots, not blocked websites.
// Network transport is deliberately separate from the catalog merge.
import {decode,isAnnouncement} from './catalog.mjs';
import {qualifySnapshot} from './multi-source.mjs';
export const FITGIRL_SNAPSHOT_TTL=12*60*60*1000;
const validDate=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const isFresh=(value,ttl,now)=>validDate(value)&&Date.parse(value)<=now+60000&&now-Date.parse(value)<=ttl;
export function adaptFitGirlCache(cache,{tags=new Map(),categories=new Map([[1,'Uncategorized'],[46,'Updates Digest']]),now=Date.now()}={}){
 if(!cache||!Array.isArray(cache.posts)||!validDate(cache.checkedAt))throw Error('FitGirl cache invalid');
 const fresh=isFresh(cache.checkedAt,FITGIRL_SNAPSHOT_TTL,now);
 const records=cache.posts.map(post=>{
  const title=decode(typeof post.title==='string'?post.title:post.title?.rendered);
  return {id:post.id,title,published:post.date,modified:post.modified,
   kind:isAnnouncement(title,(Array.isArray(post.categories)?post.categories:[]).map(id=>categories.get(id)||''))?'news':'game',
   genres:(Array.isArray(post.tags)?post.tags:[]).map(id=>tags.get(id)).filter(Boolean)};
 });
 return {source:'fitgirl',status:fresh?'complete':'stale',observedAt:cache.checkedAt,reason:fresh?'':'Catalog snapshot outside freshness window',entries:records};
}
export function inactiveSkidrow(reason='No current authorized metadata endpoint'){
 return {source:'skidrow-reloaded',status:'unavailable',observedAt:null,reason,entries:[]};
}
// An approved provider can later supply an envelope in this shape. It must state
// coverage and observation time; a stale partial feed cannot be a complete catalog.
export function adaptSkidrowSnapshot(feed,{now=Date.now(),ttl=12*60*60*1000}={}){
 if(!feed||feed.source!=='skidrow-reloaded'||!Array.isArray(feed.entries)||!['complete','partial','stale','unavailable'].includes(feed.status))throw Error('Skidrow metadata envelope invalid');
 const normalized={...feed};
 if(['complete','partial'].includes(feed.status)&&!isFresh(feed.observedAt,ttl,now))normalized.status='stale';
 // An RSS-only provider is at best partial; verify actual publication age,
 // rather than calling a freshly retrieved but frozen feed current.
 if(feed.transport==='rss'){
   if(normalized.status==='complete')normalized.status='partial';
   const dates=feed.entries.map(x=>Date.parse(x.published)).filter(Number.isFinite);
   const latest=dates.length?Math.max(...dates):0;
   if(!latest||latest>now+86400000||now-latest>14*86400000){
    normalized.status='stale';normalized.reason='Published feed has no recent entries';
   }
 }
 // Validate every record. Return the original shape to keep it compatible
 // with the merge engine; stale data remains inactive.
 const tested=qualifySnapshot(normalized);
 return {...normalized,entries:tested.status==='stale'||tested.status==='unavailable'?[]:normalized.entries};
}
