# The game: Tower Defence

An isometric tactical tower defence on a moody miniature diorama. Buy units with coins, drag them onto the board, aim them, start a wave, pop the layers off everything that comes out of the doors before it reaches the star. Waves are endless and playable alone or online.

## What it is

- One 12 x 8 board seen corner-on, floating in a dark charcoal-plum void with the last of the sunset along the top. It is the town of Tidewick: raised high ground, low ground, recessed steel lanes with hazard stripes, two red enemy gates on the left, one blue core (the goal, a fallen star) on the right.
- Four districts, each with its own colours, high floor, low floor, wall lights, cut-away earth, corner trinkets and a perk (shown on the card in amber):
  - **The Kilns** (left): terracotta. High: herringbone brick with odd teal bricks. Low: split cinders with coals showing, some iron grates. Perk: shells burst 15% wider.
  - **The Glass Orchard** (top middle): jade and coral. High: glazed scales, some with a bronze leaf. Low: moss with blossoms and stepping stones. Perk: units on high ground reach 1 tile further.
  - **The Salt Market** (bottom): rose, cream, indigo. High: hand-painted floor tiles. Low: pink salt pans raked into ripples, with brine. Perk: its lanes slow freshly split enemies by 20%.
  - **Stargazers' Row** (right): lapis, violet, brass. High: star charts with a different moon phase on each tile. Low: polished star glass, a few chips faintly lit. Perk: Overdrive charges 25% faster.
- The town is drained to cool slate so enemies, shots and ranges are the strongest colours on screen. A quarter of the district colour shows between waves and less in a wave. "Town colour" in the Look panel brings it back (0 slate, 1 full). Only the board and landmarks drain; units, markers, lights and enemies never do. The cut-away walls and bevels keep almost all of their district colour; the tops of tiles units stand on are calmer.
- Brick, cinders, concrete and earth are dead matt. The only mirrors on the ground are puddles on lanes and low ground; rain spreads them. Ambient light is low; lanterns, fires, doors, the core and up to 8 unit cores light small pools round them and glint in the wet.
- Every district's lanes are the same dark matt steel with the same stripes and bold arrows; only a trace of soot, moss, salt or star glass lies on the plates. High ground always wears a metal frame with corner bolts, low ground never does. Keep both rules so tiles stay readable.
- Six landmarks fill the blocked tiles: First Kiln, The Ear (brass horn), Glass Pear Tree, Sky Clock (turning brass arms), Lamplighter's Post, Salt Boat.

## The story

- "The nine-year sunset." A star fell on Tidewick at suppertime; the sun stopped halfway down to look and is still looking, so it is always dusk. Two red doors appeared and things come through to take the star back. The sea left to look for the night. The star says it did not fall, it jumped.
- People: Mirri (built The Ear), old Bosko (built the Sky Clock), the lamplighter (never gets to go home; says the doors breathe in before they open. A good warning before a wave).
- Told in nine loose pages that float over the landmarks, gates and core like paper lanterns. Choosing one reads it on the card and adds it to the Story book. Finding all nine puts a small star on the Sky Clock's empty arm and wakes it: **once per run its button (or Z) stops every enemy for 2 seconds.** Found pages are kept on each player's own device and never sent to a room.
- All story words are in `js/story.js`. New enemies, units and places should fit this world.

## The battle

- "Start wave" (or G) opens the doors. They breathe in for 1.7 seconds, then the wave comes. The next wave waits until someone starts it. Anyone in a room can. The battle bar previews the next wave, and the doors it will come out of beat red until it is started.
- The star has 20 health and gets 1 back per wave held. At 0 the run is over; "Try again" starts from wave 1 with an empty board and a fresh purse (in the sandbox the units stay). The best wave held is kept on the device; runs that used the sandbox do not count.
- Coins: 40 to start, half a coin per layer popped, 8 + 2 x wave number per wave held. At most 8 units at once (one more for every extra player in a room). Retreating gives back 70% of everything paid and that kind is not ready again for 12 seconds.
- Every enemy has layers. **The colour says how many are left, for every kind: 1 pink, 2 lime, 3 orange, 4 violet**, and each layer has its own shape. Popping one flashes white for 60 ms, squashes and knocks it back, throws shards, and the next layer is there at once. No blow skips a layer.
- Who comes out:
  - **Scamp** (wave 1): small, fast, 1 to 2 layers at first, up to 4 later. Costs the star 1.
  - **Doorman** (wave 3 on): slow, carries a door that stops bolts from the front ("CLINK"). Beams, shells, slams and cold light get through. When the door breaks it bangs and 3 quick Scamps run out. Costs 3.
  - **Kite** (wave 5 on): flies over the roofs and over Bulwarks. Only Lookouts hit it and Stargazers slow it. Costs 2.
  - **The Bailiff** (wave 7, then every 5th): huge, 4 tough layers. Every layer lost drops 4 Scamps. Takes 2 places at a Bulwark. Costs 10.
