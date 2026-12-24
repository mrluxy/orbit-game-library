import test from 'node:test';
import assert from 'node:assert/strict';
import {describeRelease,qualifySnapshot,mergeCatalog,catalogPage} from './multi-source.mjs';
const date='2026-12-24T11:00:00Z';
const entry=(id,title,extras={})=>({id,title,published:date,modified:date,kind:'game',genres:[],...extras});
const snapshot=(source,entries,status='complete')=>({source,status,observedAt:date,entries});
const fit=entries=>snapshot('fitgirl',entries),skid=entries=>snapshot('skidrow-reloaded',entries);
const steam=id=>[{namespace:'steam',id,verified:true}];
test('normalizes known release packaging while preserving sequels, named content and edition families',()=>{
 assert.equal(describeRelease('skidrow-reloaded','Example Game-RUNE').titleKey,'example game');
 assert.equal(describeRelease('skidrow-reloaded','Example Game Build 20720437').displayTitle,'Example Game');
 assert.equal(describeRelease('fitgirl','Example Game – v1.2 + All DLCs').version,'1.2');
 assert.equal(describeRelease('fitgirl','Example Game: Complete Edition').titleKey,'example game');
 assert.equal(describeRelease('fitgirl','Example Game – Complete Edition – GOG/Steam v4.00 + All DLCs').titleKey,'example game');
 assert.notEqual(describeRelease('fitgirl','Example Game 2').titleKey,describeRelease('fitgirl','Example Game').titleKey);
 assert.notEqual(describeRelease('fitgirl','Example Game: Nightfall DLC').titleKey,describeRelease('fitgirl','Example Game').titleKey);
 assert.notEqual(describeRelease('fitgirl','Grand Theft Auto V / GTA 5 (Legacy)').titleKey,describeRelease('skidrow-reloaded','Grand Theft Auto V (Enhanced)').titleKey);
 assert.notEqual(describeRelease('fitgirl','Example Game Remastered').titleKey,describeRelease('fitgirl','Example Game').titleKey);
});
test('same game from two sources gives one group but distinct versions and source records',()=>{
 const catalog=mergeCatalog([fit([entry(10,'Example Game – v1.1')]),skid([entry(10,'Example Game Build 20720437')])]);
 assert.equal(catalog.groups.length,1);
 const both=catalogPage(catalog);assert.equal(both.total,1);assert.deepEqual(new Set(both.rows[0].sources),new Set(['fitgirl','skidrow-reloaded']));
 assert.equal(both.rows[0].variants.length,2);
 assert.notEqual(both.rows[0].variants[0].recordKey,both.rows[0].variants[1].recordKey);
 let only=catalogPage(catalog,{selectedSources:['skidrow-reloaded']});
 assert.equal(only.rows[0].key,both.rows[0].key);assert.equal(only.rows[0].variants.length,1);assert.equal(only.rows[0].variants[0].version,'20720437');
 assert.equal(catalogPage(catalog,{selectedSources:[]}).total,0);
});
test('verified aliases merge, conflicting IDs and ambiguous names do not',()=>{
 const catalog=mergeCatalog([fit([entry(1,'Example Game',{identities:steam('42')}),entry(2,'Same Name',{identities:steam('10')}),entry(3,'Same Name',{identities:steam('11')})]),skid([entry(4,'Example Alternate Name',{identities:steam('42')}),entry(5,'Same Name')])]);
 assert.equal(catalog.groups.length,4);
 assert.equal(catalog.groups.find(x=>x.identities.includes('steam:42')).variants.length,2);
 assert.equal(catalog.groups.filter(x=>x.gameTitle==='Same Name').length,3);
});
test('GTA editions do not merge on a title match or generic verified identity',()=>{
 const c=mergeCatalog([fit([entry(1,'Grand Theft Auto V / GTA 5 (Legacy)',{identities:steam('42')})]),skid([entry(1,'Grand Theft Auto V (Enhanced)',{identities:steam('42')})])]);
 assert.equal(c.groups.length,2);
});
test('search and genres run after source selection; pagination after grouping',()=>{
 const c=mergeCatalog([fit([entry(1,'Example Game',{genres:['Action']}),entry(2,'Other Game',{genres:['Puzzle']}),entry(3,'Example Game v1.3',{genres:['Action']})]),skid([entry(1,'Example Game Build 99',{genres:['Adventure']})])]);
 assert.equal(catalogPage(c,{pageSize:1,page:1}).total,2);
 assert.equal(catalogPage(c,{pageSize:1,page:2}).rows.length,1);
 assert.equal(catalogPage(c,{genres:['Action','Adventure'],genreMode:'and'}).total,0);
 assert.equal(catalogPage(c,{genres:['Adventure'],selectedSources:['fitgirl']}).total,0);
 assert.equal(catalogPage(c,{search:'Build 99'}).total,1);
});
test('unavailable or stale data never masquerades as live; partial coverage is explicit',()=>{
 const blocked=snapshot('skidrow-reloaded',[entry(1,'Stale Game')],'stale');
 assert.equal(qualifySnapshot(blocked).entries.length,0);
 const c=mergeCatalog([fit([entry(1,'Example Game')]),blocked]);
 const both=catalogPage(c);assert.equal(both.total,1);assert.ok(both.incomplete);
 const only=catalogPage(c,{selectedSources:['skidrow-reloaded']});assert.equal(only.total,0);assert.equal(only.sources[0].status,'stale');assert.ok(only.incomplete);
 assert.equal(catalogPage(c,{selectedSources:['fitgirl']}).incomplete,false);
});
test('news and announcements do not enter game merge; source-specific duplicate revisions stay deduplicated',()=>{
 const c=mergeCatalog([fit([entry(1,'Example Game'),entry(1,'Example Game – v2',{modified:'2026-12-25T00:00:00Z'}),entry(2,'Example Game',{kind:'news'})]),skid([entry(1,'Example Game',{kind:'upcoming'})])]);
 assert.equal(c.groups.length,1);assert.equal(c.groups[0].variants.length,1);assert.equal(c.groups[0].variants[0].version,'2');
});
import {adaptFitGirlCache,adaptSkidrowSnapshot,inactiveSkidrow} from './source-adapters.mjs';
test('contradictory verified IDs within a single record are not a bridge',()=>{
 const c=mergeCatalog([fit([entry(1,'Example',{identities:[...steam('11'),...steam('12')]})]),skid([entry(2,'Example',{identities:steam('11')})])]);
 assert.equal(c.groups.length,2);
});
test('existing FitGirl snapshot adapter, stable source IDs, excludes announcements',()=>{
 const f=adaptFitGirlCache({checkedAt:date,posts:[{id:2,title:'Example Game',date,modified:date,tags:[7],categories:[5]},{id:3,title:'Updates Digest',date,modified:date,categories:[46]}]},{tags:new Map([[7,'Action']]),now:Date.parse(date)});
 const c=mergeCatalog([f,inactiveSkidrow()]);
 assert.equal(catalogPage(c).total,1);assert.deepEqual(c.groups[0].variants[0].genres,['Action']);
 assert.equal(catalogPage(c,{selectedSources:['skidrow-reloaded']}).sources[0].status,'unavailable');
});
test('fresh retrieval of frozen RSS does not create a current catalog, recent RSS is partial only',()=>{
 const stale=adaptSkidrowSnapshot({source:'skidrow-reloaded',status:'complete',transport:'rss',observedAt:date,entries:[entry(1,'Example',{published:'2025-11-10T18:11:34Z'})]},{now:Date.parse(date)});
 assert.equal(stale.status,'stale');assert.equal(stale.entries.length,0);
 const fresh=adaptSkidrowSnapshot({source:'skidrow-reloaded',status:'complete',transport:'rss',observedAt:date,entries:[entry(1,'Example')]},{now:Date.parse(date)});
 assert.equal(fresh.status,'partial');assert.equal(fresh.entries.length,1);
});
import {normalizeSelection,toggleSource,readSelection,writeSelection} from './source-selector.mjs';
test('checkbox state supports one, both or neither and persists source IDs not labels',()=>{
 assert.deepEqual(normalizeSelection(['skidrow-reloaded','unknown','fitgirl','fitgirl']),['fitgirl','skidrow-reloaded']);
 assert.deepEqual(toggleSource(['fitgirl'],'skidrow-reloaded',true),['fitgirl','skidrow-reloaded']);
 assert.deepEqual(toggleSource(['fitgirl'],'fitgirl',false),[]);
 const values=new Map();const storage={getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,v)};
 assert.deepEqual(readSelection(storage),['fitgirl']);
 writeSelection(storage,['skidrow-reloaded']);assert.deepEqual(readSelection(storage),['skidrow-reloaded']);
 writeSelection(storage,[]);assert.deepEqual(readSelection(storage),[]);
});
test('catalog scales to thousands of unique entries and merges before pagination',()=>{
 const list=Array.from({length:8500},(_,i)=>entry(i+1,'Sample Game '+(i+1)));
 const c=mergeCatalog([fit(list),skid([entry(1,'Sample Game 16 Build 123'),entry(2,'New Sample')])]);
 assert.equal(catalogPage(c).total,8501);
 assert.equal(c.groups.find(x=>x.gameTitle==='Sample Game 16').variants.length,2);
});
