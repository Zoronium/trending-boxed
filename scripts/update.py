#!/usr/bin/env python3
"""Append finished weeks to data.js and refresh star counts. Standard library only.

  python scripts/update.py                    clone the archive, add weeks, refresh stars
  python scripts/update.py --archive PATH     use a local clone of the archive
  python scripts/update.py --no-stars         skip the GitHub API

Set GITHUB_TOKEN for the star refresh (one request per winning repo, several hundred; anonymous access allows 60 an hour).
"""
import argparse, collections, datetime as dt, json, os, pathlib, re, subprocess, sys, tempfile, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data.js"
ARCHIVE = "https://github.com/antonkomarev/github-trending-archive"
HEAD = "// Weekly #1 on GitHub Trending (all languages). Source: github.com/antonkomarev/github-trending-archive (MIT). Before 2023-09-11: huggingface.co/datasets/ronantakizawa/github-top-projects (MIT) and the Wayback Machine\n"
LANG = {"c++": "C++", "c#": "C#", "php": "PHP", "html": "HTML", "css": "CSS", "typescript": "TypeScript", "javascript": "JavaScript", "jupyter-notebook": "Jupyter Notebook"}
# First match wins. Each topic is a drawing in SCENE (index.html).
TOPICS = [
    ("guard", r"firewall|security|hack|vpn|proxy|privacy|password|unblock|gfw|pentest|vulnerab|osint|leak|jailbreak|adblock"),
    ("voice", r"voice|speech|audio|music|tts|song|whisper|podcast|transcri"),
    ("lens", r"video|image|photo|camera|diffusion|vision|face|ocr|3d|draw|screenshot|movie|comfy|anim|montage"),
    ("book", r"learn|course|book|awesome|tutorial|roadmap|interview|guide|beginners|lessons|algorithm|curated|list of|university|prompts|cookbook|english|build-your-own|markdown|docs|pdf|notes"),
    ("robot", r"agent|assistant|claude|codex|copilot|skills|robot|autogpt|\bmcp|bot\b"),
    ("chart", r"trading|finance|stock|hedge|market|invest|trend"),
    ("planet", r"llm|model|gpt|llama|deepseek|inference|transformer|neural|\bai\b|\bml\b|grok"),
    ("term", r"terminal|\bcli\b|shell|editor|ide\b|compiler|language|runtime|code"),
    ("city", r"server|cloud|self-host|platform|database|deploy|docker|kubern|system|desktop|\bos\b|home"),
]


def topic(name, text):
    s = f"{name} {text}".lower()
    return next((k for k, rx in TOPICS if re.search(rx, s)), "wave")


def clean(s):
    s = re.sub(r":[a-z_]+:|[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200d]", "", s or "")
    s = re.sub(r"\s+", " ", s).strip(" -|")
    return s if len(s) <= 190 else s[:187].rsplit(" ", 1)[0] + "..."


def lang_name(slug):
    return LANG.get(slug, slug.title()) if slug else ""


def load():
    lines = DATA.read_text(encoding="utf-8").splitlines()
    return [json.loads(l.rstrip(",")) for l in lines if l.startswith("{")]


def load_gone():
    m = re.search(r"^const GONE=(.*);$", DATA.read_text(encoding="utf-8"), re.M)
    return json.loads(m[1]) if m else {}


