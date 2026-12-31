# The game: Tower Defence

An isometric tactical tower defence on a moody miniature diorama. The board, lighting, camera, online rooms and placeable units exist. Enemies, waves, money and shooting do not exist yet.

## What it is

- One 12 x 8 board seen corner-on, like a model on a dark desk under a plum dusk with sunset along the top. It is the town of Tidewick: raised high ground, low ground, recessed steel lanes with hazard stripes, two red enemy gates on the left, one blue core (the goal, a fallen star) on the right.
- Four districts, each with its own colours, high floor, low floor, wall lights, cut-away earth and corner trinkets:
  - **The Kilns** (left): terracotta. High: herringbone brick with odd teal bricks. Low: split cinders with coals showing, some iron grates.
  - **The Glass Orchard** (top middle): jade and coral. High: glazed scales, some with a bronze leaf. Low: moss with blossoms and stepping stones.
  - **The Salt Market** (bottom): rose, cream, indigo. High: hand-painted floor tiles. Low: pink salt pans raked into ripples, with brine.
  - **Stargazers' Row** (right): lapis, violet, brass. High: star charts with a different moon phase on each tile. Low: polished star glass, a few chips faintly lit.
- Every district's lanes stay steel with the same stripes and arrows; soot, moss, salt or star glass creeps over the plates. High ground always wears a metal frame with corner bolts, low ground never does. Keep both rules so tiles stay readable.
- Six landmarks fill the blocked tiles: First Kiln, The Ear (brass horn), Glass Pear Tree, Sky Clock (turning brass arms), Lamplighter's Post, Salt Boat.

## The story

- "The nine-year sunset." A star fell on Tidewick at suppertime; the sun stopped halfway down to look and is still looking, so it is always dusk. Two red doors appeared and things come through to take the star back. The sea left to look for the night. The star says it did not fall, it jumped.
- People: Mirri (built The Ear), old Bosko (built the Sky Clock), the lamplighter (never gets to go home; says the doors breathe in before they open. A good warning before a wave).
- Told in nine loose pages that float over the landmarks, gates and core like paper lanterns. Choosing one reads it on the card and adds it to the Story book. Finding all nine puts a small star on the Sky Clock's empty arm. Found pages are kept on each player's own device and never sent to a room.
- Every other tile has one line about its district on the card.
- All story words are in `js/story.js`. New enemies, units and places should fit this world.

## The rest of the board

- Two lanes, one from each gate, meet just before the core. Painted chevrons are lit along them, and red-orange hologram chevrons run above them towards the core. The running ones are for the calm before a wave: switch `flow` off in main.js while a wave is on.
- Players choose a tile to inspect it. Their marker (a glowing gem and brackets) hops there, the camera leans in, and a card says what the tile is for. Tapping the chosen tile again, or Ping, sends a ring and a beam.
- Units (planning only, they do not fight yet). The tile decides the unit:
  - **Lookout** on high ground: a rail launcher. Covers 3 wide x 3 deep ahead, any height.
  - **Bulwark** on low ground: a shield wall. Covers the 3 tiles in front, but not high ground.
- An empty high or low tile that is chosen shows a hologram of its unit, its facing cone and the tiles it would cover, each lit at its own height. It starts out facing the most lane. Units are free and anyone in the room can turn or take back any unit. A unit wears its placer's colour.
- Pointing the mouse at a tile that fits a unit shows corner brackets and a hologram that builds itself up. Pointing at a placed unit shows its cone faintly.
- Air: drifting dust that slowly gives way to drizzle and back, sparks rising from the gates, the core and the kiln chimney.

## Controls

- Mouse: click a tile, right-drag (or left-drag) moves, wheel zooms.
- Touch: tap a tile, drag moves, pinch zooms. Place, Turn, Take back and Ping are buttons on the card.
- Keyboard: WASD moves, arrows choose a tile, F places, R turns, X takes back, Space/Enter pings, + and - zoom, C centres, T opens the Story book, L opens Look, Esc clears.

## Decisions so far

