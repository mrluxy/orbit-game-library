import test from 'node:test';
import assert from 'node:assert/strict';
import {createSnapshotCache} from './snapshot-cache.mjs';
test('concurrent reads and reloads reuse persistent state until TTL',async()=>{
 let now=1000000,disk=null,requests=0;
 const options={ttl:1000,now:()=>now,validate:x=>x,readStore:async()=>disk,writeStore:async x=>{disk=x;},fetchSnapshot:async()=>({count:++requests})};
 const cache=createSnapshotCache(options);
 const [a,b]=await Promise.all([cache.get(),cache.get()]);assert.equal(a.data.count,1);assert.equal(b.data.count,1);assert.equal(requests,1);
 const reloaded=createSnapshotCache(options);assert.equal((await reloaded.get()).fromCache,true);assert.equal(requests,1);
 now+=1100;assert.equal((await reloaded.get()).data.count,2);assert.equal(requests,2);
});
test('stale cache on failure and backoff prevents spam',async()=>{
 let now=1000000,disk={data:{count:7},fetchedAt:100},requests=0;
 const opts={ttl:1000,retryTtl:5000,now:()=>now,validate:x=>x,readStore:async()=>disk,writeStore:async x=>{disk=x;},fetchSnapshot:async()=>{requests++;throw new Error('offline');}};
 const cache=createSnapshotCache(opts);assert.equal((await cache.get()).cached,true);assert.equal((await cache.get()).data.count,7);assert.equal(requests,1);
 assert.equal((await createSnapshotCache(opts).get()).data.count,7);assert.equal(requests,1);
 now+=5001;await cache.get();assert.equal(requests,2);
});
test('aborted consumer does not cancel other consumer of shared refresh',async()=>{
 let complete;const cache=createSnapshotCache({ttl:1000,validate:x=>x,readStore:async()=>null,writeStore:async()=>{},fetchSnapshot:()=>new Promise(r=>complete=r)});
 const ac=new AbortController();const first=cache.get(ac.signal).catch(e=>e.name),second=cache.get();
 await new Promise(r=>setImmediate(r));ac.abort();complete({ok:true});
 assert.equal(await first,'AbortError');assert.equal((await second).data.ok,true);
});
test('two cache instances serialised by a shared lock perform one network read',async()=>{
 let time=1000000,disk=null,requests=0,tail=Promise.resolve();
 const withLock=work=>{const next=tail.then(work);tail=next.catch(()=>{});return next;};
 const options={ttl:1000,now:()=>time,validate:x=>x,readStore:async()=>disk,writeStore:async x=>{disk=x;},fetchSnapshot:async()=>({count:++requests}),withLock};
 const a=createSnapshotCache(options),b=createSnapshotCache(options);
 const res=await Promise.all([a.get(),b.get()]);
 assert.equal(requests,1);assert.deepEqual(res.map(x=>x.data),[{count:1},{count:1}]);
});
test('cold cache errors persist retry window for another tab',async()=>{
 let time=1000000,disk=null,requests=0;
 const options={ttl:1000,retryTtl:5000,now:()=>time,validate:x=>{if(!x?.ok)throw Error('invalid');return x;},readStore:async()=>disk,writeStore:async x=>{disk=x;},fetchSnapshot:async()=>{requests++;throw Error('offline');}};
 await assert.rejects(createSnapshotCache(options).get());
 await assert.rejects(createSnapshotCache(options).get());
 assert.equal(requests,1);
});
