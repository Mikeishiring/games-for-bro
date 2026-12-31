# The game: Tower Defence

An isometric tactical tower defence on a moody miniature diorama. Place units, start a wave, pop the layers off everything that comes out of the doors before it reaches the star. Waves are endless and playable alone or online. There is no money yet: units are free.

## What it is

- One 12 x 8 board seen corner-on, like a model on a dark desk under a plum dusk with sunset along the top. It is the town of Tidewick: raised high ground, low ground, recessed steel lanes with hazard stripes, two red enemy gates on the left, one blue core (the goal, a fallen star) on the right.
- Four districts, each with its own colours, high floor, low floor, wall lights, cut-away earth and corner trinkets:
  - **The Kilns** (left): terracotta. High: herringbone brick with odd teal bricks. Low: split cinders with coals showing, some iron grates.
  - **The Glass Orchard** (top middle): jade and coral. High: glazed scales, some with a bronze leaf. Low: moss with blossoms and stepping stones.
  - **The Salt Market** (bottom): rose, cream, indigo. High: hand-painted floor tiles. Low: pink salt pans raked into ripples, with brine.
  - **Stargazers' Row** (right): lapis, violet, brass. High: star charts with a different moon phase on each tile. Low: polished star glass, a few chips faintly lit.
- The town is drained to cool slate so enemies, shots and ranges are the strongest colours on screen. A quarter of the district colour shows between waves and less in a wave. "Town colour" in the Look panel brings it back (0 slate, 1 full). Only the board and landmarks drain; units, markers, lights and enemies never do. The cut-away walls and bevels keep almost all of their district colour; the tops of tiles units stand on are calmer (less contrast, less colour, never shiny).
- Every district's lanes are the same dark matt steel with the same stripes and bold arrows; only a trace of soot, moss, salt or star glass lies on the plates. High ground always wears a metal frame with corner bolts, low ground never does. Keep both rules so tiles stay readable.
- Six landmarks fill the blocked tiles: First Kiln, The Ear (brass horn), Glass Pear Tree, Sky Clock (turning brass arms), Lamplighter's Post, Salt Boat.

## The story

- "The nine-year sunset." A star fell on Tidewick at suppertime; the sun stopped halfway down to look and is still looking, so it is always dusk. Two red doors appeared and things come through to take the star back. The sea left to look for the night. The star says it did not fall, it jumped.
- People: Mirri (built The Ear), old Bosko (built the Sky Clock), the lamplighter (never gets to go home; says the doors breathe in before they open. A good warning before a wave).
- Told in nine loose pages that float over the landmarks, gates and core like paper lanterns. Choosing one reads it on the card and adds it to the Story book. Finding all nine puts a small star on the Sky Clock's empty arm. Found pages are kept on each player's own device and never sent to a room.
- Every other tile has one line about its district on the card.
- All story words are in `js/story.js`. New enemies, units and places should fit this world.

## The battle

- "Start wave" (or G) opens the doors. They breathe in for 1.7 seconds, then the wave comes. The next wave waits until someone starts it. Anyone in a room can.
- The star has 20 health and gets 1 back per wave held. At 0 the star is taken; "Try again" starts from wave 1 with the units still standing. The best wave held is kept on the device. As the star is hurt it dims and loses its circling shards.
- Every enemy has layers. **The colour says how many are left, for every kind: 1 pink, 2 lime, 3 orange, 4 violet**, and each layer has its own shape. Popping one flashes white for 60 ms, squashes and knocks it back, throws shards in that layer's colour, and the next layer is there at once. No blow skips a layer.
- Who comes out:
  - **Scamp**: small, fast, up to 4 layers (round, pointy hood, horned crate, spiky star). Costs the star 1.
  - **Doorman** (wave 3 on): slow, carries a door as a shield. When the door breaks, the bang pops everyone close by and can set off the next door. Drops 2 Scamps. Costs 3.
  - **Kite** (wave 4 on): flies over the roofs by its own way. Only Lookouts reach it. Costs 2.
  - **The Bailiff** (every 5th wave): huge, 4 tough layers, top hat and briefcase. Drops 8 Scamps. Costs 10.
