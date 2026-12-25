import test from 'node:test';
import assert from 'node:assert/strict';
import {parseFeed,combine,identity,wordpressIndex,cachedReader} from './sources.mjs';
import {localFilter} from './catalog.mjs';

test('merge before paging, preserve sources and distinct sequels',()=>{
  const wp={key:'wp',name:'WP',rows:[{id:18,title:'Hades',date:'2020',tags:[3],categories:[]}]};
  const json={key:'other',name:'Other',rows:parseFeed({downloads:[
    {title:'HADES – v1.2 [DODI Repack]',uploadDate:'2024-01-01',fileSize:'5 GB',uris:['secret']},
    {title:'Hades II'},{title:'Hades v1.1'}
  ]})};
  const games=combine([wp,json]);
  assert.equal(games.length,2);
  assert.equal(games[0].id,18);
  assert.equal(games[0].variants.length,2);
  assert.equal(games[0].variants[1].size,'5 GB');
  assert.equal(localFilter(games,{genres:[3]}).length,1);
  assert.equal(JSON.stringify(games).includes('secret'),false);
  assert.equal(combine([json])[0].variants.length,1);
  assert.equal(combine([json])[0].match,games[0].match);
  assert.notEqual(identity('Portal'),identity('Portal 2'));
  assert.notEqual(identity('Resident Evil 4 Remake'),identity('Resident Evil 4'));
});
test('cache isolation, concurrent reads, force refresh and stale fallback',async()=>{
  const store=new Map();
  const storage=async(k,v)=>v?store.set(k,v):store.get(k);
  let count=0;
  const get=async()=>({rows:[++count]});
  const read=cachedReader(storage);
  await Promise.all([read('a',get),read('a',get)]);
  assert.equal(count,1);
  assert.equal((await cachedReader(storage)('a',get)).state,'cache');
  assert.deepEqual((await read('b',get)).rows,[2]);
  const fail=async()=>{throw Error('offline')};
  assert.equal((await read('a',fail,true)).state,'stale');
  await assert.rejects(read('c',fail));
  assert.deepEqual((await read('a',get,true)).rows,[3]);
});
test('reject invalid or empty data instead of replacing good snapshots',()=>{
  for(const payload of [{},null,[],{downloads:[{title:null}]}])assert.throws(()=>parseFeed(payload));
  assert.equal(parseFeed({games:[{title:'Hades'}]})[0].title,'Hades');
});
test('WordPress full pass, incremental refresh and incomplete response',async()=>{
  const post=id=>({id,title:{rendered:'Game '+id},modified:'2026-01-01'});
  const read=url=>({data:[post(url.endsWith('1')?2:1)],pages:2,total:2});
  const full=await wordpressIndex('wp',read,null,()=>{});
  assert.equal(full.rows.length,2);
  const updated=await wordpressIndex('wp',()=>({data:[post(3),post(2)],pages:2,total:3}),full,()=>{});
  assert.deepEqual(updated.rows.map(r=>r.id),[3,2,1]);
  await assert.rejects(wordpressIndex('wp',()=>({data:[post(3)],pages:1,total:2}),null,()=>{}));
});


