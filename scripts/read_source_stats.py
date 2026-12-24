"""Local OCR of publisher-authorized, publicly displayed statistics badges.

Run only with the statistics provider's permission. This program never requests
tracker endpoints, files or links, never uploads images to an OCR service, and
never publishes results. It retains only observations and catalogue metadata.
"""
import argparse
import json
import re
import struct
import shutil
import subprocess
import time
from datetime import datetime, timezone, timedelta
from html.parser import HTMLParser
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlsplit, urlencode
from urllib.request import build_opener, HTTPRedirectHandler, Request

API = "https://fitgirl-repacks.site/wp-json/wp/v2/posts"
BADGE_HOST = "torrent-stats.info"
PNG = b"\x89PNG\r\n\x1a\n"
NUM = r"(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)"
COUNTERS = re.compile(rf"\bSeeds\s*:\s*({NUM})\s+Peers\s*:\s*({NUM})\s+Completed\s*:\s*({NUM})(?![\d,])", re.I)
AGE = re.compile(r"\bInfo\s+from\s+(\d{1,2})\s+trackers?\s+(?:(\d{1,5})\s+(seconds?|minutes?|hours?|days?)\s+ago|(just now))\b", re.I)
MAX_BYTES = 512_000
MIN_DELAY = 5
MAX_BATCH = 200
USER_AGENT = "OrbitGameLibrary/0.5.1 (+https://github.com/mrluxy/orbit-game-library; local OCR; public statistics)"

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None

OPENER = build_opener(NoRedirect())

def now(): return datetime.now(timezone.utc)
def stamp(dt): return dt.isoformat(timespec="seconds")
def parse_date(s): return datetime.fromisoformat(s.replace("Z","+00:00"))

def safe_badge(value):
    if not isinstance(value,str): return None
    try:
        u=urlsplit(value)
        if u.scheme!="https" or u.netloc!=BADGE_HOST or u.query or u.fragment: return None
        if not re.fullmatch(r"/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+\.png",u.path): return None
        return value
    except ValueError: return None

class Badges(HTMLParser):
    def __init__(self): super().__init__(convert_charrefs=True); self.urls=set()
    def handle_starttag(self,tag,attrs):
        if tag.lower()!="img": return
        attrs=dict(attrs)
        for k in ("data-src","src"):
            v=safe_badge(attrs.get(k))
            if v: self.urls.add(v)

def badge_urls(markup):
    p=Badges(); p.feed(markup or ""); return sorted(p.urls)

def numeric(value):
    n=int(value.replace(",",""))
    if n<0 or n>100_000_000: raise ValueError("out of range")
    return n

def parse_ocr(text):
    counters=COUNTERS.findall(text)
    ages=AGE.findall(text)
    if len(counters)!=1 or len(ages)!=1: return None
    tracker,amount,unit,recent=ages[0]
    trackers=int(tracker)
    if not 1<=trackers<=99: return None
    delta=0 if recent else int(amount)*{"second":1,"minute":60,"hour":3600,"day":86400}[unit.lower().rstrip("s")]
    if delta>30*86400: return None
    try: seeds,peers,completed=map(numeric,counters[0])
    except ValueError: return None
    return {"seeds":seeds,"peers":peers,"completed":completed,"trackers":trackers,"ageSeconds":delta}

def consensus(readings):
    if len(readings)!=3 or readings[0] is None or any(x!=readings[0] for x in readings): return None
    return readings[0]

def check_png(raw):
    if len(raw)<33 or len(raw)>MAX_BYTES or raw[:8]!=PNG or raw[12:16]!=b"IHDR":
        raise ValueError("not a bounded PNG")
    w,h=struct.unpack(">II",raw[16:24])
    if not (100<=w<=1024 and 20<=h<=256): raise ValueError("unexpected image dimensions")

def read_badge(raw):
    check_png(raw)
    readings=[]
    converter=shutil.which("magick") or shutil.which("convert")
    if not converter:raise RuntimeError("ImageMagick is required")
    for scale in (200,300,400):
        up=subprocess.run([converter,"png:-","-resize",f"{scale}%","-colorspace","gray","png:-"],input=raw,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=10,check=True).stdout
        if len(up)>8_000_000: raise ValueError("transformed image too large")
        text=subprocess.run(["tesseract","stdin","stdout","-l","eng","--psm","6"],input=up,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=15,check=True).stdout.decode("utf-8","replace")
        readings.append(parse_ocr(text))
    return consensus(readings)

class Collector:
    def __init__(self,interval):
        self.interval=max(MIN_DELAY,interval)
        self.last=0.0
    def fetch(self,url,maxbytes,ctype):
        # No proxy workaround, no cookies, no alternate host, no redirects.
        time.sleep(max(0,self.interval-(time.monotonic()-self.last)))
        self.last=time.monotonic()
        req=Request(url,headers={"User-Agent":USER_AGENT,"Accept":ctype})
        with OPENER.open(req,timeout=25) as r:
            if r.headers.get_content_type()!=ctype: raise ValueError("unexpected response type")
            raw=r.read(maxbytes+1)
            if len(raw)>maxbytes: raise ValueError("response too large")
            return raw
    def posts(self,ids):
        q=urlencode({"include":",".join(map(str,ids)),"per_page":len(ids),"_fields":"id,modified,content.rendered"})
        return json.loads(self.fetch(API+"?"+q,8_000_000,"application/json"))
    def badge(self,url):
        if not safe_badge(url): raise ValueError("bad badge URL")
        return read_badge(self.fetch(url,MAX_BYTES,"image/png"))

