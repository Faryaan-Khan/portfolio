<div align="center">

# Faryaan Khan, portfolio

**One simulation of 132,192 grains of rice that rebuilds itself into each of my projects as you scroll, on a batik cloth of flowing dye.**

[![Live site](https://img.shields.io/badge/live-site-1f4c7c?style=flat-square)](https://faryaan-khan.github.io/portfolio/)
[![Deploy](https://img.shields.io/github/actions/workflow/status/Faryaan-Khan/portfolio/deploy.yml?branch=main&label=deploy&style=flat-square)](https://github.com/Faryaan-Khan/portfolio/actions/workflows/deploy.yml)
[![Release](https://img.shields.io/github/v/release/Faryaan-Khan/portfolio?style=flat-square)](https://github.com/Faryaan-Khan/portfolio/releases)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue?style=flat-square)](LICENSE)

[**Open the live site**](https://faryaan-khan.github.io/portfolio/) · [Changelog](CHANGELOG.md)

[![The home page, with the name Faryaan Khan spelled in rice](public/og.jpg)](https://faryaan-khan.github.io/portfolio/)

</div>

Each grain stands for 1,000 of the price records in my
[Nasi Lemak Index](https://github.com/Faryaan-Khan/nasi-lemak-index). As you scroll, the same grains leave one
project and become the next.

| | |
| --- | --- |
| ![Peninsular Malaysia in rice, taller where the basket costs more](docs/screenshots/v0.2.3/nasi-lemak-index.jpg) | ![Rice pouring from the DodoFare globe into the OfferLens heaps](docs/screenshots/v0.2.3/transition.jpg) |
| ![Alor Setar under flood water](docs/screenshots/v0.2.3/banjir-alert.jpg) | ![A steaming bowl for Hawker Ordering](docs/screenshots/v0.2.3/hawker-ordering.jpg) |

## What the rice shows

| Project | Scene | Where the shape comes from |
| --- | --- | --- |
| Nasi Lemak Index | Peninsular Malaysia, each state as tall as its basket is dear | The project's own quarterly price table |
| Banjir Alert Kedah | Alor Setar under flood water, one roof grain per phone alerted | The project's targeting study: 43,900, 16,700 or 770 |
| DodoFare | A globe with flight routes | Routes on the DodoFare dashboard, Natural Earth coastlines |
| OfferLens MY | A salary split into heaps, to scale by volume | The app's payslip rules, run live by the slider |
| Anime Auction Draft | A hand of cards; the middle one turns over | The game's card design |
| Hawker Ordering | A steaming bowl | Drawn in code |
| MazeNavigator | The maze | The board array from the game's source |

## How it works

There is no 3D library. [`src/engine.ts`](src/engine.ts), [`src/shaders.ts`](src/shaders.ts) and
[`src/cloth.ts`](src/cloth.ts) hold a small WebGL2 engine.

1. **Simulation.** Positions and velocities live in two floating-point textures. A fragment shader advances every grain
   each frame: a spring towards its target, drag, a swirling flow field, the pointer and click shockwaves.
2. **Scenes.** [`src/scenes.ts`](src/scenes.ts) turns data and drawings into one target position and colour per grain.
   Most are built in a worker, so scrolling never waits for them.
3. **Transitions.** The line between two chapters' colours is also what moves the rice. A grain switches to its
   next target when the line passes it.
4. **Drawing.** What a grain's corners share, such as its direction, colour and light, is worked out once per grain in a
   small texture pass. All grains are then drawn in one call as two triangles each, shaded as a rounded grain. A shadow
   map lets grains shade each other and the cloth.
5. **Cloth.** A second, smaller fluid simulation carries the dye and the wax pattern. Each chapter's motif is a distance
   function in the shader, so the lines stay sharp however far the dye pulls them.

Phones simulate a quarter of the grains, and slower machines get a lower resolution automatically. With reduced motion
switched on, scenes change without movement. Without WebGL2 the page is plain, readable HTML.

## Run it

```bash
npm install
npm run dev
npm run build
```

`node scripts/build-data.mjs <nasi-lemak-index> <MazeNavigator->` rebuilds `src/data/scenes.json` from checkouts of
those two repositories.

Every pull request is type-checked and built. Pushing to `main` deploys to GitHub Pages.

## Credits

Coastlines are from [Natural Earth](https://www.naturalearthdata.com). Price data is from
[PriceCatcher](https://data.gov.my), KPDN and DOSM, CC BY 4.0. The typefaces are Anybody and Hanken Grotesk, under the
SIL Open Font License. The water, rice, rain, thunder
and aircraft sounds were rendered with [Earshot](https://github.com/Leonxlnx/earshot) from public domain recordings. The
card reveal comes from [Anime Auction Draft](https://github.com/Faryaan-Khan/anime-encheres).

## Licence

[MIT](LICENSE) for the code. The text, screenshots and personal details are mine; please don't reuse them as your own.
