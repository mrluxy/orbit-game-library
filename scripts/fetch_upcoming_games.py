#!/usr/bin/env python3
"""Cache public Steam catalogue metadata for the active upcoming list.
No media payloads, download links, accounts, API credentials or tracker data.
"""
import argparse, datetime as dt, html, json, os, re, subprocess, time, unicodedata
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError

BASE='https://fitgirl-repacks.site/wp-json/wp/v2'
UA='OrbitGameLibrary/0.6 (+https://github.com/mrluxy/orbit-game-library; public game metadata)'
VERSION=re.compile(r',\s*(?:v(?:ersion\s*)?\s*\d|build\s+\d|rev\.?\s*\d).*$',re.I)
EDITION=re.compile(r'\s*(?:[:–—-]\s*)?(?:complete|deluxe|ultimate|gold|collector[’\']?s|premium|standard|supporter|anniversary|definitive|extended|super ultimate)\s+edition\s*$',re.I)
PLATFORM=re.compile(r'\s*\((?:switch(?:\s*2)?|ps[345]|xbox[^)]*)\)\s*$',re.I)
def key(s):
    return ''.join(c for c in unicodedata.normalize('NFKD',html.unescape(s)).lower() if c.isalnum())
def cleaned(title):
    return VERSION.sub('',title).strip()
def base_title(title):
    return EDITION.sub('',cleaned(title)).strip(' :–—-')
def choose(title,items):
    exact=key(cleaned(title)); base=key(base_title(title))
    if PLATFORM.search(title):return None
    for target,kind in [(exact,'exact'),(base,'base')]:
        if not target or (kind=='base' and target==exact):continue
        matches={x['id']:x for x in items if type(x.get('id')) is int and x['id']>0 and key(str(x.get('name','')))==target}
        if len(matches)==1:return next(iter(matches.values())),kind
        if len(matches)>1:return None
    return None

def steam_image(url,app):
    if not isinstance(url,str):return None
    u=urlsplit(url)
    if u.scheme!='https' or u.netloc not in ('shared.akamai.steamstatic.com','shared.fastly.steamstatic.com','cdn.akamai.steamstatic.com','cdn.fastly.steamstatic.com','cdn.cloudflare.steamstatic.com','cdn.edgecast.steamstatic.com','store.akamai.steamstatic.com','store.fastly.steamstatic.com') or u.fragment:return None
    if not re.fullmatch(r'/(?:store_item_assets/steam/)?apps/'+str(app)+r'/(?:[a-f0-9]{40}/)?[A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp)',u.path,re.I):return None
    if u.query and not re.fullmatch(r't=\d+',u.query):return None
    return url

def now():return dt.datetime.now(dt.timezone.utc).isoformat()
def age(when):
    try:return (dt.datetime.now(dt.timezone.utc)-dt.datetime.fromisoformat(when)).total_seconds()
    except (ValueError,TypeError):return float('inf')
def compact(s,limit=120):
    return re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]*>','',str(s or '')))).strip()[:limit]
def excerpt(s):
    words=compact(s,1500).split()
    return ' '.join(words[:25])+('…' if len(words)>25 else '')
last=0.0
def read(url):
    global last
    time.sleep(max(0,2.0-(time.monotonic()-last)));last=time.monotonic()
    with urlopen(Request(url,headers={'User-Agent':UA,'Accept':'application/json'}),timeout=15) as r:
        if 'json' not in r.headers.get('Content-Type','').lower():raise ValueError('Not JSON')
        data=r.read(3_000_001)
        if len(data)>3_000_000:raise ValueError('Too large')
        return json.loads(data)
