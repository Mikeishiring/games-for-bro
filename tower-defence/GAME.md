# The game: Tower Defence

An isometric tactical tower defence on a moody miniature diorama. Drag units onto the board with DP, aim them on a four-way wheel, hold enemies up on the lane, pop the layers off everything that comes out of the doors, and spend the gold on upgrades. Hold for 20 waves, then go on for ever in freeplay. Alone, or online with friends who each have their own units and purse.

## What it is

- Two maps to choose from (see "The maps"). Each is one town block seen corner-on, standing on a stone quay in a pool of cool mist, in a dark charcoal-plum void with the last of the sunset along the top: raised high ground, low ground, one warm stone road with a pale kerb, red enemy gates on the left, one blue core (the goal, a fallen star) on the right.
- Four districts, each with its own colours, high floor, low floor, house fronts, wall lights, cut-away earth, corner trinkets and a perk:
  - **The Kilns** (left): terracotta. Fronts: small arched windows under iron lintels. Perk: shells burst 15% wider.
  - **The Glass Orchard** (top middle): jade and coral. Fronts: glass bays between mossy terraces. Perk: units on high ground reach 1 tile further.
  - **The Salt Market** (bottom): rose, cream, indigo. Fronts: one wide shop window over glazed tiles. Perk: its lanes slow freshly split enemies by 20%.
  - **Stargazers' Row** (right): lapis, violet, brass. Fronts: tall amber or indigo windows with brass between. Perk: Overdrive charges 25% faster.
