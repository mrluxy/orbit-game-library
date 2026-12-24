import {decode,normalize,sourceArticleUrl} from './catalog.mjs';
export const UPCOMING_TTL=10*60*1000;
const canonical=p=>Number.isSafeInteger(p?.id)&&p.id>0&&/^upcoming-repacks(?:-\d+)?$/i.test(p.slug||'')&&/^upcoming repacks$/i.test(decode(p.title?.rendered));
export function chooseUpcomingPost(posts){return posts.filter(canonical).sort((a,b)=>String(b.modified??'').localeCompare(String(a.modified??''))||b.id-a.id)[0]??null;}
export function parseUpcomingTitles(html){
  if(typeof html!=='string'||html.length>650000)throw Error('Liste invalide');
  // The actual source uses a marked title per span within the upcoming h3.
  // Never interpret or insert article markup, links, images, scripts or comments.
  const safe=html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|iframe|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  const sections=[...safe.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3\s*>/gi)];
  const result=[],seen=new Set();
  for(const [,section] of sections){
    for(const [,span] of section.matchAll(/<span\b[^>]*>([\s\S]*?)<\/span\s*>/gi)){
      const title=decode(span).replace(/\s+/g,' ').trim();
      if(!/^⇢\s+\S/.test(title))continue;
      const name=title.replace(/^⇢\s+/,'').trim(),key=normalize(name);
      if(name.length>250||seen.has(key))continue;
      seen.add(key);result.push(name);
    }
  }
  if(!result.length||result.length>1500)throw Error('Structure des prochains repacks inconnue');
  return result;
}
export function buildUpcomingSnapshot(post,source){
  if(!canonical(post))throw Error('Annonce non reconnue');
  const link=sourceArticleUrl(post.link,source,post.id);
  if(!link||!Number.isFinite(Date.parse(post.modified)))throw Error('Métadonnées de la source invalides');
  return {id:post.id,modified:post.modified,link,titles:parseUpcomingTitles(post.content?.rendered)};
}
export function validateUpcomingSnapshot(value,source){
  if(!value||!Number.isSafeInteger(value.id)||value.id<1||!Number.isFinite(Date.parse(value.modified))||sourceArticleUrl(value.link,source,value.id)!==value.link||!Array.isArray(value.titles)||!value.titles.length||value.titles.length>1500||value.titles.some(t=>typeof t!=='string'||!t.trim()||t.length>250))throw Error('Cache liste invalide');
  return {id:value.id,modified:value.modified,link:value.link,titles:[...new Set(value.titles)]};
}
export function filterUpcoming(titles,search='',sort='date-desc'){
  const q=normalize(search.trim());const rows=titles.map((title,i)=>({title,position:i+1})).filter(row=>normalize(row.title).includes(q));
  if(sort==='title-asc'||sort==='title-desc')rows.sort((a,b)=>(sort==='title-asc'?1:-1)*a.title.localeCompare(b.title,'fr',{numeric:true,sensitivity:'base'})||a.position-b.position);
  return rows;
}