def upcoming():
    posts=read(BASE+'/posts?'+urlencode({'search':'Upcoming Repacks','search_columns[]':'post_title','orderby':'modified','order':'desc','per_page':10,'_fields':'id,slug,title,modified,link'}))
    p=[x for x in posts if re.fullmatch(r'upcoming-repacks(?:-\d+)?',x.get('slug','')) and html.unescape(x.get('title',{}).get('rendered',''))=='Upcoming Repacks']
    if not p:raise ValueError('Upcoming list not found')
    full=read(BASE+'/posts?'+urlencode({'include':p[0]['id'],'per_page':1,'_fields':'id,slug,title,modified,link,content.rendered'}))[0]
    js="import {buildUpcomingSnapshot} from './upcoming.mjs';import fs from 'node:fs';console.log(JSON.stringify(buildUpcomingSnapshot(JSON.parse(fs.readFileSync(0,'utf8')),'"+BASE+"')));"
    return json.loads(subprocess.run(['node','--input-type=module','-e',js],input=json.dumps(full),text=True,capture_output=True,check=True,cwd=Path(__file__).resolve().parents[1]).stdout)
def collect(title):
    if PLATFORM.search(title):return None
    term=base_title(title)
    r=read('https://store.steampowered.com/api/storesearch/?'+urlencode({'term':term,'l':'english','cc':'FR'}))
    selected=choose(title,r.get('items',[]))
    if not selected:return None
    result,kind=selected;app=result['id']
    d=read('https://store.steampowered.com/api/appdetails?'+urlencode({'appids':app,'l':'french','cc':'FR','filters':'basic,genres,categories,developers,publishers,release_date,screenshots,short_description'})).get(str(app),{})
    if not d.get('success'):return None
    g=d.get('data',{})
    if g.get('steam_appid')!=app or g.get('type') not in ('game','dlc') or key(g.get('name',''))!=key(result['name']):return None
    # Retain only public descriptive fields, not complete store markup or media URLs other than still images.
    def strings(values):return [compact(x) for x in values[:8] if isinstance(x,str) and compact(x)]
    shots=[]
    for shot in (g.get('screenshots') or [])[:6]:
        thumb,full=steam_image(shot.get('path_thumbnail'),app),steam_image(shot.get('path_full'),app)
        if thumb and full:shots.append({'thumb':thumb,'full':full})
    header=steam_image(g.get('header_image'),app) or steam_image(result.get('tiny_image'),app)
    return {'appid':app,'name':compact(g['name'],250),'match':kind,'type':g['type'],'cover':header,'screenshots':shots,'genres':strings([x.get('description','') for x in (g.get('genres') or [])]),'developers':strings(g.get('developers') or []),'publishers':strings(g.get('publishers') or []),'release':compact((g.get('release_date') or {}).get('date')),'comingSoon':(g.get('release_date') or {}).get('coming_soon') is True,'excerpt':excerpt(g.get('short_description'))}
def write(path,cache,source):
    out={'version':1,'generatedAt':now(),'sourceModified':source['modified'],'titles':{t:cache[t] for t in source['titles'] if t in cache}}
    tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n');os.replace(tmp,path)
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--output',type=Path,required=True);parser.add_argument('--max-titles',type=int,default=50);args=parser.parse_args()
    path=args.output;source=upcoming()
    try:cache=json.loads(path.read_text()).get('titles',{})
    except (OSError,ValueError):cache={}
    count=0
    for title in source['titles']:
        old=cache.get(title)
        if old and age(old.get('checkedAt')) < (7*86400 if old.get('game') else 86400):continue
        if count>=min(100,max(0,args.max_titles)):break
        try:
            game=collect(title);cache[title]={'checkedAt':now(),'game':game};count+=1
            write(path,cache,source)
            print(count,title,game['appid'] if game else 'no exact match',flush=True)
        except HTTPError as e:
            print('Source HTTP',e.code,'stopping batch',flush=True);break
        except (OSError,ValueError,KeyError,TypeError) as e:
            print('Source unavailable; stopping batch:',type(e).__name__,flush=True);break
    write(path,cache,source)
    print('Matched',sum(bool(x.get('game')) for t,x in cache.items() if t in source['titles']),'of',len(source['titles']),flush=True)
if __name__=='__main__':main()
