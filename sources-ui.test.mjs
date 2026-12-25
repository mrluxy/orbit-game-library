import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
assert.doesNotMatch(readFileSync(new URL('./index.html',import.meta.url),'utf8'),/type="file"|import-json/);
const ids=new Map();
class E {
 constructor(name){this.textContent='';this.firstChild={};this.name=name;this.children=[];this.classList={toggle(){},add(){},remove(){}};this.style={setProperty(){}};this.dataset={};this.value='';this.events={};this.files=[];}
 setAttribute(k,v){this[k]=v}
 removeAttribute(k){delete this[k]}
 addEventListener(k,f){this.events[k]=f}
 setCustomValidity(v){if(v)console.log(v)}
 prepend(...c){this.children.unshift(...c)}
 append(...c){this.children.push(...c)}
 replaceChildren(...c){this.children=c}
 querySelector(){return new E()}
 querySelectorAll(){return []}
 closest(){return new E()}
 showModal(){this.open=true}
 close(){this.open=false}
 remove(){}
}
const $=id=>{if(!ids.has(id))ids.set(id,new E(id));return ids.get(id)};
globalThis.document=Object.assign(new E(),{documentElement:{},getElementById:$,createTreeWalker:()=>({nextNode(){}}),createElement:k=>new E(k),createDocumentFragment:()=>new E(),createTextNode:t=>t,hidden:true});
globalThis.window=new E();globalThis.NodeFilter={SHOW_TEXT:4};
const store=new Map([['orbit.visibleSources','["dodi","xatab"]'],['orbit.language','fr']]);
globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
globalThis.fetch=async url=>new Response(JSON.stringify({downloads:[{title:'Hades',fileSize:'3 GB',genres:['Action']}]}));
$('sort').value='date-desc';
await import('./app.mjs');
const wait=()=>new Promise(r=>setTimeout(r,40));
await wait();
console.log($('status').textContent,$('connection').textContent);
const cards=$('catalog').children[0].children;
assert.equal(cards.length,1);
assert.equal($('metric-tags').textContent,'1');
assert.equal($('metric-label').textContent,'JEUX UNIQUES');
assert.equal($('genre-options').children[0].children[1].textContent,'Action');
const card=cards[0];
card.children.at(-1).events.click({stopPropagation(){}});
assert.equal($('fav-count').textContent,'1');
card.events.click({target:card});
const sourceSection=$('detail-content').children[1];assert.equal(sourceSection.children[0].children[0].textContent,'Sources');
const tabs=sourceSection.children[1].children;
assert.equal(tabs.length,2);
tabs[1].onclick();
assert.equal(tabs[1]['aria-selected'],'true');
assert.equal(sourceSection.children[2].children[0].children[0].children[2].textContent,'Lien de publication non fourni');
assert.equal(sourceSection.children[2].children[0].children[1].href,'https://library.hydra.wiki/sources/');
assert.equal(sourceSection.children[2].children[0].children[1].rel,'noopener noreferrer');
$('config-btn').events.click();
assert.equal($('source-options').children.length,7);
console.log('OK');
$('source-options').querySelectorAll=()=>[{value:'xatab'}];
await $('settings-form').events.submit({preventDefault(){}});
await wait();
assert.equal($('connection').textContent,'1 / 1 sources');
assert.equal($('fav-count').textContent,'1');
assert.equal(store.get('orbit.visibleSources'),'["xatab"]');
globalThis.fetch=async()=>{throw TypeError('offline')};
await $('refresh').events.click();
assert.match($('status').textContent,/Ancien cache/);
assert.equal($('catalog').children[0].children.length,1);
console.log('visibility/cache OK');
$('config-btn').events.click();
$('source-options').querySelectorAll=()=>[{value:'wp'},{value:'xatab'}];
globalThis.fetch=async url=>{
 const data=url.includes('/posts?')?[{id:11,title:{rendered:'Hades'},date:'2022',modified:'2023',tags:[],categories:[]}]:[];
 return new Response(JSON.stringify(data));
};
await $('settings-form').events.submit({preventDefault(){}});
await wait();
assert.equal($('connection').textContent,'2 / 2 sources');
assert.equal($('catalog').children[0].children.length,1);
assert.equal($('fav-count').textContent,'1');
console.log('WP + JSON OK');