- Preg-B: visuals, lighting, camera feel and clean structure first; full gameplay comes later.
- Preg-B: narrow 24 degree lens, 45 degrees round, 35 degrees up; damped pan, zoom limits, slight tilt when inspecting.
- Preg-B: film-style tones, 2048 soft shadows fitted to the board, sharpness capped at 2x, cool sky + warm key + cyan/amber rims, fog into a dark vignette (first slate, now plum dusk).
- Preg-B: more creativity in the colours, textures and story around the map. This replaced the plain grey concrete and slate floors with the four districts and the story above.
- Preg-B: every tile is a bevelled 3D block with thick cut-away edges; surfaces are painted by code (colour, roughness, bump). No flat plastic look.
- Preg-B: board state stays separate from drawing; repeated shapes are drawn together.
- Preg-B: only things that shine by their own light may glow (gates, core, unit cores, projectiles, lane pulses, lamps, loose pages). Coals and star glass are lit but kept under the threshold. Glow threshold 0.85, strength 0.35. The terrain must never wash out.
- Preg-B: subtle contact shading under tiles and units, light film vignette.
- Preg-B: board feedback lives in the 3D world, not in 2D popups.
- Preg-B: a small Look panel tunes glow threshold and strength, sun direction and height, fog, exposure and weather live. It only changes that player's own screen. "Copy numbers" gives text to paste in the channel; if someone sends numbers to keep, make them the normal values in `js/look.js`.
- Preg-B asked for Vite, TypeScript and Three.js. The game must run by opening index.html with no build and no downloads, so the engine is hand-written WebGL 2 in plain JavaScript that does the same job.

## How it is built

Plain scripts sharing `window.TD`, loaded in order by index.html. When a file changes, raise its `?v=` number in index.html.

- `js/story.js`: district names and lines, the nine pages, which are found, and filling the Story book.
- `js/board.js`: pure board state. The map, districts and landmarks are text at the top; it also works out lane directions, distance to goal, gate-to-goal routes, unit ranges (`UNITS`, `reach`) and ray picking. No drawing.
- `js/session.js`: pure shared state (players, chosen tiles, pings, units), snapshots and restore. Every unit change goes through `order()`. Future game rules belong beside this, run by the host.
- `js/camera.js`: matrix helpers and `CameraRig`.
- `js/textures.js`: paints thirteen surfaces: concrete, slate, plate, hazard, metal, then a high and a low floor per district. The scene shader relies on that order.
- `js/shaders.js`: shadow, scene, hologram, backdrop, glow (rings, beams, range tiles, chevrons, brackets) and speck (dust, rain, sparks) programs. The alpha they write is self-lit strength / 4, which is what bloom reads.
- `js/post.js`: `Post`. Smooths edges, then contact shading, bloom, vignette and grain. If a device cannot do it, the board is drawn straight to the screen. Slow devices skip contact shading.
- `js/look.js`: the art-direction numbers and their panel.
- `js/renderer.js`: `SceneRenderer`. Reads the board and draws it. Three instanced shapes (block, drum, gem); `solid` lists never change, `moving` and `ghost` (hologram) lists are refilled every frame. Unit models are in `addUnit`, landmarks in `addLandmark`, corner trinkets in `addTrinkets`. Props can be painted with a `TINT`. Shader heights texture and desk position assume a 12 x 8 board.
- `js/sound.js`, `js/net.js` (relay connection), `js/main.js` (input, screens, rooms, frame loop).

## Online

- Online button on the first screen and in play. Rooms of up to 16 with a short code and a `?room=CODE` link; `?host=1` hosts straight away. The relay sees codes with `towe-` in front.
- The host decides who is where, which pings happen and which units stand on the board, and sends snapshots up to 15 times a second (twice a second when nothing changes). Others send only their choice, name, pings and unit orders. If the host leaves, the next host carries on.
- The host brings their units into the room; people joining get the room's units. Leaving or dropping keeps the units on your own board.
- Playing alone never connects. A dropped connection shows a message and drops to solo.
- Saved keys: `tower-defence.name`, `tower-defence.sound`, `tower-defence.look`, `tower-defence.story`.

## Still wanted

(none)
