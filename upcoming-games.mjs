import {decode} from './catalog.mjs';
export const UPCOMING_GAME_TTL=30*60*1000;
const hosts=new Set(['shared.akamai.steamstatic.com','shared.fastly.steamstatic.com','cdn.akamai.steamstatic.com','cdn.fastly.steamstatic.com','cdn.cloudflare.steamstatic.com','cdn.edgecast.steamstatic.com','store.akamai.steamstatic.com','store.fastly.steamstatic.com']);
export function safeSteamImage(value,appid){
  try{const u=new URL(value);if(!Number.isSafeInteger(appid)||appid<1||u.protocol!=='https:'||!hosts.has(u.host)||u.username||u.password||u.hash||!new RegExp('^/(?:store_item_assets/steam/)?apps/'+appid+'/(?:[a-f0-9]{40}/)?[A-Za-z0-9_.-]+\\.(?:jpg|jpeg|png|webp)$','i').test(u.pathname)||u.search&&!/^\?t=\d+$/.test(u.search))return null;return u.href;}catch{return null;}
}
export const cleanUpcomingTitle=title=>decode(title).replace(/,\s*(?:v(?:ersion\s*)?\s*\d|build\s+\d|rev\.?\s*\d).*$/i,'').trim();
const titleKey=s=>decode(s).normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
const baseTitle=t=>cleanUpcomingTitle(t).replace(/\s*(?:[:–—-]\s*)?(?:complete|deluxe|ultimate|gold|collector[’']?s|premium|standard|supporter|anniversary|definitive|extended|super ultimate)\s+edition\s*$/i,'').replace(/[ :–—-]+$/,'');
const strings=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'&&x.length<=120&&x.trim()).slice(0,8):[];
export function validateUpcomingGames(s){
  if(!s||s.version!==1||!Number.isFinite(Date.parse(s.generatedAt))||!s.titles||typeof s.titles!=='object'||Array.isArray(s.titles)||Object.keys(s.titles).length>1500)throw Error('Index des jeux annoncés invalide');
  const titles=Object.create(null);
  for(const [title,r] of Object.entries(s.titles)){
    if(!title||title.length>250||!Number.isFinite(Date.parse(r?.checkedAt)))continue;
    const g=r.game;
    if(!g){titles[title]={checkedAt:r.checkedAt,game:null};continue;}
    const {appid,name,match,type}=g;
    if(!Number.isSafeInteger(appid)||appid<1||typeof name!=='string'||name.length>250||!['exact','base'].includes(match)||!['game','dlc'].includes(type))continue;
    const expected=match==='exact'?cleanUpcomingTitle(title):baseTitle(title);
    if(!expected||titleKey(name)!==titleKey(expected)||match==='base'&&titleKey(expected)===titleKey(cleanUpcomingTitle(title)))continue;
    const cover=safeSteamImage(g.cover,appid);
    const screenshots=(Array.isArray(g.screenshots)?g.screenshots:[]).slice(0,6).map(x=>({thumb:safeSteamImage(x?.thumb,appid),full:safeSteamImage(x?.full,appid)})).filter(x=>x.thumb&&x.full);
    titles[title]={checkedAt:r.checkedAt,game:{appid,name,match,type,cover,screenshots,genres:strings(g.genres),developers:strings(g.developers),publishers:strings(g.publishers),release:typeof g.release==='string'?g.release.slice(0,120):'',comingSoon:g.comingSoon===true,excerpt:typeof g.excerpt==='string'?g.excerpt.trim().split(/\s+/).slice(0,25).join(' ').slice(0,400):''}};
  }
  return {version:1,generatedAt:s.generatedAt,titles};
}
export function upcomingGame(row,snapshot,index){
  const metadata=index?.titles?.[row.title]?.game??null;
  return {id:'upcoming:'+encodeURIComponent(row.title),title:row.title,position:row.position,upcoming:true,upcomingMeta:metadata,date:'',modified:snapshot.modified,tags:[],categories:[],upcomingSource:snapshot.link};
}
