// Persistent snapshot TTL, shared in-flight refresh and backoff. No visitor telemetry.
export const SOURCE_TTL=30*60*1000;
export const STEAM_TTL=60*60*1000;
export const RETRY_TTL=15*60*1000;
const aborted=signal=>{if(signal?.aborted)throw signal.reason||new DOMException('Aborted','AbortError');};
export function createSnapshotCache({ttl,validate,readStore,writeStore,fetchSnapshot,withLock=fn=>fn(),now=Date.now,retryTtl=RETRY_TTL}){
  let memory=null,inFlight=null,failedUntil=0;
  function normalizeRecord(raw){
    if(!raw)return null;
    try{
      const data=validate(raw.data??raw);
      const fetchedAt=Number.isFinite(raw.fetchedAt)&&raw.fetchedAt<=now()+60000?raw.fetchedAt:0;
      const retryAt=Number.isFinite(raw.retryAt)&&raw.retryAt<=now()+retryTtl+60000?raw.retryAt:0;
      return {data,fetchedAt,retryAt};
    }catch{return null;}
  }
  const fresh=r=>r&&now()-r.fetchedAt<ttl;
  async function refresh(){
    return withLock(async()=>{
      // Re-read after acquiring the cross-tab lock, so another tab can satisfy us.
      let disk=null,raw=null;try{raw=await readStore();disk=normalizeRecord(raw);}catch{}
      if(disk&&(!memory||disk.fetchedAt>=memory.fetchedAt))memory=disk;
      const storedRetry=Number.isFinite(raw?.retryAt)&&raw.retryAt<=now()+retryTtl+60000?raw.retryAt:0;failedUntil=Math.max(failedUntil,disk?.retryAt||0,storedRetry);
      if(fresh(memory))return {data:memory.data,cached:false,fromCache:true,fetchedAt:memory.fetchedAt};
      if(now()<failedUntil){if(memory)return {data:memory.data,cached:true,fromCache:true,fetchedAt:memory.fetchedAt};throw new Error('Actualisation différée après un échec');}
      try{
        const data=validate(await fetchSnapshot());
        memory={data,fetchedAt:now(),retryAt:0};failedUntil=0;
        try{await writeStore(memory);}catch{}
        return {data,cached:false,fromCache:false,fetchedAt:memory.fetchedAt};
      }catch(e){
        failedUntil=now()+retryTtl;
        if(!memory){try{await writeStore({data:null,fetchedAt:0,retryAt:failedUntil});}catch{}throw e;}
        memory={...memory,retryAt:failedUntil};try{await writeStore(memory);}catch{}
        return {data:memory.data,cached:true,fromCache:true,fetchedAt:memory.fetchedAt};
      }
    });
  }
  return {
    async get(signal){
      aborted(signal);
      if(fresh(memory))return {data:memory.data,cached:false,fromCache:true,fetchedAt:memory.fetchedAt};
      if(!inFlight){inFlight=refresh().finally(()=>{inFlight=null;});}
      const result=await inFlight;
      aborted(signal);
      return result;
    },
  };
}
