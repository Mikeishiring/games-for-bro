# The game: Tower Defence

An isometric tactical tower defence on a moody miniature diorama. Drag units onto the board with DP, aim them on a four-way wheel, hold enemies up on the lane, pop the layers off everything that comes out of the doors, and spend the gold on upgrades. Hold for 20 waves, then go on for ever in freeplay. Alone or online.

## What it is

- One 12 x 8 board seen corner-on, floating in a dark charcoal-plum void with the last of the sunset along the top. It is the town of Tidewick: raised high ground, low ground, recessed steel lanes with hazard stripes, two red enemy gates on the left, one blue core (the goal, a fallen star) on the right.
- Four districts, each with its own colours, high floor, low floor, wall lights, cut-away earth, corner trinkets and a perk:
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
- Told in nine loose pages that float over the landmarks, gates and core like paper lanterns. Choosing one reads it in the drawer and adds it to the Story book. Finding all nine puts a small star on the Sky Clock's empty arm and wakes it: **once per run its button (or Z) stops every enemy for 2 seconds.** Found pages are kept on each player's own device and never sent to a room.
- All story words are in `js/story.js`. New enemies, units and places should fit this world.

## The battle

- "Wave N" (or G) opens the doors. They breathe in for 1.7 seconds, then the wave comes. Anyone in a room can start it. The top bar previews what is coming, and the doors it will come out of beat red.
- **Auto-start** (N) opens the next wave 4 seconds after the last one. It always waits for a person before wave 1 (its dot is hollow meanwhile) and after wave 20.
- **A run is 20 waves.** Holding wave 20 wins ("Tidewick holds!"). Freeplay follows for as long as they like, and enemies get tougher.
- The star has 20 health and gets 1 back per wave held. At 0 the run is over; "Try again" only clears the board (in the sandbox the units stay). The doors stay shut, and Auto-start with them, until somebody opens wave 1. The best wave held is kept on the device; runs that used the sandbox do not count.
- **Two separate purses:**
  - **DP** places units. Starts at 24, +1 a second. Up to 99 during a wave, but it stops filling at 30 between waves (and during the parade). Lamplighters make more.
  - **Gold** buys upgrades. Starts at 30, 1 per layer popped (layers that grew back pay nothing), 10 + 2 x wave number per wave held.
- At most 8 units at once (one more for every extra player in a room). Retreating gives back half the DP and 70% of the gold in its upgrades. A beaten unit gives back only that gold. Either way that kind needs its redeploy time before the next one.
- Every enemy has layers. **The colour says how many are left, for every kind: 1 pink, 2 lime, 3 orange, 4 violet**, and each layer has its own shape. Popping one flashes white for 60 ms, squashes and knocks it back, throws shards, and the next layer is there at once. No blow skips a layer. Pops in quick succession climb a scale.
- Who comes out:
  - **Scamp** (wave 1): small, fast, 1 to 2 layers at first, up to 4 later. Costs the star 1.
  - **Doorman** (wave 3 on): slow, carries a door that stops bolts from the front ("CLINK"). Beams, shells, slams, poles and cold light get through. When the door breaks it bangs and 3 quick Scamps run out. Costs 3.
  - **Kite** (wave 5 on): flies over the roofs and over lane units. Only Lookouts hit it and Stargazers slow it. Costs 2.
  - **The Bailiff** (wave 7, then every 5th): huge, 4 tough layers. Every layer lost drops 4 Scamps. Takes 2 places on a lane unit. Costs 10.
  - **The Landlord's airship** (every 10th wave: one on 10, two on 20): the boss, 4 huge layers. Follows the lane but nobody can hold it, and it is hardly slowed. Drops a Doorman per layer and 4 at the last. Costs 15.
- Traits an enemy can have on top:
  - **Camo** (wave 6): half see-through. Only units that see Camo go for it: Stargazer, Lookout with Night Eyes, Lamplighter with Open Flame. Standing in a Stargazer's cone or a Lamplighter's flare shows it to everyone. Whoever holds it notices it, and bursts, slams that reach it and beams hurt it anyway.
  - **Iron** (wave 8): bolts and poles clink off the outer layer. Shells, slams, beams, Open Flame and Star Lance break it. Eight knocks of a pole also wear it off, so a healed Lamplighter can never be stuck for ever.
  - **Regrow** (wave 9): grows a layer back after 3 seconds without a hit. Leaves float over it.
