import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSourceSnapshot,validateSourceSnapshot,sourcePopularityRows,eligibleSourceRows} from './source-popularity.mjs';
const now=new Date('2026-12-24T18:00:00Z'), hours=3600000;
const post=(id,title='Game '+id,tags=[1])=>({id,title:{rendered:title},date:'2026-01-01',modified:'2026-12-01',tags,categories:[]});
const stat=(completed,seeds,peers,age=1)=>({completed,seeds,peers,trackers:8,capturedAt:now.toISOString(),observedAt:new Date(now-age*hours).toISOString()});
const record=(sample,status='validated',modified='2026-12-01')=>({modified,status,sample,badgeFingerprint:'private-fingerprint'});
test('project only permitted measurements; unknown and revision mismatch are not zero',()=>{
 const d=buildSourceSnapshot([post(1),post(2),post(3),post(4),post(5)],{records:{1:record(stat(90,20,10)),2:record(stat(500,1,1),'validated','old'),3:record(null,'no_badge'),4:record(stat(10,4,5),'uncertain')}},now);
 assert.deepEqual(d.rows.map(r=>r.id),[1,4]);assert.equal(d.examined,3);assert.equal(d.catalogCount,5);
 assert.equal(JSON.stringify(d).includes('fingerprint'),false);assert.equal(validateSourceSnapshot(d,now.getTime()),d);
});
test('historical and current activity use measured values and global filtering',()=>{
 const d=buildSourceSnapshot([post(1),post(2,'Game 2',[1,2]),post(3),post(4)],{records:{1:record(stat(900,1,1)),2:record(stat(100,300,200)),3:record(stat(900,5,4)),4:record(stat(1000,1,1,72))}},now);
 assert.deepEqual(sourcePopularityRows(d,{sort:'source-completed-desc'},null,now.getTime()).map(r=>r.id),[4,3,1,2]);
 assert.deepEqual(sourcePopularityRows(d,{sort:'source-activity-desc'},null,now.getTime()).map(r=>r.id),[2,3,1]);
 assert.deepEqual(sourcePopularityRows(d,{sort:'source-completed-desc',genres:[2]},null,now.getTime()).map(r=>r.id),[2]);
 assert.equal(eligibleSourceRows(d,'source-activity-desc',now.getTime()).length,3);
});
test('expired records omitted, corrupted imports rejected',()=>{
 const d=buildSourceSnapshot([post(1)],{records:{1:record(stat(99,1,1,24*15))}},now);
 assert.equal(eligibleSourceRows(d,'source-completed-desc',now.getTime()).length,0);
 assert.throws(()=>validateSourceSnapshot({...d,rows:[...d.rows,...d.rows]},now.getTime()));
 assert.throws(()=>validateSourceSnapshot({...d,rows:[{...d.rows[0],sourceStats:{...d.rows[0].sourceStats,completed:-1}}]},now.getTime()));
});
import {sourceGameRank} from './source-popularity.mjs';
test('rank is global, respects freshness and article revision, distinguishes metrics',()=>{
 const d=buildSourceSnapshot([post(1),post(2),post(3)],{records:{1:record(stat(200,20,10)),2:record(stat(100,300,200)),3:record(stat(999,1,1,24*15))}},now);
 assert.deepEqual(sourceGameRank(d,d.rows[0],'source-completed-desc',new Map(),now.getTime()),{rank:1,total:2});
 assert.deepEqual(sourceGameRank(d,d.rows[0],'source-activity-desc',new Map(),now.getTime()),{rank:2,total:2});
 assert.equal(sourceGameRank(d,{...d.rows[0],modified:'other'},'source-completed-desc',new Map(),now.getTime()),null);
 assert.equal(sourceGameRank(d,d.rows[2],'source-completed-desc',new Map(),now.getTime()),null);
});
