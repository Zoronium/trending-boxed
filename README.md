# Trending, boxed

The top GitHub Trending repo of every week since November 2018, as 1990s software boxes on a 3D shelf. Drag to browse, click a box to open it.

## Run it
Open `index.html`, or run `python -m http.server 8000`.

## Deploy
1. Push to a GitHub repo with `main` as the default branch.
2. In Settings > Pages, set the source to **GitHub Actions**.
3. Fill in the name and contact in `privacy.html` and the public PostHog project key (`phc_...`) in `consent.js`. The deploy stops until you do.
4. For your own domain, enter it in Settings > Pages, then add a `CNAME` record from the subdomain to `<user>.github.io`.

The workflow adds each finished week and refreshes star counts.

## How a week is won
Each day, first place on the all-languages Trending list earns 25 points, second earns 24, and so on. The most points from Monday to Sunday wins. This is not an official GitHub ranking.

## Credits
Daily lists: [github-trending-archive](https://github.com/antonkomarev/github-trending-archive) (MIT). Before September 2023: [github-top-projects](https://huggingface.co/datasets/ronantakizawa/github-top-projects) (MIT) and the [Wayback Machine](https://web.archive.org). Some historical star counts: [Leko/github-trending-archive](https://github.com/Leko/github-trending-archive). Fonts, self-hosted in `fonts/` under the [SIL Open Font License 1.1](fonts/LICENSE.txt): Familjen Grotesk, Bowlby One, Bungee, Black Ops One, Anton, Righteous and Alfa Slab One. Not affiliated with GitHub.
