export const PAGE_SIZE = 24;
export const DEMO_SOURCE = 'demo';
export const DEFAULT_SOURCE = 'https://fitgirl-repacks.site/wp-json/wp/v2';
const legalProtocols = new Set(['https:']);
export function validateSource(value){const url=new URL(value);if(!legalProtocols.has(url.protocol)||url.username||url.password||url.search||url.hash||!/\/wp-json\/wp\/v2\/?$/.test(url.pathname))throw new Error('Adresse HTTPS de l’API WordPress attendue (…/wp-json/wp/v2).');return url.href.replace(/\/$/,'');}
export function decode(s){return String(s??'').replace(/<[^>]*>/g,'').replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|nbsp|lt|gt|ndash|mdash|rsquo|lsquo|rdquo|ldquo);/gi,(m,k)=>{if(k[0]==='#'){const n=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):parseInt(k.slice(1),10);return Number.isInteger(n)&&n>=32&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):'';}return ({amp:'&',quot:'"',apos:"'",nbsp:' ',lt:'‹',gt:'›',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',rdquo:'”',ldquo:'“'})[k.toLowerCase()]??m;}).trim();}
export const normalize=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
export function gameTitle(title){return decode(title).replace(/(?:\s+[–—-]\s+|,\s+)(?:v\d|version\s+\d|build\s+\d|update\s+\d|b\d{4,}|rev\.?\s*\d).*$/i,'').trim();}
export function isAnnouncement(title,categories=[]){return /^(upcoming\b|updates? digest\b|monthly\b|weekly\b|site news\b|announcement\b|news\b|donations?\b)/i.test(title)||categories.some(s=>/digest|uncategorized|announcement/i.test(s));}
export function announcementCategoryIds(categories,source){const ids=categories.filter(c=>isAnnouncement('',[c.name])).map(c=>c.id);return genreIds(!categories.length&&source===DEFAULT_SOURCE?[1,46]:ids);}
export function postIsNews(row,categories=new Map()){return !!row.announcement||isAnnouncement(row.title,row.categories.map(c=>categories.get(c)||''));}
const allowed=(a)=>Array.isArray(a)?a.filter(Number.isInteger):[];
export function parsePost(p){return {id:Number(p.id),title:gameTitle(p.title?.rendered),date:String(p.date??''),modified:String(p.modified??''),tags:allowed(p.tags),categories:allowed(p.categories),announcement:isAnnouncement(decode(p.title?.rendered))};}
export function parseTerm(t){return {id:Number(t.id),name:decode(t.name),count:Number(t.count)||0};}
export function unique(arr){return Array.from(new Map(arr.map(x=>[x.id,x])).values());}
export function genreIds(genres=[],genre=''){return Array.from(new Set((genres.length?genres:genre?[genre]:[]).map(Number).filter(x=>Number.isSafeInteger(x)&&x>0))).sort((a,b)=>a-b);}
export function queryPosts(base,{page=1,search='',genre='',genres=[],genreMode='and',sort='date-desc',excluded=[],included=[],newsOnly=false}={}){const [orderby,order]=sort.split('-');const q=new URLSearchParams({page:String(page),per_page:String(PAGE_SIZE),orderby:['date','modified','title'].includes(orderby)?orderby:'date',order:order==='asc'?'asc':'desc',_fields:'id,title,date,modified,categories,tags'+(newsOnly?',link':'')});if(search.trim()){q.set('search',search.trim());q.append('search_columns[]','post_title');}const ids=genreIds(genres,genre);if(ids.length===1)q.set('tags',String(ids[0]));else if(ids.length>1){if(genreMode==='or')q.set('tags',ids.join(','));else{for(const id of ids)q.append('tags[terms][]',String(id));q.set('tags[operator]','AND');}}if(excluded.length)q.set('categories_exclude',excluded.join(','));if(included.length)q.set('categories',included.join(','));return `${validateSource(base)}/posts?${q}`;}
const catalogCollator=new Intl.Collator('fr',{numeric:true});
export function localFilter(rows,{search='',genre='',genres=[],genreMode='and',sort='date-desc',gamesOnly=true,newsOnly=false,categories=new Map()}={}){const [field,order]=sort.split('-');const ids=genreIds(genres,genre),query=normalize(search);return rows.filter(row=>(newsOnly?postIsNews(row,categories):(!gamesOnly||!postIsNews(row,categories)))&&(!ids.length||(genreMode==='or'?ids.some(id=>row.tags.includes(id)):ids.every(id=>row.tags.includes(id))))&&(!query||normalize(row.title).includes(query))).sort((a,b)=>{const f=field==='title'?'title':field==='modified'?'modified':'date';return (order==='asc'?1:-1)*catalogCollator.compare(String(a[f]),String(b[f]));});}
export const tagsDemo=['Action','Adventure','RPG','Strategy','Horror','Indie','Platformer','Puzzle','Simulation','Racing','2D','3D'].map((name,i)=>({id:i+1,name,count:0}));
const demoTitles=['Hades','Celeste','Outer Wilds','Hollow Knight','Stardew Valley','Return of the Obra Dinn','Portal 2','Disco Elysium','Slay the Spire','Baba Is You','Dorfromantik','A Short Hike','The Case of the Golden Idol','Into the Breach','Hi-Fi Rush','Tunic','Dead Cells','Chants of Sennaar'];
const demoTagIds=[[1,3],[7,11],[2,12],[2,7],[9,11],[8,2],[8,12],[3,2],[3,4],[8,11],[4,9],[2,6],[8,2],[4,11],[1,12],[2,1],[1,7],[8,2]];
export const demoRows=demoTitles.map((title,i)=>({id:i+1,title,date:'',modified:'',tags:demoTagIds[i],categories:[],announcement:false}));
export function safeImageUrl(value,source){try{const u=new URL(value);const base=new URL(source);if(u.protocol!=='https:'||u.username||u.password||!(/\.(?:jpg|jpeg|png|webp|avif)$/i.test(u.pathname)))return null;const allowed=u.hostname===base.hostname||(base.hostname==='fitgirl-repacks.site'&&/^i\d+\.imageban\.ru$/i.test(u.hostname));return allowed?u.href:null;}catch{return null;}}
export function publicGameLinks(title){const q=encodeURIComponent(title);return [{label:'Rechercher sur Steam',url:'https://store.steampowered.com/search/?term='+q},{label:'Rechercher sur GOG',url:'https://www.gog.com/en/games?query='+q},{label:'Fiche encyclopédique (Wikipédia)',url:'https://fr.wikipedia.org/w/index.php?search='+encodeURIComponent(title+' jeu vidéo')}];}

// Keep the source title for display; normalize edition qualifiers for the encyclopedia only.
export function lookupTitle(title){let t=decode(title);t=t.replace(/^(Grand Theft Auto [IVX]+)\s*\/\s*GTA\s*[0-9IVX]+(?:\s*\((?:Legacy|Enhanced)\))?/i,'$1').replace(/\s*\((?:Legacy|Enhanced)\)\s*$/i,'').trim();const parts=t.split(/\s+[–—-]\s+/);let keep=[];for(const part of parts){if(keep.length&&/^(?:(?:complete|deluxe|ultimate|gold|collector'?s|definitive|standard|premium|goty|game of the year|enhanced|supporter)\s+edition\b|complete\s+collection\b|(?:gog|steam|epic|gog\/steam)\b|(?:v\d|build\s+\d|version\s+\d|update\s+\d)|(?:all|bonus)\s+(?:dlcs?|content|ost)\b)/i.test(part.trim()))break;keep.push(part);}t=keep.join(' – ');t=t.replace(/\s+\+\s+(?:all dlcs?|bonus content|bonus ost|dlcs?).*$/i,'').replace(/\s+(?:complete|deluxe|ultimate|gold|collector'?s|standard|premium|goty|game of the year|supporter)\s+edition$/i,'').trim();return t||decode(title);}
export function sortTags(terms,order='popular'){return [...terms].sort((a,b)=>order==='alpha'?a.name.localeCompare(b.name,'fr',{sensitivity:'base'})||b.count-a.count:b.count-a.count||a.name.localeCompare(b.name,'fr',{sensitivity:'base'}));}
export function safeScreenshotUrl(value,source){try{const u=new URL(value);const base=new URL(source);if(u.username||u.password||!(/\.(?:jpg|jpeg|png|webp|avif)$/i.test(u.pathname)))return null;const allowed=base.hostname==='fitgirl-repacks.site'&&/^s\d+\.riotpixels\.net$/i.test(u.hostname);if(!allowed)return null;if(u.protocol==='http:')u.protocol='https:';return u.protocol==='https:'?u.href:null;}catch{return null;}}
export function screenshotPair(value,source){const thumb=safeScreenshotUrl(value,source);if(!thumb)return null;const full=thumb.replace(/\.240p\.jpg$/i,'');return {thumb,full:safeScreenshotUrl(full,source)??thumb};}
export function storefrontLinks(title,{steam=[],gog=[]}={}){const base=lookupTitle(title);if(/^Grand Theft Auto V$/i.test(base)&&/\blegacy\b/i.test(title)){return [{brand:'Steam',label:'Fiche GTA V Legacy',url:'https://store.steampowered.com/app/271590/Grand_Theft_Auto_V_Legacy/',direct:true},{brand:'Rockstar',label:'Boutique officielle · PC',url:'https://store.rockstargames.com/fr/game/buy-gta-v',direct:true}];}const steamIds=Array.from(new Set(steam.map(String).filter(x=>/^[1-9]\d{0,8}$/.test(x))));const gogIds=Array.from(new Set(gog.map(String).filter(x=>/^game\/[a-z\d_]+$/i.test(x))));return [{brand:'Steam',label:steamIds.length===1?'Fiche du jeu':'Rechercher le jeu',url:steamIds.length===1?`https://store.steampowered.com/app/${steamIds[0]}/`:'https://store.steampowered.com/search/?term='+encodeURIComponent(base),direct:steamIds.length===1},{brand:'GOG',label:gogIds.length===1?'Fiche du jeu':'Rechercher le jeu',url:gogIds.length===1?'https://www.gog.com/'+gogIds[0]:'https://www.gog.com/en/games?query='+encodeURIComponent(base),direct:gogIds.length===1}];}

// Only the specific public Steam microtrailer asset path, never a full trailer.
export function safeMicrotrailer(value){try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.hostname!=='video.fastly.steamstatic.com'||!u.pathname.endsWith('/microtrailer.webm')||u.search||u.hash)return null;return u.href;}catch{return null;}}
function vintWidth(b,max=8){for(let w=1;w<=max;w++)if(b&(0x80>>(w-1)))return w;throw new Error('Invalid EBML header');}
function vintValue(bytes,strip){let n=BigInt(strip?(bytes[0]&((0x80>>(bytes.length-1))-1)):bytes[0]);for(let i=1;i<bytes.length;i++)n=(n<<8n)|BigInt(bytes[i]);if(strip&&n===(1n<<BigInt(7*bytes.length))-1n)return null;if(n>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('EBML element too large');return Number(n);}
// Read exactly the element ID and size header, and skip payload by offset.
async function elementAt(read,offset){const first=await read(offset,1);const idWidth=vintWidth(first[0],4);const rest=await read(offset+1,idWidth);const idBytes=Uint8Array.of(first[0],...rest.slice(0,idWidth-1));const s0=rest[idWidth-1];const sizeWidth=vintWidth(s0);const srest=sizeWidth>1?await read(offset+idWidth+1,sizeWidth-1):new Uint8Array();return {id:vintValue(idBytes,false),size:vintValue(Uint8Array.of(s0,...srest),true),start:offset+idWidth+sizeWidth};}
function elementIn(bytes,offset){if(offset>=bytes.length)throw new Error('Invalid EBML element');const iw=vintWidth(bytes[offset],4);if(offset+iw>=bytes.length)throw new Error('Truncated EBML ID');const sw=vintWidth(bytes[offset+iw]);const end=offset+iw+sw;if(end>bytes.length)throw new Error('Truncated EBML size');const id=vintValue(bytes.slice(offset,offset+iw),false);const size=vintValue(bytes.slice(offset+iw,end),true);if(size===null||end+size>bytes.length)throw new Error('Invalid nested EBML element');return {id,size,start:end,end:end+size};}
export function videoOnlyTracks(bytes){let entries=0;for(let i=0;i<bytes.length;){const item=elementIn(bytes,i);if(item.id===0xae){entries++;let kind=null;const entry=bytes.slice(item.start,item.end);for(let n=0;n<entry.length;){const field=elementIn(entry,n);if(field.id===0x83){if(kind!==null||field.size!==1)return false;kind=entry[field.start];}n=field.end;}if(kind!==1)return false;}i=item.end;}return entries>0;}
// Only fetch metadata. Do not fetch any media payload until Tracks confirms a video-only file.
export async function inspectVideoOnlyWebm(read){try{const header=await elementAt(read,0);if(header.id!==0x1a45dfa3||header.size===null||header.size>4096)return false;const segment=await elementAt(read,header.start+header.size);if(segment.id!==0x18538067)return false;let offset=segment.start;for(let i=0;i<12&&offset<1_048_576;i++){const e=await elementAt(read,offset);if(e.id===0x1f43b675)return false; // Cluster: never read its payload.
if(e.size===null||e.size<0)return false;if(e.id===0x1654ae6b){if(e.size>32768||e.size<1)return false;return videoOnlyTracks(await read(e.start,e.size));}offset=e.start+e.size;}return false;}catch{return false;}}

// Metadata citation: accept only the canonical WordPress article URL from this same source.
export function sourceArticleUrl(value,source,id){try{const u=new URL(value);const base=new URL(source);if(u.protocol!=='https:'||u.origin!==base.origin||u.username||u.password||u.hash)return null;const path=decodeURIComponent(u.pathname);if(/(?:^|\/)(?:wp-json|wp-content|wp-admin|download|downloads|torrent|torrents|redirect)(?:\/|$)/i.test(path)||/\.(?:torrent|zip|rar|7z|exe|iso|dmg|msi|bin|mp3|wav|flac|ogg|m4a|mp4|webm|jpg|png|gif|pdf)$/i.test(path))return null;if(u.search)return u.pathname==='/'&&u.searchParams.size===1&&u.searchParams.get('p')===String(id)?u.href:null;if(u.pathname==='/'||!/^\/[a-z0-9][a-z0-9_\-/]*\/?$/i.test(path))return null;return u.href;}catch{return null;}}
export function headingParts(title){const full=decode(title);const base=lookupTitle(full);if(!base||base===full)return {title:full,edition:''};if(full.toLocaleLowerCase().startsWith(base.toLocaleLowerCase()))return {title:base,edition:full.slice(base.length).replace(/^\s*(?:[–—/,:-]\s*)+/,'').trim()};return {title:base,edition:full};}

// Random still per detail opening, without immediate repeats when possible.
export function pickBackdrop(pictures=[],previous=null,random=Math.random){const all=Array.from(new Map(pictures.filter(x=>x&&typeof x.full==='string'&&x.full).map(x=>[x.full,x])).values());if(!all.length)return null;const fresh=all.filter(x=>x.full!==previous);const candidates=fresh.length?fresh:all;return candidates[Math.min(candidates.length-1,Math.max(0,Math.floor(random()*candidates.length)))];}

// The provider FAQ expressly allows display of its live statistics images on other sites.
// Only normal user-initiated rendering; no auto fetching, OCR, proxy or tracker scraping.
export function safePublishedStatsImage(value,source){
  try{const u=new URL(value);if(source!==DEFAULT_SOURCE||u.protocol!=='https:'||u.host!=='torrent-stats.info'||u.username||u.password||u.hash||u.search||!/^\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\.png$/.test(u.pathname))return null;return u.href;}catch{return null;}
}

// Prefer an exact title/alias and a game-related description; preserve ambiguous alternatives.
// A plausible default is explicitly labelled in the UI when not a unique exact game match.
export function rankGameCandidates(title,items=[]){
  const key=s=>normalize(decode(s)).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const target=key(lookupTitle(title));if(!target)return [];
  const compact=s=>s.replace(/ /g,'');
  const gameDesc=d=>/\b(?:jeu(?:x)? video|video[- ]?game|videogame|computer game|jeu de (?:role|survie|plateforme|combat|simulation|strategie|course|tir|gestion|construction|aventure)|jeu d['’]aventure|survival game|role.playing game|action.game|open.world game)\b/i.test(normalize(d));
  const nonGame=d=>/^(?:serie de jeux|video game series|franchise|studio|developpeur|editeur|publisher|developer|personnage|character|bande originale|soundtrack|album|film|wikimedia disambiguation|homonymie|jeu de cartes|board game|jeu de societe|expansion pack|extension de jeu|downloadable content)\b/i.test(normalize(d).trim());
  const matches=(a,b)=>compact(a)===compact(b);
  return items.filter(x=>/^Q\d+$/.test(x?.id||'')).map((item,i)=>{
    const label=key(item.label),alias=key(item.match?.text),desc=String(item.description||'');
    const exact=matches(label,target)||!!alias&&matches(alias,target);
    const prefix=target.length>=4&&(label.startsWith(target+' ')||target.startsWith(label+' '));
    const game=gameDesc(desc),other=nonGame(desc);
    const score=(exact?(matches(label,target)?110:95):prefix?45:0)+(game?40:0)-(other?100:0);
    return {item,score,exact,game,other,plausible:!other&&(exact||prefix&&game),i};
  }).sort((a,b)=>b.score-a.score||a.i-b.i);
}
export function suggestGameMatch(title,items=[]){
  const ranked=rankGameCandidates(title,items);
  const best=ranked.find(x=>x.plausible);
  if(!best)return {items:ranked.map(x=>x.item),selected:null,confirmed:false};
  const competing=ranked.filter(x=>x.plausible&&x.score===best.score);
  return {items:ranked.map(x=>x.item),selected:best.item,confirmed:best.exact&&best.game&&competing.length===1};
}
