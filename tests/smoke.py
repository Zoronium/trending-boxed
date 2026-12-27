"""Drives the real page in Chromium. pip install playwright && playwright install chromium
Runs everything, or only the parts named: no-preference, reduce, pages (so they can run side by side)."""
import datetime, json, pathlib, re, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "index.html").as_uri()
LOCAL = ("file:", "data:", "blob:")
STATE = "[document.querySelector('#name .vh, #name')?.textContent, location.hash, document.body.className]"

with sync_playwright() as p:
    b = p.chromium.launch(); errors = []; sent = []
    run = sys.argv[1:] or ["no-preference", "reduce", "pages"]; assert {*run} <= {"no-preference", "reduce", "pages"}, run
    for reduced in [r for r in run if r != "pages"]:
        g = b.new_context(viewport=dict(width=1100, height=720), reduced_motion=reduced).new_page()
        g.on("pageerror", lambda e: errors.append(str(e)))
        g.on("request", lambda r: sent.append(r.url))
        def at(h): g.wait_for_timeout(1600); s = g.evaluate(STATE); assert s[1] == "#w-" + h, (reduced, h, s)
        g.goto(URL + "#w-2024-02-26"); at("2024-02-26")
        if reduced == "reduce": # animations can be turned on by hand, and off again
            g.click("#move"); g.wait_for_timeout(500); assert g.locator(".fresh").count() > 0, "the opening did not play"
            at("2024-02-26"); g.mouse.move(550, 280); g.wait_for_timeout(500); assert g.evaluate("document.querySelector('#cur').className") == "say hot"
            g.click("#motion"); at("2024-02-26"); assert g.locator("#move").is_visible() and g.evaluate("localStorage.length") == 0, "animations did not turn off"
        else: assert not g.locator("#move, #motion >> visible=true").count(), "the motion switch is only for devices that ask for less"
        g.mouse.move(550, 280); g.wait_for_timeout(700); custom = reduced == "no-preference"
        assert g.evaluate("[getComputedStyle(document.querySelector('.main')).cursor, getComputedStyle(document.querySelector('#cur')).opacity, document.querySelector('#cur').className]") == (["none", "1", "say hot"] if custom else ["pointer", "0", ""]), "custom cursor"
        assert g.evaluate("[...document.querySelectorAll('.me a')].map(a => a.href + (a.offsetWidth >= 44))") == ["https://github.com/Zoroniumtrue", "https://advaitjain.com/true"], "profile links"
        g.click("#info"); assert "different winners" in g.inner_text("#facts"); assert g.evaluate("getComputedStyle(document.querySelector('#done')).cursor") == "pointer"; g.keyboard.press("Escape"); g.wait_for_timeout(400)
        g.click("#next"); at("2024-03-04")
        assert g.locator(".fresh").count() == 0, "a cover never finished printing"
        g.keyboard.press("ArrowLeft"); at("2024-02-26")
        g.fill("#date", "2024-07-11"); at("2024-07-08")
        g.mouse.move(550, 280); g.mouse.down(); g.mouse.move(420, 280, steps=12); g.wait_for_timeout(150); g.mouse.up(); g.wait_for_timeout(1500)
        assert g.evaluate("location.hash") > "#w-2024-07-08", "drag did not move the shelf"
        order = g.evaluate("""new Promise(r => { const seen = [], n = document.querySelector('.main'); document.querySelector('#open').click(); const t = performance.now();
          (function f() { for (const k of ['seal', 'lid', 'wing', 'pop', 'shut']) if (n[k] > .5 && !seen.includes(k)) seen.push(k); seen.length < 5 && performance.now() - t < 6000 ? requestAnimationFrame(f) : r([seen.join(), performance.now() - t]); })(); })""")
        assert order[0] == "seal,lid,wing,pop,shut" and (reduced == "reduce" or 1200 < order[1] < 4500), f"the box must open step by step: {order}"
        g.wait_for_timeout(900); assert g.evaluate("document.body.className") == "opened"
        assert g.locator(".main.unboxed .gift").is_visible(), "box did not open"
        crushed = g.evaluate("""new Promise(r => { let bad = 0; const t = performance.now(); document.querySelector('#close').click();
          (function f() { const n = document.querySelector('.main'); if (n.pop > .2 && n.lid < .8) bad++; performance.now() - t < 1200 ? requestAnimationFrame(f) : r(bad); })(); })""")
        assert crushed == 0, "the lid shut on the disk"
        assert g.evaluate("""[...document.querySelectorAll('.item')].map(n => [Math.abs(n.dataset.i - document.querySelector('#scrub').value), +n.style.zIndex])
          .sort((a, b) => a[0] - b[0]).every((x, i, l) => !i || x[1] <= l[i - 1][1])"""), "a far box is painted over a nearer one"
        assert g.evaluate("document.body.className") == ""
        g.click("#all"); g.fill("#find", "ollama"); g.click("#rows button"); g.wait_for_timeout(1500)
        assert "ollama" in g.evaluate(STATE)[0].lower()
        # Parental check, on a week whose winner is explicit and was removed by GitHub
        leak = "/deepnude/i.test(document.documentElement.innerText + document.querySelector('#scrub').getAttribute('aria-valuetext'))"
        g.goto(URL + "#w-2019-07-01"); g.wait_for_timeout(2200); g.click("#open"); g.wait_for_timeout(1500)
        assert not g.evaluate(leak) and "Explicit title*" in g.inner_text("#body"), "an explicit name shows before the check"
        g.click("[data-gate]"); g.fill("#born", f"{datetime.date.today().year - 10}-01-01"); g.click("#gate .btn >> nth=0")
        assert "18 or over" in g.inner_text("#no") and not g.evaluate(leak), "a child got through"
        g.fill("#born", "1980-01-01"); g.click("#gate .btn >> nth=0"); g.wait_for_timeout(1800); text = g.inner_text("#body")
        assert "open-deepnude*" in text and "terms of service" in text, "the name or the reason is missing"
        assert g.locator("#body a[href*=deepnude i]").count() == 0, "a removed repo must be named, not linked"
        g.click("#close"); g.wait_for_timeout(1800); g.click("#adult"); g.wait_for_timeout(1500); assert not g.evaluate(leak), "titles did not hide again"
        idle = g.evaluate("new Promise(r => { let n = 0; const o = requestAnimationFrame; window.requestAnimationFrame = f => { n++; return o(f); }; setTimeout(() => r(n), 800); })")
        assert idle == 0, f"animation loop still running when idle ({idle} frames)"
        for w, h in ((1280, 800), (900, 700), (390, 844), (360, 740)):
            g.set_viewport_size(dict(width=w, height=h)); g.wait_for_timeout(600)
            assert g.evaluate("document.querySelector('.main .cover').getBoundingClientRect().bottom - document.querySelector('.cap').getBoundingClientRect().top") <= 6, f"the title covers the box at {w}x{h}"
        assert g.evaluate("document.documentElement.scrollWidth") <= 360, "sideways scroll on a phone"
    if "pages" in run:
        g = b.new_context(viewport=dict(width=360, height=740), java_script_enabled=False).new_page()
        g.on("request", lambda r: sent.append(r.url))
        g.goto((ROOT / "privacy.html").as_uri()); g.wait_for_timeout(1000)
        assert g.evaluate("document.documentElement.scrollWidth") <= 360, "sideways scroll on the privacy page"
        # Visitor counts, with a made-up key and PostHog replaced by a stub
        c = b.new_context(viewport=dict(width=360, height=740)); posts = []
        code = (ROOT / "consent.js").read_text(encoding="utf-8"); key = re.search(r"const PH = '(.*?)'", code)[1]
        c.route("**/consent.js", lambda r: r.fulfill(body=code.replace(key, "phc_test"), content_type="text/javascript"))
        c.route("https://eu.i.posthog.com/**", lambda r: (posts.append(r.request.post_data_json), r.fulfill(status=200, body="{}", headers={"access-control-allow-origin": "*"})))
        g = c.new_page(); g.on("pageerror", lambda e: errors.append(str(e)))
        stored = "JSON.stringify([{...localStorage}, {...sessionStorage}])"
        def box(week): g.goto("about:blank"); g.goto(URL + "#w-" + week); g.wait_for_timeout(700); g.evaluate("document.querySelector('#open').click()"); g.wait_for_timeout(500)
        box("2024-07-08"); assert not posts and g.evaluate(stored) == "[{},{}]", "something was sent or stored before a choice"
        assert g.evaluate("(([a, b]) => a.offsetWidth > 60 && a.offsetHeight === b.offsetHeight && getComputedStyle(a).background === getComputedStyle(b).background)([...document.querySelectorAll('#ask button')])"), "Decline must be as easy as Accept"
        g.click("#ask [data-stats=no]"); box("2024-07-08"); assert not posts and g.locator("#ask").count() == 0, "declining was not respected"
        g.goto((ROOT / "privacy.html").as_uri()); g.click("[data-stats=yes]"); g.wait_for_timeout(300); assert [x["event"] for x in posts] == ["$pageview"], posts
        box("2024-07-08"); box("2019-07-01"); assert [x["event"] for x in posts[1:]] == ["$pageview", "box opened", "$pageview"], posts
        assert posts[2]["properties"]["week"] == "2024-07-08" and not re.search("2019-07-01|deepnude|#w", json.dumps(posts), re.I), "an explicit title was reported"
        assert len({x["distinct_id"] for x in posts}) == 1 and re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}", posts[0]["distinct_id"]), posts[0]
        n = len(posts); g.goto((ROOT / "privacy.html").as_uri()); g.wait_for_timeout(300); g.click("[data-stats=no]"); box("2024-07-08")
        assert len(posts) == n + 1 and "visit" not in g.evaluate(stored), "withdrawing did not stop the counting"
    away = [u for u in sent if not u.startswith(LOCAL)]
    assert sent and not away, f"requests leave the site without consent: {away}"
    assert not errors, errors
    b.close(); print("smoke test passed")
