# SLAMLINE

Arcade 3D takedown racing in the browser — Burnout-style boost, takedowns and power-ups across sixteen tracks.

**Play now:** https://rehmozayub.github.io/slamline/
**Windows exe:** see [Releases](https://github.com/RehmozAyub/slamline/releases) (portable, no install) · [Changelog](CHANGELOG.md)
**Phones and tablets:** open the Play now link. To keep it on your home screen, use Add to Home Screen (Android: the browser menu; iPhone: Share).

## Features

- 16 tracks with their own weather: Sunset Coast (a cliff jump over a cove, a sea cave and a corkscrew through a sea arch), Neon City (a car-park helix with a roof jump, a neon wall-ride and a subway dive), Alpine Pass (a ski jump over a ravine, an avalanche gallery and a corkscrew on a viaduct by a waterfall), Whiteout Summit (snowfall, aurora, a corkscrew through an ice tube, a slippery frozen-lake crossing and a bobsleigh wall-ride), Scorched Canyon (dust storm, a broken-bridge jump over a gorge, a slot-canyon wall-ride and an ore train over a level crossing), Monsoon Jungle (thunderstorm, a temple tunnel behind a waterfall, a jump where the river bridge washed out and a corkscrew through an idol gate), Canal Quarter (golden hour over the canals, humpback bridges, a drawbridge left raised to jump, a passage under the weigh house and a glass-roofed market hall), Nebula Ring (an orbital speedway above a ringed gas giant: a low-gravity gap, a wormhole and a DNA corkscrew through a giant stargate), Skyport (an airport: out of a hangar onto the runway, where a jet takes off beside you, a jump over the cargo dock and a taxiway bridge overhead), Magma Core (inside a live volcano: a lava lake, lava falls down the crater walls, two lava-tube tunnels and a loop-the-loop), Mirage Bay (a gulf city of golden towers: a jump through a fountain show, a loop inside a giant wheel, a gold bazaar and a wall-ride up a dune, with a news helicopter, speedboats, whirlwinds and fireworks), Sunken City (a drowned city: glass tunnels with a whale overhead, a floating jump over the abyss, a corkscrew in a kraken's arms and a cathedral), The Backlot (a film studio: a moon stage, a western street, a stunt jump, a dinosaur jungle and a miniature city with a man in a monster suit), Dam Break (a valley under a cracking dam, where the water rises every lap until the wall goes), Toy Room (toy cars on a bedroom floor: a plastic loop, the dark under the bed, a toy train and an enormous cat) and Coaster Park (a funfair at dusk with a real running roller coaster over, under and beside the road, a haunted house and rings of fire)
- 8 cars, each another kind of machine — Viper the wedge, Bolt the sixties grand tourer, Raptor the pocket hot hatch, Titan the blown muscle car, Phantom the Le Mans prototype, Rogue the desert race truck, Jetstream the grounded fighter jet and Pulsar the twin-hull starfighter — each with one ability of its own (`game/src/abilities.js`), balanced so every pick is competitive
- 2 to 12 cars per race (Settings → CARS PER RACE; online the host picks it in the lobby)
- **Track select** is a big alloy wheel: spin it (arrow keys, stick, mouse wheel or a swipe) and the picked track's picture fills the screen, with its shape, length, stars and best lap. **RANDOM** lets the game pick. The scenery loads once you pick one
- **Set pieces:** loops and corkscrews carry you round (nothing can wreck you on them) and pay out boost; the car-park spiral you drive yourself, steering round it and scraping its walls; jumps over gorges, coves and rivers (come up short and you drop in); avalanche galleries and temple tunnels; a frozen lake where your tyres barely grip; a low-gravity gap; a jet's blast on its take-off run (sit behind it for boost); wall-rides that curl the road up into a half-pipe (ride high for WALL RIDE boost); tunnels; and level crossings where a train flattens anything in its way (shove a rival under it for a TRAIN WRECK)
- **Tracks that fight back:** whirlwinds leave sand on Mirage Bay's desert road, a wreck near Alpine's avalanche gallery brings the snow down (drifts bog you down), boulders fall in Scorched Canyon (one lane stays clear), and on Skyport a jet lands on the next runway as you race the one taking off.
- **Mirrored tracks:** now and then a race runs on the track's mirror image (a MIRRORED banner at the start; signs stay readable). On by default, Settings → MIRRORED TRACKS
- **Set-piece sounds:** the wormhole roars, the raised drawbridge groans as you come up to it, and the ski jump's crowd cheers you off the lip
- **Paint, flame, wheels, horn**: small tabs over a few chips under the car (Tab or RB switches), shown on the car on the spot: 8 boost flame colours, 7 sets of wheels and 8 horns that sound when you take someone down. What you are still earning shows how close you are, and friends online see your flame and wheels
- **2-3 secret shortcuts** on every track, marked by softly pulsing arrows at the fork (some AI rivals take them too): ramps with airtime boost (drift into a jump for a flat spin, keep holding for an aerial donut, or barrel roll off a half ramp), and hidden ones behind wooden fences you smash through
- **Rivals:** whoever wrecks you is marked RIVAL; take them out for a PAYBACK boost. About one AI in six of each is a bully who rams, a sneak who takes every shortcut, or a clean racer who gives you room (in proportion to the field size); you find out who is who on the road
- **Signature takedowns:** four named spots per track; the first one you find snaps a photo of the crash
- **Six stars per track**: win, 5 takedowns, no crashes, and three objectives of that track's own. They count the moment you do them, even if you quit the race
- **27 achievements** worth stars too, a few of them secret. Stars, takedowns and achievements unlock paints (including chrome and gold), flames, wheels and horns; the ACHIEVEMENTS screen shows what comes next
- **Every track changes on its final lap:** a storm floods the coast road, the city loses its power, an avalanche buries the pass, a drawbridge rises, the ring breaks, the dam bursts, the toy room's light goes out and the cat wakes up. Stretches of road fall away, shortcuts open and close
- **Final lap drama:** the music lifts, and a player right behind the leader gets pulled along
- **Drive Assist** (on by default, per player): you still steer — it nudges you off the walls, calms over-steering, brakes for bends you would miss and makes wall hits less punishing — toggle it any time with H, [ or the gamepad Back button, or from the pause menu
- **2-player split screen** on one keyboard (or two gamepads) — take each other out too
- **Online rooms for 2-8 players:** ONLINE → HOST gives a 6-character room code, friends pick JOIN and type it; the host can KICK a player from the lobby. Everyone plus AI rivals (the host picks how many), each on your own PC, phone or browser; pick a name, the host picks the track. Cars are sent 60 times a second and smoothed; a hit between the two of you goes to whoever hit first. No account needed: a free matchmaking service connects you, then the games talk directly. Some pairs of networks have no direct route and need a relay server (see Development)
- Boost meter filled by drifting, near misses, slipstreaming and takedowns, with an adrenaline chain multiplier up to ×5
- Takedowns with slow-motion crash cam; rivals can take you out too. Named takedowns pay extra: GRINDER (pinned against the wall), SHUNT (rammed from behind), AIR STRIKE (hit from the air) and LANDED ON (crushed from above)
- Road pickups: boost rings that respawn, and power-up blocks that show what they hold (grabbing a new one replaces yours; AI rivals grab about half of the blocks they drive through; pickups come back after half a second) — **Shockwave** (wrecks everyone near you), **Ricochet** (a shot that bounces down the road until it hits a rival), **Lightning Strike** (hits the car ahead), **Oil Slick** (drop it behind you — chasers crash)
- **Phones and tablets:** touch controls, with the car accelerating by itself. Steer with ◀ ▶ buttons (default), a thumb slider or by tilting the phone. Haptics on crashes and takedowns (a big thud on long landings and when you land on a car), and an **AUTO** graphics level that picks a setting for your phone and adjusts it as it measures the frame rate
- Motion blur, speed lines, bloom, chromatic aberration, synthesized engine sounds and music
- **Graphics:** LOW, MEDIUM, HIGH and **ULTRA** (multisampled edges, sharper shadows that reach further, light shafts round the sun, and on PCs supersampling when the GPU has room). Every level holds its frame rate by easing the render resolution down a little when the GPU falls behind, before it ever drops a level
- **RECORD** in the pause menu films your race (picture, sound and a slim HUD) until the finish line or STOP RECORDING, and saves it on your device (Downloads, or Videos\SLAMLINE for the exe) to share or attach to a bug report
- **Updates itself:** at the start the game looks for a newer version and offers it on the title screen, UPDATE NOW or LATER. The exe downloads, checks and replaces itself; the website reloads; the Android app opens its itch.io page
- **FEEDBACK** on the title screen sends an anonymous bug report or idea; [GitHub Issues](https://github.com/RehmozAyub/slamline/issues) are there if you want an answer
- Anonymous play stats (sessions, play time, countries, tracks; no IDs, no cookies), off with Settings → SHARE PLAY STATS. Details in [PRIVACY.md](PRIVACY.md)

## Controls

| Action | 1 player | 2P · Player 1 | 2P · Player 2 | Gamepad |
|---|---|---|---|---|
| Drive | WASD / arrows | W A S D | Arrows | RT / LT / stick |
| Drift | Space | Space | Right Ctrl or Numpad 0 | X |
| Boost | Shift | Left Shift | Right Shift | A |
| Use power-up | E | E | Enter | LB |
| Camera | C | C | \ | Y |
| Reset car | R | R | ] | |
| Drive assist on/off | H | H | [ | Back |
| Pause | Esc | Esc | Esc | Start |

With two gamepads connected, the first controls player 1 and the second player 2. The in-game **How to Play** screen lists the controls too.

**Touch:** the car accelerates by itself. Your left thumb steers with ◀ ▶ (Settings → STEERING switches to a thumb slider or tilt). Your right thumb has DRIFT, BRAKE (hold it when stopped to reverse), BOOST and POWER. Tap BOOST to fire it until the meter runs dry (tap again to stop), or hold it; tapping it before GO gives a perfect start. POWER shows the power-up you hold: tap it to use it. The strip at the top resets the car, pauses and changes camera, and the phone's back button pauses too. Split screen is desktop only.

## Development

The game is plain ES modules with a vendored copy of three.js — no bundler.

```bash
py -3 tools/serve.py        # http://localhost:5173 (no-cache dev server)
npm test
node tools/build.mjs         # builds release/Slamline.exe with Electron
node tools/build-apk.mjs     # builds release/Slamline.apk (set SLAMLINE_VERSION=2.5 for the version name)
node tools/make-icon.mjs     # redraws every icon (exe, web app, Android launcher)
node tools/itch.mjs          # packs game/ into release/slamline-itch.zip for itch.io
npm run release              # ships the committed main everywhere (see below)
```

`npm run release` checks that main is committed and up to date, runs the tests, builds the exe and the apk, then pushes main, creates the next GitHub release (v2.5 → v2.6) with the exe, and publishes `game/` to the Pages site. The apk it builds stays in `release/` for your own phone. The itch.io page updates itself: every push to main that changes the game runs a GitHub Actions workflow that tests, builds the web zip, the exe and the apk, and pushes them with butler ([itch/README.md](itch/README.md) has the one-time setup, including the app's signing key). Nothing goes public unless both builds succeed. Options: `-- --notes "summary"` for the top of the release notes, `-- --line "what is new"` for the version's line in [CHANGELOG.md](CHANGELOG.md) (left out: the first sentence of the notes), `-- --version 3.0` to pick the version, `-- --dry-run` to only run the checks and tests and preview the notes.

Every version looks for a newer one at the start (`game/src/updates.js`). The website compares itself with the `version.js` the same site serves. The exe (`electron/updater.cjs`) reads `version.json` from the Pages site: the version, its line, and the address, size and SHA-256 of `Slamline.exe` on the GitHub release; it accepts nothing but that release address over https. The release writes `game/version.json` last, after checking that the uploaded exe can be downloaded and is the one it built, so a release that stops half way is never offered to anyone; `node tools/release.mjs --finish` completes one that stopped after the GitHub release. The Android app asks itch.io which apk is up there, as that is the only place it is published. The check sends nothing about the player.

The Android app (`android/`) is a full-screen WebView that serves the bundled `game/` folder offline. `build-apk.mjs` installs JDK 17, the Android SDK and Gradle into `S:\SlamlineAndroid` the first time it runs (set `SLAMLINE_ANDROID_HOME` to use another folder). It also creates the release signing key in `android/signing/`, which is gitignored. Keep that key: Android only installs an update over the app when it is signed with the same key.

Play stats and feedback go to a small Cloudflare Worker with a D1 database, kept in its own repository. The game only sends them from the GitHub Pages site (and its copy on itch.io) and from an exe or apk built by `tools/build.mjs` or `tools/build-apk.mjs` with the official-build key; a dev server logs what it would send to the console instead when `localStorage['slamline.statsDebug']` is set.

Online messages from other players are checked before use (`game/src/net/guard.js`): numbers out of range, markup in text, cars a player doesn't own and floods are dropped.

Online play finds a direct route between players with STUN. For networks that have none, a relay (TURN) can be switched on without a new build: `game/net-config.json` on the website holds either `{"turn": "<url that returns ICE servers>"}` (for example a Metered credentials URL) or `{"iceServers": [...]}`. The exe and the Android app read it from https://rehmozayub.github.io/slamline/net-config.json.

## License

SLAMLINE is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md): you may play, read, change and share it for free, but not sell it or use it commercially. The SLAMLINE name and logo aren't licensed, so a copy you publish needs another name. The libraries in `game/vendor` (three.js, PeerJS) keep their own MIT licenses. Contributions are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).
