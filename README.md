# Slackwater

A 2D pixel art fighting game for the browser: two fighters, one stage, one winner.

**Made with [Spritely](https://github.com/Quinntas/spritely).** The fighters, the stage, the effects, the battle interface and the letters were all drawn, animated and exported with it.

[![Both supers and a K.O.](docs/preview.gif)](docs/slackwater.mp4)

[Watch a full round with sound](docs/slackwater.mp4) (34 seconds)

## Play

Download the code and open `index.html` in a browser. There is nothing to install or build. Play against the computer or a second player, with a keyboard or gamepads.

## Fighters

| | Style | Projectile | Forward + special | Super |
|---|---|---|---|---|
| **Bruna Ferro** | Shipbreaker with an iron gauntlet: slow, tough, hits hard | Hot Rivet | Hull Breaker | Blast Furnace |
| **Téo Maré** | Salvage diver who fights with his legs: quick, long reach | Riptide | Waterspout | Spring Tide |

| | |
|---|---|
| ![The round begins](docs/fight.png) | ![Téo's Waterspout](docs/waterspout.png) |
| ![Téo's Spring Tide](docs/spring-tide.png) | ![Bruna's Blast Furnace](docs/blast-furnace.png) |

## Controls

![The controls and move list](docs/controls.png)

| | One player | Player 1 of two | Player 2 of two |
|---|---|---|---|
| Move | WASD or arrows | WASD | Arrows |
| Light, heavy, kick | J K L or F G H | F G H | J K L |
| Special | I or Space | Space | I |

- Block: hold away from the opponent (crouch to block sweeps, stand to block jump kicks).
- Special: projectile. Forward + special: rush (Bruna) or rising kick (Téo). Quarter circle + light or kick works too.
- Heavy + special with a full meter: super. Light + heavy up close: throw.
- 1 / 2: number of players. Tab: swap fighters. Enter: pause and move list. M: sound. Gamepads work.

## Changing things

- The art in `assets/` is exported from Spritely. After replacing files there, run `node tools/bundle.js`.
- Damage, speed, reach and timing: `src/moves.js`. Rules: `src/logic.js`.
- `index.html?debug` shows the hit boxes, `index.html?demo` lets the computer play itself.
- Tests: `node test/rules.js` and `node test/sim.js`.
