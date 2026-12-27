#!/usr/bin/env python3
"""Add the weeks before data.js begins. Run once; update.py handles every week after. Standard library only.

  python scripts/backfill.py --csv full_data.csv --cache DIR

--csv is full/data.csv from huggingface.co/datasets/ronantakizawa/github-top-projects (MIT), itself read from the
Wayback Machine. It holds several lists per day and the first is the daily one: scored that way it picks the same
winner as data.js in 111 of the 113 weeks both cover. Days it lacks are fetched from the Wayback Machine into --cache.
Weeks are added backwards and stop at the first one with fewer than 4 recorded days. Set GITHUB_TOKEN for repo facts.
"""
import argparse, csv, datetime as dt, gzip, json, pathlib, re, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
import update as u

CDX = "https://web.archive.org/cdx/search/cdx?url=github.com/trending&from={}&to={}&output=json&filter=statuscode:200&collapse=timestamp:8&fl=timestamp,original"
REPO = re.compile(r'<h[123](?: class="h3 lh-condensed")?>\s*<a[^>]*?href="/([\w.-]+/[\w.-]+)"')


def get(url, tries=6):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "trending-boxed"}), timeout=60) as r: b = r.read()
            return (gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b).decode("utf-8", "replace")
        except (urllib.error.URLError, TimeoutError, ConnectionError, EOFError) as e:
            if getattr(e, "code", 0) == 404 or i == tries - 1: raise
            time.sleep(8 * 2 ** i)


def first_lists(rows):
    """{day: names} keeping only each day's first list. A new list starts wherever the rank stops rising."""
    out, last, done = {}, {}, set()
    for r in rows:
        d, k = r["date"], int(r["rank"])
        if d in done: continue
        if k <= last.get(d, 0): done.add(d); continue
        last[d] = k; out.setdefault(d, []).append(f"{r['repo_owner']}/{r['name']}")
    return out


def capture(day, stamps, cache):
    """That day's list from the Wayback Machine, or [] if there is no usable capture."""
    f = cache / f"{day}.json"
    if f.exists(): return json.loads(f.read_text(encoding="utf-8"))
    if day not in stamps: return []
    names = REPO.findall(get(f"https://web.archive.org/web/{stamps[day]}id_/https://github.com/trending"))
    f.write_text(json.dumps(names), encoding="utf-8"); time.sleep(1.5)
    return names


def older_weeks(day_list, before):
    monday, out = dt.date.fromisoformat(before) - dt.timedelta(7), []
    while True:
        lists = [l for l in (day_list((monday + dt.timedelta(i)).isoformat()) for i in range(7)) if len(l) >= 10]
        if len(lists) < 4: print(f"{monday}: only {len(lists)} days recorded, stopping"); return out[::-1]
        top = u.score(lists)[:8]; n, p, d, b = top[0]
        w = dict(w=monday.isoformat(), n=n, p=p, d=d, b=b, l="", t="", k=u.topic(n, ""))
        if len(lists) < 7: w["o"] = len(lists)
        w["r"] = [[*x, ""] for x in top[1:]]
        out.append(w); monday -= dt.timedelta(7)


def main():
    a = argparse.ArgumentParser(); a.add_argument("--csv", required=True); a.add_argument("--cache", type=pathlib.Path, required=True)
    o = a.parse_args(); o.cache.mkdir(parents=True, exist_ok=True); weeks = u.load()
    with open(o.csv, encoding="utf-8", newline="") as f: known = first_lists(csv.DictReader(f))
    stamps = {f"{t[:4]}-{t[4:6]}-{t[6:8]}": t for t, _ in json.loads(get(CDX.format(2013, weeks[0]["w"].replace("-", ""))))[1:]}
    old = older_weeks(lambda d: known.get(d) or capture(d, stamps, o.cache), weeks[0]["w"])
    names = sorted({w["n"] for w in old})
    with ThreadPoolExecutor(6) as pool: info = dict(zip(names, pool.map(u.fetch_repo, names)))
    for w in old: u.enrich(w, info[w["n"]])
    u.save(old + weeks, re.search(r'UPDATED="([^"]+)"', u.DATA.read_text(encoding="utf-8"))[1])
    print(f"{len(old)} older weeks added, from {old[0]['w']}; {sum(v is None for v in info.values())} of {len(info)} winners no longer found")


if __name__ == "__main__": main()
