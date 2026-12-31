# The game: Tower Defence

An isometric tactical tower defence on a moody miniature diorama. The board, lighting, camera and online rooms exist. Towers, enemies, waves and money do not exist yet.

## What it is

- One 12 x 8 board seen corner-on, like a model on a dark desk at twilight. Original look: raised concrete high ground, wet slate low ground, recessed steel lanes with hazard stripes, two red enemy gates on the left, one blue core (the goal) on the right.
- Two lanes, one from each gate, meet just before the core. Lit chevrons run along them towards the core.
- Players choose a tile to inspect it. Their marker (a glowing gem and brackets) hops there, the camera leans in, and a card says what the tile is for. Tapping the chosen tile again, or Ping, sends a ring and a beam.
- Planned roles: ranged towers on high ground, close-up towers on low ground, enemies on lanes, nothing on machinery.

## Controls

- Mouse: click a tile, right-drag (or left-drag) moves, wheel zooms.
- Touch: tap a tile, drag moves, pinch zooms.
- Keyboard: WASD moves, arrows choose a tile, Space/Enter pings, + and - zoom, C centres, Esc clears.

## Decisions so far

- Preg-B: visuals, lighting, camera feel and clean structure first; full gameplay comes later.
- Preg-B: narrow 24 degree lens, 45 degrees round, 35 degrees up; damped pan, zoom limits, slight tilt when inspecting.
- Preg-B: film-style tones, 2048 soft shadows fitted to the board, sharpness capped at 2x, cool sky + warm key + cyan/amber rims, fog into a dark slate vignette.
- Preg-B: every tile is a bevelled 3D block with thick cut-away edges; surfaces are painted by code (colour, roughness, bump). No flat plastic look.
- Preg-B: board state stays separate from drawing; repeated shapes are drawn together.
- Preg-B asked for Vite, TypeScript and Three.js. The game must run by opening index.html with no build and no downloads, so the engine is hand-written WebGL 2 in plain JavaScript that does the same job.

## How it is built

Plain scripts sharing `window.TD`, loaded in order by index.html. When a file changes, raise its `?v=` number in index.html.

- `js/board.js`: pure board state. The map is text at the top; it also works out lane directions, distance to goal and ray picking. No drawing.
- `js/session.js`: pure shared state (players, chosen tiles, pings), snapshots and restore. Future game rules belong beside this, run by the host.
- `js/camera.js`: matrix helpers and `CameraRig`.
- `js/textures.js`: paints five surfaces (concrete, slate, plate, hazard, metal).
- `js/shaders.js`: shadow, scene, backdrop and glow programs.
- `js/renderer.js`: `SceneRenderer`. Reads the board and draws it. Three instanced shapes (block, drum, gem); `solid` lists never change, `moving` lists are refilled every frame. Shader heights texture and desk position assume a 12 x 8 board.
- `js/sound.js`, `js/net.js` (relay connection), `js/main.js` (input, screens, rooms, frame loop).

## Online

- Online button on the first screen and in play. Rooms of up to 16 with a short code and a `?room=CODE` link; `?host=1` hosts straight away. The relay sees codes with `towe-` in front.
- The host decides who is where and which pings happen, and sends snapshots up to 15 times a second (twice a second when nothing changes). Others send only their choice, name and pings. If the host leaves, the next host carries on.
- Playing alone never connects. A dropped connection shows a message and drops to solo.
- Saved keys: `tower-defence.name`, `tower-defence.sound`.

## Still wanted

(none)
