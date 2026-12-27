# Trending, boxed

A static site that shows the top GitHub Trending repo of each week as a 1990s software box on a 3D shelf. No framework, no build step, no runtime dependencies. Keep it that way unless asked.

## Commands
- Run: `python -m http.server 8000`, or just open `index.html`
- Test data and updater: `python -m unittest discover tests`
- Test the page: `python tests/smoke.py` (needs Playwright with Chromium). Name parts to run them side by side: `no-preference`, `reduce`, `pages`
- Update data: `python scripts/update.py` (set `GITHUB_TOKEN`; `--no-stars` skips the API)

## Files
- `index.html`: markup, CSS, and the box itself (`PAL` palettes, `FACE` title fonts, `SCENE` cover art, `gift` disk, `make()`)
- `shelf.js`: the engine. Position, input, timeline, index, detail view, all motion
- `privacy.html`: the privacy notice. Plain HTML, works without JavaScript; only the Accept and Decline buttons need it
- `consent.js`: visitor counts and the consent choice, on both pages. `stat(event, props)` does nothing unless the visitor accepted
- `fonts/`: self-hosted woff2 files, `fonts.css` (linked from both pages) and their OFL licence
- `data.js`: generated. Never edit by hand; one JSON object per line, which `update.py` relies on
- `scripts/update.py`: weekly scoring, topic matching, star refresh
- `scripts/backfill.py`: one-off, added the weeks before September 2023. Not part of the regular update
- `.github/workflows/site.yml`: updates data twice a week, tests, then moves the `live` branch. The owner's server (Caddy, over SSH as `coolify`) copies `live` every 15 minutes with `/opt/projects/caddy/gittrend-update`, run by `gittrend.timer`. That script also adds `?v=<commit>` to the script and font links, because Cloudflare lets browsers keep them for 4 hours

## Data fields (`WEEKS`)
`w` Monday, `n` owner/repo at the time, `p` points, `d` days listed, `b` best daily rank, `l` language, `t` description, `k` topic (a key of `SCENE`), `s` stars now, `h` stars that week, `c` created, `a` archived, `f` current name if renamed, `o` days recorded if under 7, `r` runners-up as `[repo, points, days, best, language]`. Before 2023-09-11 there is no `h`, runner-up languages are empty, and `l` and `t` are today's, from the GitHub API.

`GONE` maps every listed repo no longer on GitHub to `[reason, date, notice]`, or `[]` if it was deleted or made private. The page names these with a `*` and never links them.

Explicit titles: `ADULT` in `shelf.js` matches names and descriptions. Until the visitor passes the age check, `repo()` and `owner()` return stand-ins and the box is a brown parcel, so always use those, never `w.n`, for text on screen. It is a deterrent only: the names are in `data.js`.

"Winner" is our own score (25 points for rank 1 on a day, 24 for rank 2...), not a GitHub ranking. Keep that explained on the page.

## Privacy
- No third-party requests before the visitor presses Accept, and only to PostHog's EU host after. Fonts, scripts and images come from this site only; the smoke test checks this.
- Never load PostHog's own script, send `location.hash`, or report a week that matches `ADULT`. Accept and Decline stay equally easy.
- The Caddy block for this site has no visitor log and a strict Content-Security-Policy. `privacy.html` names the server's host and place, and Cloudflare, which proxies the domain; change them together. The `email_off` comments there stop Cloudflare from replacing the address with a script.
- PostHog keeps IP addresses, by the owner's choice. The consent notice and `privacy.html` say so; change them together with that project setting.
- Update `privacy.html` (and its "Last updated" date) whenever something is stored, sent, or loaded from elsewhere.
- `ADD YOUR NAME` and `ADD A CONTACT` in `privacy.html` and `ADD YOUR POSTHOG KEY` in `consent.js` are for the owner to fill in. The workflow will not deploy while any is there. Without a key there is no banner and nothing is sent.

## Motion
- One `frame()` loop drives everything from springs. Shared ones are in `step()`: `pos`, `open`, `sway` (rocking after a stop), `mark` (timeline marker). Each box owns `seal`, `lid`, `wing`, `pop` and `shut` in `part()`. Physics runs in fixed 120 Hz steps.
- Opening is a sequence, not a timeline: `aims()` makes each part wait for the one before (box, seal, lid, side flaps, disk, shutter) and reverses it on close, 1.7 times quicker. Tune it there, never with delays.
- Boxes pivot on their base and rise by `up` (a fraction of H). The shadow reads `--up` and stays on the shelf, so lift boxes with `up`, not `y`.
- Movement has weight, controls do not: no overshoot on buttons, dialogs or text.
- The loop must stop when idle. `settle()` and `quiet()` decide that, so add any new spring to one of them. The smoke test checks this.
- Opening: `fall()` drops plain cardboard boxes, `blank()` then prints each cover by sliding `.raw` down, and the timeline grows. It plays once, from `born`.
- Custom cursor (`follow()`, `offer()`): the dot is the exact pointer, only the ring trails. Mouse only, off under reduced motion; fields and dialogs keep the normal cursor.
- One-off effects (letters, burst, detail list) use CSS keyframes, transitions or `play()`. The falling entrance is `fall()`.
- Everything is off under `prefers-reduced-motion` unless the visitor presses "Turn on animations" (`motion=on` in local storage). The script at the top of `index.html` decides and sets the class `still`; use that class or the `still` flag, never the media query.
- `.item` opacity below 1 flattens its 3D, so boxes fade through `--fade` on each side instead.
- Only about 25 boxes exist in the DOM at once.

## Gotchas
- Boxes do not share a 3D space (`#stage` clips), so `frame()` sets `z-index` by distance. Without it, far boxes cover the spines on the right.
- The timeline is one canvas, drawn in `timeline()`. On narrow screens several weeks share a bar.
- Titles are sized by measuring text, so fonts must load first (`faces`, then a redraw).
- `#front` sits over the shelf with `pointer-events: none`; new controls in it need `pointer-events: auto`.
- Repo names and descriptions are untrusted text. Put them through `esc()`.
- Don't use GitHub's logo or real product box art on the boxes or as branding. The one GitHub mark is the owner's profile link (`.me`), by the owner's choice.

## Ideas not built
Floppy-disk theme as a switch; share image per week; sound; weeks before November 2018 (the Wayback Machine has under 4 days for most of them, so it needs a "lost week" box).
