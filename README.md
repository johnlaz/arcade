# arcade
Arcade for Cathy's Neighborhood — a kids' game library that installs as an app and works offline.

**Version:** v10 · LAZLAB Creations · lazlab.io@gmail.com

## Game controllers
Pair a Bluetooth or USB controller, open a game and press any button.

Supported so far: Kart Racer, Slither Munch, Hoppy Dash, Star Smasher, Memory Magic, Dino Jump,
Unicorn Run.

| Control | What it does |
|---|---|
| D-pad / left stick | Move, steer, or move the highlight in menus |
| A | Choose, jump, launch, flip |
| Start | Play / pause |
| Dino Jump / Unicorn Run | Left / right changes path, A or up jumps |
| Memory Magic only | Y new deal, LB / RB change level |

Touching the screen brings the on-screen buttons back.

## Shared layout (`arcade-shell.css`, `arcade-shell.js`)
Gives a game a no-scroll full-screen layout (buttons below in portrait, at the sides in landscape),
a sharply scaled board, and controller support. Usage is described at the top of `arcade-shell.js`.
Kart Racer has its own built-in version.

## Runner games (`runner3d.js`, `runner3d.css`)
Dino Jump and Unicorn Run (both v2.0) share one behind-the-view runner: three lanes, jump, collect, one
power-up, Easy / Medium / Hard. Each game's HTML file holds only its theme: art, colours, obstacles and words.
Touch: swipe or use the ◀ ▶ buttons; tap or ⬆ to jump. Keyboard: arrows or A / D, Space to jump, P to pause.

## Releasing
Bump `VERSION` in `sw.js` and the footer number in `index.html`; add any new shared file to `CORE`.
