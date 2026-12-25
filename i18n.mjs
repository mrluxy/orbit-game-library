import {MESSAGES} from './locale-messages.mjs?v=7.4';
export const LANGUAGES={
 fr:{name:'Français',index:-1,dir:'ltr',wiki:'fr'},
 en:{name:'English',index:0,dir:'ltr',wiki:'en'},
 hi:{name:'हिन्दी',index:1,dir:'ltr',wiki:'hi'},
 fil:{name:'Filipino',index:2,dir:'ltr',wiki:'tl'},
 'pt-BR':{name:'Português (Brasil)',index:3,dir:'ltr',wiki:'pt'},
 ar:{name:'العربية',index:4,dir:'rtl',wiki:'ar'},
 bn:{name:'বাংলা',index:5,dir:'ltr',wiki:'bn'},
};
export function resolveLanguage(value){
 const base=String(value||'').trim().toLowerCase().split('-')[0];
 if(base==='pt')return 'pt-BR';
 if(base==='tl'||base==='fil')return 'fil';
 return Object.hasOwn(LANGUAGES,base)?base:null;
}
export function chooseLanguage({explicit='',saved='',navigatorLanguages=[]}={}){
 return resolveLanguage(explicit)||resolveLanguage(saved)||navigatorLanguages.map(resolveLanguage).find(Boolean)||'en';
}
const getSaved=()=>{try{return localStorage.getItem('orbit.language')||'';}catch{return '';}};
const queryLanguage=()=>{try{return new URLSearchParams(location.search).get('lang')||'';}catch{return '';}};
export const locale=chooseLanguage({explicit:queryLanguage(),saved:getSaved(),navigatorLanguages:typeof navigator!=='undefined'?[...(navigator.languages||[]),navigator.language]:[]});
export const wikiLanguage=LANGUAGES[locale].wiki;
export function translate(message,lang=locale){
 if(typeof message!=='string')return message;
 const chosen=resolveLanguage(lang)||'en';
 if(chosen==='fr')return message;
 const key=message.trim();const row=Object.hasOwn(MESSAGES,key)?MESSAGES[key]:null;
 if(!row)return message;
 const translated=row[LANGUAGES[chosen].index]||row[0]||key;
 return message.slice(0,message.length-message.trimStart().length)+translated+message.slice(message.trimEnd().length);
}
export const t=message=>translate(message,locale);
export function initLocale(){
 document.documentElement.lang=locale;document.documentElement.dir=LANGUAGES[locale].dir;
 document.title=t(document.title);
 const description=document.querySelector('meta[name=description]');if(description)description.content=t(description.content);
 // Static labels only. Dynamic UI strings are translated explicitly at their creation;
 // source titles, excerpts, URLs and arbitrary metadata are never machine-transformed.
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 for(let node=walker.nextNode();node;node=walker.nextNode()){
   if(node.parentElement?.closest('script,style,#language-select'))continue;
   node.nodeValue=t(node.nodeValue);
 }
 for(const node of document.querySelectorAll('[title],[placeholder],[aria-label],[alt],optgroup[label]')){
   for(const name of ['title','placeholder','aria-label','alt','label']){
     if(node.hasAttribute(name))node.setAttribute(name,t(node.getAttribute(name)));
   }
 }
 const footer=document.querySelector('.footer');if(footer){
   const text=footer.textContent;const [prefix,...rest]=text.split(' · ');if(rest.length)footer.textContent=prefix+' · '+t(rest.join(' · '));
 }
 const select=document.getElementById('language-select');if(!select)return;
 for(const [code,info] of Object.entries(LANGUAGES)){
   const option=document.createElement('option');option.value=code;option.textContent=info.name;option.lang=code;option.dir=info.dir;select.append(option);
 }
 select.value=locale;select.setAttribute('aria-label',t('Langue'));
 select.addEventListener('change',()=>{
   const value=resolveLanguage(select.value);if(!value)return;
   try{localStorage.setItem('orbit.language',value);}catch{}
   // Keep the selected language shareable; other query parameters remain intact.
   const url=new URL(location.href);url.searchParams.set('lang',value);location.assign(url.href);
 });
}
