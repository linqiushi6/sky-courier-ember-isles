# Sky Courier: Ember Isles

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/linqiushi6/sky-courier-ember-isles/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/linqiushi6/sky-courier-ember-isles/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An original flight game for the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200).
You fly a twin-prop courier plane over a procedural archipelago at dawn,
midday and dusk: thread glowing sky rings, drop parachute parcels into
village circles, and grease a sunset runway landing — before fuel, hull
or daylight runs out.

![Threading the ember rings](screenshots/2-ring-run.jpg)

## Play

Serve the `game/` folder with any static file server and open it in a
desktop browser — no build step, no network requests, no assets:

```sh
python3 -m http.server --directory game 8000
# then open http://localhost:8000/
```

## Controls

| Input | Action |
| --- | --- |
| Mouse | Steer (aim the nose) |
| Arrow keys / A, D | Pitch and roll |
| Shift / Ctrl (or mouse wheel) | Throttle up / down |
| Space (or click) | Drop a parcel |
| G | Landing gear |
| C | Chase / nose camera |
| P | Pause |
| M | Sound on / off |
| R | Restart sortie |
| 1 / 2 / 3, Enter | Pick and start a sortie |

## The three sorties

1. **Dawn Ring Run** — thread 8 ember rings over the waking isles, then
   land at Emberport.
2. **Parcel Post** — deliver 4 parachute parcels to Ternwick, Gullhaven,
   Emberport and Lantern Cay. Parcels drift and sink slowly, so lead the
   circle; bonus rings pay extra.
3. **Sunset Landing** — ride three approach rings down at dusk and land
   gently: gear down, low sink rate, sane speed.

Watch the instruments: airspeed, altitude, heading, attitude, throttle,
fuel and hull are all live. Fly too slowly and you stall; scrape a
hillside and the hull pays; run the tanks dry and you glide.

## How it is built

Plain JavaScript modules on a 2D canvas — a small perspective projector
renders a procedural island heightfield (patchwork fields, pine forests,
snow caps, villages, a lit runway), and the aircraft, gauges and sound
are all drawn/synthesized in code.

- `game/src/config.js` — missions, palettes, shared constants
- `game/src/terrain.js` — island heightfield, biomes, runway plateau
- `game/src/aircraft.js` — the courier plane and parachute parcels
- `game/src/render.js` — sky, terrain mesh, rings, clouds, HUD assembly
- `game/src/hud.js` — compass tape, gauges, title and debrief screens
- `game/src/audio.js` — synthesized engine, wind and chimes
- `game/src/main.js` — flight model, missions, input, screenshot scenes

Screenshot scenes are reproducible with `?shot=title`, `?shot=play`,
`?shot=parcel`, `?shot=landing` and `?shot=won` (see `shots.json`).

## Tuning note

Playtest passes: the camera basis was corrected after the first render
tilted the horizon, island peaks were lowered so the ring route clears
the terrain with margin, and houses/clouds were shrunk to read at
distance. Cruise equilibrium was retuned (less thrust, more drag) so
the plane settles near 130 kt at part throttle and the sunset approach
can be flown slowly without floating; fuel burn was eased to match.
Parcel parachute drag keeps drops landing close to the aim point
instead of sailing past villages, and hard banks now shed wingtip
vortices so turn discipline is visible.

## License

MIT — see [LICENSE](LICENSE).
