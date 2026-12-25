import assert from 'node:assert/strict';
import {DEFAULT_SOURCE} from './catalog.mjs';
const ids=new Map();
class E {
 constructor(name){this.textContent='';this.firstChild={};this.name=name;this.children=[];this.classList={toggle(){},add(){},remove(){}};this.style={setProperty(){}};this.dataset={};this.value='';this.events={};this.files=[];this.content={querySelectorAll:()=>[]};}
 setAttribute(k,v){this[k]=v}
 removeAttribute(k){delete this[k]}
 addEventListener(k,f){this.events[k]=f}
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
const stored=new Map([['orbit.visibleSources','["dodi"]'],['orbit.language','fr'],['orbit.mode','"bento"'],['orbit.source','"https://example.test/wp-json/wp/v2"'],['orbit.favorites',JSON.stringify({[DEFAULT_SOURCE+'|-1']:{id:-1,title:'Obsolete external',external:true},[DEFAULT_SOURCE+'|5']:{id:5,title:'Existing favourite',tags:[],categories:[]}})]]);
globalThis.localStorage={getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v),removeItem:k=>stored.delete(k)};
const requested=[];
globalThis.fetch=async input=>{
 const url=String(input);requested.push(url);
 if(!url.startsWith(DEFAULT_SOURCE))return new Response('not available',{status:404});
 if(url.includes('/tags?'))return new Response(JSON.stringify([{id:1,name:'Action',count:1}]));
 if(url.includes('/categories?'))return new Response('[]');
 return new Response(JSON.stringify([{id:5,title:{rendered:'Hades'},date:'2022-01-01',modified:'2023-01-01',tags:[1],categories:[],content:{rendered:''},link:'https://fitgirl-repacks.site/example/'}]),{headers:{'X-WP-Total':'1','X-WP-TotalPages':'1'}});
};
$('sort').value='date-desc';
await import('./app.mjs');
await new Promise(r=>setTimeout(r,60));
assert.equal(stored.get('orbit.source'),JSON.stringify(DEFAULT_SOURCE));
assert.equal(stored.has('orbit.visibleSources'),false);
assert.ok(requested.some(url=>url.startsWith(DEFAULT_SOURCE)));
assert.ok(requested.every(url=>!url.includes('hydralinks')&&!url.includes('example.test')));
assert.equal($('metric-favs').textContent,'1');
assert.equal($('catalog').className,'catalog bento');
assert.equal($('bento-mode')['aria-pressed'],'true');
for(const mode of ['grid','list','bento']){
 $(''+mode+'-mode').events.click();
 assert.equal($('catalog').className,'catalog '+mode);
 assert.equal(stored.get('orbit.mode'),JSON.stringify(mode));
 assert.equal($(mode+'-mode')['aria-pressed'],'true');
}
console.log('Single FitGirl catalogue, prior selected source removed, three modes and favourites verified.');