- **Block against split** is the heart of it: a unit on the lane holds only so many. Held enemies stop and hit it once a second. Heavy shells crack into quick little ones, and what does not fit slips past ("SLIPPED!"). Lane units have health; at 0 they go down. Everyone is fully mended when a wave is held.
- Waves grow until a few hundred enemies are out at once (cap 480). Waves 1 to 3 use one door, later ones both.
- Units aim before they shoot: draw back, fire, kick. Numbers float up where layers pop (in the layer's colour) and where tough layers are chipped (cream). A Bailiff or the airship losing a layer says "BREAK!" and everything stands still for 25 ms. Numbers and the freeze can be switched off under Look.
- "Parade of 360" in the Look panel sends 360 harmless enemies at once. A small counter shows frames a second, draw calls and enemies during it, or always if switched on.
- Alone the battle can be paused, and waits in the menu, the legend, the Story book and the Online window. It can run at double speed.

## The units

All numbers are in `js/units.js`. Each has **two upgrade paths of three tiers. Only one path can be finished; the other stops at 2** (3-2 or 2-3).

| Unit | Role | DP | Redeploy | Health | Stands on | Does | Path 1 | Path 2 | Overdrive |
|---|---|---|---|---|---|---|---|---|---|
| **Lamplighter** | Vanguard | 8 | 8 s | 45 | Lane | Holds 2, makes 2 DP every 6 s in a wave | Lamp oil: Full Oil Can, Long Wick, Lantern Night | Lamp pole: Weighted Pole, Stout Boots, Open Flame | A flare: DP at once, shows all Camo |
| **Bulwark** | Defender | 16 | 18 s | 120 | Lane | Holds 3, slams everyone round it | Wall: Thick Plate, Bastion (holds 5), Living Wall | Slam: Heavy Slam, Quake Slam, Hammerfall | Throws everyone back |
| **Lookout** | Sniper | 12 | 14 s | 30 | High | Fast bolts, Kites too. Every 5th shot is a beam (pips show the count) | Spyglass: Quick Hands, Night Eyes, Scatter Volley | Rail: Long Barrel, Rail Piercer, Star Lance | One huge beam |
| **Kiln Mortar** | Artillery | 18 | 18 s | 30 | High | Slow shells that burst over a crowd, not on the tile next to it, not on Kites | Clay: Hot Clay, Big Pots, Ember Pool | Fuse: Quick Fuse, Cluster Pots, Clay Storm | Six shells |
| **Stargazer** | Medic | 14 | 14 s | 30 | High or low | Heals lane units in its cone, shows Camo, slows, strips doors and heavy coats | Pear light: Ripe Pears, Orchard Bloom, Night Harvest | Cold light: Colder Light, Glass Breaker, Long Night | Freezes its cone and heals it |

- The Stargazer may stand on low ground too, so low tiles stay useful now that the Bulwark stands on the lane.
- Enemies never attack units on high or low ground, only whoever holds them.
- Every unit counts the layers it popped.
- A ring round each unit's plinth fills with its hits. When full it beats gold, and a gold bolt hangs over the unit. Between waves an Overdrive cannot be used.
- Lookouts and Mortars can go for First, Strong, Close or Last. Lane units hit whom they hold first, Stargazers heal whoever is worst off.
- A unit wears its placer's colour, and a gold stud for each upgrade. Anyone in a room can turn, upgrade or retreat any unit.

## The screen

- **The camera fits the board between the bars** so that nothing important is covered.
- **Top bar**, slim: health and gold left; wave, how many are left, the preview or the boss's health bar in the middle; Auto, the wave button, 1x/2x, Pause and one gear right. Story, Online, Look, Sound, Who is who (what colours, enemies and traits mean), Whole board, Restart and Title screen are inside the gear.
- **Units, bottom right**: cards with a class icon, DP cost and a clock-hand sweep while redeploying. The DP count is over them with a thin white line that fills once per DP.
- **Overdrives, bottom left**: one row, never wrapping, of up to 8 places. Each place has its own key and one round button whose ring sweeps round as its unit charges. **A unit keeps its place and key for as long as it stands.** When it goes, the place stays empty and the next unit placed gets it. With more units than places (rooms, sandbox) your own go first; the rest still have the gold bolt and the drawer. The Sky Clock comes last in the row once awake.
- **Placing**: while a unit is in hand every free tile it fits is lit from edge to edge, all over the board, and the six landmarks are dimmed and crossed out. Over a tile there is a hologram and the tiles it would cover. Hold it over a tile for a moment and a **diamond wheel with four ways to face** opens on the tile; drag towards one and let go to deploy. Letting go on the tile first and then aiming works too, and a quick tap aims by itself. Dragging well away from the wheel closes it. **Letting go anywhere the unit does not fit puts it back.** While a unit is in hand one finger or the left button never moves the camera; only two fingers, the right button, the wheel and the keys do. Alone the battle runs at 0.15 of its speed meanwhile; in a room it never slows.
- **Clicking a unit** slows the battle to 0.15 in a wave (alone), lights up its range, shows green health and gold charge bars in the world, and opens **the drawer on the opposite side of the screen**: name, health, live pop count, turn buttons, number badges, the strip < First | Strong | Close | Last > with the current one lit, both upgrade paths with pips and prices, Overdrive, Retreat. On an upright phone it is a sheet along the bottom, or the top for low tiles. Health and charge bars always show under lane units and hurt units.
- **Block pips** beside a lane unit's bars: one square per place, filled when taken, amber when all are. More than 3 go in two rows.
- **Nearly down**: under 35% health a unit gets a beating red ring and a soft ping, once until it is patched up.
- Clicking the gold bolt over a unit fires its Overdrive straight away. Between waves, clicking any other tile opens the drawer with what it is, its district's perk, or a story page.
- **Perk pill**: one line over the tile while a unit is carried ("+1 range · Glass Orchard"), grey where the perk does not help. Over the dock it names the district that suits the unit.
- Menu, legend, Look panel and drawer are never open together.
- **Words have three places.** Top centre (`announce`): waves, and what is new in them. Middle (`banner`): the airship, and winning. Small and low, just above the units (`toast`): errors, hints, everything that passes. A toast must never go to the top, so it can never push away a wave's lesson such as Camo on wave 6. At the top, words wait while something covers them.
- **Nothing on the screen may overlap anything else, at 1280 x 800 and at 390 x 844** (also check in between):
  - Menu, legend, Look panel and the right-hand drawer end above the units and the DP bar and scroll inside. Look's Close and the legend's "Got it" always stay in view.
  - The speed counter is in the top bar; on screens under 1100 wide it is in the free corner of the DP line.
  - The Overdrive row takes only the room the units leave. Under 900 wide it goes above them.
  - On an upright phone the units and Overdrives are hidden while the drawer lies over them, and words go under a drawer that is at the top. On a phone on its side they are hidden under an open panel. A drawer in a window less than 640 high may cover the corner it is in.
  - The Story book sits under the top bar; only its pages scroll, so "Back to the board" is always there.
  - The perk pill moves out of the way of words.
- **Graphics** is the first choice in the Look panel: Balanced (normal: 2x edge smoothing, lighter rain), Fast (no edge smoothing, plainer textures, least rain, no small extras; for older computers) or High (4x smoothing, sharper slanted textures, full rain). All draw every dot of the screen.
- If the browser draws without the graphics card, a message says how to turn that on.
- **Sandbox** is a tick near the top of the Look panel: everything free, no limit, no waiting. In a room only the host can switch it.
- Choosing a tile or unit never moves the camera. It only leans in for a story page between waves.
- Painted chevrons are lit along the lanes, and red-orange hologram chevrons run above them between waves. Ping is only there in a room. Air: drifting dust that slowly gives way to drizzle and back, sparks from the gates, the core and the kiln chimney.

## Controls

- Mouse: click a tile or unit, right-drag (or left-drag) moves, wheel zooms, drag units from the dock.
- Touch: tap, drag moves, pinch zooms, twist two fingers to turn the view. Everything has a button.
- The view turns up to 20 degrees either way (Q and E). "Whole board" straightens it.
- Keyboard: 1 to 5 pick up a unit (arrows move it, R turns it, F puts it down, Esc puts it back), arrows choose a tile, WASD moves, G starts the wave, N Auto-start, Space pauses alone and pings in a room, P pauses, V changes speed, 6 7 8 9 0 J K M fire the Overdrives in the eight places of the row (a unit's key never changes while it stands), Z Sky Clock, + and - zoom, C centres, B Story book, L Look, Esc clears.
- On a chosen unit: R and Shift+R turn, T target, U and I upgrade path 1 and 2, E Overdrive, X retreats.

## Decisions so far

- Preg-B: narrow 24 degree lens, 45 degrees round, 35 degrees up; damped pan, zoom limits.
- Preg-B: film-style tones, 2048 soft shadows fitted to the board, picture size capped at 2x.
- Preg-B: more creativity in the colours, textures and story around the map. This gave the board the four districts and the story above.
- Preg-B: keep the terrain desaturated so high-colour enemies, shots and ranges read at a glance. The patterns, landmarks, lights and story stay.
- Preg-B: 300+ enemies at once at 60 frames a second, drawn together by shape; layers that peel; smooth paths; pooled shots, beams, rings and shards.
- Preg-B: every tile is a bevelled 3D block with thick cut-away edges; surfaces are painted by code. No flat plastic look.
- Preg-B: the rules stay separate from drawing; repeated shapes are drawn together.
- Preg-B: only things that shine by their own light may glow. Coals and star glass are lit but kept under the threshold. Glow threshold 0.85, strength 0.35. The terrain must never wash out. Light sources keep their colour in the middle; never flat white blobs.
- Preg-B: board feedback lives in the 3D world, not in 2D popups. (The facing wheel is laid flat over the tile for the same reason.)
- Preg-B: a small Look panel tunes the picture live, only on that player's own screen. "Copy numbers" gives text to paste in the channel; if someone sends numbers to keep, make them the normal values in `js/look.js`.
- Preg-B: combat must read at full-board zoom. Patterns loud on walls and bevels, quiet on tops; units 1.35 times bigger, on dark plinths, with a lit outline. Keep all four districts, the landmarks and the nine pages.
- Preg-B: a tap on anything standing or floating on a tile chooses that tile.
- Preg-B: under 40 draw calls in the stress test (each own model loaded adds 2).
- Preg-B: units and props can be swapped between block models, .glb models and flat cut-outs on that player's own screen. Files a player loads are never sent or kept. Painted cut-outs exist only for the Lookout and Bulwark, not yet for the Lamplighter, Kiln Mortar and Stargazer.
- Preg-B: a sharp picture. Slanted textures filtered 4x (Balanced) or 8x (High), no film grain, a last sharpening pass, darker surroundings with small warm lights, matt against mirror. The dark void replaces the desk.
- Preg-B: no camera zoom when choosing tiles or units.
- Preg-B: the wording is "Doormen block frontal bolts".
- Preg-B: Overdrive beams and Cluster Pots must hold 60 frames a second. Glow in the air has a limit per picture.
- Big City Egg and Preg-B, latest (version 9): it lagged on slower PCs, so the picture was made much cheaper while looking richer. Aim: 3x faster on the same machine (never measured on a real slow PC; ask how it runs). Never blur the picture to save time on an ordinary screen: slow devices lose small extras first, edge smoothing last. Do not bring back a shading pass over depth, a full-size extra picture, or a shadow map of the whole town every frame.
- Preg-B, latest (version 10): a pass over clarity and layout. Nothing overlaps, errors apart from announcements, free tiles lit and landmarks crossed out, letting go off a tile cancels and never pans, fixed Overdrive places, "Try again" waits for wave 1, Block pips, the low health ring and ping, and the Fast graphics choice. To keep: the town's shadows drawn once, under 40 draw calls, four districts, nine pages, no errors in the console. New marks in the world go on the letter sheet, not on the page.
- Preg-B, latest (version 9): shadows sink into plum and indigo, edges in the sun are amber, bevels and units have a crisp cold rim, lanterns and doors glint sharply in the puddles, creases are thin and dark.
- Preg-B, latest (version 8): the screen redesign. Slim top bar that never covers the board, everything rare inside one gear, units bottom right, Overdrives bottom left, facing wheel on the tile, 0.15 slow motion, upgrade drawer opposite the unit. This replaced the bottom-centre dock, the card and the battle bar.
- Preg-B, latest (version 8): DP to place and gold to upgrade; melee units stand on the lane, hold enemies and have health; five roles; two paths of three tiers, 3-2 at most; pop counts; 20 waves then freeplay; Camo, iron, Regrow, Kites and an airship boss on 10 and 20; pops that climb in pitch. This replaced coins, the Bulwark beside the lane, the single upgrade with two branches, and endless-only waves.
- Preg-B asked for Vite, TypeScript and Three.js. The game must run by opening index.html with no build and no downloads, so the engine is hand-written WebGL 2 in plain JavaScript that does the same job.

## How it is built

Plain scripts sharing `window.TD`, loaded in order by index.html. When a file changes, raise its `?v=` number in index.html (style.css too).

- `js/board.js`: pure board state. The map, districts and landmarks are text at the top; it also works out lane directions, distance to goal, gate-to-goal routes, which tiles a unit covers (`reach`), the best way to face, and ray picking.
- `js/units.js`: the five units' costs, numbers, words and paths. `level` is one number for both paths: path 1 tiers x 4 + path 2 tiers (15 is not allowed). Use `TD.pathsOf`, `nextTier`, `raise`, `legalLevel`. `TD.statsOf(type, level, tile)` gives a unit's numbers with upgrades and district perk in them. `TD.badgesOf` words the badges and `TD.perkOf` the perk pill; change them together with the perks.
- `js/story.js`: district names, lines and perk words, the nine pages, which are found, and filling the Story book.
- `js/sim.js`: `Sim`, the battle rules and nothing else: kinds, traits, wave plans, routes, holding, health, splitting, shooting, healing, Overdrive, gold, DP. Steps of 1/30 second. It leaves what happened in `events`, which main.js hands to the sound and the picture. Beaten units go in `fallen` for the session. Balance numbers are at the top and in `planWave`. An enemy's look goes to the picture as the bits in `Sim.FLAGS`.
- `js/session.js`: pure shared state (players, chosen tiles, pings, units, waiting times, sandbox, speed, Auto-start, and the `sim`), snapshots and restore. Every unit change and wave start goes through `order()`; buying is `['up', column, row, path * 4 + tier]`.
- `js/creatures.js`: one low-poly model per kind and layer, the bolt and the shell, and the layer colours.
- `js/swarm.js`: `Swarm`, draws the battle from the sim and its events. All enemies, bolts and shells are one draw call: models lie in a texture in chunks of 96 corners. Camo dots and iron steel are in the creature shader (`vTrait`). Fixed pools for everything else. Words that float up must be listed in `letterSheet`; the gold bolt, its halo, the Regrow leaves, the bars and Block pips under units, the low health ring and the crosses on landmarks are pictures on the same sheet (`SIGN_ART`, placed in `signs`). `exact` lets a sign be smaller than a letter. Beams and rings share a limit on how much of the screen light may cover (`MOST_LIGHT`): past it beams get thinner and the oldest rings are left out. Has its own shaders.
- `js/steady.js`: `Steady`, decides from frame times what to leave out. Steps: everything; fewer extras (`rich` off: single shadow looks, less light in the air, 120 raindrops); fewer dots, only on screens finer than full HD; no edge smoothing (`smooth` off). `sharpen()` in main.js sets the floor. Up again only between waves, straight to what the last wave needed when the next one opens, and back to full if nothing ever helped.
- `js/assets.js`: `TD.assets`, the registry of what units, landmarks and gates look like (`built`, `cutout`, `file`), the .glb reader (one mesh, one picture, standing pose, no Draco), the painted cut-outs and the "Swap a model" panel. A picture named like `lookout-3x2.png` is a sheet: 3 poses across, front and back down. To ship a model with the game, put its bytes in a script and `offer` it; a page opened as a file cannot fetch one.
- `js/camera.js`: matrix helpers and `CameraRig`. `rig.pad` is how many pixels the bars take at the top and bottom; `measure()` in main.js sets it, along with the CSS sizes `--bar`, `--squad`, `--skills` and `--floor` (the highest of what stands along the bottom). Everything that must not overlap is placed with those four, and with the body classes `panelled`, `sheet-low` and `sheet-high`.
- Two clocks: `scene.time` is real time; `scene.beat` and `scene.step` are the battle's, which slow, double and stop with it (`tempo()` in main.js). Anything about the fight must use the second.
- `js/textures.js`: paints thirteen surfaces: concrete, slate, plate, hazard, metal, then a high and a low floor per district. The scene shader relies on that order. The second map holds slope across, slope down, roughness, cavity; the slopes are worked out once from the bumps. Plate, ash and star glass keep "grown over" or "lit from inside" where the others keep metalness, and the scene shader knows which. Puddles lie where the slate's roughness is lowest.
- `js/shaders.js`: shadow, scene, hologram, backdrop, glow (rings, beams, range tiles, chevrons, brackets) and speck (dust, rain, sparks) programs. The alpha they write is self-lit strength / 4, which is what bloom reads. In the scene shader only the sun gets the full light sum (`lit`), all others the cheap one (`quick`); creases are `contact()`. Textures read inside an `if` must use textureGrad or textureLod.
- `js/post.js`: `Post`. Smooths edges, then a three-size Kawase bloom starting at a quarter of the picture, then one last pass with sharpening, bloom and vignette together. If a device cannot do it, the board is drawn straight to the screen.
- `js/look.js`: the art-direction numbers and their panel.
- `js/renderer.js`: `SceneRenderer`. Reads the board and draws it. Two shadow maps: `townShadow` (2048, everything in the `solid` lists, drawn only when `baked` is false: at the start, when the sun moves, when a model is swapped) and `quickShadow` (1024, everything in the `moving` lists, every frame). Enemies and units also get a soft blob on the ground from swarm.js. Tiles are listed nearest first and the backdrop is drawn after the board, so hidden dots are not painted. `GRAPHICS` at the top says what Fast, Balanced and High mean. Three instanced shapes (block, drum, gem); `solid` lists never change, `moving` and `ghost` (hologram) lists are refilled every frame. Unit models are the recipes near the top (`TD.assets.define`), which get the tiers of both paths as `a` and `b`; their plinth and gold studs are in `addUnit`, charge ring in `drawCharge`, aiming and recoil in `drawUnits`, landmarks in `addLandmark`. Shader heights texture and void assume a 12 x 8 board.
- `js/sound.js`, `js/net.js` (relay connection), `js/main.js` (input, wheel, dock, drawer, Overdrive buttons, screens, rooms, frame loop).

## Online

- Online button on the first screen and in the gear. Rooms of up to 16 with a short code and a `?room=CODE` link; `?host=1` hosts straight away. The relay sees codes with `towe-` in front.
- The host decides who is where, which pings happen, which units stand on the board, gold, DP and the whole battle, and sends snapshots up to 15 times a second (always during a wave, twice a second when nothing changes). Enemies are packed as 11 letters each, so 480 fit in one message; what happened since the last snapshot goes along as 6 letters each. Others move the enemies on between snapshots and work out the pops by comparing. Others send only their choice, name, pings and orders. If the host leaves, the next host carries on.
- Gold, DP, the unit limit, the speed and Auto-start are shared by the room. DP fills 20% faster for every extra player. Redeploy times are each player's own.
- The host brings their units and battle into the room; people joining get the room's. Leaving or dropping keeps the units on your own board.
- Playing alone never connects. A dropped connection shows a message and drops to solo.
- Saved keys: `tower-defence.name`, `tower-defence.sound`, `tower-defence.look`, `tower-defence.story`, `tower-defence.best`, `tower-defence.models` (cut-out or blocks).

## Still wanted

- Preg-B: Draco-compressed .glb models. Needs a Draco decoder written into the game; until then a squashed file gets a message asking for one saved without compression.
