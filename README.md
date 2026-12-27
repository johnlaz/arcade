# arcade
Arcade for Cathy's Neighborhood — a kids' game library that installs as an app and works offline.

**Version:** v26 · LAZLAB Creations · lazlab.io@gmail.com

## Game controllers
Pair a Bluetooth or USB controller, open a game and press any button.

All 35 built-in games work with a controller, and so does the menu. (Wiggle Room, Marble Games,
Domino Studio and Laz Links are separate apps with their own controls.)

On the menu: D-pad / stick moves between games, LB / RB jump between sections, A opens the game.
The menu also reopens at the spot you left.

| Control | What it does |
|---|---|
| D-pad / left stick | Move, steer, or move the highlight in menus |
| A | Choose, jump, launch, flip |
| Start | Play / pause |
| Dino Jump / Unicorn Run | Left / right changes path, A or up jumps |
| Scoop Rush | D-pad picks a tub, A adds it to the cone |
| Memory Magic only | Y new deal, LB / RB change level |
| Paint by Number | D-pad moves, hold A to paint, LB / RB change colour, Y picks a picture |
| Connect the Stars | D-pad picks a star, A connects, LB / RB change sky |
| Fish Tank | D-pad picks, A buys, Y feeds |
| Beat Tap | Lanes left to right: ◀ ▲ Y A |
| Block Bash | D-pad slides, A spins, B slams, Y holds, LB freezes |
| Star Blaster | Stick or D-pad flies, hold A to fire |
| Maze Runner | D-pad walks, Y picks a new maze |
| Barrel Bash | D-pad or stick walks and climbs, A jumps |
| Space Explorer | Stick flies, LB / RB pick a planet, A goes there, B closes a card, Y reads aloud |
| Chick Fling / Sling Birds | Stick or D-pad aims, A flings (A again in the air for special birds), Y opens levels |

Touching the screen brings the on-screen buttons back.

## Shared layout (`arcade-shell.css`, `arcade-shell.js`)
Gives a game a no-scroll full-screen layout (buttons below in portrait, at the sides in landscape),
a sharply scaled board, and controller support. Usage is described at the top of `arcade-shell.js`.
Kart Racer has its own built-in version.

## Runner games (`runner3d.js`, `runner3d.css`)
Dino Jump and Unicorn Run (both v2.0) share one behind-the-view runner: three lanes, jump, collect, one
power-up, Easy / Medium / Hard. Each game's HTML file holds only its theme: art, colours, obstacles and words.
Touch: swipe or use the ◀ ▶ buttons; tap or ⬆ to jump. Keyboard: arrows or A / D, Space to jump, P to pause.

## Scoop Rush (`icecream.html`, v2.0)
Each customer shows an order. Tap the tubs from the bottom scoop to the top, then the topping.
Easy has no timer and shows hints; Medium and Hard add patience bars and three hearts. Finish the day to
move to the next, with taller orders. Keyboard: number keys pick tubs, P pauses.

## Barrel Bash (`barrelbash.html`, v2.0)
Climb the treehouse and rescue the kitten while a raccoon rolls barrels down. Jump a barrel for a bonus;
the boxing glove lets you bash them for a few seconds. Easy has two ladders per floor and barrels stay on
the floors; Medium and Hard barrels sometimes roll down ladders. Keyboard: arrows or WASD, Space jumps.

## Space Explorer (`spaceexplorer.html`, v2.0)
Fly a rocket around the Sun, the eight planets and the Moon (tap a planet, drag, or use a controller).
Each stop has three facts, one question and a badge; missions give clues such as "Find the Red Planet".
"Read to me" speaks the card where the device has a voice. Badges are saved on the device.

## Screen size
Games are sized from the smallest height the browser reports (`--app-h`, set in `arcade-shell.js` and
`kart-race.html`), because some Android installs report a page taller than the visible screen. Do not add
`viewport-fit=cover`; it lets Android draw the page under the system buttons. `screen-check.html` shows
what a device reports.

## Controller on a TV
Wide screen + controller: score panels grow and move to the side, and Chomp Chase switches to a
31-wide maze with its own best score. Slither Munch (30 wide) and Star Smasher (13 columns) widen the
same way, and Paddle Battle turns sideways. The choice is made when a round starts.

## Releasing
Bump `VERSION` in `sw.js` and the footer number in `index.html`; add any new shared file to `CORE`.