test('multi-source taxonomy is explicit, deduplicated and filterable',async()=>{
  const {catalogueTaxonomy}=await import('./sources.mjs');
  const groups=[{key:'wp',name:'WP',rows:[{id:1,title:'Example',date:'2020',tags:[7],categories:[]}]},
    {key:'other',name:'Other',rows:parseFeed({games:[{title:'Example v1.2',genres:['role-playing video game','Action'],tags:['Action','https://invalid.example']},{title:'Second',tags:['Puzzle']},{title:'Unknown'}]})}];
  const games=combine(groups);const terms=catalogueTaxonomy(games,[{id:7,name:'RPG'},{id:8,name:'Action'}]);
  const rpg=terms.find(x=>x.name==='RPG'),action=terms.find(x=>x.name==='Action'),puzzle=terms.find(x=>x.name==='Puzzle'),unknown=terms.find(x=>x.name==='Genre non renseigné');
  assert.deepEqual([rpg.count,action.count,puzzle.count,unknown.count],[1,1,1,1]);assert.equal(terms.length,4);
  assert.deepEqual(localFilter(games,{genres:[rpg.id,action.id]}).map(x=>x.title),['Example']);
  assert.equal(localFilter(games,{genres:[rpg.id,puzzle.id],genreMode:'or'}).length,2);
  assert.equal(localFilter(games,{genres:[unknown.id]})[0].title,'Unknown');
  assert.equal(catalogueTaxonomy(games,[{id:7,name:'RPG'},{id:8,name:'Action'}]).find(x=>x.name==='Puzzle').id,puzzle.id);
});
test('versions within the same source remain separately inspectable',()=>{
  const rows=parseFeed({games:[{title:'Example v1.0',date:'2026-01-01'},{title:'Example v1.2',date:'2026-02-01'},{title:'Example v1.2',date:'2026-02-01'}]});
  const [game]=combine([{key:'other',name:'Other',rows}]);assert.equal(game.variants.length,1);assert.equal(game.variants[0].releases.length,2);assert.equal(game.variants[0].release,'Example v1.2');
  assert.notEqual(identity('Grand Theft Auto V (Legacy)'),identity('Grand Theft Auto V'));
  assert.notEqual(identity('Grand Theft Auto V (Legacy)'),identity('Grand Theft Auto V (Enhanced)'));
});
test('first-party published seed avoids the cold full crawl and rejects corrupted or old snapshots',async()=>{
  const {validatePublishedIndex,seededWordpressIndex}=await import('./sources.mjs');
  const now=Date.now(),date=new Date(now).toISOString();const fixture={checkedAt:date,fullAt:date,posts:[{id:1,title:{rendered:'Example'},date,modified:date,tags:[],categories:[]}]};
  let requests=0;const api=async()=>{requests++;throw Error('offline')};
  const published=async()=>fixture;
  const fresh=await seededWordpressIndex('wp',api,null,()=>{},published,{now});assert.equal(fresh.rows.length,1);assert.equal(requests,0);
  const stale=await seededWordpressIndex('wp',api,null,()=>{},published,{now,force:true});assert.equal(stale.stale,true);assert.equal(requests,1);
  assert.throws(()=>validatePublishedIndex({...fixture,posts:[fixture.posts[0],fixture.posts[0]]},now));
  assert.throws(()=>validatePublishedIndex({...fixture,fullAt:new Date(now-86400001).toISOString()},now));
});
test('official Steam ranking includes only known unambiguous games and distinct editions',async()=>{
  const {steamChartRows}=await import('./sources.mjs');
  const games=combine([{key:'other',name:'Other',rows:parseFeed({games:[{title:'Example'},{title:'Grand Theft Auto V (Legacy)'},{title:'Grand Theft Auto V (Enhanced)'},{title:'Ambiguous'}]})}]);
  const row=(name,appid,players)=>({popularity:{name,appid,players,peak24h:players,rank:1}});
  const snapshot={rows:[row('Example',3,20),row('Grand Theft Auto V (Enhanced)',4,30),row('Ambiguous',5,90),row('Ambiguous',6,100)]};
  assert.deepEqual(steamChartRows(games,snapshot,'popular-desc').map(x=>x.popularity.appid),[4,3]);
});

test('newest WP representative retains its own revision independently of other providers',()=>{
  const rows=[{id:1,title:'Example',date:'2020',modified:'2021',tags:[],categories:[]},{id:2,title:'Example',date:'2022',modified:'2023',tags:[],categories:[]}];
  const [game]=combine([{key:'wp',name:'WP',rows},{key:'other',name:'Other',rows:parseFeed({games:[{title:'Example v1.2',date:'2026-02-01'}]})}]);assert.equal(game.id,2);assert.equal(game.wpModified,'2023');assert.equal(game.variants[0].releases.length,2);
});

test('spaced version suffixes and explicit patch titles merge with the base game, not a sequel',()=>{
  assert.equal(identity('Thronebreaker The Witcher Tales [v 1.0.0 + DLC]'),identity('Thronebreaker: The Witcher Tales'));
  assert.equal(identity('The Witcher 3: Wild Hunt – Patch from 1.22 to 1.31'),identity('The Witcher 3: Wild Hunt'));
  const [game]=combine([{key:'wp',name:'WP',rows:[{id:1,title:'Example',date:'2020',modified:'2020',tags:[],categories:[]},{id:2,title:'Example – Patch from 1 to 2',date:'2021',modified:'2021',tags:[],categories:[]}]}]);assert.equal(game.id,1);assert.equal(game.title,'Example');assert.equal(game.variants[0].releases.length,2);
});
