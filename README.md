# Trending, boxed

The top GitHub Trending repo of every week since November 2018, as 1990s software boxes on a 3D shelf. Drag to browse, click a box to open it.

## Run it
Open `index.html`, or run `python -m http.server 8000`.

## Deploy
Pushing to `main` runs the tests, then moves the `live` branch. The web server copies `live` every 15 minutes, so a failed test never goes live. The workflow also adds each finished week and refreshes star counts.

To host your own copy, serve `index.html`, `privacy.html`, `consent.js`, `shelf.js`, `data.js` and `fonts/` from any static host, and put your own name, contact, hosting details and PostHog key in `privacy.html` and `consent.js`.

## How a week is won
Each day, first place on the all-languages Trending list earns 25 points, second earns 24, and so on. The most points from Monday to Sunday wins. This is not an official GitHub ranking.

## License
The code is under the [MIT License](LICENSE). The fonts keep their own licence, and repo names and descriptions belong to their owners.

## Credits
Daily lists: [github-trending-archive](https://github.com/antonkomarev/github-trending-archive) (MIT). Before September 2023: [github-top-projects](https://huggingface.co/datasets/ronantakizawa/github-top-projects) (MIT) and the [Wayback Machine](https://web.archive.org). Some historical star counts: [Leko/github-trending-archive](https://github.com/Leko/github-trending-archive). Fonts, self-hosted in `fonts/` under the [SIL Open Font License 1.1](fonts/LICENSE.txt): Familjen Grotesk, Bowlby One, Bungee, Black Ops One, Anton, Righteous and Alfa Slab One. Not affiliated with GitHub.
