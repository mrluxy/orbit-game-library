"""Fetch the official public Steam chart and public catalogue metadata only.
No downloads, tracker requests, image scraping, visitor tracking or API keys.
"""
import argparse
import concurrent.futures
import json
import re
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

CATALOG = "https://fitgirl-repacks.site/wp-json/wp/v2/posts"
CHART = "https://store.steampowered.com/charts/mostplayed?l=english"
FIELDS = "id,title,date,modified,categories,tags"
lock = threading.Lock()
last_request = 0.0


def fetch(url, limit=3_000_000):
    global last_request
    with lock:
        time.sleep(max(0, 1.0 - (time.monotonic() - last_request)))
        last_request = time.monotonic()
    req = urllib.request.Request(url, headers={"User-Agent": "OrbitGameLibrary/0.5.1 (+https://github.com/mrluxy/orbit-game-library; public metadata)", "Accept-Language": "en"})
    with urllib.request.urlopen(req, timeout=30) as r:
        if urllib.parse.urlsplit(r.url).hostname != urllib.parse.urlsplit(url).hostname:
            raise ValueError("Unexpected redirect")
        data = r.read(limit + 1)
        if len(data) > limit:
            raise ValueError("Response exceeds limit")
        return data, r.headers


def steam_chart(html):
    match = re.search(r'<script[^>]*id="valve-ssr-data"[^>]*>(.*?)</script>', html, re.S)
    if not match:
        raise ValueError("Missing Steam chart data")
    outer = json.loads(match.group(1))
    queries = json.loads(outer["renderContext"]["queryData"])["queries"]
    charts = [q["state"] for q in queries if q.get("queryKey") == ["ChartsMostPlayedByConcurrent"]]
    if len(charts) != 1:
        raise ValueError("Missing concurrent chart")
    rank_rows = charts[0]["data"]["rgRanks"]
    names = {}
    for q in queries:
        d = q.get("state", {}).get("data")
        if isinstance(d, dict) and q.get("queryKey", [None])[0] == "StoreItem" and d.get("appid") and d.get("name"):
            names[d["appid"]] = d["name"]
    out = []
    for row in rank_rows:
        appid = row["itemKey"]["appid"]
        rank, players, peak = row["nRank"], row["nConcurrentInGame"], row["nPeakInGame"]
        if not all(type(v) is int and v >= 0 for v in (appid, rank, players, peak)) or not isinstance(names.get(appid), str):
            raise ValueError("Invalid chart record")
        out.append({"appid": appid, "name": names[appid], "rank": rank, "players": players, "peak24h": peak})
    if len(out) != 100 or sorted(x["rank"] for x in out) != list(range(1,101)) or len({x["appid"] for x in out}) != 100:
        raise ValueError("Incomplete Steam chart")
    return {"observedAt": datetime.fromtimestamp(charts[0]["dataUpdatedAt"]/1000, timezone.utc).isoformat(), "games": out}


def catalogue_page(page, modified_after=None):
    params = {"per_page": 100, "page": page, "orderby": "id", "order": "asc", "_fields": FIELDS}
    if modified_after:
        params["modified_after"] = modified_after
    raw, headers = fetch(CATALOG + "?" + urllib.parse.urlencode(params))
    data = json.loads(raw)
    if not isinstance(data, list) or not all(isinstance(x, dict) and type(x.get("id")) is int and "title" in x for x in data):
        raise ValueError("Invalid catalogue response")
    return data, int(headers["X-WP-TotalPages"]), int(headers["X-WP-Total"])


def catalogue(cache):
    now = datetime.now(timezone.utc)
    old = {}
    try:
        old = json.loads(cache.read_text())
    except (OSError, ValueError):
        pass
    full = not old or now - datetime.fromisoformat(old["fullAt"]) > timedelta(days=7)
    since = None if full else (datetime.fromisoformat(old["checkedAt"]) - timedelta(days=2)).replace(tzinfo=None).isoformat(timespec="seconds")
    first, pages, total = catalogue_page(1, since)
    if pages > 120:
        raise ValueError("Catalogue size exceeded bound")
    combined = {} if full else {p["id"]: p for p in old["posts"]}
    combined.update({p["id"]: p for p in first})
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        for i, (posts, _, _) in enumerate(pool.map(lambda p: catalogue_page(p, since), range(2, pages+1)), 2):
            combined.update({p["id"]: p for p in posts})
            if i % 10 == 0:
                print(f"Catalogue: {i}/{pages}", flush=True)
    if full and len(combined) != total:
        raise ValueError("Catalogue changed during scan; retry instead of publishing incomplete snapshot")
    result = {"checkedAt": now.isoformat(), "fullAt": now.isoformat() if full else old["fullAt"], "posts": list(combined.values())}
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--chart", type=Path, required=True)
    args = parser.parse_args()
    chart = steam_chart(fetch(CHART)[0].decode("utf-8"))
    data = catalogue(args.cache)
    args.cache.write_text(json.dumps(data, ensure_ascii=False, separators=(",",":"))+"\n")
    args.chart.write_text(json.dumps(chart, ensure_ascii=False, separators=(",",":"))+"\n")
    print(f"{len(data['posts'])} catalogue articles, {len(chart['games'])} verified Steam chart rows")


if __name__ == "__main__":
    main()