- **Block against split** is the heart of it: a Bulwark facing the lane tile in front of it holds only so many. Heavy shells crack into quick little ones, and what does not fit slips past ("SLIPPED!"). Held enemies also shove past in the end.
- Waves grow until a few hundred enemies are out at once (cap 480). Waves 1 to 3 use one door, later ones both.
- Units aim before they shoot: draw back, fire, kick. Numbers float up where layers pop (in the layer's colour) and where tough layers are chipped (cream). A Bailiff losing a layer says "BREAK!" and everything stands still for 25 ms. Numbers and the freeze can be switched off under Look.
- "Parade of 360" in the Look panel sends 360 harmless enemies at once. A corner counter shows frames a second, draw calls and enemies during it, or always if switched on.
- Alone the battle can be paused, and waits in the menu, the Story book and the Online window. It can run at double speed.

## The units

All numbers are in `js/units.js`. Each has a first upgrade, then a choice of two branches.

| Unit | Cost | Stands on | Does | First upgrade | Branches | Overdrive |
|---|---|---|---|---|---|---|
| **Lookout** | 12 | High | Fast bolts, Kites too. Every 5th shot is a beam (pips show the count) | Quick Hands | Rail Piercer / Scatter Volley | One huge beam |
| **Bulwark** | 10 | Low | Holds 3 on the lane tile in front, slams everyone there | Heavy Slam | Bastion (holds 5) / Quake Slam | Throws everyone back |
| **Kiln Mortar** | 18 | High | Slow shells that burst over a crowd, not on the tile next to it, not on Kites | Hot Clay | Cluster Pots / Ember Pool | Six shells |
| **Stargazer** | 14 | High or low | Slows its whole cone and strips doors and heavy coats | Colder Light | Long Night / Glass Breaker | Freezes its cone solid |

- A ring round each unit's plinth fills with its hits. When full it beats gold, and a gold bolt with a spreading halo hangs over the unit: clicking the bolt or the unit (or E while it is chosen) lets its Overdrive go. Between waves the bolt is quieter, and clicking it says to save it.
- Lookouts and Mortars can go for First, Strong or Close.
- A unit wears its placer's colour, and a gold stud for each upgrade. Anyone in a room can turn, upgrade or retreat any unit.

## The rest of the board

- Two lanes, one from each gate, meet just before the core. Painted chevrons are lit along them, and red-orange hologram chevrons run above them between waves.
- **Placing**: drag a unit out of the dock at the bottom (or press 1 to 4, or tap it). Every tile it fits lights up, with a hologram and the tiles it would cover. Drop it on a tile and it is pinned; then drag or point the way it should face and let go. A quick tap or click faces it towards the most lane. Alone the battle runs at a fifth of its speed meanwhile; in a room it never slows.
- **Screen**: the card for the chosen tile or unit bottom left, the dock bottom centre, the battle bar (health, coins, units, next wave, Pause, 1x/2x, "?" for what the colours mean) bottom right. On a phone they stack. The menu is a small popover (Resume, Restart, Sound, Title screen). The Look panel ends above the card. Menu, Look and the "?" legend are never open together: opening one closes the others.
- **A unit's card** is small on purpose, so it hides few tiles: its numbers are badges ("Shots 2/s", "Range 3"), its district perk an amber badge, then one short note.
- **Perk pill**: one line over the tile while a unit is carried ("+1 range · Glass Orchard"), grey where the perk does not help that unit. Over the dock (pointing at a unit, or before it reaches the board) it names the district that suits it.
- **Sandbox** is a tick at the top of the Look panel: free units, no limit, no waiting. In a room only the host can switch it.
- Choosing a tile or unit never moves the camera. It only leans in for a story page between waves.
- Ping is only there in a room.
- Air: drifting dust that slowly gives way to drizzle and back, sparks rising from the gates, the core and the kiln chimney.

## Controls

- Mouse: click a tile or unit, right-drag (or left-drag) moves, wheel zooms, drag units from the dock.
- Touch: tap, drag moves, pinch zooms, twist two fingers to turn the view. Everything a unit can do is a button on the card.
- The view turns up to 20 degrees either way (Q and E). "Whole board" straightens it.
- Keyboard: 1 to 4 pick up a unit (arrows move it, R turns it, F puts it down, Esc puts it back), arrows choose a tile, WASD moves, G starts the wave, Space pauses alone and pings in a room, P pauses, V changes speed, Z Sky Clock, + and - zoom, C centres, B Story book, L Look, Esc clears.
- On a chosen unit: R and Shift+R turn, T target, U and I upgrade, E Overdrive, X retreats.

## Decisions so far

- Preg-B: narrow 24 degree lens, 45 degrees round, 35 degrees up; damped pan, zoom limits.
- Preg-B: film-style tones, 2048 soft shadows fitted to the board, picture size capped at 2x.
- Preg-B: more creativity in the colours, textures and story around the map. This gave the board the four districts and the story above.
- Preg-B: keep the terrain desaturated so high-colour enemies, shots and ranges read at a glance. The patterns, landmarks, lights and story stay.
- Preg-B: 300+ enemies at once at 60 frames a second, drawn together by shape; layers that peel; smooth paths; pooled shots, beams, rings and shards.
- Preg-B: every tile is a bevelled 3D block with thick cut-away edges; surfaces are painted by code. No flat plastic look.
- Preg-B: the rules stay separate from drawing; repeated shapes are drawn together.
- Preg-B: only things that shine by their own light may glow. Coals and star glass are lit but kept under the threshold. Glow threshold 0.85, strength 0.35. The terrain must never wash out. Light sources keep their colour in the middle; never flat white blobs.
- Preg-B: board feedback lives in the 3D world, not in 2D popups.
- Preg-B: a small Look panel tunes the picture live, only on that player's own screen. "Copy numbers" gives text to paste in the channel; if someone sends numbers to keep, make them the normal values in `js/look.js`.
- Preg-B: combat must read at full-board zoom. Patterns loud on walls and bevels, quiet on tops; units 1.35 times bigger, on dark plinths, with a lit outline. Keep all four districts, the landmarks and the nine pages.
- Preg-B: a tap on anything standing or floating on a tile chooses that tile.
- Preg-B: under 40 draw calls in the stress test (each own model loaded adds 2).
- Preg-B: units and props can be swapped between block models, .glb models and flat cut-outs on that player's own screen. Files a player loads are never sent or kept. Painted cut-outs exist for the Lookout and Bulwark, not yet for the Kiln Mortar and Stargazer.
- Preg-B, latest: a sharp picture. Sharpest texture filtering, no film grain, a last sharpening pass, darker surroundings with small warm lights, matt against mirror. The dark void replaces the desk.
- Preg-B, latest: four units in a bottom dock with drag-to-aim, coins, unit limit, upgrades with two branches, Overdrive, district perks and block against split. This replaced free units, the tray and the Place button.
- Preg-B, latest: no camera zoom when choosing tiles or units.
- Preg-B: the wording is "Doormen block frontal bolts".
- Preg-B: Overdrive beams and Cluster Pots must hold 60 frames a second. Glow in the air has a limit per picture, and slow devices get a less sharp picture in small, clean steps.
- Preg-B asked for Vite, TypeScript and Three.js. The game must run by opening index.html with no build and no downloads, so the engine is hand-written WebGL 2 in plain JavaScript that does the same job.

## How it is built

Plain scripts sharing `window.TD`, loaded in order by index.html. When a file changes, raise its `?v=` number in index.html.

- `js/board.js`: pure board state. The map, districts and landmarks are text at the top; it also works out lane directions, distance to goal, gate-to-goal routes, which tiles a unit covers (`reach`), the best way to face, and ray picking.
- `js/units.js`: the four units' costs, numbers, words and upgrades. `TD.statsOf(type, level, tile)` gives a unit's numbers with upgrades and district perk in them. Level: 0 placed, 1 first upgrade, 2 and 3 the branches. `TD.badgesOf` words the card's badges and `TD.perkOf` the perk pill; change them together with the perks.
- `js/story.js`: district names, lines and perk words, the nine pages, which are found, and filling the Story book.
- `js/sim.js`: `Sim`, the battle rules and nothing else: kinds, wave plans, routes, blocking, splitting, shooting, Overdrive, coins, health. Steps of 1/30 second. It leaves what happened in `events`, which main.js hands to the sound and the picture. Balance numbers are at the top and in `planWave`.
- `js/session.js`: pure shared state (players, chosen tiles, pings, units, waiting times, sandbox, speed, and the `sim`), snapshots and restore. Every unit change and wave start goes through `order()`.
- `js/creatures.js`: one low-poly model per kind and layer, the bolt and the shell, and the layer colours.
- `js/swarm.js`: `Swarm`, draws the battle from the sim and its events. All enemies, bolts and shells are one draw call: models lie in a texture in chunks of 96 corners. Fixed pools for everything else. Words that float up must be listed in `letterSheet`; the gold bolt and its halo are pictures on the same sheet (`SIGN_ART`). Beams and rings share a limit on how much of the screen light may cover (`MOST_LIGHT`): past it beams get thinner and the oldest rings are left out. Has its own shaders.
- `js/steady.js`: `Steady`, decides how sharp the picture is from frame times. Down in five steps, up again only between waves, straight to what the last wave needed when the next one opens, and back to full if fewer pixels never helped.
- `js/assets.js`: `TD.assets`, the registry of what units, landmarks and gates look like (`built`, `cutout`, `file`), the .glb reader (one mesh, one picture, standing pose, no Draco), the painted cut-outs and the "Swap a model" panel. A picture named like `lookout-3x2.png` is a sheet: 3 poses across, front and back down. To ship a model with the game, put its bytes in a script and `offer` it; a page opened as a file cannot fetch one.
- `js/camera.js`: matrix helpers and `CameraRig`.
- Two clocks: `scene.time` is real time; `scene.beat` and `scene.step` are the battle's, which slow, double and stop with it (`tempo()` in main.js). Anything about the fight must use the second.
- `js/textures.js`: paints thirteen surfaces: concrete, slate, plate, hazard, metal, then a high and a low floor per district. The scene shader relies on that order. Puddles lie where the slate's roughness is lowest.
- `js/shaders.js`: shadow, scene, hologram, backdrop, glow (rings, beams, range tiles, chevrons, brackets) and speck (dust, rain, sparks) programs. The alpha they write is self-lit strength / 4, which is what bloom reads.
- `js/post.js`: `Post`. Smooths edges, then contact shading, bloom, vignette and sharpening. If a device cannot do it, the board is drawn straight to the screen. Slow devices skip contact shading.
- `js/look.js`: the art-direction numbers and their panel.
- `js/renderer.js`: `SceneRenderer`. Reads the board and draws it. Three instanced shapes (block, drum, gem); `solid` lists never change, `moving` and `ghost` (hologram) lists are refilled every frame. Unit models are the recipes near the top (`TD.assets.define`), their plinth is in `addUnit`, charge ring in `drawCharge`, aiming and recoil in `drawUnits`, landmarks in `addLandmark`. Shader heights texture and void assume a 12 x 8 board.
- `js/sound.js`, `js/net.js` (relay connection), `js/main.js` (input, dock, card, screens, rooms, frame loop).

## Online

- Online button on the first screen and in play. Rooms of up to 16 with a short code and a `?room=CODE` link; `?host=1` hosts straight away. The relay sees codes with `towe-` in front.
- The host decides who is where, which pings happen, which units stand on the board, the purse and the whole battle, and sends snapshots up to 15 times a second (always during a wave, twice a second when nothing changes). Enemies are packed as 10 letters each, so 480 fit in one message; what happened since the last snapshot goes along as 6 letters each. Others move the enemies on between snapshots and work out the pops by comparing. Others send only their choice, name, pings and orders. If the host leaves, the next host carries on.
- Coins, the unit limit and the speed are shared by the room; waiting times after a retreat are each player's own.
- The host brings their units and battle into the room; people joining get the room's. Leaving or dropping keeps the units on your own board.
- Playing alone never connects. A dropped connection shows a message and drops to solo.
- Saved keys: `tower-defence.name`, `tower-defence.sound`, `tower-defence.look`, `tower-defence.story`, `tower-defence.best`, `tower-defence.models` (cut-out or blocks).

## Still wanted

- Preg-B: Draco-compressed .glb models. Needs a Draco decoder written into the game; until then a squashed file gets a message asking for one saved without compression.
