# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- The maze plays itself. The player clears all 246 dots in one lap while four ghosts roam the corridors, and the whole
  round is worked out in advance so they never collide.
- The globe turns up and down as well as sideways.

### Changed

- Banjir Alert Kedah is now a flooded model of Alor Setar: Masjid Zahir, Menara Alor Setar, stilt houses, paddy and
  Gunung Jerai, with rain, a rescue boat and a river that rises and falls. Each phone is a grain on a roof.
- New sound. A slow, deep ocean sits far back, with a whale calling now and then. Rice is heard over it while the
  grains travel, and a moving pointer brushes the rice or swirls the water. A click is a drop of water. Built largely
  from public domain recordings.
- Three projects have a sound of their own: rain and far thunder over the flood, a lounge chime and an airliner overhead
  for DodoFare, and a soft munch in the maze. Showing the auction card plays that game's own number one reveal.
- Clicking or dragging no longer highlights text.

### Fixed

- Coasts that cross the 180° line, and Antarctica, are drawn whole on the globe.

## [0.2.0] - 2026-12-23

New colours, a background that moves, and a smoother page.

### Added

- A batik cloth behind the rice. A fluid simulation carries its dye and wax lines, so it drifts by itself, bends away
  from the pointer, and ripples when you click or scroll. Each chapter has its own motif.
- Dye that soaks from one chapter's colour into the next: a thin wash runs ahead, the dye gathers at its rim, and the
  old wax lines hold out before the new pattern is drawn.
- Case studies grow out of the button that opens them, and shrink back into it.
- A salary slider that stretches when pulled past its ends, and a short pulse on controls when they respond.

### Changed

- New colours, taken from dyed cloth, in place of the flat bright ones.
- New sound: a calm stream, with soft rice only while the grains travel. It no longer follows the pointer.
- Buttons look stamped onto the cloth, and dye soaks in from where the pointer arrives. One main button per project.
- The rice and the dye follow scrolling with a short glide, so a mouse wheel no longer moves them in steps.
- The flood audience choice is one track with three stops, and phones change colour one by one.
- Headings are revealed by a mask, and words slide under the header instead of fading.

### Fixed

- Lag. Scenes are built in a worker, grains are drawn in one call with cheaper shadows, hidden cloth is skipped, and the
  page is measured only when its layout changes.
- The pointer pushed rice beside itself near the edges of the screen, and kept a hole open while it was still.
- A fast pointer left ribs in the rice.
- Letting go of the globe set off a click ripple, and dragging elsewhere turned the globe out of sight.
- On phones, text slid over the rice while leaving the screen.
- The calm area of the pattern jumped halfway between two chapters.
- Rice and cloth reacted to the pointer behind an open case study, and Escape closed it without its animation.

## [0.1.0] - 2026-12-23

First version.

### Added

- A WebGL2 simulation of 132,192 grains of rice, with shadows, pointer and click interaction, and a lighter version
  for phones.
- Nine scenes, most of them drawn from the projects' own data: the name, a price map, an audience map, a globe, salary
  heaps, a hand of cards, a bowl, a maze and a plate of nasi lemak.
- Controls that change the rice: alert audience, monthly salary and a card to turn over.
- Case studies for six projects.
- Optional sound, support for reduced motion, and a plain page for browsers without WebGL2.
- Automatic deployment to GitHub Pages.

[0.2.0]: https://github.com/Faryaan-Khan/portfolio/releases/tag/v0.2.0
[0.1.0]: https://github.com/Faryaan-Khan/portfolio/releases/tag/v0.1.0
