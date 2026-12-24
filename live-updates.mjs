// The REST list exposes the same publication metadata as RSS, without cross-origin XML restrictions.
export const LIVE_INTERVAL=120_000;
const maxBackoff=15*60_000;
const fingerprint=r=>JSON.stringify([r.id,r.date,r.modified,r.title,r.tags,r.categories,r.announcement]);
export function feedDelta(previous,current){
  if(!previous)return {changed:false,added:[],updated:[]};
  const known=new Map(previous.rows.map(r=>[r.id,r]));
  const newest=previous.rows.reduce((max,r)=>r.date>max?r.date:max,'');
  const maxId=Math.max(0,...previous.rows.map(r=>r.id));
  const added=[],updated=[];
  for(const row of current.rows){const before=known.get(row.id);if(!before){if(row.id>maxId||row.date>=newest)added.push(row);}else if(fingerprint(before)!==fingerprint(row))updated.push(row);}
  const changed=previous.total!==current.total||previous.rows.length!==current.rows.length||previous.rows.some((r,i)=>!current.rows[i]||fingerprint(r)!==fingerprint(current.rows[i]));
  return {changed,added,updated};
}
export function canAutoUpdate({view,page,sort,modal,interacting,scrollY,loading}){
  return ['all','recent','news'].includes(view)&&page===1&&sort==='date-desc'&&!modal&&!interacting&&!loading&&scrollY<=150;
}
// Only active while visible/online. State changes abort old work and cannot duplicate timers.
export function makeVisibleWatcher({read,onSnapshot,onState=()=>{},interval=LIVE_INTERVAL,now=Date.now,setTimer=setTimeout,clearTimer=clearTimeout}){
  let source=null,active=false,timer=null,controller=null,baseline=null,epoch=0,nextAt=0,failures=0;
  function clear(){if(timer!==null){clearTimer(timer);timer=null;}}
  function cancel(){clear();controller?.abort();controller=null;epoch++;}
  function schedule(){clear();if(!active||!source||controller)return;timer=setTimer(()=>{timer=null;void tick();},Math.max(0,nextAt-now()));}
  async function tick(){
    if(!active||!source||controller)return;
    const token=epoch,selected=source,c=new AbortController();controller=c;onState('checking');
    try{
      const snapshot=await read(selected,c.signal);
      if(token!==epoch||c.signal.aborted)return;
      const delta=feedDelta(baseline,snapshot),first=baseline===null;
      baseline=snapshot;failures=0;nextAt=now()+interval;
      onSnapshot(snapshot,delta,first);onState('active');
    }catch(e){
      if(token!==epoch||c.signal.aborted)return;
      failures++;nextAt=now()+Math.min(maxBackoff,interval*2**Math.min(failures,5));onState('error');
    }finally{
      if(token===epoch){controller=null;schedule();}
    }
  }
  return {
    configure(value){cancel();source=value;baseline=null;nextAt=0;failures=0;schedule();},
    setActive(value){if(active===value)return;active=value;if(!active){cancel();onState('paused');}else{onState('active');schedule();}},
    stop(){active=false;cancel();source=null;baseline=null;onState('paused');},
  };
}