def save(weeks, today, gone=None):
    gone = json.dumps(load_gone() if gone is None else gone, ensure_ascii=False, separators=(",", ":"), sort_keys=True).replace("<", "\\u003c")
    rows = ",\n".join(json.dumps(w, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c") for w in weeks)
    DATA.write_text(f'{HEAD}const UPDATED="{today}";\nconst GONE={gone};\nconst WEEKS=[\n{rows}\n];\n', encoding="utf-8", newline="\n")


def score(lists):
    """Daily ranked lists -> [[repo, points, days, best rank]], best first. Rank 1 is worth 25 points."""
    t = {}
    for names in lists:
        for i, n in enumerate(list(dict.fromkeys(names))[:25]):  # the archive repeats some repos on a few days
            x = t.setdefault(n, [0, 0, 99])
            x[0] += 25 - i; x[1] += 1; x[2] = min(x[2], i + 1)
    return [[n, *v] for n, v in sorted(t.items(), key=lambda k: (-k[1][0], k[1][2], k[0]))]


def read_day(repo, day):
    """The all-languages list for a day, plus a guess at each repo's language from the per-language lists."""
    folder, names, langs = pathlib.Path(repo) / "archive" / "repository" / str(day.year) / day.isoformat(), [], {}
    if folder.is_dir():
        for f in sorted(folder.glob("*.json")):
            got = json.loads(f.read_text(encoding="utf-8"))["list"]
            if f.stem == "(null)": names = got
            else:
                for n in got: langs.setdefault(n, f.stem)
    return names, langs


def fetch_repo(name):
    """Current facts for a repo. The API follows renames. None if it is gone, {"down": [reason, date, notice]} if GitHub removed it."""
    req = urllib.request.Request(f"https://api.github.com/repos/{name}", headers={"Accept": "application/vnd.github+json", "User-Agent": "trending-boxed"})
    if os.getenv("GITHUB_TOKEN"): req.add_header("Authorization", "Bearer " + os.environ["GITHUB_TOKEN"])
    try:
        with urllib.request.urlopen(req, timeout=30) as r: return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 404: return None
        body = e.read()
        if e.code == 451 or e.code == 403 and b"access blocked" in body:  # any other 403 is a rate limit
            b = json.loads(body).get("block") or {}; return {"down": [b.get("reason") or "", (b.get("created_at") or "")[:10], b.get("html_url") or ""]}
        raise


def enrich(w, info):
    end = (dt.date.fromisoformat(w["w"]) + dt.timedelta(6)).isoformat()
    if not info or "down" in info or info["created_at"][:10] > end:  # gone, or a newer repo that reused the name
        for k in ("s", "c", "a"): w.pop(k, None)
        return
    w.update(s=info["stargazers_count"], c=info["created_at"][:10], a=int(info["archived"]))
    w["l"] = info["language"] or w["l"]
    if not w["t"]:
        w["t"] = clean(info["description"]); w["k"] = topic(w["n"], w["t"])
    if info["full_name"].lower() != w["n"].lower(): w["f"] = info["full_name"]
    else: w.pop("f", None)


def missing(names):
    """The names GitHub no longer shows. GraphQL answers 100 repos per request and follows renames."""
    out = []
    for i in range(0, len(names), 100):
        part = names[i:i + 100]; ask = " ".join("r%d:repository(owner:%s,name:%s){id}" % (j, *map(json.dumps, n.split("/"))) for j, n in enumerate(part))
        req = urllib.request.Request("https://api.github.com/graphql", json.dumps({"query": "{" + ask + "}"}).encode(), {"Authorization": "Bearer " + os.environ["GITHUB_TOKEN"], "User-Agent": "trending-boxed"})
        with urllib.request.urlopen(req, timeout=60) as r: got = json.load(r)["data"]
        out += [n for j, n in enumerate(part) if got[f"r{j}"] is None]
    return out


def find_gone(weeks, info):
    """{repo: [reason, date, notice]} for every listed repo no longer on GitHub. [] means deleted or private."""
    rest = missing(sorted({r[0] for w in weeks for r in w["r"]} - set(info)))
    seen = {**info, **{n: fetch_repo(n) for n in rest}}
    return {n: i["down"] if i else [] for n, i in seen.items() if not i or "down" in i}


def new_weeks(repo, after, today):
    monday, out = dt.date.fromisoformat(after) + dt.timedelta(7), []
    while monday + dt.timedelta(6) <= today:
        days = [read_day(repo, monday + dt.timedelta(i)) for i in range(7)]
        lists, langs = [d[0] for d in days if d[0]], {}
        for d in days: langs.update(d[1])
        late = (today - monday).days - 6
        if len(lists) < 7 and (late < 3 or len(lists) < 4):  # wait for late days; never crown a week on under four
            print(f"{monday}: only {len(lists)} of 7 days, not added"); break
        top = score(lists)[:8]; n, p, d, b = top[0]
        w = dict(w=monday.isoformat(), n=n, p=p, d=d, b=b, l=lang_name(langs.get(n)), t="", k=topic(n, ""))
        if len(lists) < 7: w["o"] = len(lists)
        w["r"] = [[*x, lang_name(langs.get(x[0]))] for x in top[1:]]
        out.append(w); print(f"{monday}: {n} with {p} points"); monday += dt.timedelta(7)
    return out


def main():
    a = argparse.ArgumentParser(); a.add_argument("--archive"); a.add_argument("--no-stars", action="store_true"); a.add_argument("--today", type=dt.date.fromisoformat, default=dt.datetime.now(dt.timezone.utc).date())
    o = a.parse_args(); weeks = load()
    with tempfile.TemporaryDirectory() as tmp:
        repo = o.archive or tmp
        if not o.archive: subprocess.run(["git", "clone", "-q", "--depth", "1", ARCHIVE, tmp], check=True)
        added = new_weeks(repo, weeks[-1]["w"], o.today)
    weeks += added; gone = None; stamp = re.search(r'UPDATED="([^"]+)"', DATA.read_text(encoding="utf-8"))[1]
    if not o.no_stars:
        info = {n: fetch_repo(n) for n in sorted({w["n"] for w in weeks})}
        if sum(v is None for v in info.values()) > len(info) * .3: sys.exit("Over 30% of repos came back missing. Nothing written.")
        for w in weeks: enrich(w, info[w["n"]])
        stamp = o.today.isoformat()
        if os.getenv("GITHUB_TOKEN"): gone = find_gone(weeks, info)
    save(weeks, stamp, gone); print(f"{len(added)} added, {len(weeks)} weeks in total")


if __name__ == "__main__": main()