- Waves grow until a few hundred enemies are out at once (cap 480). Waves 1 to 3 use one door, later ones both.
- Units aim before they shoot: a Lookout's barrel follows its target, draws back just before each shot and kicks. A Bulwark leans back, then drives its shield forwards. An idle unit takes 0.1 s (Lookout) or 0.17 s (Bulwark) to draw back before its first shot; the pace after that is unchanged.
- Numbers float up where layers pop (in the layer's colour) and where tough layers are chipped (cream). Several in one spot add up to one. A Bailiff losing a layer says "BREAK!" and everything stands still for 25 ms. Crowded slams and door bangs shake the screen very slightly. Numbers and the freeze can be switched off under Look.
- "Parade of 360" in the Look panel sends 360 harmless enemies at once, to see how it runs. A corner counter shows frames a second, draw calls and enemies during the parade, or always if switched on under Look.
- Alone, the battle pauses in the menu and while the Story book or Online window is open.

## The rest of the board

- Two lanes, one from each gate, meet just before the core. Painted chevrons are lit along them, and red-orange hologram chevrons run above them towards the core between waves. In a wave the running ones go and the painted ones dim.
- Players choose a tile to inspect it. Their marker (a glowing gem and brackets) hops there, the camera leans in, and a card says what the tile is for. Tapping the chosen tile again, or Ping, sends a ring and a beam.
- Two ways to place a unit: choose a tile and press Place, or drag a Lookout or Bulwark out of the tray by the battle bar (or tap it, then tap a tile). While one is carried every free tile that fits lights up, the picture loses some colour and darkens at the edges, and alone the battle runs at a fifth of its speed. In a room the battle never slows, so nobody can hold up the others.
- In a wave the card shrinks to the tile, the unit's numbers and small buttons. District lines are in the Story book under "Around town".
- The tile decides the unit:
  - **Lookout** on high ground: a rail launcher. Covers 3 wide x 3 deep ahead, any height, Kites too. Fires homing bolts with ribbon trails at whoever is closest to the star; every fifth shot is an instant beam through everyone in line.
  - **Bulwark** on low ground: a shield wall. Covers the 3 tiles in front, but not high ground or Kites. Slams: a ring wave that pops a layer off everyone there.
- An empty high or low tile that is chosen shows a hologram of its unit, its facing cone and the tiles it would cover, each lit at its own height. It starts out facing the most lane. Units are free and anyone in the room can turn or take back any unit. A unit wears its placer's colour.
- Pointing the mouse at a tile that fits a unit shows corner brackets and a hologram that builds itself up. Pointing at a placed unit shows its cone faintly.
- Air: drifting dust that slowly gives way to drizzle and back, sparks rising from the gates, the core and the kiln chimney.

## Controls

- Mouse: click a tile, right-drag (or left-drag) moves, wheel zooms, drag units from the tray.
- Touch: tap a tile, drag moves, pinch zooms, twist two fingers to turn the view, drag units from the tray. Place, Turn, Take back and Ping are buttons on the card.
- The view turns up to 20 degrees either way (Q and E). "Whole board" and C straighten it.
- Keyboard: WASD moves, arrows choose a tile, 1 and 2 pick up a Lookout or Bulwark (arrows move it, R turns it, F puts it down, Esc puts it back), F places, R turns, X takes back, G starts the wave, Space/Enter pings, + and - zoom, C centres, T opens the Story book, L opens Look, Esc clears.

## Decisions so far

- Preg-B: visuals, lighting, camera feel and clean structure first; full gameplay comes later.
- Preg-B: narrow 24 degree lens, 45 degrees round, 35 degrees up; damped pan, zoom limits, slight tilt when inspecting.
- Preg-B: film-style tones, 2048 soft shadows fitted to the board, sharpness capped at 2x, cool sky + warm key + cyan/amber rims, fog into a dark vignette (first slate, now plum dusk).
- Preg-B: more creativity in the colours, textures and story around the map. This gave the board the four districts and the story above.
- Preg-B, later: keep the terrain desaturated (cool slate and concrete) so high-colour enemies, shots and ranges read at a glance. This wins over the full district colours; the patterns, landmarks, lights and story stay.
- Preg-B: 300+ enemies at once at 60 frames a second, drawn together by shape; layers that peel; smooth paths with banking in corners and blob shadows; pooled shots with ribbons, beams that thin out, ring waves, shards and shock rings in the popped layer's colour.
- Preg-B: every tile is a bevelled 3D block with thick cut-away edges; surfaces are painted by code (colour, roughness, bump). No flat plastic look.
- Preg-B: board state stays separate from drawing; repeated shapes are drawn together.
- Preg-B: only things that shine by their own light may glow (gates, core, unit cores, projectiles, lane pulses, lamps, loose pages). Coals and star glass are lit but kept under the threshold. Glow threshold 0.85, strength 0.35. The terrain must never wash out.
- Preg-B: subtle contact shading under tiles and units, light film vignette.
- Preg-B: board feedback lives in the 3D world, not in 2D popups.
- Preg-B: a small Look panel tunes glow threshold and strength, sun direction and height, fog, exposure and weather live. It only changes that player's own screen. "Copy numbers" gives text to paste in the channel; if someone sends numbers to keep, make them the normal values in `js/look.js`.
- Preg-B: combat must read at full-board zoom. Patterns loud on walls and bevels, quiet on tops; lanes dark matt steel from gate to core; units 1.35 times bigger, on dark plinths, pale and dark with a lit outline. Keep all four districts, the landmarks and the nine pages.
- Preg-B: light sources keep their colour in the middle and the soft bloom carries the glow. Never flat white blobs.
- Preg-B: the desk is a clean plum dusk with a few faint tide lines near the slab, no mottled noise.
- Preg-B: a tap on anything standing or floating on a tile chooses that tile.
- Preg-B: under 40 draw calls in the stress test (about 36 as built, 38 with cut-outs; each own model loaded adds 2).
- Preg-B: units and props can be swapped between block models, .glb models and flat cut-outs with cut-out shadows. "Swap a model" in the Look panel does it on that player's own screen. Files a player loads are never sent or kept.
- Preg-B asked for Vite, TypeScript and Three.js. The game must run by opening index.html with no build and no downloads, so the engine is hand-written WebGL 2 in plain JavaScript that does the same job.

## How it is built

Plain scripts sharing `window.TD`, loaded in order by index.html. When a file changes, raise its `?v=` number in index.html.

- `js/story.js`: district names and lines, the nine pages, which are found, and filling the Story book.
- `js/board.js`: pure board state. The map, districts and landmarks are text at the top; it also works out lane directions, distance to goal, gate-to-goal routes, unit ranges (`UNITS`, `reach`) and ray picking. No drawing.
- `js/sim.js`: `Sim`, the battle rules and nothing else: kinds, wave plans, smooth routes, shooting, damage, health. Runs in steps of 1/30 second. It leaves what happened in `events`, which main.js hands to the sound and the picture. Balance numbers are at the top and in `planWave`. No drawing.
- `js/session.js`: pure shared state (players, chosen tiles, pings, units, and the `sim`), snapshots and restore. Every unit change and wave start goes through `order()`.
- `js/creatures.js`: one low-poly model per kind and layer, and the layer colours.
- `js/swarm.js`: `Swarm`, draws the battle from the sim and its events. All enemies and bolts are one draw call: models lie in a texture in chunks of 96 corners, and each enemy adds one instance per chunk. Fixed pools for bolts, beams, rings, shards and floating numbers (letters cut from one sheet). Has its own shaders.
- `js/assets.js`: `TD.assets`, the registry of what units, landmarks and gates look like (`built`, `cutout`, `file`), the .glb reader (one mesh, one picture, standing pose, no Draco), the painted cut-outs and the "Swap a model" panel. A picture named like `lookout-3x2.png` is a sheet: 3 poses across, front and back down. To ship a model with the game, put its bytes in a script and `offer` it; a page opened as a file cannot fetch one.
- `js/camera.js`: matrix helpers and `CameraRig`.
- Two clocks: `scene.time` is real time; `scene.beat` and `scene.step` are the battle's, which slow down while a unit is carried and stop for the freeze. Anything about the fight must use the second.
- `js/textures.js`: paints thirteen surfaces: concrete, slate, plate, hazard, metal, then a high and a low floor per district. The scene shader relies on that order.
- `js/shaders.js`: shadow, scene, hologram, backdrop, glow (rings, beams, range tiles, chevrons, brackets) and speck (dust, rain, sparks) programs. The alpha they write is self-lit strength / 4, which is what bloom reads.
- `js/post.js`: `Post`. Smooths edges, then contact shading, bloom, vignette and grain. If a device cannot do it, the board is drawn straight to the screen. Slow devices skip contact shading.
- `js/look.js`: the art-direction numbers and their panel.
- `js/renderer.js`: `SceneRenderer`. Reads the board and draws it. Three instanced shapes (block, drum, gem); `solid` lists never change, `moving` and `ghost` (hologram) lists are refilled every frame. Unit models are the recipes near the top (`TD.assets.define`), their plinth is in `addUnit`, aiming and recoil in `drawUnits`, swapped models in `drawCasts`, landmarks in `addLandmark`, corner trinkets in `addTrinkets`. Props can be painted with a `TINT`. Shader heights texture and desk position assume a 12 x 8 board.
- `js/sound.js`, `js/net.js` (relay connection), `js/main.js` (input, screens, rooms, frame loop).

## Online

- Online button on the first screen and in play. Rooms of up to 16 with a short code and a `?room=CODE` link; `?host=1` hosts straight away. The relay sees codes with `towe-` in front.
- The host decides who is where, which pings happen which units stand on the board and the whole battle, and sends snapshots up to 15 times a second (always during a wave, twice a second when nothing changes). Enemies are packed as 8 letters each, so 480 fit in one message; shots since the last snapshot go along. Others move the enemies on between snapshots and work out the pops by comparing. Others send only their choice, name, pings and unit orders. If the host leaves, the next host carries on.
- The host brings their units and battle into the room; people joining get the room's. Leaving or dropping keeps the units on your own board.
- Playing alone never connects. A dropped connection shows a message and drops to solo.
- Saved keys: `tower-defence.name`, `tower-defence.sound`, `tower-defence.look`, `tower-defence.story`, `tower-defence.best`, `tower-defence.models` (cut-out or blocks).

## Still wanted

- Preg-B: Draco-compressed .glb models. Needs a Draco decoder written into the game; until then a squashed file gets a message asking for one saved without compression.