def halt(cache,error):
    until=now()+timedelta(days=1)
    retry=error.headers.get("Retry-After") if error.headers else None
    if retry:
        try:
            target=now()+timedelta(seconds=int(retry)) if retry.isdigit() else parsedate_to_datetime(retry)
            if target.tzinfo is None:target=target.replace(tzinfo=timezone.utc)
            until=max(until,target)
        except (ValueError,TypeError,OverflowError):pass
    cache["pause"]={"code":error.code,"until":stamp(until)}

def read_cache(path):
    if not path.exists():return {"version":1,"records":{}}
    d=json.loads(path.read_text())
    if d.get("version")!=1 or not isinstance(d.get("records"),dict): raise ValueError("invalid cache")
    return d

def save_atomic(path,obj):
    tmp=path.with_suffix(path.suffix+".tmp")
    tmp.write_text(json.dumps(obj,ensure_ascii=False,separators=(",",":"))+"\n")
    tmp.replace(path)

def due(post,record,dt):
    if not record or record.get("modified")!=post.get("modified"): return True
    delay=timedelta(days=7) if record.get("status") in ("no_badge","multiple_badges") else timedelta(hours=24)
    return dt-parse_date(record["checkedAt"])>=delay

def candidate_queue(posts,records,dt,limit):
    pool=[p for p in posts if due(p,records.get(str(p["id"])),dt)]
    # First cover never measured articles; then refresh the oldest checked.
    pool.sort(key=lambda p: p.get("modified",""),reverse=True)
    pool.sort(key=lambda p: records.get(str(p["id"]),{}).get("checkedAt",""))
    return pool[:limit]

def record(post,saved,urls,reader,dt):
    base={"modified":post.get("modified",""),"checkedAt":stamp(dt)}
    if not urls:return {**base,"status":"no_badge"}
    if len(urls)!=1:return {**base,"status":"multiple_badges"}
    url=urls[0]
    data=reader(url)
    captured=now()
    base.update({"checkedAt":stamp(captured)})
    if data is None:
        # Never retain an ambiguous observation or an opaque badge identifier.
        return {**base,"status":"uncertain"}
    data=dict(data);age=data.pop("ageSeconds")
    sample={**data,"capturedAt":stamp(captured),"observedAt":stamp(captured-timedelta(seconds=age))}
    return {**base,"status":"validated","sample":sample}

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--catalogue",type=Path,required=True)
    parser.add_argument("--cache",type=Path,required=True)
    parser.add_argument("--limit",type=int,default=20,choices=range(1,MAX_BATCH+1),metavar="1..200")
    parser.add_argument("--interval",type=float,default=MIN_DELAY)
    parser.add_argument("--ids",type=int,nargs="*")
    parser.add_argument("--provider-authorized",action="store_true",help="Required: only run with explicit provider permission")
    args=parser.parse_args()
    if not args.provider_authorized:parser.error("explicit provider authorization required")
    if args.interval<MIN_DELAY:parser.error(f"minimum interval {MIN_DELAY} seconds")
    posts=json.loads(args.catalogue.read_text())["posts"]; cache=read_cache(args.cache); records=cache["records"]
    pause=cache.get("pause")
    if pause and (pause.get("code")==403 or now()<parse_date(pause["until"])):
        print("Collection paused after provider denial; no request made.",flush=True);return
    cache.pop("pause",None)
    if args.ids:
        selected=[p for p in posts if p["id"] in args.ids][:args.limit]
    else:selected=candidate_queue(posts,records,now(),args.limit)
    collector=Collector(args.interval)
    counts={}; failures=0
    for start in range(0,len(selected),20):
        batch=selected[start:start+20]
        try:items=collector.posts([p["id"] for p in batch])
        except HTTPError as e:
            if e.code in (403,429,503):
                halt(cache,e);save_atomic(args.cache,cache);print(f"Collection halted: HTTP {e.code}; no retry.",flush=True);return
            raise
        found={p["id"]:p for p in items}
        for p in batch:
            item=found.get(p["id"])
            if item is None:continue
            try:
                # The article's current version, not a possibly older catalog cache.
                r=record(item,records.get(str(p["id"])),badge_urls(item["content"]["rendered"]),collector.badge,now())
            except HTTPError as e:
                if e.code in (403,429,503):
                    print(f"Collection halted: HTTP {e.code}; no retry.",flush=True)
                    halt(cache,e);save_atomic(args.cache,cache);return
                else:
                    failures+=1;records[str(p["id"])]={"modified":item.get("modified",""),"checkedAt":stamp(now()),"status":"unavailable"};save_atomic(args.cache,cache);print(f"Article {p['id']}: HTTP {e.code}; not measured",flush=True)
                    if failures>=3:break
                    continue
            except (ValueError,OSError,subprocess.SubprocessError) as e:
                failures+=1;records[str(p["id"])]={"modified":item.get("modified",""),"checkedAt":stamp(now()),"status":"unavailable"};save_atomic(args.cache,cache);print(f"Article {p['id']}: unreadable; not measured",flush=True)
                if failures>=3:break
                continue
            failures=0;records[str(p["id"])]=r
            counts[r["status"]]=counts.get(r["status"],0)+1
            save_atomic(args.cache,cache)
            print(f"{p['id']}: {r['status']}",flush=True)
        if failures>=3:break
    print(json.dumps(counts),flush=True)

if __name__=="__main__":main()
