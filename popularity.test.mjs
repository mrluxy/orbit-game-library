import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSnapshot,validateSnapshot,popularityRows} from './popularity.mjs';
const post=(id,title,tags=[1])=>({id,title:{rendered:title},date:'2026-01-01',modified:'2026-01-01',tags,categories:[]});
const chart={observedAt:new Date().toISOString(),games:[{appid:1,name:'The Witcher 3: Wild Hunt',rank:4,players:20,peak24h:100},{appid:2,name:'Grand Theft Auto V Legacy',rank:1,players:40,peak24h:90},{appid:3,name:'Grand Theft Auto V Enhanced',rank:2,players:30,peak24h:120}]};
test('exact canonical matching, preserves GTA edition, no unrelated matches',()=>{
 const d=buildSnapshot([post(1,'The Witcher 3: Wild Hunt – Complete Edition – GOG/Steam v4.00 + All DLCs'),post(2,'Grand Theft Auto V / GTA 5 (Legacy)'),post(3,'Grand Theft Auto V / GTA 5 (Enhanced)'),post(4,'The Witcher 2'),post(5,'Unlisted')],chart);
 assert.deepEqual(d.rows.map(r=>r.popularity.appid),[1,2,3]);assert.equal(d.matchedApps,3);
});
test('ambiguous name is excluded, never guesses app ID',()=>{const d=buildSnapshot([post(1,'The Witcher 3: Wild Hunt')],{...chart,games:[chart.games[0],{...chart.games[0],appid:99}]});assert.equal(d.rows.length,0);});
test('globally sorts before paging; filters and two metrics',()=>{
 const d=buildSnapshot([post(1,'The Witcher 3: Wild Hunt',[1,2]),post(2,'Grand Theft Auto V / GTA 5 (Legacy)',[1]),post(3,'Grand Theft Auto V / GTA 5 (Enhanced)',[2])],chart);
 assert.deepEqual(popularityRows(d,{sort:'popular-desc'}).map(r=>r.id),[2,3,1]);
 assert.deepEqual(popularityRows(d,{sort:'peak-desc',genres:[2]}).map(r=>r.id),[3,1]);
 assert.deepEqual(popularityRows(d,{sort:'popular-desc'},new Set([1])).map(r=>r.id),[1]);
});
test('rejects invalid snapshots and duplicate entries',()=>{
 const d=buildSnapshot([post(1,'The Witcher 3: Wild Hunt')],chart);d.chartCount=100;assert.equal(validateSnapshot(d),d);
 assert.throws(()=>validateSnapshot({...d,rows:[...d.rows,...d.rows]}));
 assert.throws(()=>validateSnapshot({...d,rows:[{...d.rows[0],popularity:{...d.rows[0].popularity,players:-1}}]}));
});
import {safePublishedStatsImage,DEFAULT_SOURCE} from './catalog.mjs';
test('only original statistics image embeds, never arbitrary URLs',()=>{
 assert.equal(safePublishedStatsImage('https://torrent-stats.info/abc/123.png',DEFAULT_SOURCE),'https://torrent-stats.info/abc/123.png');
 for(const url of ['http://torrent-stats.info/abc/123.png','https://torrent-stats.info.evil.com/abc/123.png','https://torrent-stats.info/abc/a.torrent','https://torrent-stats.info/abc/123.png?redirect=x','https://torrent-stats.info/abc/123.png#x'])assert.equal(safePublishedStatsImage(url,DEFAULT_SOURCE),null);
 assert.equal(safePublishedStatsImage('https://torrent-stats.info/abc/123.png','demo'),null);
});
