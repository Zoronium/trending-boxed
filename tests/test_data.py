import datetime as dt, io, json, pathlib, re, sys, tempfile, unittest, urllib.error
from unittest import mock
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import backfill as b, update as u


class Data(unittest.TestCase):
    def setUp(self): self.w = u.load()

    def test_weeks_are_consecutive_mondays(self):
        d = [dt.date.fromisoformat(w["w"]) for w in self.w]
        self.assertTrue(all(x.weekday() == 0 for x in d))
        self.assertTrue(all((b - a).days == 7 for a, b in zip(d, d[1:])))

    def test_fields(self):
        scenes = set(re.findall(r"^  (\w+)\(r, \[", (ROOT / "index.html").read_text(encoding="utf-8"), re.M))
        for w in self.w:
            self.assertRegex(w["n"], r"^[\w.-]+/[\w.-]+$"); self.assertIn(w["k"], scenes)
            self.assertTrue(1 <= w["d"] <= 7 and 1 <= w["b"] <= 25 and w["p"] <= 175)
            pts = [w["p"]] + [r[1] for r in w["r"]]
            self.assertEqual(pts, sorted(pts, reverse=True))


class Update(unittest.TestCase):
    def test_score(self):
        self.assertEqual(u.score([["a/a", "b/b"], ["b/b"], ["b/b", "a/a"]]), [["b/b", 74, 3, 1], ["a/a", 49, 2, 1]])

    def test_repeats_within_a_day_count_once(self):
        self.assertEqual(u.score([["a/a", "a/a", "b/b"]]), [["a/a", 25, 1, 1], ["b/b", 24, 1, 2]])

    def archive(self, tmp, days):
        for i in range(days):
            d = dt.date(2030, 1, 7) + dt.timedelta(i); p = pathlib.Path(tmp, "archive", "repository", "2030", d.isoformat()); p.mkdir(parents=True)
            (p / "(null).json").write_text(json.dumps({"list": ["a/agent", "b/b"]})); (p / "rust.json").write_text(json.dumps({"list": ["a/agent"]}))

    def test_adds_a_full_week_only_once_finished(self):
        with tempfile.TemporaryDirectory() as t:
            self.archive(t, 7)
            self.assertEqual(u.new_weeks(t, "2029-12-31", dt.date(2030, 1, 12)), [])
            [w] = u.new_weeks(t, "2029-12-31", dt.date(2030, 1, 13))
            self.assertEqual((w["n"], w["p"], w["d"], w["l"], w["k"]), ("a/agent", 175, 7, "Rust", "robot"))

    def test_short_week_waits_then_is_marked(self):
        with tempfile.TemporaryDirectory() as t:
            self.archive(t, 5)
            self.assertEqual(u.new_weeks(t, "2029-12-31", dt.date(2030, 1, 14)), [])
            self.assertEqual(u.new_weeks(t, "2029-12-31", dt.date(2030, 1, 16))[0]["o"], 5)

    def test_taken_down_repo_is_marked_but_a_rate_limit_is_an_error(self):
        def reply(body): return mock.patch("urllib.request.urlopen", side_effect=urllib.error.HTTPError("", 403, "", {}, io.BytesIO(body)))
        with reply(b'{"message":"Repository access blocked","block":{"reason":"tos","created_at":"2024-10-02T21:36:41Z","html_url":"https://github.com/tos"}}'): self.assertEqual(u.fetch_repo("a/b"), {"down": ["tos", "2024-10-02", "https://github.com/tos"]})
        w = dict(w="2024-01-01", n="a/b", l="", t="x", k="wave", s=5); u.enrich(w, {"down": ["tos", "", ""]}); self.assertNotIn("s", w)
        with reply(b'{"message":"API rate limit exceeded"}'), self.assertRaises(urllib.error.HTTPError): u.fetch_repo("a/b")

    def test_gone_covers_winners_and_runners_up(self):
        weeks = [dict(n="a/won", r=[["b/up", 1, 1, 1, ""], ["c/ok", 1, 1, 1, ""]])]
        with mock.patch.object(u, "missing", return_value=["b/up"]) as m, mock.patch.object(u, "fetch_repo", return_value=None):
            self.assertEqual(u.find_gone(weeks, {"a/won": {"down": ["dmca", "2020-01-01", "x"]}}), {"a/won": ["dmca", "2020-01-01", "x"], "b/up": []})
        m.assert_called_once_with(["b/up", "c/ok"])

    def test_reused_name_gets_no_stars(self):
        w = dict(w="2024-01-01", n="a/b", l="", t="x", k="wave", s=5)
        u.enrich(w, dict(created_at="2025-01-01T00:00:00Z")); self.assertNotIn("s", w)


class Backfill(unittest.TestCase):
    def test_keeps_only_the_first_list_of_a_day(self):
        row = lambda d, k, n: dict(date=d, rank=str(k), repo_owner="o", name=n)
        rows = [row("d1", 1, "a"), row("d1", 2, "b"), row("d1", 1, "weekly"), row("d1", 2, "x"), row("d1", 3, "y"), row("d2", 1, "c")]
        self.assertEqual(b.first_lists(rows), {"d1": ["o/a", "o/b"], "d2": ["o/c"]})

    def test_reads_both_page_layouts(self):
        old = '<h3>\n <a href="/o/a"><span>o / </span>a</a></h3>'; new = '<h1 class="h3 lh-condensed">\n <a data-x="1" href="/o/b">b</a></h1>'
        self.assertEqual(b.REPO.findall(old + new + '<h1><a href="/login">x</a></h1>'), ["o/a", "o/b"])

    def test_stops_at_a_week_with_too_few_days(self):
        names = [f"o/r{i}" for i in range(25)]
        got = b.older_weeks(lambda d: names if d >= "2020-01-08" else [], "2020-01-20")  # five days, then none
        self.assertEqual([(w["w"], w["n"], w.get("o"), len(w["r"])) for w in got], [("2020-01-06", "o/r0", 5, 7), ("2020-01-13", "o/r0", None, 7)])


if __name__ == "__main__": unittest.main()
