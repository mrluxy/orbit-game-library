import {feeds,identity,parseFeed,combine,catalogueTaxonomy,steamChartRows,wordpressIndex,seededWordpressIndex,cachedReader} from './sources.mjs?v=7.2';
import {buildReferenceIndex,referenceFor,enrichFromReference,officialCoverURLs,decodeReferenceResponse} from './reference-metadata.mjs?v=7.2';
import {createStoreLoader,fetchStorePart,enrichFromStore,storeCovers} from './steam-metadata.mjs?v=7.5';
import {buildConsoleIndex,enrichConsoleGenres,consoleTitles,consoleGenres} from './console-metadata.mjs?v=7.5';
import {locale,wikiLanguage,t,initLocale} from './i18n.mjs?v=7.6';
import {PAGE_SIZE,DEFAULT_SOURCE,DEMO_SOURCE,validateSource,decode,normalize,parsePost,parseTerm,unique,queryPosts,localFilter,isAnnouncement,demoRows,tagsDemo,safeImageUrl,lookupTitle,sortTags,screenshotPair,storefrontLinks,publicGameLinks,safeMicrotrailer,inspectVideoOnlyWebm,sourceArticleUrl,headingParts,pickBackdrop,safePublishedStatsImage,suggestGameMatch,announcementCategoryIds,postIsNews} from './catalog.mjs?v=7.2';
import {DATA_URL,MAX_AGE_MS,validateSnapshot,popularityRows} from './popularity.mjs?v=5.2';
import {validateSourceSnapshot,sourcePopularityRows,eligibleSourceRows,sourceGameRank,sourceRankMap} from './source-popularity.mjs?v=5.5';
import {SOURCE_TTL,STEAM_TTL,createSnapshotCache} from './snapshot-cache.mjs?v=5.7';
import {UPCOMING_GAME_TTL,validateUpcomingGames,upcomingGame,cleanUpcomingTitle} from './upcoming-games.mjs?v=6.0';
import {UPCOMING_TTL,chooseUpcomingPost,buildUpcomingSnapshot,validateUpcomingSnapshot,filterUpcoming} from './upcoming.mjs?v=5.9';
import {LIVE_INTERVAL,canAutoUpdate,makeVisibleWatcher} from './live-updates.mjs?v=5.8';
const $=id=>document.getElementById(id); initLocale(); const fmt=new Intl.NumberFormat(locale);
const load=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('orbit.'+key))??fallback;}catch{return fallback;}};const save=(key,v)=>{try{localStorage.setItem('orbit.'+key,JSON.stringify(v));}catch{}};
let source=load('source',DEFAULT_SOURCE);if(source!==DEMO_SOURCE){try{source=validateSource(source);}catch{source=DEMO_SOURCE;}}let view='all',mode=load('mode','grid')==='list'?'list':'grid',page=1,total=0,totalpages=1,tags=[],cats=[],allTotal=null,termTotal=null,rows=[],favorites=load('favorites',{}),generation=0,controller=null,timer=null,requestKey='',cached=false,loading=false; const coverUrls=new Map();let coverController=null,coverGeneration=0;let selectedGenres=new Set(),genreMode='and',suggestionRows=[],suggestionIndex=-1,suggestionQuery='',suggestionOpen=false;let detailGeneration=0;const mediaGallery=new Map(),previews=new Map(),verifiedPreviews=new Map(),articleUrls=new Map(),publishedStatsImages=new Map(),lastBackdropByGame=new Map();let viewerPictures=[],viewerIndex=0,viewerTitle='';let tagOrder=load('tagOrder','popular')==='alpha'?'alpha':'popular';
const savedKeys=load('visibleSources',['wp']);
let visible=new Set(['wp',...feeds.map(f=>f.key)].filter(k=>Array.isArray(savedKeys)&&savedKeys.includes(k)));
if(!visible.size)visible.add('wp');
const multi=()=>source!==DEMO_SOURCE&&(!visible.has('wp')||visible.size>1);
const wpOn=()=>source===DEMO_SOURCE||visible.has('wp');
const cacheRead=cachedReader(statsStorage);
const states=new Map();
let joined=null,joining=null,joinedTags=[],wpTerms=[],termsPending=null;
let referenceIndex=null,referenceRequest=null,referenceRetryAt=0;
const storeLoader=createStoreLoader({fetchPart:fetchStorePart});let storeLoadState='idle';
let consoleIndex=null,consoleRequest=null,consoleRetryAt=0,consoleBusy=false,consoleTimer=null;
const savedConsole=load('consoleGenres.v1',{});const consoleCache=savedConsole&&typeof savedConsole==='object'&&!Array.isArray(savedConsole)?savedConsole:{};
function readConsoleIndex(){if(consoleIndex)return Promise.resolve(consoleIndex);if(consoleRequest)return consoleRequest;if(Date.now()<consoleRetryAt)return Promise.resolve(null);consoleRequest=fetch('./console-genre-reference.json?v=7.5',{credentials:'omit',cache:'force-cache',signal:AbortSignal.timeout(10000)}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).then(data=>consoleIndex=buildConsoleIndex(data)).catch(()=>{consoleRetryAt=Date.now()+300000;return null;}).finally(()=>consoleRequest=null);return consoleRequest;}
function annotateConsole(game){if(game.upcoming)return;const local=consoleIndex?enrichConsoleGenres(game,consoleIndex):[],key=game.match||identity(game.title),saved=consoleCache[key];if(!local.length&&saved?.names?.length&&Date.now()-saved.at<30*86400000&&saved.at<=Date.now())game.tagNames=[...new Set([...(game.tagNames||[]),...saved.names.filter(x=>typeof x==='string'&&x.length<=80&&!/[<>:]/.test(x))])];}
// Exact, batched, CC0 genre lookups for the visible gaps only. No cover is guessed
// for a console game without an independently identified official storefront.
function queueConsoleGaps(){clearTimeout(consoleTimer);if(!multi()||document.hidden||editorial(view)||storeLoadState!=='complete'||consoleBusy)return;const token=generation;consoleTimer=setTimeout(()=>fillConsoleGaps(token),900);}
async function fillConsoleGaps(token){if(consoleBusy||token!==generation||document.hidden)return;let budget=load('consoleLookupBudget',{day:'',count:0}),day=new Date().toISOString().slice(0,10);if(!budget||budget.day!==day||!Number.isSafeInteger(budget.count))budget={day,count:0};if(budget.count>=5)return;
 const games=rows.filter(g=>!g.upcoming&&!g.tagNames?.length&&!g.tags?.some(id=>id!==Number.MAX_SAFE_INTEGER)&&(!consoleCache[g.match||identity(g.title)]||Date.now()-consoleCache[g.match||identity(g.title)].at>86400000)).slice(0,12);if(!games.length)return;
 const titles=[...new Set(games.flatMap(g=>consoleTitles(g.title)).filter(name=>name&&name.length<=150&&!/[<>]/.test(name)))].slice(0,30);if(!titles.length)return;consoleBusy=true;budget.count++;save('consoleLookupBudget',budget);
 try{const values=titles.map(name=>JSON.stringify(name)+'@en').join(' ');const query='SELECT ?game ?title ?genre WHERE { VALUES ?title { '+values+' } ?game rdfs:label ?title ; wdt:P31 wd:Q7889 ; wdt:P136 ?g . ?g rdfs:label ?genre . FILTER(LANG(?genre)="en") } LIMIT 300';const url=new URL('https://query.wikidata.org/sparql');url.search=new URLSearchParams({query,format:'json'});const res=await fetch(url,{credentials:'omit',headers:{Accept:'application/sparql-results+json'},signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error('HTTP '+res.status);const data=await res.json(),grouped=new Map();for(const b of data.results?.bindings||[]){const title=b.title?.value,qid=b.game?.value?.split('/').pop(),genre=b.genre?.value;if(!titles.includes(title)||!/^Q\d+$/.test(qid||'')||typeof genre!=='string'||genre.length>80||/[<>:]/.test(genre))continue;const key=title+'|'+qid;let entry=grouped.get(key);if(!entry){entry=[title,qid,[]];grouped.set(key,entry);}entry[2].push(genre);}const index=buildConsoleIndex({version:1,source:'Wikidata CC0',rows:[...grouped.values()]});for(const game of games){const key=game.match||identity(game.title);consoleCache[key]={at:Date.now(),names:consoleGenres(index,game.title)};}const keys=Object.keys(consoleCache).sort((a,b)=>consoleCache[b].at-consoleCache[a].at);for(const key of keys.slice(500))delete consoleCache[key];save('consoleGenres.v1',consoleCache);if(token===generation&&joined){annotateAllGames(referenceIndex);if(!loading&&!editorial(view))void loadPage();}}
 catch{for(const game of games)consoleCache[game.match||identity(game.title)]={at:Date.now(),names:[]};save('consoleGenres.v1',consoleCache);}finally{consoleBusy=false;}
}

function annotateStore(game){if(!game||game.upcoming)return null;return enrichFromStore(game,storeLoader.index);}
function annotateAllGames(index){if(!joined)return;for(const game of joined){annotateStore(game);if(index)annotateReference(game,index);annotateConsole(game);applyVerifiedMetadata(game);}joinedTags=catalogueTaxonomy(joined,wpTerms);}
function refreshStoreMetadata(revision){if(revision!==statesRevision||!joined)return;annotateAllGames(referenceIndex);if(!loading&&!editorial(view)&&view!=='stats')void loadPage();}

const coverFailures=new Map(),mediaPending=new Map(),mediaRetryAt=new Map();
function readReferenceIndex(){
  if(referenceIndex)return Promise.resolve(referenceIndex);
  if(referenceRequest)return referenceRequest;
  if(Date.now()<referenceRetryAt)return Promise.resolve(null);
  referenceRequest=(async()=>{try{
    const paths=typeof DecompressionStream==='undefined'?['./game-metadata-fallback.json?v=7.2']:[0,1,2].map(n=>'./game-metadata-'+n+'.json.gz?v=7.2');
    const parts=await Promise.all(paths.map(async path=>decodeReferenceResponse(await fetch(path,{credentials:'omit',cache:'force-cache',signal:AbortSignal.timeout(14000)}))));
    const first=parts[0];if(parts.some(p=>p.version!==first.version||p.generatedAt!==first.generatedAt||p.source!==first.source||JSON.stringify(p.genres)!==JSON.stringify(first.genres)||!Array.isArray(p.rows)))throw Error('Index incohérent');
    referenceIndex=buildReferenceIndex({...first,rows:parts.flatMap(p=>p.rows)});return referenceIndex;
  }catch{referenceRetryAt=Date.now()+300000;return null;}finally{referenceRequest=null;}})();return referenceRequest;
}
function annotateReference(game,index){if(!game||game.upcoming)return null;return enrichFromReference(game,index);}
function referenceCover(game){const user=verifiedMetadata(game),ref=game.referenceMeta||referenceFor(referenceIndex,game.title),store=game.storeMeta||storeLoader.index.find(game.title);if(user?.appid&&store?.appid!==Number(user.appid))return officialCoverURLs(user.appid);return [...new Set([...storeCovers(store),...officialCoverURLs(user?.appid||ref?.appid)])];}
function coverCandidates(game){
  const urls=[coverUrls.get(coverKey(game)),...(game.upcoming?[game.upcomingMeta?.cover]:referenceCover(game)),...(mediaGallery.get(coverKey(game))||[]).slice(0,2).map(p=>p.thumb)];
  const now=Date.now();return [...new Set(urls.filter(url=>url&&now-(coverFailures.get(url)||0)>1800000))];
}
function rememberCoverFailure(url){if(!url)return;coverFailures.set(url,Date.now());while(coverFailures.size>2000)coverFailures.delete(coverFailures.keys().next().value);}
function loadCoverCandidates(img,candidates,{onload,onfail}={}){let i=0;img.addEventListener('load',()=>{if(/\.riotpixels\.net\//i.test(candidates[i]))img.title=t('Capture du jeu · jaquette indisponible');if(/\/header\.(?:jpg|jpeg|png|webp)$/i.test(candidates[i]))img.classList.add('cover-header');if(img.naturalWidth>img.naturalHeight*1.35)img.classList.add('cover-landscape');else if(img.naturalWidth>0)img.classList.add('cover-portrait');onload?.();});img.addEventListener('error',()=>{rememberCoverFailure(candidates[i]);if(++i<candidates.length)img.src=candidates[i];else onfail?.();});img.src=candidates[0];}
function paintVisibleCovers(){for(const visual of document.querySelectorAll('#catalog .poster')){const game=rows.find(x=>String(x.id)===visual.dataset.game);if(game)applyCover(visual,game);}}

const savedMetadata=load('gameMetadata.v1',{});const encyclopediaCache=savedMetadata&&typeof savedMetadata==='object'&&!Array.isArray(savedMetadata)?savedMetadata:{};
function verifiedMetadata(game){const entry=encyclopediaCache?.[game.match||identity(game.title)];if(!entry||!/^Q\d+$/.test(entry.qid||'')||!Number.isFinite(entry.at)||Date.now()-entry.at>30*86400000||entry.at>Date.now()+300000)return null;return {genres:Array.isArray(entry.genres)?entry.genres.filter(x=>typeof x==='string'&&x.length<=60&&!/[<>:]/.test(x)).slice(0,8):[],appid:/^[1-9]\d{0,8}$/.test(String(entry.appid))?String(entry.appid):null};}
function steamCover(appid){return /^[1-9]\d{0,8}$/.test(String(appid))?'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/'+appid+'/library_600x900.jpg':null;}
function applyVerifiedMetadata(game){const meta=verifiedMetadata(game);if(!meta)return;game.sourceTagNames??=[...(game.tagNames||[])];game.tagNames=[...new Set([...game.sourceTagNames,...meta.genres])];if(game.external){if(meta.appid)coverUrls.set(coverKey(game),steamCover(meta.appid));else coverUrls.delete(coverKey(game));}}
function rememberGameMetadata(game,qid,details,redraw=true){
  if(!/^Q\d+$/.test(qid))return;
  const key=game.match||identity(game.title);if(!key)return;
  const ids=[...new Set((details.steam||[]).filter(x=>/^[1-9]\d{0,8}$/.test(x)))];
  const genres=Array.isArray(details.genreNames)?details.genreNames.filter(x=>typeof x==='string'&&x.length<=60&&!/[<>:]/.test(x)).slice(0,8):[];
  encyclopediaCache[key]={qid,at:Date.now(),genres,appid:ids.length===1?ids[0]:null};
  const ordered=Object.entries(encyclopediaCache).sort((a,b)=>b[1].at-a[1].at);for(const [k] of ordered.slice(500))delete encyclopediaCache[k];save('gameMetadata.v1',encyclopediaCache);
  applyVerifiedMetadata(game);if(redraw){if(joined&&multi()){joinedTags=catalogueTaxonomy(joined,wpTerms);tags=joinedTags;termTotal=tags.length;options();}render();}
}

function favoriteKey(game){
  const prefix=source+'|';
  const exact=prefix+game.id;
  if(!game.external&&favorites[exact])return exact;
  const match=game.match||identity(game.title);
  return Object.keys(favorites).find(k=>k.startsWith(prefix)&&match&&identity(favorites[k].title)===match)
    ??(game.external?prefix+'title:'+match:exact);
}
function favoritesList(){
  const saved=Object.entries(favorites).filter(([k])=>k.startsWith(source+'|')).map(([,g])=>g);
  if(!multi())return saved.filter(g=>!g.external);
  if(!joined)return saved;
  const keys=new Set(saved.map(g=>identity(g.title)));
  return joined.filter(g=>keys.has(g.match));
}
function sourceOptions(){
  const box=$('source-options');
  box.replaceChildren();
  for(const f of [{key:'wp',name:'WordPress · '+new URL(source===DEMO_SOURCE?DEFAULT_SOURCE:source).hostname},...feeds]){
    const label=el('label'),input=el('input');
    input.type='checkbox';input.name='catalogue';input.value=f.key;input.checked=visible.has(f.key);
    input.addEventListener('change',()=>$('source-error').textContent='');
    label.append(input,el('span','',f.name),el('small','',states.get(f.key)||''));
    box.append(label);
  }
  $('source-error').textContent='';
}
function sourceTabs(game,target){
  if(game.upcoming)return ()=>{};
  const variants=game.variants?.length?game.variants:[{key:'wp',name:source===DEFAULT_SOURCE?'FitGirl':source===DEMO_SOURCE?t('Mode démo'):new URL(source).hostname,releases:[{release:game.title,date:game.date}]}];
  if(source===DEMO_SOURCE)return ()=>{};
  const area=el('section','source-switch'),bar=el('div','source-buttons'),panel=el('div','source-panel');
  const heading=el('div','source-heading');heading.append(el('h3','',t('Sources')),el('span','source-total',fmt.format(variants.length)));
  bar.setAttribute('role','tablist');bar.setAttribute('aria-label',t('Sources'));
  panel.id='source-panel';panel.setAttribute('role','tabpanel');
  let selected=0,article=null;
  function select(index){
    selected=index;
    const v=variants[index],releases=v.releases||[v];
    [...bar.children].forEach((b,i)=>{
      b.setAttribute('aria-selected',String(index===i));b.tabIndex=i===index?0:-1;
    });
    panel.setAttribute('aria-labelledby','source-tab-'+index);
    const provenance=el('div','source-provenance'),identity=el('div','source-identity');
    identity.append(el('strong','',v.name),el('small','',fmt.format(releases.length)+' '+t(releases.length===1?'publication':'publications')));
    provenance.append(identity);
    const url=v.key==='wp'?article:null;
    if(url){
      const link=el('a','btn source-page-link',t('Article d’origine ↗'));
      link.href=url;link.target='_blank';link.rel='noopener noreferrer';provenance.append(link);
    }else if(v.key!=='wp'){
      const note=el('small','source-no-article',t('Lien de publication non fourni'));
      identity.append(note);
      const link=el('a','btn source-page-link',t('Répertoire des sources ↗'));
      link.href='https://library.hydra.wiki/sources/';link.target='_blank';link.rel='noopener noreferrer';
      provenance.append(link);
    }
    const list=el('div','source-releases');
    const releaseRow=release=>{
      const line=el('div','source-release'),meta=el('span','muted');
      meta.textContent=[dateFmt(release.date),release.size].filter(Boolean).join(' · ');
      line.append(el('strong','',release.release),meta);return line;
    };
    list.append(releaseRow(releases[0]));
    if(releases.length>1){
      const more=el('details','source-more');more.append(el('summary','',t('Autres publications')+' · '+fmt.format(releases.length-1)));
      more.append(...releases.slice(1).map(releaseRow));list.append(more);
    }
    panel.replaceChildren(provenance,list);
  }
  variants.forEach((v,i)=>{
    const b=el('button','btn',v.name);b.type='button';b.id='source-tab-'+i;
    b.setAttribute('role','tab');b.setAttribute('aria-controls',panel.id);
    b.onclick=()=>select(i);
    b.onkeydown=e=>{
      const n=bar.children.length;
      const next={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[e.key];
      if(next!==undefined){e.preventDefault();select(next);bar.children[next].focus();}
    };
    bar.append(b);
  });
  area.append(heading,bar,panel);select(0);target.append(area);
  return value=>{if(article===value)return;article=value;select(selected);};
}
async function loadCombined(force){
  const active=source,revision=statesRevision;
  const referenceTask=readReferenceIndex();
  if(storeLoadState!=='complete')storeLoadState='loading';
  const storeTask=storeLoader.hot();
  const consoleTask=readConsoleIndex();
  const signal=indexController.signal;
  const list=[{key:'wp',name:active===DEFAULT_SOURCE?'FitGirl':new URL(active).hostname,url:active},...feeds].filter(f=>visible.has(f.key));
  const results=await Promise.all(list.map(async f=>{
    try{
      const data=await cacheRead('catalog-v1:'+f.url,async old=>{
        if(f.key==='wp'){
          const read=url=>fetchJSON(url,signal),progress=(n,max)=>{
            if(revision===statesRevision&&loading&&!editorial(view))showStatus(t('Index WordPress')+' · '+fmt.format(n)+' / '+fmt.format(max));
          };
          if(active!==DEFAULT_SOURCE)return wordpressIndex(active,read,old,progress);
          return seededWordpressIndex(active,read,old,progress,async()=>{
            const response=await fetch('https://raw.githubusercontent.com/mrluxy/orbit-game-library/popularity-data/catalogue-cache.json',{credentials:'omit',cache:'default',signal:AbortSignal.any([signal,AbortSignal.timeout(10000)])});
            if(!response.ok)throw Error('HTTP '+response.status);return response.json();
          },{force:force===true||force==='wp'});
        }
        const res=await fetch(f.url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(25000),cache:'no-store'});
        if(!res.ok)throw Error('HTTP '+res.status);
        return {rows:parseFeed(await res.json())};
      },force===true||(force==='wp'&&f.key==='wp'));
      const status=data.checkedAt&&!data.stale?t('Index publié'):{ok:t('À jour'),cache:t('Cache'),stale:t('Ancien cache')}[data.state];
      return {...f,...data,status:status+' · '+fmt.format(data.rows.length)};
    }catch(e){return {...f,rows:[],state:'error',status:e instanceof TypeError?t('Réseau ou CORS'):t(e.message)};}
  }));
  if(termsPending&&wpOn())await termsPending;
  if(revision!==statesRevision)return;
  for(const r of results)states.set(r.key,r.status);
  if($('settings').open)for(const input of $('source-options').querySelectorAll('input'))input.parentElement.lastChild.textContent=states.get(input.value)||'';
  const categories=catMap();
  const groups=results.map(r=>({...r,rows:r.rows.filter(g=>!postIsNews(g,categories))}));
  joined=combine(groups);
  if(!wpOn()&&active===DEFAULT_SOURCE){
    const known=cacheGet(active+'|terms');if(known?.tags?.length)wpTerms=known.tags;
    if(wpTerms.length){const reference=await statsStorage('catalog-v1:'+active).catch(()=>null);if(revision!==statesRevision)return;
      if(reference?.rows?.length){const exact=new Map();for(const row of reference.rows){const key=identity(row.title);if(exact.has(key))exact.set(key,null);else exact.set(key,row);}
        for(const game of joined){const hit=exact.get(game.match);if(hit&&!postIsNews(hit,catMap()))game.tags=[...new Set([...game.tags,...hit.tags])];}
      }
    }
  }
  // Initial source display waits at most a short interval for local static metadata.
  const hotReady=await Promise.race([storeTask.then(()=>true),new Promise(resolve=>setTimeout(()=>resolve(false),1200))]);
  if(revision!==statesRevision)return;
  annotateAllGames(referenceIndex);
  if(!hotReady)storeTask.then(()=>refreshStoreMetadata(revision));
  if(!referenceIndex)referenceTask.then(index=>{if(index)refreshStoreMetadata(revision);});
  if(!consoleIndex)consoleTask.then(index=>{if(index)refreshStoreMetadata(revision);});
  // The full independent catalogue is loaded once in the background. Every source
  // gets the same coverage; disabling the WordPress provider never disables this path.
  storeTask.then(()=>revision===statesRevision&&joined?.length?storeLoader.cold():null).then(index=>{if(index){storeLoadState=['official-supplement',...Array.from({length:3},(_,n)=>'hot-'+n),...Array.from({length:12},(_,n)=>'cold-'+n)].every(name=>index.hasPart(name))?'complete':'partial';refreshStoreMetadata(revision);}});
  // A favorite first saved from JSON can gain a WordPress id later.
  let changed=false;
  for(const game of joined){
    if(game.external)continue;
    const alias=active+'|title:'+game.match;
    if(!favorites[alias])continue;
    const {variants,release,...base}=game;
    favorites[active+'|'+game.id]??=base;
    delete favorites[alias];
    changed=true;
  }
  if(changed)save('favorites',favorites);
  const warnings=results.filter(r=>['error','stale'].includes(r.state)).map(r=>r.name+' · '+r.status);
  return {warnings,cached:results.some(r=>['cache','stale'].includes(r.state)),count:results.filter(r=>r.rows.length).length};
}
let statesRevision=0,indexController=new AbortController();
function resetCombined(){
  if(!wpOn()){indexController.abort();indexController=new AbortController();}
  statesRevision++;joining=null;joined=null;joinedTags=[];wpTerms=[];termsPending=null;states.clear();
}
async function combinedPage(p,token,force){
  if(!joined){rows=[];total=0;totalpages=1;render();}
  showStatus(t('Synchronisation des catalogues…'));
  if(!joining||force||Date.now()-joining.at>1800000){
    joining={at:Date.now(),task:loadCombined(force)};
  }
  const resultState=await joining.task;
  if(!resultState||token!==generation)return;
  const state={...resultState,warnings:[...resultState.warnings]};
  cached=state.cached;
  gameTotal=allTotal=joined.length;
  if(tags!==joinedTags){tags=joinedTags;termTotal=tags.length;options();}
  let list=localFilter(view==='favorites'?favoritesList():joined,{...p,sort:popularitySort(p)?'title-asc':p.sort,categories:catMap()});
  if(popularitySort(p)){try{const result=await readPopularity(controller.signal);if(token!==generation)return;list=steamChartRows(list,result.data,p.sort);for(const game of list)if(game.external&&!coverUrls.has(coverKey(game)))coverUrls.set(coverKey(game),steamCover(game.popularity.appid));cached||=result.cached;state.warnings=[...state.warnings,t('Classement Steam · jeux identifiés uniquement')+(Date.now()-Date.parse(result.data.observedAt)>MAX_AGE_MS?' · '+t('Classement ancien — '):'')];}catch{if(token!==generation)return;list=[];state.warnings=[...state.warnings,t('Classement Steam indisponible. Aucun chiffre estimé.')];}}
  total=list.length;totalpages=Math.max(1,Math.ceil(total/PAGE_SIZE));page=Math.min(page,totalpages);
  rows=list.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE);
  loading=false;
  setConnection(fmt.format(state.count)+' / '+fmt.format(visible.size)+t(' sources'));
  if(storeLoadState==='loading'&&joined.length)state.warnings.push(t('Enrichissement des jaquettes et des genres…'));else if(storeLoadState==='partial')state.warnings.push(t('Index des métadonnées partiel'));
  showStatus(state.warnings.join(' • '));
  render();
}
function el(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;}
let popularitySnapshot=null,sourceSnapshot=null,gameTotal=null,gameControls=null,upcomingCheckAt=0;
const upcomingReaders=new Map();const editorial=v=>v==='news'||v==='upcoming';
const SOURCE_DATA_URL='https://raw.githubusercontent.com/mrluxy/orbit-game-library/source-popularity-data/source-popularity.json';
const sourceSort=p=>['source-completed-desc','source-activity-desc'].includes(p.sort)&&source===DEFAULT_SOURCE&&!multi();
const rankedSort=p=>popularitySort(p)||sourceSort(p);
function statsDate(date){return new Intl.DateTimeFormat(locale,{dateStyle:'short',timeStyle:'short'}).format(new Date(date));}
const popularitySort=p=>['popular-desc','peak-desc'].includes(p.sort)&&source===DEFAULT_SOURCE;
function updateSortOptions(){const isUpcoming=view==='upcoming';$('sort').querySelector('[value="date-desc"]').textContent=isUpcoming?t('Ordre de la source'):t('Plus récents');for(const val of ['date-asc','modified-desc'])$('sort').querySelector('[value="'+val+'"]').disabled=isUpcoming;if(isUpcoming&&['date-asc','modified-desc'].includes($('sort').value))$('sort').value='date-desc';for(const group of [...$('sort').querySelectorAll('optgroup')].slice(1))group.hidden=editorial(view);const values=['popular-desc','peak-desc','source-completed-desc','source-activity-desc'];for(const v of values){$('sort').querySelector('[value="'+v+'"]').disabled=source!==DEFAULT_SOURCE||editorial(view)||(multi()&&v.startsWith('source-'));}if((source!==DEFAULT_SOURCE||editorial(view)||(multi()&&$('sort').value.startsWith('source-')))&&values.includes($('sort').value))$('sort').value='date-desc';}
async function sharedReadLock(name,work){
  if(!navigator.locks?.request)return work();
  let started=false;
  try{return await navigator.locks.request(name,()=>{started=true;return work();});}
  catch(e){if(started)throw e;return work();}
}
async function statsStorage(key,value){
  const legacy=key==='source'?'sourcePopularity':'steamPopularity';
  const fallback=()=>value===undefined?(load('statsCache.'+key,null)||(/^(catalog-v1:|file:)/.test(key)?null:load(legacy,null))):(save('statsCache.'+key,value),null);
  if(!('indexedDB' in window))return fallback();
  return await new Promise(resolve=>{
    let done=false;const finish=v=>{if(!done){done=true;clearTimeout(timeout);resolve(v);}};
    const timeout=setTimeout(()=>finish(fallback()),4000);
    const open=indexedDB.open('orbit-shared-stats',1);
    open.onupgradeneeded=()=>{if(!open.result.objectStoreNames.contains('snapshots'))open.result.createObjectStore('snapshots');};
    open.onerror=()=>finish(fallback());
    open.onsuccess=()=>{
      const db=open.result;if(done){db.close();return;}
      try{
        const tx=db.transaction('snapshots',value===undefined?'readonly':'readwrite'),store=tx.objectStore('snapshots');
        const req=value===undefined?store.get(key):store.put(value,key);let result;
        req.onsuccess=()=>{result=req.result;};
        tx.oncomplete=()=>{db.close();finish(value===undefined?(result??fallback()):null);};
        tx.onabort=()=>{db.close();finish(fallback());};
        tx.onerror=()=>{db.close();finish(fallback());};
      }catch{db.close();finish(fallback());}
    };
  });
}
function snapshotReader(key,url,ttl,validate){
  return createSnapshotCache({ttl,validate,readStore:()=>statsStorage(key),writeStore:value=>statsStorage(key,value),
    withLock:work=>sharedReadLock('orbit-stats-'+key,work),
    fetchSnapshot:async()=>{const r=await fetch(url,{credentials:'omit',cache:'default',signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}
  });
}
const sourceReader=snapshotReader('source',SOURCE_DATA_URL,SOURCE_TTL,validateSourceSnapshot);
const steamReader=snapshotReader('steam',DATA_URL,STEAM_TTL,validateSnapshot);
const upcomingGamesReader=createSnapshotCache({ttl:UPCOMING_GAME_TTL,validate:validateUpcomingGames,readStore:()=>load('upcomingGamesIndex',null),writeStore:value=>save('upcomingGamesIndex',value),withLock:work=>sharedReadLock('orbit-upcoming-games-index',work),fetchSnapshot:async()=>{const r=await fetch('https://raw.githubusercontent.com/mrluxy/orbit-game-library/upcoming-games-data/upcoming-games.json',{credentials:'omit',cache:'default',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Index indisponible');return r.json();}});

function upcomingReader(active){
  if(upcomingReaders.has(active))return upcomingReaders.get(active);
  const key='upcoming.'+active;
  const reader=createSnapshotCache({ttl:UPCOMING_TTL,validate:value=>validateUpcomingSnapshot(value,active),readStore:()=>load(key,null),writeStore:value=>save(key,value),withLock:work=>sharedReadLock('orbit-upcoming:'+active,work),
    fetchSnapshot:async()=>{
      const signal=AbortSignal.timeout(18000);
      const q=new URLSearchParams({search:'Upcoming Repacks',orderby:'modified',order:'desc',per_page:'10',_fields:'id,slug,title,modified,link'});q.append('search_columns[]','post_title');
      let result;try{result=await fetchJSON(active+'/posts?'+q,signal);}catch(e){if(e.status!==400)throw e;q.delete('search_columns[]');result=await fetchJSON(active+'/posts?'+q,signal);}
      const post=chooseUpcomingPost(result.data);if(!post)throw Error('Annonce non trouvée');
      const detail=await fetchJSON(active+'/posts?include='+post.id+'&per_page=1&_fields=id,slug,title,modified,link,content.rendered',signal);
      return buildUpcomingSnapshot(detail.data.find(x=>x.id===post.id),active);
    }
  });upcomingReaders.set(active,reader);return reader;
}
async function loadUpcoming(p,signal,token){
  requestKey='upcoming';const active=source;rows=[];total=0;totalpages=1;render();
  if(active===DEMO_SOURCE){loading=false;showStatus(t('Aucune annonce dans le mode démo.'));render();return;}
  showStatus(t('Chargement des titres annoncés…'));
  try{
    const result=await upcomingReader(active).get(signal);if(signal.aborted||token!==generation||source!==active)return;
    const data=result.data;cached=result.cached;upcomingCheckAt=Math.max(Date.now()+LIVE_INTERVAL,result.fetchedAt+UPCOMING_TTL);
    const index=active===DEFAULT_SOURCE?await upcomingGamesReader.get(signal).then(x=>x.data).catch(()=>null):null;
    if(signal.aborted||token!==generation||source!==active)return;
    const list=filterUpcoming(data.titles,p.search,p.sort);total=list.length;totalpages=Math.max(1,Math.ceil(total/PAGE_SIZE));page=Math.min(page,totalpages);rows=list.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE).map(row=>upcomingGame(row,data,index));
    for(const game of rows){const meta=game.upcomingMeta;if(meta){if(!coverUrls.has(coverKey(game)))coverUrls.set(coverKey(game),'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/'+meta.appid+'/library_600x900.jpg');mediaGallery.set(coverKey(game),meta.screenshots);}}
    const matches=data.titles.filter(t=>index?.titles[t]?.game).length;
    showStatus((cached?t('Dernier cache disponible · '):result.fromCache?t('Cache récent · '):'')+t('Liste de la source modifiée le ')+dateFmt(data.modified)+' · '+fmt.format(data.titles.length)+t(' titres annoncés · ')+fmt.format(matches)+t(' fiches identifiées sur Steam. Aucune date de publication garantie. '));
    const a=el('a','upcoming-source',t('Voir la liste originale ↗'));a.href=data.link;a.target='_blank';a.rel='noopener noreferrer';$('status').append(a);
    setConnection(cached?t('◉ Liste en cache'):t('● API connectée'));
  }catch(e){if(signal.aborted||token!==generation)return;upcomingCheckAt=Date.now()+UPCOMING_TTL;showStatus(t('Liste des prochains repacks indisponible pour cette source. Aucun titre inventé.'));setConnection(t('○ Source indisponible'));}
  finally{if(!signal.aborted&&token===generation){loading=false;render();}}
}
async function readSourcePopularity(signal){const result=await sourceReader.get(signal);sourceSnapshot=result.data;return result;}
async function readPopularity(signal){const result=await steamReader.get(signal);popularitySnapshot=result.data;return result;}
function showStatus(text){$('status').textContent=text??'';$('status').hidden=!text;}
function setConnection(s){$('connection').textContent=s;}
function dateFmt(date){if(!date)return t('Date non renseignée');const d=new Date(date);return Number.isNaN(d.getTime())?t('Date non renseignée'):new Intl.DateTimeFormat(locale,{dateStyle:'medium'}).format(d);}
let memoTerms=null,memoTermMap=new Map();function termMap(){if(memoTerms!==tags){memoTerms=tags;memoTermMap=new Map(tags.map(tag=>[tag.id,t(tag.name)]));}return memoTermMap;}function catMap(){return new Map((!cats.length&&source===DEFAULT_SOURCE?[{id:1,name:'Uncategorized'},{id:46,name:'Updates Digest'}]:cats).map(t=>[t.id,t.name]));}
function options(){selectedGenres=new Set([...selectedGenres].filter(id=>tags.some(t=>t.id===id)));renderGenreOptions();renderGenreChips();}
function renderGenreOptions(){const container=$('genre-options'),query=normalize($('genre-search').value);container.replaceChildren();let filtered=sortTags(tags.filter(tag=>normalize(tag.name).includes(query)||normalize(t(tag.name)).includes(query)),tagOrder);for(const t of filtered){const label=el('label','genre-choice'+(selectedGenres.has(t.id)?' checked':''));const cb=el('input');cb.type='checkbox';cb.checked=selectedGenres.has(t.id);cb.setAttribute('aria-label',termMap().get(t.id)||t.name);cb.addEventListener('change',()=>{if(cb.checked)selectedGenres.add(t.id);else selectedGenres.delete(t.id);label.classList.toggle('checked',cb.checked);renderGenreChips();resetPage();});label.append(cb,el('span','',termMap().get(t.id)||t.name),el('small','',fmt.format(t.count)));container.append(label);}if(!filtered.length)container.append(el('p','muted',t('Aucun genre correspondant.')));}
function renderGenreChips(){const trigger=$('genre');trigger.firstChild.textContent=selectedGenres.size?t('Genres')+` (${selectedGenres.size}) `:t('Genres ');const box=$('active-genres');box.replaceChildren();box.hidden=editorial(view)||!selectedGenres.size;if(!selectedGenres.size)return;const m=termMap();if(selectedGenres.size>1)box.append(el('span','combination',genreMode==='and'?t('Tous :'):t('Au moins un :')));for(const id of selectedGenres){const chip=el('button','genre-chip');chip.type='button';chip.append(el('span','',m.get(id)||t('Genre')),el('span','','×'));chip.setAttribute('aria-label',t('Retirer ')+(m.get(id)||'genre'));chip.addEventListener('click',()=>{selectedGenres.delete(id);renderGenreOptions();renderGenreChips();resetPage();});box.append(chip);}}
function setGenreMode(mode){genreMode=mode;for(const [id,value] of [['genre-all','and'],['genre-any','or']]){const btn=$(id);btn.classList.toggle('selected',mode===value);btn.setAttribute('aria-pressed',String(mode===value));}renderGenreChips();resetPage();}
function openGenre(open){$('genre-menu').hidden=!open;$('genre').setAttribute('aria-expanded',String(open));if(open){closeSuggestions();$('genre-search').focus();renderGenreOptions();}else $('genre').focus();}
function prefs(){const newsOnly=view==='news';return {page,search:$('search').value,genres:editorial(view)?[]:[...selectedGenres],genreMode,sort:view==='recent'?'date-desc':$('sort').value,gamesOnly:!newsOnly,newsOnly};}
function publicationQuery(p){const ids=announcementCategoryIds(cats,source);return p.newsOnly&&!ids.length?null:queryPosts(source,{...p,excluded:p.newsOnly?[]:ids,included:p.newsOnly?ids:[]});}
function closeSuggestions(){suggestionOpen=false;const box=$('suggestions');box.hidden=true;$('search').setAttribute('aria-expanded','false');$('search').removeAttribute('aria-activedescendant');suggestionIndex=-1;}
function showSuggestionsLoading(){if(view==='news'){closeSuggestions();return;}const q=$('search').value.trim();if(document.activeElement!==$('search')||q.length<2){closeSuggestions();return;}suggestionOpen=true;suggestionRows=[];suggestionIndex=-1;$('suggestions').replaceChildren(el('p','muted',t('Recherche…')));$('suggestions').hidden=false;$('search').setAttribute('aria-expanded','true');}
function paintSuggestionSelection(){const opts=$('suggestions').querySelectorAll('[role=option]');for(let i=0;i<opts.length;i++)opts[i].setAttribute('aria-selected',String(i===suggestionIndex));if(suggestionIndex>=0&&opts[suggestionIndex]){$('search').setAttribute('aria-activedescendant',opts[suggestionIndex].id);opts[suggestionIndex].scrollIntoView({block:'nearest'});}else $('search').removeAttribute('aria-activedescendant');}
function pickSuggestion(game){if(!game)return;closeSuggestions();$('search').blur();detail(game);}
function renderSuggestions(){if(view==='news'){closeSuggestions();return;}const q=$('search').value.trim();if(!suggestionOpen||document.activeElement!==$('search')||q.length<2){return;}if(normalize(q)!==normalize(suggestionQuery)){return;}const box=$('suggestions');box.replaceChildren();suggestionRows=unique(rows).filter(x=>normalize(x.title).includes(normalize(q))||normalize(q).split(/\s+/).every(word=>normalize(x.title).includes(word))).slice(0,7);suggestionIndex=-1;if(!suggestionRows.length){box.append(el('p','muted',$('connection').textContent.startsWith('○')?t('Source indisponible.'):t('Aucune suggestion de titre.')));}for(const [i,game] of suggestionRows.entries()){const btn=el('button','suggestion-option');btn.type='button';btn.id='suggestion-'+i;btn.setAttribute('role','option');btn.setAttribute('aria-selected','false');btn.tabIndex=-1;const thumb=el('div','suggestion-thumb',game.title.split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase());const u=coverUrls.get(coverKey(game));if(u){const img=el('img','suggestion-thumb');img.src=u;img.alt='';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>img.replaceWith(thumb));btn.append(img);}else btn.append(thumb);const text=el('span','suggestion-label');text.append(el('strong','',game.title),el('small','',(game.upcoming?game.upcomingMeta?.genres?.slice(0,3)?.map(t)?.join(' · '):game.tags.slice(0,3).map(t=>termMap().get(t)).filter(Boolean).join(' · '))||t('Fiche jeu')));btn.append(text);btn.addEventListener('pointerdown',e=>e.preventDefault());btn.addEventListener('click',()=>pickSuggestion(game));box.append(btn);}box.hidden=false;$('search').setAttribute('aria-expanded','true');}
function metrics(){const fav=favoritesList().length;const merged=multi()&&!editorial(view)&&view!=='stats';if($('metric-label'))$('metric-label').textContent=merged?t('JEUX UNIQUES'):t('ENTRÉES DE LA SOURCE');if($('metric-note'))$('metric-note').textContent=merged?t('Après regroupement des sources'):t('Articles, pas jeux uniques');if($('tags-note'))$('tags-note').textContent=merged?t('Tags connus et genres non renseignés'):t('Taxonomie de la source');$('metric-total').textContent=allTotal===null?'—':fmt.format(allTotal);$('nav-count').textContent=gameTotal===null?'—':fmt.format(gameTotal);$('metric-tags').textContent=termTotal===null?'—':fmt.format(termTotal);$('metric-favs').textContent=fmt.format(fav);$('fav-count').textContent=fmt.format(fav);}
function updateMode(){ $('catalog').className='catalog '+(view==='news'?'news-catalog':mode);for(const m of ['grid','list']){const b=$(m+'-mode');b.classList.toggle('selected',m===mode);b.setAttribute('aria-pressed',String(m===mode));}save('mode',mode);}
function toggleFav(game,button){const key=favoriteKey(game);if(favorites[key])delete favorites[key];else{const {popularity,sourceStats,sourceRank,variants,release,...base}=game;favorites[key]=base;}save('favorites',favorites);metrics();if(button){button.setAttribute('aria-pressed',String(!!favorites[key]));button.textContent=favorites[key]?'♥':'♡';}if(view==='favorites')loadPage();}
function coverKey(game){return game.external?`${source}|external|${game.match||identity(game.title)}`:`${source}|${game.id}|${game.wpModified||game.modified}`;}function applyCover(visual,game){if(visual.querySelector('img'))return;const candidates=coverCandidates(game);if(!candidates.length)return;const img=el('img','cover-image');img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
  if(game.referenceMeta?.match==='base')img.title=t('Jaquette du jeu de base');
  loadCoverCandidates(img,candidates,{onload:()=>visual.classList.add('has-cover'),onfail:()=>{img.remove();visual.classList.remove('has-cover');if(!game.external&&!coverUrls.has(coverKey(game))&&!mediaPending.has(coverKey(game)))void loadCovers();}});visual.prepend(img);
}
function makeNewsCard(post){const card=el('article','news-card');const kind=post.categories.some(id=>/digest/i.test(catMap().get(id)||''))?t('Digest des mises à jour'):t('Actualité / annonce');const meta=el('div','news-meta');meta.append(el('span','news-kind',kind),el('time','',dateFmt(post.date)));if(newlySeen.has(post.id)&&Date.now()-newlySeen.get(post.id)<30*60*1000)meta.append(el('span','news-fresh',t('Nouveau')));card.append(meta,el('h3','news-title',post.title));if(/^Upcoming Repacks$/i.test(post.title)){const button=el('button','btn news-link',t('Voir les prochains repacks'));button.type='button';button.addEventListener('click',()=>selectView('upcoming'));card.append(button);return card;}const href=sourceArticleUrl(post.link,source,post.id);if(href){const link=el('a','btn news-link',t('Lire sur la source ↗'));link.href=href;link.target='_blank';link.rel='noopener noreferrer';card.append(link);}return card;}
function makeCard(game){const card=el('article','card'+(game.upcoming?' upcoming-game-card':''));card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-label',t('Afficher la fiche ')+game.title);const visual=el('div','poster');visual.dataset.game=String(game.id);visual.style.setProperty('--h',String(((game.upcoming?game.position:game.id)*73)%360));visual.append(el('span','mono',game.title.split(/\s+/).slice(0,2).map(s=>s[0]?.toUpperCase()??'').join('')||'◉'),el('span','ordinal',game.upcoming?t('Annoncé · Métadonnées'):t('Jeu · Métadonnées'))); applyCover(visual,game);if(newlySeen.has(game.id)&&Date.now()-newlySeen.get(game.id)<30*60*1000){const fresh=el('span','new-release-badge',t('Nouveau'));visual.append(fresh);}const fav=el('button','favorite',favorites[favoriteKey(game)]?'♥':'♡');fav.type='button';fav.setAttribute('aria-pressed',String(!!favorites[favoriteKey(game)]));fav.setAttribute('aria-label',t('Favori : ')+game.title);fav.addEventListener('click',e=>{e.stopPropagation();toggleFav(game,fav);});if(game.upcoming)visual.append(el('span','upcoming-badge',t('À venir')));const info=el('div','card-info');const parts=headingParts(game.title),name=parts.title||game.title;const cardTitle=el('p','card-title',name);cardTitle.title=game.title;const edition=el('span','card-edition',parts.edition||'');edition.title=parts.edition;const titleBlock=el('div','card-title-block');titleBlock.append(cardTitle);if(parts.edition)titleBlock.append(edition);info.append(titleBlock);const chips=el('div','tags');for(const t of game.tags.slice(0,3)){const name=termMap().get(t);if(name)chips.append(el('span','tag',name));}if(game.upcoming){for(const name of (game.upcomingMeta?.genres||[]).slice(0,3))chips.append(el('span','tag',t(name)));info.append(chips,el('div','card-date',game.upcomingMeta?t('Annoncé · Steam'):t('Annoncé · fiche à identifier')));}else{const meta=el('div','card-meta');meta.append(el('time','card-date',dateFmt(game.date)));if(game.variants?.length){const label=game.variants.length>1?fmt.format(game.variants.length)+t(' sources'):game.variants[0].name;const badge=el('span','source-count',label);badge.title=game.variants.map(v=>v.name).join(' · ');meta.append(badge);}info.append(chips,meta);}if(game.popularity){const p=game.popularity;const badge=el('div','popularity-badge',fmt.format(p.players)+t(' joueurs Steam · pic 24 h ')+fmt.format(p.peak24h));badge.title=t('Rang Steam #')+p.rank+' · '+p.name;info.append(badge);}if(game.sourceStats){const s=game.sourceStats;const badge=el('div','popularity-badge');if(game.sourceRank){const rank=el('strong','card-source-rank','#'+fmt.format(game.sourceRank.rank)+' / '+fmt.format(game.sourceRank.total)+' · ');badge.append(rank);}badge.append(document.createTextNode(fmt.format(s.completed)+' completed · '+fmt.format(s.seeds)+' seeds · '+fmt.format(s.peers)+' peers'));badge.title=t('Mesure source du ')+statsDate(s.observedAt)+t(' · rang avant filtres');info.append(badge);}card.append(visual,info);if(!game.upcoming)card.append(fav);card.addEventListener('click',()=>detail(game));card.addEventListener('keydown',e=>{if(e.target===card&&(e.key==='Enter'||e.key===' ')){e.preventDefault();detail(game);}});return card;}
async function wikiEntities(ids,props){const url=new URL('https://www.wikidata.org/w/api.php');url.search=new URLSearchParams({action:'wbgetentities',ids:ids.join('|'),props,languages:[...new Set([wikiLanguage,'en','fr'])].join('|'),sitefilter:[...new Set([wikiLanguage,'en','fr'])].map(x=>x+'wiki').join('|'),format:'json',origin:'*'});const r=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(12000)});if(!r.ok)throw new Error('HTTP '+r.status);const d=await r.json();if(!d.entities)throw new Error('Réponse inattendue');return d.entities;}
async function wikiSynopsis(id){const entity=(await wikiEntities([id],'sitelinks'))[id];const site=entity?.sitelinks?.[wikiLanguage+'wiki']||entity?.sitelinks?.enwiki||entity?.sitelinks?.frwiki;if(!site)return null;const lang=site.site.replace(/wiki$/,'');if(!/^(?:fr|en|hi|tl|pt|ar|bn)$/.test(lang))return null;const url=new URL(`https://${lang}.wikipedia.org/w/api.php`);url.search=new URLSearchParams({action:'query',titles:site.title,prop:'extracts',exintro:'1',explaintext:'1',exsentences:'3',format:'json',origin:'*'});const r=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(12000)});if(!r.ok)return null;const data=await r.json();const page=Object.values(data.query?.pages??{})[0];if(!page?.extract)return null;return {text:page.extract,url:`https://${lang}.wikipedia.org/wiki/${encodeURIComponent(site.title.replaceAll(' ','_'))}`,lang};}
function wikiDate(v){if(!v?.time)return '';const match=String(v.time).match(/^\+?(\d{4})-(\d{2})-(\d{2})/);if(!match)return '';const [,year,month,day]=match;if(v.precision<=9||month==='00')return year;if(v.precision===10||day==='00'){return new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${year}-${month}-01T00:00:00Z`));}return new Intl.DateTimeFormat(locale,{dateStyle:'long',timeZone:'UTC'}).format(new Date(`${year}-${month}-${day}T00:00:00Z`));}
async function wikidataDetails(id){if(!/^Q\d+$/.test(id))throw new Error('Entité invalide');const entity=(await wikiEntities([id],'claims'))[id];const props=[['P577',t('Date de sortie')],['P178',t('Développeur')],['P123',t('Éditeur')],['P136',t('Genre')],['P400',t('Plateforme')],['P404',t('Mode de jeu')]];const facts=props.map(([key,label])=>({label,values:(entity?.claims?.[key]??[]).filter(x=>x.rank!=='deprecated').slice(0,8).map(x=>x.mainsnak?.datavalue?.value).filter(Boolean)}));const ids=Array.from(new Set(facts.flatMap(x=>x.values.map(v=>v?.id).filter(x=>/^Q\d+$/.test(x||''))))).slice(0,45);const labels=ids.length?await wikiEntities(ids,'labels'):{};const fields=facts.map(f=>({label:f.label,value:Array.from(new Set(f.values.map(v=>v?.id?(labels[v.id]?.labels?.[wikiLanguage]?.value||labels[v.id]?.labels?.en?.value||labels[v.id]?.labels?.fr?.value||''):v?.time?wikiDate(v):typeof v==='string'?v:'').filter(Boolean))).join(' · ')})).filter(x=>x.value);const claims=(key)=>(entity?.claims?.[key]??[]).filter(x=>x.rank!=='deprecated').map(x=>x.mainsnak?.datavalue?.value).filter(x=>typeof x==='string');const genreNames=(facts[3]?.values||[]).map(v=>labels[v?.id]?.labels?.en?.value||labels[v?.id]?.labels?.[wikiLanguage]?.value||'').filter(Boolean);return {fields,genreNames,steam:claims('P1733'),gog:claims('P2725')};}
async function lookupGameCandidates(title){const url=new URL('https://www.wikidata.org/w/api.php');url.search=new URLSearchParams({action:'wbsearchentities',search:title,language:locale==='fr'?'fr':'en',uselang:locale==='fr'?'fr':'en',type:'item',limit:'8',format:'json',origin:'*'});const r=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(12000)});if(!r.ok)throw new Error(`HTTP ${r.status}`);const data=await r.json();return (data.search??[]).filter(x=>/^Q\d+$/.test(x.id)).slice(0,6);}
let gapTimer=null,gapRunning=false,gapLatest=0;const gapMisses=new Map(),gapAttempts=new Map();let gapDaily=load('referenceSearchBudget',{day:'',count:0});if(!gapDaily||typeof gapDaily!=='object'||!Number.isSafeInteger(gapDaily.count))gapDaily={day:'',count:0};
function queueReferenceGaps(){clearTimeout(gapTimer);if(document.hidden||source===DEMO_SOURCE||editorial(view)||$('search').value.trim().length<3)return;const token=generation;gapLatest=token;gapTimer=setTimeout(()=>fillReferenceGaps(token),700);}
async function fillReferenceGaps(token){
  if(gapRunning||token!==generation||document.hidden)return;gapRunning=true;let changed=false;
  try{const ref=await readReferenceIndex();if(token!==generation||document.hidden)return;
    const day=new Date().toISOString().slice(0,10);if(gapDaily.day!==day)gapDaily={day,count:0};
    const query=normalize($('search').value);let attempts=gapAttempts.get(query)||0;if(attempts>=4)return;const candidates=rows.filter(game=>{const key=game.match||identity(game.title),meta=referenceFor(ref,game.title),store=game.storeMeta||storeLoader.index.find(game.title);return !game.upcoming&&!verifiedMetadata(game)&&(!store||!storeCovers(store).length||!store.genres.length)&&(!meta?.appid||!meta?.genres.length)&&Date.now()-(gapMisses.get(key)||0)>86400000;}).slice(0,4-attempts);
    for(const game of candidates){if(token!==generation||document.hidden||gapDaily.count>=20||attempts>=4)break;const key=game.match||identity(game.title);gapAttempts.set(query,++attempts);gapDaily.count++;save('referenceSearchBudget',gapDaily);let qid=referenceFor(ref,game.title)?.qid;
      try{if(!qid){const found=await lookupGameCandidates(lookupTitle(game.title)),match=suggestGameMatch(game.title,found);if(!match.confirmed||identity(match.selected?.label)!==identity(game.title)){gapMisses.set(key,Date.now());continue;}qid=match.selected.id;}
        const details=await wikidataDetails(qid);const ids=details.steam||[],names=details.genreNames||[];if(!ids.length&&!names.length){gapMisses.set(key,Date.now());continue;}
        rememberGameMetadata(game,qid,details,false);changed=true;
      }catch{gapMisses.set(key,Date.now());break;}
      if(token===generation)await new Promise(resolve=>setTimeout(resolve,350));
    }
  }finally{gapRunning=false;if(changed&&token===generation&&!document.hidden){if(joined&&multi()){joinedTags=catalogueTaxonomy(joined,wpTerms);tags=joinedTags;termTotal=tags.length;options();}render();}if(gapLatest!==token&&gapLatest===generation)queueReferenceGaps();}
}
const matchText=s=>normalize(s).replace(/[^a-z0-9]/g,'');
function detail(game){
  closeSuggestions();
  const token=++detailGeneration, activeSource=source, detailController=new AbortController();
  let matchGeneration=0;
  const dialog=$('detail'), target=$('detail-content');
  const still=()=>token===detailGeneration&&dialog.open&&source===activeSource;
  dialog.addEventListener('close',()=>detailController.abort(),{once:true});
  target.replaceChildren();

  // Cover and cinematic still establish identity. Keep actions and tags concise.
  const head=el('header','game-overview cinematic');
  const backdrop=el('div','game-backdrop');backdrop.setAttribute('aria-hidden','true');head.append(backdrop);
  const initials=game.title.split(/\s+/).slice(0,2).map(x=>x[0]??'').join('').toUpperCase();
  const cover=el('div','game-cover',initials);
  function paintCover(){
    const candidates=coverCandidates(game);if(!candidates.length){if(!cover.querySelector('img'))cover.textContent=initials;return;}
    if(candidates.includes(cover.querySelector('img')?.src))return;
    const img=el('img');img.alt=t('Jaquette du jeu');img.referrerPolicy='no-referrer';if(game.referenceMeta?.match==='base')img.title=t('Jaquette du jeu de base');
    loadCoverCandidates(img,candidates,{onfail:()=>{img.remove();cover.textContent=initials;}});cover.replaceChildren(img);
  }
  paintCover();
  const title=el('div','game-overview-text');
  const heading=headingParts(game.upcoming?cleanUpcomingTitle(game.title):game.title);
  const h=el('h2','detail-title',heading.title);h.id='detail-game-title';h.title=game.title;
  title.append(h);
  if(heading.edition)title.append(el('p','detail-edition',heading.edition));if(game.upcoming){title.append(el('span','upcoming-detail-badge',t('Annonce · publication à venir')));if(game.title!==heading.title)title.append(el('p','detail-edition',game.title));}
  const getTagNames=()=>game.upcoming?(game.upcomingMeta?.genres||[]).map(t):game.tags.map(id=>termMap().get(id)).filter(Boolean);
  const chips=el('div','tags');
  function paintTagChips(){const names=getTagNames();chips.replaceChildren(...names.slice(0,4).map(name=>el('span','tag',name)));if(names.length>4){const extra=el('span','tag tag-count','+'+(names.length-4));extra.title=t('Voir tous les tags dans les informations');chips.append(extra);}chips.hidden=!names.length;}
  title.append(chips);paintTagChips();
  const fav=el('button','btn detail-favorite');fav.type='button';
  function paintFavorite(){const saved=!!favorites[favoriteKey(game)];fav.replaceChildren(el('span','favorite-long',saved?t('♥ Dans les favoris'):t('♡ Ajouter aux favoris')),el('span','favorite-short',saved?t('♥ Favori'):t('♡ Favori')));fav.setAttribute('aria-label',saved?t('Retirer des favoris'):t('Ajouter aux favoris'));fav.setAttribute('aria-pressed',String(saved));}
  paintFavorite();
  fav.addEventListener('click',()=>{toggleFav(game);paintFavorite();if(view!=='favorites')render();});
  const actions=el('div','game-header-actions'),origin=el('span','game-origin');
  if(!game.upcoming)actions.append(fav);actions.append(origin);title.append(actions);head.append(cover,title);target.append(head);const updateSourceArticle=sourceTabs(game,target);
  let openingBackdrop=null,paintedBackdrop=null;
  function paintHero(pictures=[]){
    const key=coverKey(game);
    if(!openingBackdrop&&pictures.length){
      openingBackdrop=pickBackdrop(pictures,lastBackdropByGame.get(key));
      if(openingBackdrop){lastBackdropByGame.set(key,openingBackdrop.full);while(lastBackdropByGame.size>500)lastBackdropByGame.delete(lastBackdropByGame.keys().next().value);}
    }
    const selected=openingBackdrop;
    const candidates=[...new Set([selected?.full,selected?.thumb,...coverCandidates(game)].filter(Boolean))];
    if(!candidates.length||paintedBackdrop===candidates[0])return;
    paintedBackdrop=candidates[0];const img=el('img');img.alt='';img.referrerPolicy='no-referrer';img.decoding='async';let attempt=0;
    img.addEventListener('load',()=>head.classList.add('has-backdrop'));
    img.addEventListener('error',()=>{attempt++;if(attempt<candidates.length)img.src=candidates[attempt];else{img.remove();head.classList.remove('has-backdrop');}});
    img.src=candidates[0];backdrop.replaceChildren(img);
  }
  function paintOrigin(){
    origin.replaceChildren();const url=game.upcoming?game.upcomingSource:articleUrls.get(coverKey(game));updateSourceArticle(url||null);if(!url)return;
    const a=el('a','btn source-citation',game.upcoming?t('Liste originale ↗'):new URL(url).hostname==='fitgirl-repacks.site'?t('Source : FitGirl ↗'):t('Article d’origine ↗'));
    a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.title=t('Article d’origine : ')+new URL(url).hostname;origin.append(a);
  }
  paintHero(mediaGallery.get(coverKey(game))||[]);paintOrigin();

  // Main editorial column: summary followed by visual material.
  const layout=el('div','detail-layout'),mainColumn=el('div','detail-main'),sideColumn=el('aside','detail-sidebar');
  const about=el('section','info-section detail-about');about.append(el('h3','detail-section-title',t('À propos')));
  const synopsis=el('div','game-synopsis');synopsis.append(el('p','muted',t('Recherche du synopsis…')));about.append(synopsis);
  const matchDisclosure=el('details','match-disclosure');matchDisclosure.hidden=true;
  const matchSummary=el('summary','',t('Modifier la correspondance'));
  const picker=el('div','game-picker');matchDisclosure.append(matchSummary,picker);about.append(matchDisclosure);
  mainColumn.append(about);
  const gallery=el('section','info-section detail-gallery');
  const galleryHeading=el('div','detail-section-heading'),galleryCount=el('span','gallery-count');
  galleryHeading.append(el('h3','detail-section-title',t('Captures d’écran')),galleryCount);
  const galleryBody=el('div');galleryBody.append(el('p','muted',t('Chargement des captures…')));
  const previewDisclosure=el('details','media-disclosure');previewDisclosure.hidden=true;
  const previewBody=el('div','preview-body');previewDisclosure.append(el('summary','',t('Aperçu animé')),previewBody);
  let previewRequested=false,previewGeneration=0;
  previewDisclosure.addEventListener('toggle',()=>{
    if(!still())return;
    if(previewDisclosure.open&&!previewRequested){previewRequested=true;const request=++previewGeneration;renderPreview(previewBody,game,()=>still()&&previewDisclosure.open&&request===previewGeneration).then(()=>{if(still()&&previewDisclosure.open&&request===previewGeneration&&!previewBody.childNodes.length)previewBody.append(el('p','muted',t('Aperçu animé indisponible.')));});}
    if(!previewDisclosure.open){previewGeneration++;for(const video of previewBody.querySelectorAll('video'))video.pause();if(previewBody.querySelector('img')||!previewBody.querySelector('.animated-preview')){previewRequested=false;previewBody.replaceChildren();}}
  });
  gallery.append(previewDisclosure,galleryHeading,galleryBody);mainColumn.append(gallery);

  // Supporting column: concise information, one combined popularity group and sources.
  const info=el('section','info-section detail-info');info.append(el('h3','detail-section-title',t('Informations')));
  const facts=el('dl','game-facts');const factState=el('p','muted',t('Recherche des informations…'));
  const provenance=el('p','game-meta-source');
  info.append(facts,factState,provenance);
  const genreList=el('div','detail-all-tags'),allTags=el('div','tags');genreList.append(el('span','detail-label',t('Tags du catalogue')),allTags);info.append(genreList);
  function paintAllTags(){const names=getTagNames();allTags.replaceChildren(...names.map(name=>el('span','tag',name)));genreList.hidden=!names.length;}paintAllTags();
  sideColumn.append(info);

  const popularity=el('section','info-section detail-popularity');popularity.hidden=true;
  popularity.append(el('h3','detail-section-title',t('Popularité')));
  const sourceNumbers=el('div','detail-stat-set'),steamNumbers=el('div','detail-stat-set');
  sourceNumbers.hidden=true;steamNumbers.hidden=true;
  const sourceStats=el('details','source-stats-disclosure');sourceStats.hidden=true;
  sourceStats.append(el('summary','',t('Voir les compteurs d’origine')));
  const originalStatsBody=el('div','original-stats-body');sourceStats.append(originalStatsBody);
  popularity.append(sourceNumbers,steamNumbers,sourceStats);
  sideColumn.prepend(popularity);
  function updatePopularityVisibility(){popularity.hidden=sourceNumbers.hidden&&steamNumbers.hidden&&sourceStats.hidden;}
  function statBlock(box,label,values,caption){
    box.hidden=false;box.replaceChildren(el('div','detail-stat-label',label));
    const metrics=el('dl','detail-stat-grid');
    for(const [name,value] of values){const b=el('div','detail-stat-value');b.append(el('dt','',name),el('dd','',fmt.format(value)));metrics.append(b);}
    box.append(metrics,el('p','detail-stat-note',caption));updatePopularityVisibility();
  }
  function paintPublishedStats(s,snapshot=sourceSnapshot){
    if(!s){
      if(snapshot){sourceNumbers.hidden=false;sourceNumbers.replaceChildren(el('div','detail-stat-label',t('FitGirl · pas encore classé')),el('p','detail-stat-note',fmt.format(snapshot.examined)+' / '+fmt.format(snapshot.catalogCount)+t(' articles examinés. Aucun compteur validé pour cette édition.')));updatePopularityVisibility();}
      return;
    }
    statBlock(sourceNumbers,'FitGirl · Torrent-Stats.info',[['Completed',s.completed],['Seeds',s.seeds],['Peers',s.peers]],t('Mesuré le ')+statsDate(s.observedAt)+' · '+s.trackers+t(' trackers signalés. Compteurs rapportés, pas utilisateurs uniques.'));
    const totalRank=sourceGameRank(snapshot,game,'source-completed-desc',catMap());
    const activeRank=sourceGameRank(snapshot,game,'source-activity-desc',catMap());
    const ranks=el('div','source-ranks');for(const [label,r] of [[t('Rang popularité'),totalRank],[t('Rang activité'),activeRank]]){
      if(r){const line=el('div','source-rank-row');line.append(el('span','',label),el('strong','','#'+fmt.format(r.rank)+' / '+fmt.format(r.total)));ranks.append(line);}
    }
    if(ranks.children.length){sourceNumbers.insertBefore(ranks,sourceNumbers.lastElementChild);sourceNumbers.append(el('p','detail-stat-note',t('Rangs dans les fiches mesurées, avant filtres. Classement partiel.')));}else if(snapshot){sourceNumbers.append(el('p','detail-stat-note',t('Pas de rang actuel : mesure hors de la fenêtre de fraîcheur du classement.')));}
  }
  function paintSteamStats(p,observedAt){
    if(!p)return;
    statBlock(steamNumbers,'Steam',[[t('Joueurs'),p.players],[t('Pic 24 h'),p.peak24h],[t('Rang'),p.rank]],observedAt?t('Mesuré le ')+statsDate(observedAt)+t(' · Top 100 mondial.'):t('Top 100 mondial · joueurs simultanés.'));
    const a=el('a','detail-small-link',t('Classement officiel ↗'));a.href='https://store.steampowered.com/charts/mostplayed';a.target='_blank';a.rel='noopener noreferrer';steamNumbers.append(a);
  }
  let originalImages=[],originalLoaded=false;
  function paintSourceStats(){
    const images=publishedStatsImages.get(coverKey(game))||[];
    if(!images.length)return;
    originalImages=images;sourceStats.hidden=false;updatePopularityVisibility();
  }
  sourceStats.addEventListener('toggle',()=>{
    if(!sourceStats.open||originalLoaded||!still())return;
    originalLoaded=true;
    originalStatsBody.append(el('p','detail-stat-note',t('Image publiée en direct par le fournisseur ; elle peut être plus récente que la mesure mise en cache.')));
    for(const url of originalImages){
      const img=el('img','published-stats');img.alt=t('Compteurs publiés par Torrent-Stats.info');img.referrerPolicy='no-referrer';
      img.addEventListener('error',()=>img.replaceWith(el('p','muted',t('Compteurs momentanément indisponibles.'))));img.src=url;originalStatsBody.append(img);
    }
  });
  const matchingRow=(snapshot)=>snapshot?.rows.find(r=>r.id===game.id&&r.modified===(game.wpModified||game.modified));
  if(!game.upcoming&&!game.external)paintPublishedStats(matchingRow(sourceSnapshot)?.sourceStats||game.sourceStats);
  if(!game.upcoming)paintSteamStats((game.external?null:matchingRow(popularitySnapshot)?.popularity)||game.popularity,popularitySnapshot?.observedAt);
  paintSourceStats();

  const official=el('section','info-section detail-links');official.append(el('h3','detail-section-title',t('Boutiques et références')));
  const linkGrid=el('div','game-links');official.append(linkGrid);sideColumn.append(official);
  function renderLinks(ids={},summary=null){
    linkGrid.replaceChildren();
    const list=storefrontLinks(game.upcoming?cleanUpcomingTitle(game.title):game.title,ids);
    if(summary)list.push({brand:t('Wikipédia'),label:t('Article encyclopédique'),url:summary.url,direct:true});
    else{const wiki=publicGameLinks(lookupTitle(game.upcoming?cleanUpcomingTitle(game.title):game.title))[2];list.push({brand:t('Wikipédia'),label:t('Rechercher le jeu'),url:wiki.url,direct:false});}
    for(const link of list){
      const a=el('a','game-link');a.href=link.url;a.target='_blank';a.rel='noopener noreferrer';
      const mark=el('span','link-mark',link.brand==='Steam'?'S':link.brand==='GOG'?'GOG':link.brand==='Rockstar'?'R★':'W');
      const caption=el('span','link-body');caption.append(el('strong','',t(link.brand)),el('small','',t(link.label)));
      a.append(mark,caption,el('span','link-arrow','↗'));linkGrid.append(a);
    }
  }
  const initialStore=game.storeMeta||storeLoader.index.find(game.title);
  if(initialStore?.appid)renderLinks({steam:[String(initialStore.appid)]});else renderLinks();
  function paintStoreFacts(){const meta=game.storeMeta||storeLoader.index.find(game.title);if(!meta)return false;const fields=[];if(meta.genres.length)fields.push({label:t('Genre'),value:meta.genres.map(t).join(' · ')});if(fields.length)renderFacts(fields);if(meta.appid)renderLinks({steam:[String(meta.appid)]});return fields.length>0;}
  if(initialStore)paintStoreFacts();
  layout.append(mainColumn,sideColumn);target.append(layout);
  const disclosures=el('details','details-disclosure detail-publication');
  disclosures.append(el('summary','',t('Informations sur la publication')));
  const publication=el('dl','detail-publication-meta');
  for(const [label,value] of (game.upcoming?[[t('État'),t('Annoncé, pas de date garantie')],[t('Liste source modifiée le'),dateFmt(game.modified)]]:[[t('Publié dans le catalogue'),dateFmt(game.date)],[t('Dernière modification de la fiche'),dateFmt(game.modified)]])){
    const block=el('div');block.append(el('dt','',label),el('dd','',value));publication.append(block);
  }
  disclosures.append(publication,el('p','source-origin-note',game.upcoming?t('Ce titre figure dans la liste des prochaines publications. Les informations Steam concernent le jeu, pas une date de publication dans le catalogue.'):game.external?game.variants?.map(v=>v.name).join(' · ')||'Catalogue':'Article #'+game.id+' · '+(activeSource===DEMO_SOURCE?t('Mode démo'):new URL(activeSource).hostname)+t('. Les dates du catalogue ne sont pas la date de sortie du jeu. Informations encyclopédiques : Wikidata et Wikipédia.')));
  target.append(disclosures);

  const showNoSynopsis=message=>{synopsis.classList.remove('synopsis-collapsible','synopsis-expanded');synopsis.replaceChildren(el('p','muted',message));};
  function renderFacts(fields){
    facts.replaceChildren();
    for(const field of fields){const block=el('div','game-fact');block.append(el('dt','',field.label),el('dd','',field.value));facts.append(block);}
    factState.hidden=fields.length>0;
    if(!fields.length)factState.textContent=t('Informations détaillées non renseignées.');
  }
  async function choose(item,confirmed=false){
    const request=++matchGeneration;
    const valid=()=>still()&&request===matchGeneration;
    synopsis.classList.remove('synopsis-collapsible','synopsis-expanded');synopsis.replaceChildren(el('p','muted',t('Chargement du synopsis…')));facts.replaceChildren();
    factState.hidden=false;factState.textContent=t('Chargement des informations…');provenance.replaceChildren();renderLinks();
    const a=el('a','','Wikidata · CC0 ↗');a.href='https://www.wikidata.org/wiki/'+item.id;a.target='_blank';a.rel='noopener noreferrer';
    provenance.append(a);
    const [summary,details]=await Promise.allSettled([wikiSynopsis(item.id),wikidataDetails(item.id)]);
    if(!valid())return;
    if(summary.status==='fulfilled'&&summary.value){
      const v=summary.value;const copy=el('p','synopsis-copy',v.text);copy.id='detail-synopsis-copy';copy.lang=v.lang;synopsis.replaceChildren(copy);
      if(v.text.length>220){
        synopsis.classList.add('synopsis-collapsible');synopsis.classList.remove('synopsis-expanded');
        const more=el('button','synopsis-more',t('Lire la suite'));more.type='button';more.setAttribute('aria-expanded','false');more.setAttribute('aria-controls',copy.id);
        more.addEventListener('click',()=>{const expanded=synopsis.classList.toggle('synopsis-expanded');more.textContent=expanded?t('Réduire'):t('Lire la suite');more.setAttribute('aria-expanded',String(expanded));});
        synopsis.append(more);
      }else synopsis.classList.remove('synopsis-collapsible','synopsis-expanded');
      const link=el('a','source-note',t('Wikipédia ')+v.lang.toUpperCase()+' · CC BY-SA ↗');link.href=v.url;link.target='_blank';link.rel='noopener noreferrer';synopsis.append(link);
    }else showNoSynopsis(t('Aucun synopsis encyclopédique disponible pour cette fiche.'));
    if(details.status==='fulfilled'){renderFacts(details.value.fields);if(confirmed){rememberGameMetadata(game,item.id,details.value);paintTagChips();paintAllTags();paintCover();paintHero();}}
    else{factState.hidden=false;factState.textContent=t('Informations détaillées temporairement indisponibles.');}
    renderLinks(details.status==='fulfilled'?details.value:{},summary.status==='fulfilled'?summary.value:null);
  }
  function offerCandidates(found){
    if(!still())return;
    picker.replaceChildren();
    const proposed=suggestGameMatch(game.upcoming?cleanUpcomingTitle(game.title):game.title,found),candidates=proposed.items;
    if(!candidates.length){showNoSynopsis(t('Aucune fiche encyclopédique correspondante trouvée.'));if(!paintStoreFacts())factState.textContent=t('Informations encyclopédiques indisponibles.');return;}
    const label=el('label','',t('Correspondance encyclopédique'));label.htmlFor='game-match';
    const select=el('select');select.id='game-match';select.setAttribute('aria-label',t('Correspondance encyclopédique'));select.append(new Option(t('Sélectionner le bon jeu…'),''));
    for(const item of candidates)select.append(new Option(decode(item.label)+(item.description?' · '+decode(item.description):''),item.id));
    select.addEventListener('change',()=>{
      const item=candidates.find(x=>x.id===select.value);
      if(item){matchSummary.textContent=t('Modifier la correspondance');matchDisclosure.open=false;choose(item,true);}
      else{matchGeneration++;facts.replaceChildren();factState.hidden=false;factState.textContent=t('Sélectionne la fiche exacte.');provenance.replaceChildren();renderLinks();showNoSynopsis(t('Sélectionne le jeu exact pour afficher ses informations.'));}
    });
    picker.append(label,select);
    matchDisclosure.hidden=false;
    const preferred=game.upcoming&&!proposed.confirmed?null:proposed.selected;
    if(preferred){select.value=preferred.id;matchDisclosure.hidden=proposed.confirmed&&candidates.length===1;matchSummary.textContent=proposed.confirmed?t('Modifier la correspondance'):t('Correspondance probable · modifier');matchDisclosure.open=false;choose(preferred,proposed.confirmed);}
    else{matchSummary.textContent=t('Choisir la fiche correspondante');matchDisclosure.open=true;showNoSynopsis(t('Plusieurs résultats ou correspondance incertaine : choisis le jeu exact.'));factState.textContent=t('En attente d’une correspondance.');}
  }
  dialog.showModal();dialog.scrollTop=0;
  readReferenceIndex().then(index=>{if(index&&still()){game.referenceMeta??=referenceFor(index,game.title);paintCover();paintHero();}});
  if(game.external)storeLoader.hot().then(()=>{if(still()){annotateStore(game);paintCover();paintHero();}});
  (game.upcoming?Promise.resolve(game.upcomingMeta?.screenshots||[]):screenshotsFor(game)).then(pictures=>{
    if(!still())return;
    showGallery(galleryBody,game,pictures);
    galleryCount.textContent=pictures.length?fmt.format(pictures.length)+t(' captures'):'';
    paintCover();paintHero(pictures);paintOrigin();paintSourceStats();
    const preview=previews.get(coverKey(game));
    if(preview?.micro||preview?.gif){previewDisclosure.hidden=false;previewDisclosure.open=true;}
  }).catch(()=>{if(still())galleryBody.replaceChildren(el('p','muted',t('Captures momentanément indisponibles.')));});
  if(game.upcoming&&game.upcomingMeta){
    const g=game.upcomingMeta;
    const steamUrl='https://store.steampowered.com/app/'+g.appid+'/';
    const note=el('a','source-note',t('Steam · fiche officielle ↗'));note.href=steamUrl;note.target='_blank';note.rel='noopener noreferrer';
    synopsis.replaceChildren(el('p','synopsis-copy',g.excerpt||t('Le synopsis est disponible sur la fiche officielle du jeu.')),note);if(g.excerpt&&locale!=='fr'){synopsis.firstElementChild.setAttribute('lang','fr');note.textContent=t('Steam · fiche officielle ↗')+' · FR';}
    if(g.match==='base')synopsis.append(el('p','muted',t('Correspondance avec le jeu de base : cette édition peut différer.')));
    const fields=[[t('Titre Steam'),g.name],[t('Type'),g.type==='dlc'?t('Contenu additionnel'):t('Jeu')],[t('Genres'),g.genres.map(t).join(' · ')],[t('Développeur'),g.developers.join(' · ')],[t('Éditeur'),g.publishers.join(' · ')],[t('Sortie du jeu'),g.release]].filter(x=>x[1]).map(([label,value])=>({label,value}));
    renderFacts(fields);const a=el('a','',t('Steam · métadonnées éditeur ↗'));a.href=steamUrl;a.target='_blank';a.rel='noopener noreferrer';provenance.append(a);renderLinks({steam:[String(g.appid)]});
  }else lookupGameCandidates(lookupTitle(game.upcoming?cleanUpcomingTitle(game.title):game.title)).then(offerCandidates).catch(()=>{if(still()){showNoSynopsis(t('La recherche encyclopédique est temporairement indisponible.'));factState.textContent=t('Informations temporairement indisponibles.');}});

  if(activeSource===DEFAULT_SOURCE&&!game.external&&!game.upcoming){
    readSourcePopularity(detailController.signal).then(result=>{if(still()){const row=matchingRow(result.data);paintPublishedStats(row?.sourceStats,result.data);}}).catch(()=>{});
    readPopularity(detailController.signal).then(result=>{if(still()){const row=matchingRow(result.data);if(row)paintSteamStats(row.popularity,result.data.observedAt);}}).catch(()=>{});
  }
}

function mediaFromMarkup(markup,activeSource){const template=document.createElement('template');template.innerHTML=String(markup??'');let cover=null;const shots=[],statsImages=[];for(const img of template.content.querySelectorAll('img')){const value=img.getAttribute('data-src')||img.getAttribute('src');const stats=safePublishedStatsImage(value,activeSource);if(stats&&!statsImages.includes(stats)&&statsImages.length<4)statsImages.push(stats);if(!cover)cover=safeImageUrl(value,activeSource);const pair=screenshotPair(value,activeSource);if(pair&&!shots.some(x=>x.thumb===pair.thumb)&&shots.length<8)shots.push(pair);}const micro=[...template.content.querySelectorAll('video source, video[src]')].map(x=>safeMicrotrailer(x.getAttribute('src'))).find(Boolean)||null;const gif=[...template.content.querySelectorAll('img')].map(x=>x.getAttribute('data-src')||x.getAttribute('src')).find(v=>{try{const u=new URL(v);const base=new URL(activeSource);return u.protocol==='https:'&&!u.username&&!u.password&&/\.gif$/i.test(u.pathname)&&(u.hostname===base.hostname||/^i\d+\.imageban\.ru$/i.test(u.hostname));}catch{return false;}})||null;return {cover,shots,micro,gif,statsImages};}
function storeMedia(game,markup,activeSource,link){const data=mediaFromMarkup(markup,activeSource);const key=coverKey(game);coverUrls.set(key,data.cover);mediaGallery.set(key,data.shots);articleUrls.set(key,sourceArticleUrl(link,activeSource,game.id));previews.set(key,{micro:data.micro,gif:data.gif});publishedStatsImages.set(key,data.statsImages);return data.shots;}
async function screenshotsFor(game){if(game.external)return [];const key=coverKey(game),active=source;if(mediaGallery.has(key))return mediaGallery.get(key);if(active===DEMO_SOURCE)return [];
  if(mediaPending.has(key)){await mediaPending.get(key).catch(()=>{});if(mediaGallery.has(key))return mediaGallery.get(key);}
  if(Date.now()<(mediaRetryAt.get(key)||0))return [];const controller=new AbortController();let task;
  task=(async()=>{try{const data=await fetchJSON(`${active}/posts?${new URLSearchParams({include:String(game.id),per_page:'1',_fields:'id,link,content.rendered'})}`,controller.signal);if(source!==active)return [];const pictures=data.data.length?storeMedia(game,data.data[0].content?.rendered,active,data.data[0].link):[];paintVisibleCovers();return pictures;}catch(e){mediaRetryAt.set(key,Date.now()+60000);throw e;}finally{if(mediaPending.get(key)===task)mediaPending.delete(key);}})();mediaPending.set(key,task);return task;
}
async function verifiedVideo(url){if(verifiedPreviews.has(url))return verifiedPreviews.get(url);const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),45000);const work=(async()=>{try{const h=await fetch(url,{method:'HEAD',credentials:'omit',signal:controller.signal,cache:'no-store'});if(!h.ok||!(h.headers.get('Content-Type')||'').includes('video/webm'))return false;return await inspectVideoOnlyWebm(async(offset,length)=>{if(!Number.isSafeInteger(offset)||offset<0||length<1||length>32768)throw new Error('Invalid metadata range');const r=await fetch(url,{headers:{Range:`bytes=${offset}-${offset+length-1}`},credentials:'omit',signal:controller.signal,cache:'no-store'});if(r.status!==206){r.body?.cancel();throw new Error('Byte ranges unavailable');}const b=new Uint8Array(await r.arrayBuffer());if(b.length!==length)throw new Error('Invalid metadata range length');return b;});}catch{return false;}finally{clearTimeout(timeout);}})();verifiedPreviews.set(url,work);const result=await work;if(!result)verifiedPreviews.delete(url);return result;}
async function renderPreview(box,game,still){const asset=previews.get(coverKey(game));if(!asset||(!asset.micro&&!asset.gif))return;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;const card=el('div','animated-preview');const bar=el('div','preview-toolbar');const label=el('span','',asset.micro?t('Aperçu animé · Steam'):t('Aperçu animé · image'));const toggle=el('button','btn',t('Lire'));bar.append(label,toggle);if(asset.micro){box.replaceChildren(el('p','preview-loading',t('Vérification de l’aperçu animé…')));const safe=await verifiedVideo(asset.micro);if(!still())return;if(!safe){box.replaceChildren();return;}const video=el('video');video.muted=true;video.defaultMuted=true;video.loop=true;video.playsInline=true;video.preload='metadata';video.setAttribute('aria-label',t('Aperçu visuel silencieux du jeu'));video.src=asset.micro;card.append(video,bar);box.replaceChildren(card);const play=()=>video.play().then(()=>{toggle.textContent=t('Pause');}).catch(()=>{toggle.textContent=t('Lire');});toggle.addEventListener('click',()=>{if(video.paused)play();else{video.pause();toggle.textContent=t('Lire');}});video.addEventListener('error',()=>card.remove());if(!reduced)play();}else if(asset.gif){const img=el('img');img.alt=t('Aperçu animé du jeu');img.referrerPolicy='no-referrer';const poster=el('div','preview-loading',t('Afficher l’aperçu animé'));let playing=false;const set=()=>{playing=!playing;if(playing){img.src=asset.gif;poster.replaceWith(img);toggle.textContent=t('Masquer');}else{img.removeAttribute('src');img.replaceWith(poster);toggle.textContent=t('Lire');}};toggle.addEventListener('click',set);card.append(poster,bar);box.replaceChildren(card);if(!reduced)set();}}
function setViewer(index){if(!viewerPictures.length)return;viewerIndex=(index+viewerPictures.length)%viewerPictures.length;const pic=viewerPictures[viewerIndex];const img=$('viewer-image');img.onerror=()=>{if(img.src!==pic.thumb){img.src=pic.thumb;}};img.src=pic.full;img.alt=t('Capture')+' '+fmt.format(viewerIndex+1)+' · '+viewerTitle;$('viewer-caption').textContent=`${viewerTitle} · ${viewerIndex+1}/${viewerPictures.length}`;$('viewer-prev').disabled=viewerPictures.length<2;$('viewer-next').disabled=viewerPictures.length<2;}
function openViewer(pictures,index,title){viewerPictures=pictures;viewerTitle=title;setViewer(index);$('image-viewer').showModal();}
function showGallery(box,game,pictures){box.replaceChildren();if(!pictures.length){box.append(el('p','muted',t('Aucune capture d’écran disponible dans la source.')));return;}const grid=el('div','screenshot-grid');for(const [i,pic] of pictures.entries()){const btn=el('button','screenshot-button');btn.type='button';btn.setAttribute('aria-label',t('Agrandir la capture ')+(i+1));const img=el('img');img.src=pic.thumb;img.alt=t('Capture ')+(i+1);img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>{btn.disabled=true;img.alt=t('Capture indisponible');});btn.append(img);btn.addEventListener('click',()=>openViewer(pictures,i,game.title));grid.append(btn);}box.append(grid,el('p','gallery-source',game.upcoming?t('Captures : Steam · affichées depuis la boutique officielle.'):t('Captures : Riot Pixels · affichées depuis leur hôte d’origine.')));}
async function loadCovers(){const active=source;if(active===DEMO_SOURCE||!rows.length||view==='stats'||editorial(view))return;const snapshot=rows.slice(0,PAGE_SIZE);
  // The static reference index is shared across every source. It never waits on or
  // requests a third-party catalogue page; the source's own cover remains preferred.
  const referenceTask=readReferenceIndex();referenceTask.then(index=>{if(index&&source===active){for(const game of rows){if(!game.referenceMeta)game.referenceMeta=referenceFor(index,game.title);}paintVisibleCovers();}});
  if(snapshot.some(g=>g.external))storeLoader.hot().then(()=>{if(source===active){for(const game of rows)annotateStore(game);paintVisibleCovers();}});
  if(!referenceIndex)await Promise.race([referenceTask,new Promise(resolve=>setTimeout(resolve,350))]);
  if(active!==source)return;
  const missing=snapshot.filter(g=>!g.external&&!coverUrls.has(coverKey(g))&&!coverCandidates(g).length&&!mediaPending.has(coverKey(g))&&Date.now()>=(mediaRetryAt.get(coverKey(g))||0));
  if(!missing.length){paintVisibleCovers();return;}
  coverController??=new AbortController();const signal=coverController.signal,keys=missing.map(coverKey),byId=new Map(missing.map(g=>[g.id,g]));let task;
  task=(async()=>{try{const q=new URLSearchParams({include:missing.map(g=>g.id).join(','),per_page:String(missing.length),_fields:'id,link,content.rendered'});const r=await fetchJSON(active+'/posts?'+q,signal);if(signal.aborted||active!==source)return;
    const seen=new Set();for(const post of r.data){const game=byId.get(Number(post.id));if(game){seen.add(game.id);storeMedia(game,post.content?.rendered,active,post.link);}}for(const game of missing)if(!seen.has(game.id))mediaRetryAt.set(coverKey(game),Date.now()+60000);
    while(coverUrls.size>500){const key=coverUrls.keys().next().value;coverUrls.delete(key);mediaGallery.delete(key);previews.delete(key);articleUrls.delete(key);publishedStatsImages.delete(key);}
  }catch(e){if(!signal.aborted)for(const key of keys)mediaRetryAt.set(key,Date.now()+60000);}finally{for(const key of keys)if(mediaPending.get(key)===task)mediaPending.delete(key);while(mediaRetryAt.size>1000)mediaRetryAt.delete(mediaRetryAt.keys().next().value);if(source===active)paintVisibleCovers();}})();for(const key of keys)mediaPending.set(key,task);await task;
}
function render(){const fragment=document.createDocumentFragment();for(const game of rows)fragment.append(view==='news'?makeNewsCard(game):makeCard(game));$('catalog').replaceChildren(fragment);$('result-count').textContent=(cached?t('Cache · '):'')+fmt.format(total)+(view==='favorites'?t(' favoris'):view==='news'?t(' actualités et annonces'):view==='upcoming'?t(' titres annoncés'):t(' résultats API/local'))+' · '+fmt.format(rows.length)+t(' affichés');if(rankedSort(prefs())&&(popularitySnapshot||sourceSnapshot))$('result-count').textContent=fmt.format(total)+t(' fiches classées · ')+fmt.format(rows.length)+t(' affichées');$('page-label').textContent=t('Page')+` ${fmt.format(page)} / ${fmt.format(totalpages)}`;$('prev').disabled=loading||page<=1;$('next').disabled=loading||page>=totalpages;if(!rows.length&&!loading&&!$('status').textContent)showStatus(t('Aucun résultat sur cette page. Essaie un autre filtre ou passe à la suivante.'));metrics();updateMode();if(!loading){loadCovers();renderSuggestions();queueReferenceGaps();queueConsoleGaps();if(pendingLive||pendingNews)setTimeout(maybeApplyLive,0);}}
function stats(){const panel=$('statistics');panel.replaceChildren();panel.append(el('h2','',t('Tags les plus représentés')),el('p','muted',t('Nombre de publications par tag. Une entrée peut avoir plusieurs tags ; les sommes ne sont pas un nombre de jeux uniques.')));const top=sortTags(tags,'popular').slice(0,20);const max=Math.max(1,...top.map(x=>x.count));for(const t of top){const row=el('div','stat-row');const bar=el('div','bar');const width=el('i');width.style.width=`${Math.max(0,Math.min(100,t.count/max*100))}%`;bar.append(width);row.append(el('span','',termMap().get(t.id)||t.name),bar,el('strong','',fmt.format(t.count)));panel.append(row);}if(!top.length)panel.append(el('p','muted',t('Aucun tag disponible. Connectez une source ou rafraîchissez.')));}
async function fetchJSON(url,signal){const res=await fetch(url,{credentials:'omit',signal:AbortSignal.any([signal,AbortSignal.timeout(18000)]),headers:{Accept:'application/json'}});if(!res.ok){const error=new Error(`HTTP ${res.status}`);error.status=res.status;throw error;}const data=await res.json();if(!Array.isArray(data))throw new Error('Réponse API inattendue');return {data,total:Number(res.headers.get('X-WP-Total')??data.length),pages:Number(res.headers.get('X-WP-TotalPages')??1)};}
// Single-source mode retains its small cache of requested pages.
function cacheGet(k){const c=load('cache',{});return c[k]??null;}function cachePut(k,v){const c=load('cache',{});c[k]={...v,at:Date.now()};const top=Object.entries(c).sort((a,b)=>b[1].at-a[1].at).slice(0,25);save('cache',Object.fromEntries(top));}
async function loadTerms(signal){if(source===DEMO_SOURCE){tags=tagsDemo.map(t=>({...t,count:demoRows.filter(x=>x.tags.includes(t.id)).length}));cats=[];allTotal=demoRows.length;gameTotal=demoRows.length;termTotal=tags.length;options();metrics();return;}const active=source;const k=active+'|terms';const old=cacheGet(k);if(old&&source===active){wpTerms=old.tags;cats=old.cats;if(!multi()||editorial(view)||view==='stats'){tags=wpTerms;termTotal=old.termTotal;options();metrics();}}const [tr,cr,pr]=await Promise.all([fetchJSON(active+'/tags?per_page=100&orderby=count&order=desc&_fields=id,name,count',signal),fetchJSON(active+'/categories?per_page=100&_fields=id,name,count',signal),fetchJSON(active+'/posts?per_page=1&_fields=id',signal)]);const items=[...tr.data];for(let n=2;n<=Math.min(tr.pages,10);n++){// Small taxonomy only; sequential to avoid spikes.
 const nxt=await fetchJSON(active+`/tags?per_page=100&page=${n}&orderby=count&order=desc&_fields=id,name,count`,signal);items.push(...nxt.data);}if(signal.aborted||source!==active)return;wpTerms=unique(items.map(parseTerm)).filter(t=>t.name&&Number.isInteger(t.id));cats=cr.data.map(parseTerm);cachePut(k,{tags:wpTerms,cats,termTotal:tr.total});if(!multi()||editorial(view)||view==='stats'){tags=wpTerms;allTotal=pr.total;termTotal=tr.total;options();metrics();if(view==='stats')stats();}}
async function loadPage(force=false){const token=++generation;controller?.abort();controller=new AbortController();const signal=controller.signal;loading=true;cached=false;showStatus('');const p=prefs();suggestionQuery=p.search.trim();if(multi()&&!editorial(view)&&view!=='stats'){
  try{await combinedPage(p,token,force);}
  catch(err){if(token===generation){loading=false;joining=null;showStatus(err.message);render();}}
  return;
}if(view==='stats'){loading=false;stats();return;}if(view==='upcoming'){await loadUpcoming(p,signal,token);return;}if(sourceSort(p)){requestKey='source-popularity';rows=[];total=0;totalpages=1;render();showStatus(t('Chargement du classement de la source…'));try{const result=await readSourcePopularity(signal);if(signal.aborted||token!==generation)return;cached=result.cached;const list=sourcePopularityRows(result.data,{...p,categories:catMap()},view==='favorites'?new Set(favoritesList().map(g=>g.id)):null);total=list.length;totalpages=Math.max(1,Math.ceil(total/PAGE_SIZE));page=Math.min(page,totalpages);const rankMap=sourceRankMap(result.data,p.sort,catMap());rows=list.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE).map(game=>({...game,sourceRank:rankMap.get(game.id)||null}));const eligible=rankMap.size;showStatus(t('FitGirl · compteurs Torrent-Stats.info · ')+fmt.format(eligible)+t(' fiches mesurées à jour, ')+fmt.format(result.data.examined)+' / '+fmt.format(result.data.catalogCount)+t(' articles examinés. ')+(cached?t('Dernier cache · '):result.fromCache?t('Cache récent · '):'')+t('Index du ')+statsDate(result.data.generatedAt)+'. '+(p.sort==='source-activity-desc'?t('Activité actuelle : seeds + peers (mesure de 48 h max).'):t('Popularité cumulée : téléchargements terminés déclarés (completed), activité en cas d’égalité (mesure de 14 jours max).'))+t(' Classement partiel : aucune valeur inventée.'));setConnection(cached?t('◉ Classement en cache'):t('● Classement source'));}catch(e){if(signal.aborted||token!==generation)return;showStatus(t('Index source indisponible. Aucun chiffre estimé.'));setConnection(t('○ Classement indisponible'));}finally{if(!signal.aborted&&token===generation){loading=false;render();}}return;}if(popularitySort(p)){requestKey='steam-popularity';rows=[];total=0;totalpages=1;render();showStatus(t('Chargement du classement Steam…'));try{const result=await readPopularity(signal);if(signal.aborted||token!==generation)return;cached=result.cached;const list=popularityRows(result.data,{...p,categories:catMap()},view==='favorites'?new Set(favoritesList().map(g=>g.id)):null);total=list.length;totalpages=Math.max(1,Math.ceil(total/PAGE_SIZE));page=Math.min(page,totalpages);rows=list.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE);const age=Date.now()-Date.parse(result.data.observedAt);const when=new Intl.DateTimeFormat(locale,{dateStyle:'short',timeStyle:'short'}).format(new Date(result.data.observedAt));showStatus(t('Steam · Top 100 mondial : ')+result.data.matchedApps+t(' jeux identifiés dans le catalogue (')+fmt.format(result.data.catalogCount)+t(' articles examinés). ')+(age>MAX_AGE_MS?t('Classement ancien — '):cached?t('Dernier cache — '):result.fromCache?t('Cache récent — '):'')+t('Mesuré le ')+when+t('. Les jeux sans correspondance ne sont pas classés.'));setConnection(cached?t('◉ Classement en cache'):t('● Classement Steam'));}catch(e){if(signal.aborted||token!==generation)return;showStatus(t('Classement Steam indisponible. Aucun chiffre estimé.'));setConnection(t('○ Classement indisponible'));}finally{if(!signal.aborted&&token===generation){loading=false;render();}}return;}if(view==='favorites'||source===DEMO_SOURCE){const list=localFilter(view==='favorites'?favoritesList():demoRows,{...p,categories:catMap()});total=list.length;totalpages=Math.max(1,Math.ceil(total/PAGE_SIZE));page=Math.min(page,totalpages);rows=list.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE);loading=false;setConnection(source===DEMO_SOURCE?t('◉ Aperçu démo'):t('◉ Favoris locaux'));render();return;}const url=publicationQuery(p);requestKey=url;if(!url){rows=[];total=0;totalpages=1;loading=false;showStatus(t('Aucune catégorie d’actualités identifiée pour cette source.'));render();return;}const old=cacheGet(url);if(old){rows=old.rows.filter(r=>p.newsOnly?postIsNews(r,catMap()):!postIsNews(r,catMap()));total=old.total;totalpages=old.pages;if(!p.newsOnly&&!p.search&&!p.genres.length)gameTotal=total;cached=true;render();showStatus(t('Mise à jour des résultats en cours…'));}else{rows=[];total=0;totalpages=1;render();showStatus(t('Chargement du catalogue…'));}setConnection(t('◌ Synchronisation'));try{let result;try{result=await fetchJSON(url,signal);}catch(e){if(signal.aborted||e.status!==400||!p.search)throw e;const fallback=new URL(url);fallback.searchParams.delete('search_columns[]');result=await fetchJSON(fallback.href,signal);}if(signal.aborted||token!==generation)return;rows=unique(result.data.map(post=>p.newsOnly?{...parsePost(post),title:decode(post.title?.rendered),link:sourceArticleUrl(post.link,source,post.id)}:parsePost(post)).filter(x=>Number.isInteger(x.id)&&x.title&&(p.newsOnly?postIsNews(x,catMap()):!postIsNews(x,catMap()))));total=result.total;totalpages=Math.max(1,result.pages);cachePut(url,{rows,total,pages:totalpages});if(!autoApplying&&p.sort==='date-desc'&&page===1){if(view==='news'){pendingNews=false;newsIds.clear();}else if(['all','recent'].includes(view)){pendingLive=false;pendingIds.clear();}paintLive();}cached=false;showStatus('');setConnection(t('● API connectée'));if(!p.newsOnly&&!p.search&&!p.genres.length)gameTotal=total;}catch(e){if(signal.aborted||token!==generation)return;setConnection(t('○ Source indisponible'));showStatus(old?t('Source indisponible : affichage du dernier cache. Réessaie plus tard.'):t('Impossible de lire la source (')+e.message+t('). Vérifie le réseau ou le CORS. Aucune donnée fictive n’est injectée.'));}finally{if(!signal.aborted&&token===generation){loading=false;render();}}}
let termsController=null;async function refresh(force=false){
  if(multi()&&!editorial(view)){
    termsController?.abort();termsController=new AbortController();
    const {signal}=termsController;
    // Reuse cached terms with short expiry and overlap term fetch with source reads.
    if(wpOn()){
      const old=cacheGet(source+'|terms');
      if(old&&Date.now()-old.at<1800000){wpTerms=old.tags;cats=old.cats;termsPending=null;}
      else termsPending=loadTerms(signal).catch(()=>{});
    }
    if(signal.aborted)return;
    await loadPage(force===true);return;
  }if(view==='upcoming'){await loadPage();return;}termsController?.abort();termsController=new AbortController();const signal=termsController.signal;const termTask=loadTerms(signal).catch(()=>{});await loadPage();const initialKey=requestKey;await termTask;if(!signal.aborted){if(view==='stats')stats();else if(source!==DEMO_SOURCE&&view!=='favorites'){const p=prefs();const finalKey=sourceSort(p)?'source-popularity':popularitySort(p)?'steam-popularity':publicationQuery(p);if(initialKey!==finalKey&&requestKey!==finalKey)await loadPage();else render();}else render();}}
function syncSourceUI(){
  for(const b of document.querySelectorAll('.nav[data-view]'))if(editorial(b.dataset.view)||b.dataset.view==='stats')b.hidden=!wpOn();
  $('genre').closest('.genre-wrap').hidden=editorial(view);
  if(!wpOn()&&(editorial(view)||view==='stats'))selectView('all');
}
function selectView(next){closeSuggestions();clearTimeout(timer);if(editorial(next)&&!editorial(view)){gameControls={search:$('search').value,sort:$('sort').value};$('search').value='';$('sort').value='date-desc';}else if(editorial(view)&&!editorial(next)){if(gameControls){$('search').value=gameControls.search;$('sort').value=gameControls.sort;}gameControls=null;}else if(editorial(next)&&next!==view){$('search').value='';$('sort').value='date-desc';}$('genre-menu').hidden=true;$('genre').setAttribute('aria-expanded','false');view=next;page=1;const labels={all:t('Tous les jeux'),favorites:t('Favoris'),recent:t('Nouveautés'),news:t('Actualités et annonces'),upcoming:t('Prochains repacks'),stats:t('Statistiques')};document.querySelectorAll('.nav[data-view]').forEach(x=>x.classList.toggle('active',x.dataset.view===view));$('crumb').textContent=labels[view];$('heading').textContent=view==='all'?t('Bibliothèque'):labels[view];$('collection-title').textContent=labels[view];$('subheading').textContent=view==='upcoming'?t('Les titres annoncés par la source, dans son ordre de présentation. Aucun calendrier de publication n’est garanti.'):view==='news'?t('Retrouvez les annonces de la source et les digests de mises à jour, séparés des jeux.'):t('Explorez votre catalogue, trouvez un jeu et gardez vos découvertes à portée de main.');$('search').placeholder=view==='upcoming'?t('Rechercher un titre annoncé…'):view==='news'?t('Rechercher une actualité…'):t('Rechercher un jeu…');$('search').setAttribute('aria-label',view==='upcoming'?t('Rechercher un titre annoncé'):view==='news'?t('Rechercher une actualité'):t('Rechercher un jeu'));$('genre').closest('.genre-wrap').hidden=editorial(view);$('grid-mode').closest('.segmented').hidden=view==='news';updateSortOptions();renderGenreChips();paintLive();$('statistics').hidden=view!=='stats';$('controls').hidden=view==='stats';$('catalog').hidden=view==='stats';$('pagination').hidden=view==='stats';showStatus('');if(view==='stats'){controller?.abort();if(multi()&&wpOn()){tags=wpTerms;termTotal=tags.length;metrics();}stats();}else loadPage();}
function resetPage(){page=1;loadPage();}function reset(){ closeSuggestions();$('search').value='';if(editorial(view)){$('sort').value='date-desc';resetPage();return;}selectedGenres.clear();genreMode='and';$('genre-all').classList.add('selected');$('genre-all').setAttribute('aria-pressed','true');$('genre-any').classList.remove('selected');$('genre-any').setAttribute('aria-pressed','false');renderGenreOptions();renderGenreChips();$('sort').value='date-desc';resetPage();}
function setSource(s){stopLiveForSource();if(s!==source||!wpOn()){coverController?.abort();coverController=null;}resetCombined();source=s;upcomingCheckAt=0;updateSortOptions();save('source',s);page=1;tags=[];cats=[];allTotal=null;gameTotal=null;gameControls=null;termTotal=null;rows=[];options();metrics();resetControls();$('settings').close();syncSourceUI();const active=source;refresh().finally(()=>{if(source===active)startLiveForSource();});}
// Publication watcher. The live feed is read through the WordPress REST projection:
// the RSS endpoint does not expose CORS in the browser. No proxy or tracker scraping.
const newlySeen=new Map();
let liveEnabled=load('liveEnabled',true)!==false,pendingLive=false,pendingIds=new Set(),pendingNews=false,newsIds=new Set(),autoApplying=false,lastApplyAt=0,liveRevision=0,liveState='paused',liveSource=null;
function paintLive(){
  const toggle=$('live-toggle'),notice=$('live-news');
  if(!toggle||!notice)return;
  toggle.hidden=!wpOn()||source===DEMO_SOURCE;toggle.setAttribute('aria-pressed',String(liveEnabled));
  toggle.classList.toggle('live-on',liveEnabled&&liveState!=='paused'&&liveState!=='error');
  toggle.textContent=!liveEnabled?t('○ Pause'):liveState==='checking'?t('◌ Direct'):liveState==='error'?t('○ Direct'):liveState==='paused'?t('○ Direct'):t('● Direct');
  toggle.title=!liveEnabled?t('Activer la veille des nouveautés'):liveState==='error'?t('Dernière vérification indisponible ; nouvel essai espacé'):t('Actualisation des publications toutes les 2 minutes, uniquement onglet visible. Cliquer pour mettre en pause.');
  toggle.setAttribute('aria-label',toggle.title);
  const news=view==='news',ids=news?newsIds:pendingIds;
  notice.hidden=view==='upcoming'||!(news?pendingNews:pendingLive)||source===DEMO_SOURCE;
  notice.textContent=ids.size?'+'+fmt.format(ids.size)+(news?t(' annonces'):t(' nouveaux')):t('Actualiser');
  notice.title=news?t('Actualiser les annonces'):t('Voir les nouveautés en conservant les filtres actuels');
}
async function readLiveFeed(active,signal){
  return sharedReadLock('orbit-live-feed:'+active,async()=>{
    if(signal.aborted)throw signal.reason;
    const k=active+'|live',old=cacheGet(k);
    if(old&&Array.isArray(old.rows)&&Number.isFinite(old.checkedAt)&&Date.now()-old.checkedAt<LIVE_INTERVAL)return old;
    const url=active+'/posts?per_page=24&orderby=date&order=desc&_fields=id,title,date,modified,categories,tags';
    const result=await fetchJSON(url,signal);
    const snapshot={rows:unique(result.data.map(parsePost).filter(r=>Number.isInteger(r.id)&&r.title)),total:result.total,checkedAt:Date.now()};
    if(signal.aborted)throw signal.reason;
    cachePut(k,snapshot);return snapshot;
  });
}
async function maybeApplyLive(){
  if(!(view==='news'?pendingNews:pendingLive)||autoApplying||!liveEnabled||document.hidden||source===DEMO_SOURCE||Date.now()-lastApplyAt<30000)return;
  const interacting=!!document.activeElement?.matches('input,select,textarea,[contenteditable=true]')||!$('genre-menu').hidden||suggestionOpen;
  if(!canAutoUpdate({view,page,sort:prefs().sort,modal:!!document.querySelector('dialog[open]'),interacting,scrollY:window.scrollY,loading}))return;
  autoApplying=true;lastApplyAt=Date.now();
  const active=source,previousView=view,revision=liveRevision;
  try{await loadPage(multi()?'wp':false);if(active===source&&previousView===view&&revision===liveRevision&&!loading&&(multi()||$('connection').textContent.includes(t('API connectée')))){if(view==='news'){pendingNews=false;newsIds.clear();}else{pendingLive=false;pendingIds.clear();}}}
  finally{autoApplying=false;paintLive();}
}
const liveWatcher=makeVisibleWatcher({read:readLiveFeed,onState:state=>{liveState=state;paintLive();},
 onSnapshot:(snapshot,delta,first)=>{
   if(!multi())allTotal=snapshot.total;metrics();
   if(view==='upcoming'&&!loading&&Date.now()>=upcomingCheckAt&&!document.querySelector('dialog[open]')&&!document.activeElement?.matches('input,select,textarea,[contenteditable=true]')&&window.scrollY<=150)void loadPage();
   const isGame=r=>!postIsNews(r,catMap());
   let added=delta.added.filter(isGame);
   // Initial baseline also notices a newer publication if the initial catalogue load raced it.
   if(first&&view==='all'&&page===1&&prefs().sort==='date-desc'&&!prefs().search&&!prefs().genres.length&&rows.length){
     const latest=rows.reduce((max,r)=>r.date>max?r.date:max,'');
     added=snapshot.rows.filter(r=>isGame(r)&&r.date>latest&&!rows.some(x=>x.id===r.id));
   }
   for(const game of added){pendingIds.add(game.id);newlySeen.set(game.id,Date.now());}for(const news of delta.added.filter(r=>!isGame(r))){newsIds.add(news.id);newlySeen.set(news.id,Date.now());}
   while(newlySeen.size>100)newlySeen.delete(newlySeen.keys().next().value);
   if(delta.changed||added.length){liveRevision++;if(added.length||delta.updated.some(isGame)||(!delta.added.length&&!delta.updated.length))pendingLive=true;if(delta.added.some(r=>!isGame(r))||delta.updated.some(r=>!isGame(r))||(!delta.added.length&&!delta.updated.length))pendingNews=true;paintLive();}if(pendingLive||pendingNews)void maybeApplyLive();
 }
});
function stopLiveForSource(){liveWatcher.stop();liveSource=null;pendingLive=false;pendingIds.clear();pendingNews=false;newsIds.clear();newlySeen.clear();liveRevision++;lastApplyAt=0;paintLive();}
function syncLiveVisibility(){liveWatcher.setActive(liveEnabled&&!document.hidden&&navigator.onLine&&wpOn()&&source!==DEMO_SOURCE);paintLive();if(!document.hidden)void maybeApplyLive();}
function startLiveForSource(){if(!$('live-toggle'))return;liveSource=source===DEMO_SOURCE||!wpOn()?null:source;liveWatcher.configure(liveSource);syncLiveVisibility();}
$('live-toggle')?.addEventListener('click',()=>{liveEnabled=!liveEnabled;save('liveEnabled',liveEnabled);syncLiveVisibility();});
$('live-news')?.addEventListener('click',()=>{if(view==='news'){pendingNews=false;newsIds.clear();$('sort').value='date-desc';selectView('news');}else{pendingLive=false;pendingIds.clear();$('sort').value='date-desc';selectView('recent');}paintLive();});
document.addEventListener('visibilitychange',syncLiveVisibility);
window.addEventListener('online',syncLiveVisibility);window.addEventListener('offline',syncLiveVisibility);
window.addEventListener('scroll',()=>{if((pendingLive||pendingNews)&&window.scrollY<=150)void maybeApplyLive();},{passive:true});
document.addEventListener('focusout',()=>{if(pendingLive||pendingNews)setTimeout(maybeApplyLive,150);});
for(const dlg of document.querySelectorAll('dialog'))dlg.addEventListener('close',()=>{if(pendingLive||pendingNews)setTimeout(maybeApplyLive,0);});
function resetControls(){closeSuggestions();$('search').value='';selectedGenres.clear();renderGenreOptions();renderGenreChips();$('sort').value='date-desc';}
$('search').addEventListener('input',()=>{clearTimeout(timer);showSuggestionsLoading();timer=setTimeout(resetPage,280);});$('search').addEventListener('focus',()=>{if(view!=='news'&&$('search').value.trim().length>=2){suggestionOpen=true;renderSuggestions();}});$('search').addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==$('search'))closeSuggestions();},100));$('search').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closeSuggestions();}else if(suggestionOpen&&suggestionRows.length&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();suggestionIndex=(suggestionIndex+(e.key==='ArrowDown'?1:-1)+suggestionRows.length)%suggestionRows.length;paintSuggestionSelection();}else if(e.key==='Enter'&&suggestionIndex>=0){e.preventDefault();pickSuggestion(suggestionRows[suggestionIndex]);}});$('genre').addEventListener('click',()=>openGenre($('genre-menu').hidden));$('genre-search').addEventListener('input',renderGenreOptions);$('genre-order').value=tagOrder;$('genre-order').addEventListener('change',()=>{tagOrder=$('genre-order').value==='alpha'?'alpha':'popular';save('tagOrder',tagOrder);renderGenreOptions();});$('genre-done').addEventListener('click',()=>openGenre(false));$('genre-all').addEventListener('click',()=>setGenreMode('and'));$('genre-any').addEventListener('click',()=>setGenreMode('or'));$('clear-genres').addEventListener('click',()=>{selectedGenres.clear();renderGenreOptions();renderGenreChips();resetPage();});document.addEventListener('pointerdown',e=>{if(!$('genre-menu').hidden&&!e.target.closest('.genre-wrap')){$('genre-menu').hidden=true;$('genre').setAttribute('aria-expanded','false');}if(!e.target.closest('.search-wrap'))closeSuggestions();});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('genre-menu').hidden){e.preventDefault();openGenre(false);}});$('sort').addEventListener('change',resetPage);$('games-only')?.closest('label')?.remove();$('reset-filters').addEventListener('click',reset);$('prev').addEventListener('click',()=>{if(page>1){page--;loadPage();}});$('next').addEventListener('click',()=>{if(page<totalpages){page++;loadPage();}});$('grid-mode').addEventListener('click',()=>{mode='grid';updateMode();});$('list-mode').addEventListener('click',()=>{mode='list';updateMode();});$('refresh').addEventListener('click',()=>refresh(true));document.querySelectorAll('.nav[data-view]').forEach(btn=>btn.addEventListener('click',()=>selectView(btn.dataset.view)));$('config-btn').addEventListener('click',()=>{$('endpoint').value=source===DEMO_SOURCE?DEFAULT_SOURCE:source;$('endpoint').setCustomValidity('');sourceOptions();$('settings').showModal();});$('endpoint').addEventListener('input',()=>$('endpoint').setCustomValidity(''));$('settings-form').addEventListener('submit',async e=>{e.preventDefault();try{
  const next=validateSource($('endpoint').value);
  const chosen=[...$('source-options').querySelectorAll('input:checked')].map(i=>i.value);
  if(!chosen.length){$('source-error').textContent=t('Sélectionne au moins une source.');return;}
  visible=new Set(chosen);save('visibleSources',chosen);setSource(next);
}catch(err){$('source-error').textContent=t(err.message);}});$('demo').addEventListener('click',()=>setSource(DEMO_SOURCE));document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$(b.dataset.close).close()));$('detail').addEventListener('close',()=>{detailGeneration++;for(const video of $('detail').querySelectorAll('video')){video.pause();video.removeAttribute('src');video.load();}});$('viewer-close').addEventListener('click',()=>$('image-viewer').close());$('viewer-prev').addEventListener('click',()=>setViewer(viewerIndex-1));$('viewer-next').addEventListener('click',()=>setViewer(viewerIndex+1));$('image-viewer').addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();setViewer(viewerIndex-1);}else if(e.key==='ArrowRight'){e.preventDefault();setViewer(viewerIndex+1);}});$('sources-open').onclick=()=>$('config-btn').click();syncSourceUI();updateSortOptions();updateMode();metrics();paintLive();const startupSource=source;refresh().finally(()=>{if(source===startupSource)startLiveForSource();});

