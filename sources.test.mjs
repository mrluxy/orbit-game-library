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
