import test from 'node:test';
import assert from 'node:assert/strict';
import {feedDelta,canAutoUpdate,makeVisibleWatcher} from './live-updates.mjs';
const row=(id,date='2026-12-24T11:00:00',modified=date)=>({id,date,modified,title:'game '+id,tags:[],categories:[],announcement:false});
test('new entries appear once; revisions and removals update without false new entries',()=>{
 const first={rows:[row(4),row(3)],total:4};
 const second={rows:[row(5,'2026-12-24T12:00:00'),row(4)],total:5};
 assert.equal(feedDelta(null,first).changed,false);
 assert.deepEqual(feedDelta(first,second).added.map(x=>x.id),[5]);
 assert.equal(feedDelta(second,second).changed,false);
 const third={rows:[row(5,'2026-12-24T12:00:00','2026-12-24T12:30:00'),row(2,'2026-12-24T09:00:00')],total:4};
 assert.deepEqual(feedDelta(second,third).added,[]);assert.equal(feedDelta(second,third).updated[0].id,5);
});
test('never interrupts rankings, detail, search, scroll or other pages',()=>{
 const good={view:'all',page:1,sort:'date-desc',modal:false,interacting:false,scrollY:0,loading:false};
 assert.equal(canAutoUpdate(good),true);assert.equal(canAutoUpdate({...good,view:'news'}),true);
 for(const patch of [{sort:'source-completed-desc'},{modal:true},{page:2},{view:'favorites'},{interacting:true},{scrollY:500},{loading:true}])assert.equal(canAutoUpdate({...good,...patch}),false);
});
test('visible polling has one timer, cancels and ignores hidden or replaced results',async()=>{
 let time=0,tasks=[],calls=0,notices=[];let resolve;
 const w=makeVisibleWatcher({now:()=>time,interval:120000,setTimer:(f,d)=>{const a={f,d};tasks.push(a);return a;},clearTimer:a=>{tasks=tasks.filter(x=>x!==a);},read:()=>{calls++;return new Promise(r=>resolve=r);},onSnapshot:(s,d)=>notices.push(d)});
 const flush=()=>new Promise(r=>setImmediate(r));
 w.configure('one');assert.equal(tasks.length,0);
 w.setActive(true);assert.equal(tasks.length,1);tasks.shift().f();assert.equal(calls,1);
 w.setActive(false);resolve({rows:[row(1)],total:1});await flush();assert.equal(notices.length,0);assert.equal(tasks.length,0);
 w.setActive(true);tasks.shift().f();resolve({rows:[row(1)],total:1});await flush();
 assert.equal(notices.length,1);assert.equal(tasks[0].d,120000);
 w.setActive(true);assert.equal(tasks.length,1);time+=120000;tasks.shift().f();resolve({rows:[row(2,'2026-12-24T13:00:00'),row(1)],total:2});await flush();
 assert.equal(notices[1].added[0].id,2);w.stop();assert.equal(tasks.length,0);
});