- **The outline of the map** is drawn by three things: a pale stone edge with a faint light of its own that steps up and down along the outer roofs, the lit quay below it, and the mist round that. It has to read at a glance at any zoom, so nothing else on the edge may be as pale.
- **Three things read before anything else: the units, the road and the outline.** Each has something nothing else on the board has. Units: the enamel of their card in the dock (`TINT.own`, `TINT.light`), a pale line all round them and a plinth in their colour, drawn 1.6 times their recipe and up to 1.95 on a small screen. The road: the only warm ground, without gaps, with a kerb along both sides. Landmarks, tile edges and roof patterns step back with the whole board in view and come up as you zoom in, so a landmark is never taken for a unit.
- **The outer edge is real houses.** The two sides that face the player are built, not painted: brick warehouses with hoists and crates (Kilns), glass bays under green copper (Orchard), shops with awnings, shutters and flower boxes (Salt Market), blue and violet town houses with balconies and porches (Stargazers' Row), and a water gate with a raised portcullis under the star. Neighbours of the same height share one wide house. Behind the glass are rooms with shelves, rugs, lamps and somebody pacing about. Low rooftops with chimneys and dormers stand behind the two far sides.
- **The inside stays calm.** Inner house fronts and floors are muted with the whole board in view, and their colour, lit windows and trinkets come up as the player zooms in. Roofs are quiet and only wear a metal frame, so units read at a glance.
- **Living street.** Between waves 14 tiny townspeople stroll along the kerbs and about as many again along the quay. When the doors breathe in they run indoors, and nobody is about while there is fighting.
- The town is drained to cool slate so units, enemies, shots and ranges are the strongest colours on screen. A quarter of the district colour shows between waves and less in a wave. "Town colour" in the Graphics panel brings it back (0 slate, 1 full). Units, markers, lights and enemies are never drained.
- **Walls and the road have real depth**: the joints of the walls and the studs of the road sink in and hide behind each other as the view moves, and throw tiny shadows of their own. Roofs and low ground are flat and plain. "Surface depth" in the Graphics panel, normally 1, 0 is flat. Off with Fast graphics and on devices that struggle, finest with High.
- **Every surface answers light as its material would**: painted tiles, glazed scales and star glass have a soft sheen, the odd glazed brick shines among matt ones, and the highest studs and stones stand out of the puddles.
- Apart from that odd glazed one, brick, cinders, concrete and earth are dead matt. The only mirrors on the ground are puddles on the lanes; rain spreads them. Ambient light is low; lanterns, fires, doors, the core and unit cores light small pools round them.
- Every district's lanes are the same warm road with the same kerb and bold arrows. Keep it the only warm ground, and darker than the enemies on it. Roofs and low ground are plain slabs in a soft tint of their district, with no pattern and nothing standing on them: high ground is the lighter one, with one thin line let into it, low ground the darker one without. Keep both rules so tiles stay readable.
- **Miniature blur**: a very light blur in only the top and bottom 15% of the picture, like a photo of a model. The middle is always fully sharp. "Miniature blur" in the Graphics panel, normally 0.35, 0 is off.

## The maps

- **Tidewick** (12 x 8, the classic one, 1 to 4 players): two doors, six landmarks (First Kiln, The Ear, Glass Pear Tree, Sky Clock, Lamplighter's Post, Salt Boat) and the nine story pages. Its layout does not change.
- **The Dry Harbour** (16 x 10, co-op, 2 to 8 players): three doors, lanes round a raised citadel in the middle, one star. No story pages. It has pits, two sluices and two landmarks the team pays for:
  - **Sluices** (West and East): a glowing barrier at a junction. Any player throws one for 8 DP and everyone who has not got there yet goes the other way. Then both rest for 25 seconds. The arrows on the lanes turn with them.
  - **Harbour Lighthouse** (60 gold, 10 at a time, from anyone): its turning beam shows every Camo enemy it sweeps over, and units in its light charge 25% faster.
  - **Harbour Flood Bell** (80 gold, the same way): anyone can ring it (H), once every 5 waves. Every enemy walks at half speed for 3 seconds.
- Pick the map on the title screen, in the lobby of a room or under Match Settings. The title always starts on Tidewick; a new room starts on The Dry Harbour, unless the host brings a battle along. In a room the host picks. From 4 players on, The Dry Harbour is marked "Best for your crew". A new map starts at once on an untouched board, otherwise with the next run.

## The story

- "The nine-year sunset." A star fell on Tidewick at suppertime; the sun stopped halfway down to look and is still looking, so it is always dusk. Red doors appeared and things come through to take the star back. The sea left to look for the night. The star says it did not fall, it jumped.
- Told in nine loose pages that float over Tidewick like paper lanterns. Choosing one reads it in the drawer and adds it to the Story book. Finding all nine wakes the Sky Clock: **once per run its button (or Z) stops every enemy for 2 seconds**, on any map. Found pages are kept on each player's own device and never sent to a room.
- **The operators** each say a short line when placed and on Overdrive, as a small bubble with little vowel sounds, never recorded speech: Vesper (Lamplighter), Bram (Bulwark), Mirri (Lookout; she also built The Ear), Cinder (Kiln Mortar), Lina (Stargazer) and Gale (Tide Pusher). Old Bosko built the Sky Clock.
- Story words are in `js/story.js`, the operators' in `js/units.js`. New enemies, units and places should fit this world.

## The battle

- "Wave N" (or G) opens the doors. Those this wave uses breathe in for 1.7 seconds (they pulse, amber chevrons run over the first two tiles of their lanes, the other doors go dark), then the wave comes. The top bar previews what is coming, the doors it will come out of beat red, and a **ribbon of light** runs the whole way each of them leads (blue through the air when there are Kites).
- **Auto-start** (N) opens the next wave 4 seconds after the last one. It always waits for a person before wave 1 and after wave 20.
- **Call Wave Early**: once 65% of the wave is out of the doors and something is still walking, the gold button calls the next wave at once; who has not come out yet still does. **The prize shrinks with the danger**: each player gets 36 gold plus the wave number (at most 20) x the share of the wave still alive, and 5 DP plus up to 10 more by the same share. In practice 21 to 55 gold. The button shows the amounts live (`callPrize` in sim.js). Holding on to it is always safe; it must never pay so much that waiting is wrong.
- **Dare**: between waves, a small Dare button sits beside the preview of the next wave (no key of its own: the letters are taken; Tab reaches it). Armed, that one wave brings half as many again of the small enemies, a quarter faster, and **every pop pays double**: about three times the gold of the plain wave. The preview shows the bigger numbers at once. It holds for one wave, bosses and Crowned ones are not multiplied, a dared wave cannot be called early out of (one prize at a time), a wave that is tried again is never dared, and Auto-start never arms it. In a room only the host arms it and everyone sees it (`setDare`, `DARE_MORE`, `DARE_PACE`, `DARE_PAY` in sim.js; it travels in the snapshot beside `show`). The plain wave must always stay a sound choice.
- **A run is 20 waves.** Holding wave 20 wins ("Tidewick holds!"). Freeplay follows for as long as they like.
- The star has 20 health and gets 1 back after waves 5, 10 and 15 only. From 10 down it flickers and cracks, from 5 down the cracks glow red. **Star Flare**: once a run, when it drops to 5 or less, it throws back everyone near it and gives every player 12 DP.
- **When the star is lost** the summary offers **Retry Wave** (board, DP, gold, relics and star exactly as they were before that wave) or **New Run**. It shows the wave reached, the unit that popped the most in the whole run (also one that has left the board), and doctrine and relics; in a room also Most Pops, Damage Tanked, Clutch Saves and Assists. After wave 20 it comes up too, with **Freeplay**. The best wave held is kept on the device; runs that used the sandbox do not count.
- **Every player has their own purse:**
  - **DP** places units, and pays for Surges and the Sky Clock. Everyone starts with 18, and it stays there until wave 1 opens, so waiting pays nothing. From then on +0.7 a second. Up to 99 during a wave, but it stops filling at 18 between waves. Lamplighters make more.
  - **Gold** buys upgrades and room for more units, and deals a relic pick again. Starts at 15, 1 per layer your own units pop (layers that grew back pay nothing), and 10 + 2 x wave number for every wave held, to each player.
- **Places**: each player starts with room for 6 units alone, 4 with two players, 3 with three or four, 2 from five on, and **buys room for more with gold**: 40 for the first, then 60, 90, 130, 180, 240, 310, 390, 480 and 580. Ten more alone (16 units), 4 more with two players, 3 with three or four, 2 from five on. Bought places last for the run, and Retry Wave takes back the ones bought in the wave that was lost. Upgrades and places come out of the same gold, so a wider board and a stronger one are both ways to play (`capOf`, `placeCost`, `ROOM` in session.js).
- Retreating gives back 60% of the DP and 75% of the gold in its upgrades. A beaten unit gives back only that gold. Either way that kind needs its redeploy time.
- Every enemy has layers. **The colour says how many are left, for every kind: 1 pink, 2 lime, 3 orange, 4 violet**, and each layer has its own shape. Popping one flashes, squashes and knocks it back, and the next layer is there at once. No blow skips a layer. Pops in quick succession climb a scale.
- Who comes out:
  - **Scamp** (wave 1): small, fast. Costs the star 1. Scamps that fall out of something hop apart for a moment.
  - **Doorman** (wave 3 on): slow, carries a door that stops bolts from the front ("CLINK"). Beams, shells, slams, poles and cold light get through. When the door breaks it bangs and 3 quick Scamps run out. Costs 3.
  - **Kite** (wave 4 on): flies over the roofs and lane units. Only Lookouts hit it and Stargazers slow it. Costs 2.
  - **Ember Slinger** (wave 5 on): shoots at units while it walks, always at whoever was placed last of those in its reach. 0.7 seconds before, a red arc leads to them, a reticle closes in on them and it chirps twice. Costs 2.
  - **The Bailiff** (wave 7, then every 5th): huge, 4 tough layers. Every layer lost drops 4 Scamps. Takes 2 places. Costs 10.
  - **The Landlord's airship** (every 10th wave: one on 10, two on 20): the boss. Nobody can hold it. Drops a Doorman per layer and 4 at the last. Costs 15.
- Traits an enemy can have on top:
  - **Camo** (wave 5): only units that see Camo go for it: Stargazer, Lookout with Night Eyes, Lamplighter with Open Flame. A Stargazer's cone, a Lamplighter's flare or the Lighthouse shows it to everyone. Bursts and beams hurt it anyway.
  - **Iron** (wave 8): bolts and poles clink off the outer layer. Shells, slams, beams, Open Flame and Star Lance break it. Eight knocks of a pole also wear it off.
  - **Regrow** (wave 9): grows a layer back after 3 seconds without a hit.
  - **Crowned Elite** (wave 8, then every 3rd): one Doorman, Ember Slinger or Bailiff with a crown and three times the health. Beating it gives everyone a relic pick.
- **Four elements**: Ember (Kiln Mortar, Lamplighter with Open Flame, Coal Bed), Glass (Lookout, Glass Caltrops), Brine (Bulwark, Tide Pusher, Brine Slick), Starlight (Stargazer, Lamplighter). An element stays on an enemy for 2.2 seconds, **as a small disc with its sign over its head**, and reacts with another, whoever put it there. Each reaction calls its name in a colour of its own, and several in a row climb a few notes:
  - Brine + Ember: **Steam Burst**, hurts everyone round it. Starlight + Glass: **Shatter**, hits harder and breaks doors. Brine + Starlight: **Deep Freeze**, stops an enemy that nobody holds. Ember + Starlight: **Solar Flare**, 2 more damage to everyone near it, shows Camo for 4 seconds and melts iron.
- **Resonance**: two of one sort, relics and your doctrine together, add something; three make it half as strong again. Ember: Steam Bursts and Solar Flares leave coals. Glass: Shatters splash onto one more. Brine: held and frozen enemies take 25% more. Starlight: two Overdrives in a row link up, also alone. Helidrop: units land with a shockwave that slows. Contracts have none. `TD.resonance` in relics.js, the numbers at the top of sim.js.
- **Surge** (F on a chosen unit): 15 DP for 40% Overdrive charge and 2 seconds of 60% more speed, in a wave, every 8 seconds for each unit. It is what DP is for once the board is full.
- **Sky Clock** (every page found): stops everyone for 2 seconds. The first time is free; on Tidewick it can be wound up again after 5 waves for 25 DP.
- **Relics**: after waves 3, 6, 9, 12, 15 and 18, and for every Crowned Elite, each player picks 1 of 3 cards. Alone the battle waits; in a room there are 15 seconds and then the first card is taken. 20 relics in six sorts (the four elements, Helidrop, and risky Contracts), each sort with its own sign. The first card comes from your own doctrine. **Reroll** (R) deals three others for 20 gold, once in every pick. A card shows how far its sort resonates, with the place it would fill beating, what that adds if it would light up, and which of your units on the board it would boost (`TD.boosts`). Cards can be taken 0.3 seconds after they land, by a press or with 1 to 3, and settle for 150 ms. The board behind is dimmed, and blurred too when alone (never with Fast graphics). Messages wait until the pick is over. Owned relics show at the top left as small tinted chips, **grouped by sort behind a sign with three pips**, gold once all three are lit, under each player in the Team Strip, and in the summary; pointing at one or tapping it opens a small card.
- **Block against split** is the heart of it: a unit on the lane holds only so many. Held enemies stop and hit it once a second. What does not fit slips past ("SLIPPED!"). Everyone is fully mended when a wave is held.
- Waves and health grow with the number of players, and never more than 480 enemies are out at once. Wave 1 uses one door, later ones all.
- How the run opens: wave 1 is 14 Scamps, the last four in a sprint; 2 has both doors and one Doorman, 3 three Doormen, 4 Kites, 5 Camo and Ember Slingers. **One unit alone must never hold waves 1 and 2** (measured: none of 404 spots and facings does), and no single wave may end most runs.
- Units aim before they shoot: draw back, fire, kick. Mortars aim 0.55 seconds ahead. A Lookout's barrel glows gold when its next shot is a beam. A Bailiff or the airship losing a layer says "BREAK!". **Heavy hits stop the battle for a blink and nudge the camera by 1.5 to 3 pixels** (`strike` in main.js): an Overdrive and doors going off one after another 35 ms, a Bailiff's layer 45, the Landlord's 55. Small ones are at least 0.6 seconds apart, so they never add up to a slower battle. Numbers and the freeze can be switched off under Look; with reduced motion there is neither freeze nor nudge.
- "Parade of 360" in the Graphics panel sends 360 harmless enemies at once, with the speed counter.
- Alone the battle waits in the menu, windows and while picking a relic. It can run at double speed.

## The units

All numbers are in `js/units.js`. Each has **two upgrade paths of three tiers. Only one path can be finished; the other stops at 2** (3-2 or 2-3).

| Unit | Role | DP | Redeploy | Health | Stands on | Does | Path 1 | Path 2 | Overdrive |
|---|---|---|---|---|---|---|---|---|---|
| **Lamplighter** (Vesper) | Vanguard | 8 | 8 s | 45 | Lane | Holds 2, makes 2 DP every 6 s in a wave | Lamp oil: Full Oil Can, Penny Wick, Lantern Night | Lamp pole: Weighted Pole, Stout Boots, Open Flame | A flare: DP at once, shows all Camo |
| **Bulwark** (Bram) | Defender | 16 | 18 s | 120 | Lane | Holds 3, slams everyone round it | Wall: Thick Plate, Bastion (holds 5), Living Wall | Slam: Heavy Slam, Quake Slam, Hammerfall | Throws everyone back |
| **Lookout** (Mirri) | Sniper | 12 | 14 s | 30 | High | Fast bolts, Kites too. Every 5th shot is a beam | Spyglass: Quick Hands, Night Eyes, Scatter Volley | Rail: Long Barrel, Rail Piercer, Star Lance | One huge beam |
| **Kiln Mortar** (Cinder) | Artillery | 18 | 18 s | 30 | High | Slow shells that burst over a crowd, not on the tile next to it, not on Kites | Clay: Hot Clay, Big Pots, Ember Pool | Fuse: Quick Fuse, Cluster Pots, Clay Storm | Six shells |
| **Stargazer** (Lina) | Medic | 14 | 14 s | 30 | High or low | Heals lane units in its cone, shows Camo, slows, strips doors and heavy coats | Pear light: Ripe Pears, Orchard Bloom, Night Harvest | Cold light: Colder Light, Glass Breaker, Long Night | Freezes its cone and heals it |
| **Tide Pusher** (Gale) | Specialist | 12 | 14 s | 60 | Lane or high | Shoves everyone ahead back down the lane. Holds 1 on the lane | Surge: Spring Tide, Long Swell, Heavy Surge | Gust: Quick Fins, Cold Spray, Quick Gust | A tidal sweep three tiles wide |

- **Pits**: an enemy shoved by a Tide Pusher with a pit right behind it falls in and is gone, all layers at once ("SPLASH!"). Doormen with a door, Bailiffs and Crowned ones are too heavy without Heavy Surge, Crowned ones and airships never fall.
- Enemies only hit whoever holds them, apart from Ember Slingers, who reach units anywhere.
- A ring round each unit's plinth fills with its hits. When full it beats gold and a gold bolt hangs over the unit. Between waves an Overdrive cannot be used.
- Lookouts and Mortars can go for First, Strong, Close or Last.
- A unit's body is always in its own colour. Its ring, its light and the gem over it are too when you play alone, and in its owner's colour in a room, where it also has its owner's crest. A gold stud for each upgrade.

## The traps

Cheap things to lay on a lane with DP, so that a stretch of lane can be prepared your own way. All numbers are in `TRAPS` in `js/units.js`.

| Trap | Element | DP | Lasts | Does to whoever walks over it |
|---|---|---|---|---|
| **Coal Bed** | Ember | 5 | 8 walkers | Burns 1 off: a Scamp's layer |
| **Brine Slick** | Brine | 4 | 12 walkers | 40% slower for 2.5 seconds |
| **Glass Caltrops** | Glass | 6 | 5 walkers | Cuts 6 off Doormen, Ember Slingers and Bailiffs. Scamps run over them without touching them |

- **A trap costs DP and nothing else.** It takes none of your unit places, has no redeploy time and no limit: DP and wear are the limit. It lies on a lane tile with no unit and no sluice on it. A unit put on that tile clears it. There is no taking one back.
- **It leaves its element on the walker**, like a unit's hit does, so the reactions above can be set off on a tile you chose: Coal Bed with Brine or Starlight (Steam Burst, Solar Flare), Brine Slick with Ember or Starlight (Steam Burst, Deep Freeze), Glass Caltrops with Starlight (Shatter). Two traps react with each other too: a Slick and then Coals is a Steam Burst. A Stargazer's light sets off what a trap left, whichever came first.
- **A trap never holds or stops anybody, and never takes a last layer.** Holding and finishing are what units are for: a lane full of traps and no units lets every enemy through to the star (`hurt` in sim.js, checked by a scripted run). Reactions a trap sets off by itself follow the same rule.
- **It wears out by walkers, not by time.** Each enemy that steps onto its tile uses it once; one shoved back over it uses it again. What is left stays for the next wave. Kites and the airship fly over. Retry Wave brings the traps back as they were before that wave; a new run has none.
- Laying the same sort on a fresh one is refused. Another sort, or a fresh one on a worn one, replaces it for its full price.
- Pops, gold and assists from a trap go to whoever laid it.

## Your banner

- Each player picks a colour (16), a crest (Star, Pear, Anchor, Flame, Key, Moon) and a starting doctrine under "Your banner" on the title screen or in the gear. Kept on the device. In a room nobody wears the same colour: the later one gets the next free one.
- Doctrines: Ember (Mortar shells leave coals and burst 10% wider), Glass (Lookouts 12% faster, every 4th shot a beam), Brine (lane units 20% more health, and soak whoever they hold in Brine), Starlight (Overdrives charge 25% faster and start each wave at 20%), Helidrop Tactician (fresh units 60% faster for 3 seconds, landing with 30% charge). Each counts as one of its sort for Resonance. It counts for a whole run and cannot change once wave 1 is out.

## Match Settings

In the gear. Alone or as the host they can be changed; guests see them but cannot. They count at once on an untouched board, otherwise from the next run, and are kept on the device.

- Map, Starting lives (20 or 10), Enemy speed (1x or 1.25x), Units each at the start (-1 to +2), Roguelite relics, Call Wave Early, Star Flare save, Late-join catch-up (all on).
- Party Mutators (off): Double splits with double gold, Turbo DP, All ironclad.

## Playing together

- Only the owner can turn, upgrade, retreat or Overdrive a unit. Units of somebody who left can be looked after by anyone.
- A trap is its layer's own: nobody else can lay over it while its owner is in the room, and it has a thin frame in its owner's colour. A trap in a friend's hand shows as a hologram in their colour, like a unit does.
- **A room starts in its lobby**, a window over the title: code and Copy link, maps, Match Settings (folded, with a summary), everyone's crest, name, doctrine and Ready. Only the host can change the map and settings. Nothing runs until the host presses Start match (`session.staging`).
- **Everyone opens the doors together**: between waves the wave button says that you are ready ("Ready 2/4"), and the wave begins once everyone is. The host, once ready, can press "Start anyway" for a countdown of 5 seconds, and press again to stop it. Nothing starts while somebody is picking a relic. The host still calls waves early and sets the speed, Auto-start and Match Settings.
- **Leaving a room always goes back to the title**, never into a game alone. During a battle the button asks for a second press.
- **One pause each per wave**: ten seconds for everybody, announced with the name of who called it. Whoever called it can end it sooner.
- **Team Strip** at the top left: one line for each player with crest, name, units out of how many, DP, and a Ready tick or "Picking relic…". From five players on, and on phones, only crests and counts; the small arrow switches. A press on a line unfolds gold, pops, relics and the gift buttons +10 gold and +5 DP. It steps aside while a drawer is on that side.
- **Assists**: healing somebody else's unit, or slowing or showing up an enemy they pop, gives both players 1 gold and some charge (at most every 0.8 seconds). Pulling a unit back from under 20% health is a save and is called out.
- **LINK OVERDRIVE**: Overdrives of different players within 3 seconds of each other hit 25% harder for every other player in it, up to 75%.
- **Teammates' holograms**: what somebody is about to place shows on everyone's board in their colour. Somebody else's unit opens the drawer to look at only, with "Owned by ..." and no buttons.
- **Pings** (Space): "build here" on free ground, "heal" on a hurt unit, "focus" on a gate or the boss. **Emotes** (Y, then 1 to 4, or the buttons at the left): help, fire, clap, skull. They work alone too.
- **Calls**: Alt and a press (or the ping button and a tap on a touch screen) opens four words round a tile: Hold here, Camo!, Combo, Need DP. Drag towards one and let go, or press one. A call stays for 3 seconds with a beam, rings and the caller's crest. At most three per player at once.
- **Late joiners** start with 65% of what the others have on average. Somebody who comes back gets their own purse back.
- **Co-Op Awards** at the end of a run: MVP Pops, Iron Wall, Lifesaver, Patron, Team Player.
- Tuned for 1 to 8 players; rooms hold 16. The Online window says so: "Balanced for 1–8 players; rooms hold up to 16."

## The screen

- **The camera fits the whole board between the bars**, on both maps.
- **Top bar**, slim: health and your gold left; wave, how many are left, the enemies of the next wave (or of this one) and a rail of 20 marks in the middle, with a diamond for a relic pick and a red block for a boss, or the boss's health bar; then always in this order Auto, the wave button, Pause, 1x/2x and one gear. **These five never move or change size**: what cannot be used now is dimmed. Enemy icons, the rail and relic chips open one small shared card (`#hint`), by pointing or by a tap. Match Settings, Story, Online, Graphics, Sound, Who is who, Your banner, Whole board, Restart and Title screen are inside the gear.
- **Two currencies, two colours everywhere**: gold is a warm round coin, DP an ice-blue crystal (`TD.art.coin`).
- **Speed counter**: off unless switched on in the Graphics panel, in a small pill of its own.
- **The count over the units is the button for one more place**: "6/6 units" with "+1" and the price beside it. Grey while the gold is short, an amber edge when it is there, and it beats once every place is taken. Without a key of its own (the letters are taken); Tab reaches it. It is plain words again once nothing more can be bought. On an upright phone the traps, the count, the price and the purse share one line, so the words "units" and "DP" go there and only their signs stay.
- **Units, bottom right**: six cards with a drawn portrait in the unit's own colour, a sign for where it can stand (road: lane, block: high ground, flat tile: low ground), the sign of its element in the element's colour, DP cost and a clock-hand sweep while redeploying, and your DP over them. Pointing at a card, or having the unit in hand, shows **one line** over the dock: name, role, where it stands, what it is for, DP. A mouse that rests on a card for 0.65 seconds (or the keyboard on it) opens **the unit card** instead: who it is, its numbers, its Overdrive by name, both paths with all three tiers as icons, and the district that suits it. Not while a unit is in hand, a panel is open or the drawer is on that side.
- **Traps, in the DP line** over the units, beside the purse that pays for them: three small buttons, each a drawing in its element's colour (a bed of coals, a puddle, spikes) and its price. They are dragged, tapped or keyed like a unit, and show the same one line: name, element, what it does, how many walkers it lasts, price. In hand every lane tile it may lie on is lit; there is no wheel, letting go over one lays it. **On the board what is left is what you see**: a coal that still glows for every walker left, a puddle that dries up from its edge, a caltrop that still stands. Each lies flat, so whoever walks over it still shows, and flashes when it goes off. They are drawn in the `moving` lists, with no draw call of their own.
- **Overdrives, bottom left**: one row, never wrapping, of up to 8 places for your own units, each with its own key, its Overdrive's own icon and a ring in the unit's colour that sweeps round as it charges. Charged, it glows and its name stands over it. **Every Overdrive has a name**: Flare, Shockwave, Star Beam, Barrage, Deep Freeze, Riptide. **A unit keeps its place and key for as long as it stands.** The Sky Clock and the Flood Bell come last; a Sky Clock that was used fills its ring up wave by wave, and shows its price once it is ready. Firing one never closes the drawer of another unit.
- **Placing**: while a unit is in hand every free tile it fits is lit from edge to edge, brightest on the lanes, and the landmarks are crossed out. Over a tile there is a hologram, and **the tiles it would cover are a grid: cold blue panes, gold over every lane tile among them**, with an arrow the way it faces. It follows the wheel live, and the other free tiles step back. Hold it over a tile and a **diamond wheel with four ways to face** locks on with a chime; drag towards one and let go to deploy. Letting go on the tile first and then aiming works too, and a quick tap aims by itself. **Letting go anywhere the unit does not fit puts it back**, and so do Esc and the right button, without choosing the tile below. On touch the unit hangs 48 pixels above the finger. While a unit is in hand one finger or the left button never moves the camera. Alone the battle runs at 0.15 of its speed meanwhile and sounds muffled; in a room it never slows.
- **Clicking a unit** slows the battle to 0.15 in a wave (alone), shows the same grid for it and opens **the drawer on the opposite side of the screen**. Its body, its plinth and its tile all count as the unit, and pressing it again keeps the drawer open. In the drawer: name, health, pops, turn buttons, badges, target strip, both upgrade paths, Overdrive and Surge side by side, Retreat. Pointing at Surge shows on the Overdrive button how far it would fill it. Pointing at an upgrade shows on the board what it would reach, its new tiles beating, and how wide a Mortar would burst. On an upright phone it is a sheet along the bottom, or the top for low tiles.
- **Each upgrade path is a track of three icon tiles**: bought ones are filled with a tick, the one for sale has an amber edge that beats while it can be paid for, later ones are grey, and a padlock sits on the third tier as soon as the other path has its own (red while pointing at the one that would shut it). What an upgrade changes is said in numbers ("2/s → 2.8/s", "+1 range"; `TD.gainsOf` works them out), with its price in gold, or dimmed with "Need 12 more". They are for the next tier, or for the tile the mouse is over. A press on a tile that is not for sale only shows it, so a finger can read ahead. **Every upgrade has its own icon.**
- **Block pips** beside a lane unit's bars: one square per place, filled when taken, amber when all are.
- **Nearly down**: under 35% health a unit gets a beating red ring and a soft ping.
- Clicking the gold bolt over a unit fires its Overdrive. Sluices and team landmarks open the drawer at any time, with one button (or E). So does a pit, with a short card on how a Tide Pusher knocks enemies in ("SPLASH!"); a pit is clicked anywhere in its opening, or just over its rim. Between waves any other tile opens it with what it is, its perk, or a story page.
- **Perk pill**: one line over the tile while a unit is carried ("+1 range · Glass Orchard"). Where the district helps that unit, its tile gets a warm border with sparkles running along it.
- **A wave held**: its gold flies coin by coin from the star to the counter, which counts each one as it lands.
- Menu, legend, Match Settings, Graphics panel and drawer are never open together. Every panel and window closes with a button that says "Close".
- **Words have three places.** Top centre (`announce`): waves, and what is new in them. Middle (`banner`): the big moments. Small and low, just above the units (`toast`): errors, hints, everything that passes. A toast must never go to the top, so it can never push away a wave's lesson. Tips are said once on each computer, and go away as soon as the thing they are about is done (`tip` and `learned` in main.js).
- **Nothing on the screen may overlap anything else, at 1280 x 800 and at 390 x 844** (also check in between):
  - Menu, legend, Match Settings, Graphics panel and the right-hand drawer end above the units and the DP bar and scroll inside, with Close always in view.
  - The Overdrive row takes only the room the units leave. Under 980 wide it goes above them.
  - On an upright phone the team, relics and emotes are in one line under the bar and words go below them; they hide under a panel, a relic pick or a drawer at the top. The units and Overdrives are hidden while the drawer lies over them. On a phone on its side they are hidden under an open panel. A drawer in a window less than 640 high may cover the corner it is in.
  - In a room the relic cards sit near the top, so the board stays in view.
  - The team, the relic chips and the emotes are one column (`#side`): all of it fades out while a drawer is on the left.
  - A Close button that stays in view while a list scrolls sits in a solid strip (`.foot`) from edge to edge of its panel, so no list shows behind or under it.
- **Title screen**: a soft dark shade lies behind the words (from the left, on an upright phone from below), so they stay crisp over the lit board.
- **Graphics** is the first choice in the Graphics panel: Balanced (normal), Fast (for older computers) or High. All draw every dot of the screen.
- **Sandbox** is a tick near the top of the Graphics panel: everything free, no limit, no waiting. In a room only the host can switch it.
- Choosing a tile or unit never moves the camera. It only leans in for a story page between waves.
- **Sound** has the bounce of a balloon game: every layer is a rubbery pop, many at once turn into a crackle, and a run of pops climbs whatever chord the band is on. Doors knock like a flowerpot and crack like a dropped plate, bolts tink off iron and throw white-gold sparks, reactions that follow each other climb a few notes, Bailiffs and the airship thump like a drum, and the airship's last layer blows away like a balloon nobody tied. Each unit lands with a sound of its own. Everything comes from where it is on the screen. Every button clicks.
- **Music** is one song that follows the battle: marimba and piano at the title and between waves, drums, bass and ukulele in a wave, brass from wave 8 or when the star is nearly lost, and the Landlord's own theme on waves 10 and 20. It steps back for big moments and goes under water with everything else in slow motion. The Sound button goes through Sound on, Music off and Sound off.
- All of it is our own, made in code. Never add recordings from Bloons or any other game.

## Controls

- Mouse: click a tile or unit, right-drag (or left-drag) moves, wheel zooms (trackpads are damped), drag units and traps from the dock.
- Touch: tap, drag moves, pinch zooms, twist two fingers to turn the view. Everything has a button.
- Keyboard: 1 to 6 pick up a unit (arrows move it, R turns it, F puts it down, Esc puts it back), Shift and 1 to 3 pick up a trap (arrows move it, F lays it), arrows choose a tile, WASD moves, Q and E turn the view, G starts the wave or says you are ready, N Auto-start, Space pauses alone and pings in a room, P pauses, V changes speed, 7 8 9 0 J K M O fire the Overdrives in the eight places of the row, Z Sky Clock, H Flood Bell, Y and then 1 to 4 an emote, + and - zoom, C centres, B Story book, L Look, Esc clears. 1 to 3 pick a relic and R deals again (in a room only between waves). Tab and Shift+Tab go from one unit to the next while one is chosen.
- On a chosen unit: R and Shift+R turn, T target, U and I upgrade path 1 and 2, E Overdrive, F Surge, X retreats.

## Creating New Maps

Every map, now and later, keeps these rules. A map is one entry in `TD.MAPS` in `js/maps.js`, drawn as text; nothing else has to change.

1. **One screen.** At most 16 x 10 tiles, so the whole board is in view at 1280 x 800 without moving the camera.
2. **Long ways.** At least 12 tiles from every gate to the star, whichever way the sluices stand. One star.
3. **High ground.** At least 35% of the tiles, with good spots beside every lane. Some low ground for Stargazers.
4. **Doors.** Classic maps have 2 gates. Co-op maps have 3, lanes that meet, at most 2 sluices (each with two ways that both reach the star), and landmarks the team pays for, 60 to 80 gold.
5. **Kites** fly their own way: give it in `air`, or leave it out and it is worked out.
6. **Pits** go right beside a lane, where a Tide Pusher can face them. They beat anything that is not too heavy.
7. **Calm roofs, living street.** Roofs and low ground stay plain. Decoration goes on house fronts only. All four districts, each in one piece, so their perks matter. The houses, the quay and the outline follow the tiles of the edge by themselves, so a map needs nothing for them.
8. **Under 40 draw calls** with everything on screen. New things go into the shapes that are already drawn together.
9. Story pages lie only on Tidewick. New names are original and fit the world: dusk, salt, glass, a fallen star.
10. Add new maps at the end of the list: rooms send a map as its number.

## Decisions so far

- Preg-B, latest: players see the game as **Jorg Defence** (it was "Tower Defence"), on the title screen and in the page title. The town is still Tidewick. The first line of this file must stay "# The game: Tower Defence": the load check knows the project by it and fails without it. The folder, the saved keys (`tower-defence.`) and the room codes (`towe-`) keep their old names too, so nobody loses anything.
- Preg-B: narrow 24 degree lens, 45 degrees round, 35 degrees up; damped pan, zoom limits.
- Preg-B: film-style tones, 2048 soft shadows fitted to the board, picture size capped at 2x.
- Preg-B: keep the terrain desaturated so high-colour enemies, shots and ranges read at a glance. The patterns, landmarks, lights and story stay.
- Preg-B: 300+ enemies at once at 60 frames a second, drawn together by shape; layers that peel; smooth paths.
- Preg-B: every tile is a bevelled 3D block with thick cut-away edges; surfaces are painted by code. No flat plastic look.
- Preg-B: the rules stay separate from drawing; repeated shapes are drawn together; under 40 draw calls in the stress test (each own model loaded adds 2).
- Preg-B: only things that shine by their own light may glow. Glow threshold 0.85, strength 0.35. The terrain must never wash out. Light sources keep their colour in the middle.
- Preg-B: board feedback lives in the 3D world, not in 2D popups.
- Preg-B: a small Graphics panel tunes the picture live, only on that player's own screen. If someone sends numbers to keep, make them the normal values in `js/look.js`.
- Preg-B: units 1.35 times bigger, on dark plinths, with a lit outline. Keep all four districts, the landmarks and the nine pages.
- Preg-B: a tap on anything standing or floating on a tile chooses that tile.
- Preg-B: units and props can be swapped between block models, .glb models and flat cut-outs on that player's own screen. Files a player loads are never sent or kept. Painted cut-outs exist only for the Lookout and Bulwark.
- Preg-B: a sharp picture, no film grain. No camera zoom when choosing tiles or units. The wording is "Doormen block frontal bolts".
- Big City Egg and Preg-B (version 9): it lagged on slower PCs, so the picture was made much cheaper while looking richer. Slow devices lose small extras first, edge smoothing last. Do not bring back a shading pass over depth, a full-size extra picture, or a shadow map of the whole town every frame.
- Preg-B (version 10): nothing overlaps, errors apart from announcements, free tiles lit and landmarks crossed out, letting go off a tile cancels and never pans, fixed Overdrive places. New marks in the world go on the letter sheet, not on the page.
- Preg-B (version 8): the slim top bar, one gear, units bottom right, Overdrives bottom left, facing wheel, 0.15 slow motion, drawer opposite the unit; DP to place and gold to upgrade; melee units on the lane; two paths of three tiers; 20 waves then freeplay.
- Mike, latest: the screen should stand beside the best tower defences. Every unit has a portrait and a colour of its own (amber Lamplighter, steel Bulwark, jade Lookout, terracotta Mortar, violet Stargazer, sea-blue Tide Pusher), used on its card, its upgrades and its Overdrive. Every upgrade and Overdrive has its own icon, and all three tiers of a path show before any is bought. All of these pictures are original and drawn in `js/art.js`; never copy another game's art, names or characters. A new unit or upgrade gets its picture there in the same change.
- Mike, latest: the board must not fill up for good, and a player's own setups and styles have to be possible. A scripted run of version 15 had all six places taken in wave 3, every upgrade bought by wave 12, about 10,000 gold unspent at wave 19, and never got past wave 20. So room for more units is bought with gold at a climbing price. Do not put a fixed limit back, keep the first place dearer than the cheapest upgrade, and when the waves change, check that a board that never buys a place and one that buys them first both still get somewhere.
- Mike, latest: risk and reward. The dangerous choice pays more than the safe one, the prize sits next to the danger, and both show before the choice. Call Wave Early is the first of these. Dare is the second: a harder wave whose pops pay double. The third is **gold income**: a Lamplighter's Penny Wick (Lamp oil, tier 2, 70 gold) makes 2 gold with each DP tick, only during a wave and only while it stands on the lane, so it pays itself back over several waves if it is kept alive (`coin` in units.js and sim.js).
- Mike, latest: a pass over fun and balance. Fewer DP and gold at the start, so that the first waves ask for a choice; DP that is worth spending to the end (Surge, Sky Clock) instead of sitting at 99; doctrines and relics that add up (Resonance); reactions you can see coming; warnings before doors open and Slingers shoot; short, heavy hits. Words stay few: signs, pips and tags before sentences.
- Mike, 2 January 2027: "doesnt feel like im creating unique setups or traps or styles that work for me". Hence the traps: DP only, no unit place, on the lane itself (Tidewick had nothing to set up there, and its layout stays as it is). They put an element on walkers and never hold anybody or take a last layer, so a wave is still held by units, and DP has something to go to after the board is full. Measured with a scripted player on Tidewick over 8 runs: without Surge or traps the purse sat at 99 DP for 95% of waves 7 to 20; laying traps it never did, spending about 42 DP a wave on them, and traps took off about 12% of all layers. Do not let a trap stop, hold or finish an enemy.
- Mike, latest (version 15): the map must have a clear outline. The outer blocks are well designed buildings in high detail; the inner blocks blend in more and show their detail when zoomed in. Do not put the detail back inside, and do not flatten the houses.
- Mike, latest (version 15): a pass over the flow in five parts, leaving balance as it was: lobby and Match Settings before a run, a top bar that never moves, the grid while placing and aiming, upgrades in numbers, and being ready together in a room.
- Mike, latest: units and pathways must be easy to tell from the map at a glance, on both maps and on phones, and roofs are simple so that it is even easier. Do not paint a unit in the town's brass, cream or dark metal again, and do not put patterns or gaps back into the road.
- Preg-B (version 13): physically based materials with parallax occlusion mapping on the board's floors, lanes and walls. It looks into the surfaces that are there, with no new draw calls. Units and landmarks stay as they were. (The floors units stand on have been plain since: see Mike's line above.)
- Preg-B (version 12): a small polish pass that leaves the play and the look as they were. DP that waits for wave 1, a shade behind the title, solid strips under Close, pits that are easy to click and explain themselves.
- Preg-B (version 11): co-op with a purse and units of one's own for every player. This replaced the shared gold, DP and unit limit, "anyone may upgrade any unit" and "anyone may start the wave". Also new: two maps and the map rules above, sluices and team landmarks, the Team Strip, assists, linked Overdrives, emotes, awards, Match Settings, elements, Crowned Elites, relics, doctrines and banners, named operators, the Tide Pusher, the Ember Slinger, Retry Wave, Call Wave Early, Star Flare, route ribbons, house fronts and townspeople, the miniature blur.
- Preg-B asked for Vite, TypeScript and Three.js. The game must run by opening index.html with no build and no downloads, so the engine is hand-written WebGL 2 in plain JavaScript that does the same job.

## How it is built

Plain scripts sharing `window.TD`, loaded in order by index.html. When a file changes, raise its `?v=` number in index.html (style.css too).

- `js/maps.js`: `TD.MAPS`, every map as text, with what the letters mean at the top. Only data.
- `js/board.js`: pure board state made from a map: tiles, lane directions, distance to goal, routes (`trail`, `airOf`), which tiles a unit covers (`reach`), the best way to face, ray picking. `setSluices` turns the lanes and raises `version`, which tells the renderer to lay the lane tiles again.
- `js/units.js`: the six units' costs, numbers, words and paths, and the three traps (`TD.TRAPS`, `TD.trapFits`). Traps are sent as numbers: add new ones at the end. `level` is one number for both paths: path 1 tiers x 4 + path 2 tiers. `TD.badgesOf` words the badges and `TD.perkOf` the perk pill; change them together with the perks.
- `js/relics.js`: relics, doctrines, crests. `TD.tuned(type, level, tile, bank)` gives a unit's numbers with upgrades, district, doctrine and relics in them: use that, not `TD.statsOf`. Call `TD.signBank` after changing a purse's relics or doctrine. Relics, doctrines and crests are sent as numbers: add new ones at the end.
- `js/art.js`: `TD.art`, the pictures on the page: `portrait(type, size)`, `upgrade(type, path, tier, size)`, `drive(type, size)`, `driveName(type)` and `colourOf(type)`. `trap(kind, size)` is a trap, in three tones of its element's colour. Each is drawn on a 24 by 24 sheet in three tones of the unit's colour. Only drawings, no rules. The flat one-colour glyphs in main.js (`CLASSES`, `FOES`, `TRAITS`) are for roles, enemies and traits.
- `js/panels.js`: the lists on the page: banner, map picker, Match Settings, Team Strip, relic cards, summary and the awards. It draws and reports clicks; main.js decides.
- `js/story.js`: district names, lines and perk words, the nine pages, which are found, and the Story book.
- `js/sim.js`: `Sim`, the battle rules and nothing else, in steps of 1/30 second. `banks` holds every player's purse by slot. It leaves what happened in `events`, which main.js hands to the sound and the picture. Balance numbers are at the top and in `planWave`. `touch` is the reactions, `save` and `load` are for Retry Wave. `spring` is a trap going off under a walker (event `spring`, letter `X` in `SHOTS`: its tile, and its sort x 64 + how much is left); the session hands the traps to `advance`.
- `js/session.js`: pure shared state (players, chosen tiles, pings, units and owners, rules of this run and the next, pauses, and the `board` and `sim`), snapshots and restore. A new map replaces `session.board` and `session.sim`; `takeBoard()` in main.js follows. Every action goes through `order()`. `traps` is a map from tile to trap (sort, owner's slot, walkers left, pops); `['lay', c, r, sort]` lays one, `trapSnag` says why not. A trap in the hand goes out as a ghost with `Session.IN_HAND` (64) + its sort where a unit's type would be.
- `js/creatures.js`: one low-poly model per kind and layer, the bolt and the shell, and the layer colours.
- `js/swarm.js`: `Swarm`, draws the battle from the sim and its events. All enemies, bolts and shells are one draw call. Words that float up must be listed in `letterSheet`; signs (bolt, crown, crests, emotes, bars, pips, crosses) are pictures on the same sheet (`SIGN_ART`, placed in `signs`). Beams and rings share a limit on how much of the screen light may cover (`MOST_LIGHT`).
- `js/steady.js`: `Steady`, decides from frame times what to leave out.
- `js/assets.js`: `TD.assets`, the registry of what units, landmarks and gates look like, the .glb reader, the painted cut-outs and the "Swap a model" panel.
- `js/camera.js`: matrix helpers and `CameraRig`, which fits any board. `rig.pad` is how many pixels the bars take; `measure()` in main.js sets it, along with the CSS sizes `--bar`, `--squad`, `--skills`, `--floor` and `--side`. Everything that must not overlap is placed with those, and with the body classes `panelled`, `sheet-low`, `sheet-high`, `drawer-left`, `side-open` and `drafting`.
- Two clocks: `scene.time` is real time; `scene.beat` and `scene.step` are the battle's, which slow, double and stop with it (`tempo()` in main.js). Anything about the fight must use the second.
- `js/textures.js`: paints thirteen surfaces, each as colour + metalness, slopes + roughness + cavity, and heights. The scene shader relies on their order.
- Parallax is in the scene shader: `DEEP` is how deep each surface goes, as a share of a tile, `sunk` reads the heights. It takes as many steps as there are dots to cross, up to `steps` in `GRAPHICS` (renderer.js). Paint that lies on a surface uses `laid` instead of `q`. `carved` is the relief's own shadow.
- `js/town.js`: `TD.layTown(board, solid, glows)`, the houses round the edge, the quay, the roofs behind and the stone line of the outline. `HOUSES` and `BACKS` have one recipe for each district. Each front is built in a frame of its own: along the wall, up, and outwards. Everything goes into six `solid` lists of their own (box, wedge, arch, disc, post, knob), one draw call each, laid once per map. `TD.QUAY` is the quay's size, which the camera fits on screen.
- `js/shaders.js`: shadow, scene (with the house fronts), rim (the line round the units: their shapes once more, a little bigger, far sides only), hologram, backdrop, glow and speck programs. `TD.TINT` names the paints in `PAINT`. The scene text makes two programs: `TOWN` is true in the one for the houses, the quay and the mist, and false in the one for the board and the units. Keep each free of what only the other needs: one program for both made every tile on the board slower on weak graphics chips. Kind 8 is a wall of the outer houses (brick, dressed stone, planks, slates, paving, chequers), kind 9 one of their windows, with the room behind it worked out from the way you look in; on light graphics it is only a lamp behind curtains. `vMat.w` of 1 on a prop marks trinkets on inner blocks, which stay muted until the camera is close (`uNear`). The board's size comes in as `uBoard`. The alpha they write is self-lit strength / 4, which is what bloom reads. Textures read inside an `if` must use textureGrad or textureLod.
- `js/post.js`: `Post`. Smooths edges, bloom, then one last pass with sharpening, bloom, vignette and the miniature blur together.
- `js/look.js`: the art-direction numbers and their panel.
- `js/renderer.js`: `SceneRenderer`. Two shadow maps: `townShadow` (2048, drawn only when `baked` is false) and `quickShadow` (1024, what moves, every frame). Instanced shapes: block, drum and gem for the board, and plainer ones for the houses; `solid` lists stay, `moving` and `ghost` lists are refilled every frame. Unit models are the recipes near the top (`TD.assets.define`).
- Traps on the board are `addTrap` and `drawTraps` in renderer.js, what they throw up as they go off is `spring` in swarm.js, and their sounds are `lay0` to `lay2`, `trap0` to `trap2` and `worn` in kit.js (`TD.sound.lay(sort)`, `TD.sound.spring(sort, last)`). In main.js a trap in the hand is a carried type from `TRAP0` on.
- `js/kit.js`: every sound and instrument as a recipe (`SOUNDS`, `DRUMS`, `PLAYS`), drawn into samples by a worker while the title is up. All come out equally loud.
- `js/sound.js`: the mixing desk. `MIX` says how loud each sound is, how often it may be heard and where it goes. For a new sound add a recipe in kit.js and a row in `MIX`, and call `TD.sound.name()`. Notes stay in F, so they fit the music.
- `js/music.js`: the band (`TD.band`). Tunes are text, 16 sixteenths to a bar. `mood()` in main.js picks what it plays.
- `js/net.js` (relay connection), `js/main.js` (input, wheel, dock, drawer, Overdrive buttons, screens, rooms, frame loop).

## Online

- Online button on the first screen and in the gear. Rooms of up to 16 with a short code and a `?room=CODE` link; `?host=1` hosts straight away. The relay sees codes with `towe-` in front.
- The host decides everything: purses, units, whom enemies go for, waves and hits. It sends snapshots up to 15 times a second. Enemies are packed as 12 letters each, so 480 fit in one message; what happened since the last snapshot goes along as 6 letters each. Others move the enemies on between snapshots and work out the pops by comparing. Others send only their choice, name, banner, hologram, pings and orders.
- If the host leaves, the next host carries on from the last state it saw, and can still offer Retry Wave.
- Traps go in the snapshot as `x`, its last key: rows of column, row, sort, owner's slot, walkers left, pops. A snapshot without it means no traps.
- The host brings their units and battle into the room; people joining get the room's. Leaving starts afresh on the title; after a dropped connection the board is kept, and everything on it is yours then.
- Playing alone never connects. A dropped connection goes back to the title with a message, the board kept and the code filled in.
- Saved keys: `tower-defence.name`, `tower-defence.sound` (on, quiet for no music, or off), `tower-defence.look`, `tower-defence.story`, `tower-defence.best`, `tower-defence.models`, `tower-defence.profile` (banner), `tower-defence.rules` (Match Settings), `tower-defence.told` (tips already said).

## Still wanted

- Preg-B: Draco-compressed .glb models. Needs a Draco decoder written into the game; until then a squashed file gets a message asking for one saved without compression.
