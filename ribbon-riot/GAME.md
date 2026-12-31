# The game: Ribbon Riot

## What it is

An original side-view jet-boot shooter in a super pink, girly, kawaii world. Emote-headed fighters in
frilly outfits and big bows fly around candy arenas and pop each other into hearts and confetti.
The group asked for something in the spirit of a well-known 2D jetpack shooter. This is our own game in
that genre: own name, characters, arenas, weapons, art and sound. Do not copy another game's maps,
names, art or menus. It replaced the first game, "Left the Chat" (bump emotes off a bubble).

Everything is in `index.html`.

## Rules

- **Match:** free for all (first to 15 pops) or Pink team vs Blue team (first to 25), 5 minutes at most.
  In teams, the people playing are together on Pink; with no computer rivals they are split up.
  The race and the digging level have rules and a clock of their own, see Levels (`matchEnd`).
- **Level by level, no story.** Eight numbered levels in the order of `LADDER` (see Levels). In the code and here a "round" is one match on one level.
  Matches never stop by default: after each one comes a break of at most 16 seconds (`drawResults`, `BREAK_TIME`; nobody can be hurt) with a scoreboard (places, pops,
  times popped, wins, accessories, the next level) and three accessories to pick one from. Once everybody has picked, the next level starts within 5 seconds
  (`takeBreak`). After the last level comes the first. Winners earn crowns, kept until someone goes back to the menu.
- **Setting up a match:** the Level page of the menu. Levels come first, as pictures painted by the game itself (`arenaPic`). Below them four kinds of match with one press
  (Easy, Normal, Hard, Teams: `MOODS`; a new device starts on Easy, three Sweet rivals) and a sentence that says what is set now (`markMatch`). Then the separate rules: players on this screen, rivals, their
  toughness, teams, and what comes after each match (next level, same level again, or stop after one, without accessories; a room never stops).
  Play and Make a room both start at once with what is picked there.
- **Pause screen:** the level and your place on top (`fillPause`), Keep playing, Restart level (scores reset, crowns and accessories stay), sound and menu. In a room also
  the link, Copy, Share (phones) and who is here. Three folds: "Goals and accessories" (with what they do), a player count, so people on the same
  screen can join or leave in the middle of a round, and "Settings": three sound levels (effects, voices, music) and everything about camera, picture and touch (touch buttons Normal or Big, how close,
  screen shake on or off, picture By itself / Best / Fastest, and a small frame counter in the bottom left corner, off by default).
- **Fighter:** 100 health, jet boots with fuel that refills (faster on the ground), a main weapon, a
  sidearm, and one gadget at a time. Popped fighters come back after 2.6 seconds and cannot be hurt until they move,
  shoot, throw or slam (`safe`, a pink bubble with hearts); after that the bubble lasts one more second.
  Everybody runs and flies 25% faster than in the first versions (`SWIFT`).
- **Sprint:** running on for half a second without shooting builds up to 20% more speed (`f.dash`). Fast landings end in a roll.
- **Momentum first (Mike's movement overhaul, `updateFighter`):** the base is classic jetpack-shooter momentum, with modern parkour on top. Keep both.
  - *Ground:* speed builds up (about 0.3 seconds to a run, the sprint comes on top) and turning round is a short skid. Not instant.
  - *Air:* little steering (turning round takes about 0.9 seconds, 0.6 with the jets on), and speed above a run is kept in the air. The jump or flight you chose carries you.
  - *Jet boots are thrust, not a lift:* the climb builds up over about 0.9 seconds to a bit more than before, brakes a fall harder, and pushes sideways when a direction is held.
    One tank still reaches the same height.
  - *Parkour:* a jump pressed just before landing still comes (`jbuf`); letting go early makes a short hop (`hop`, people only); flying or falling against a ledge no higher
    than your head while pushing towards it vaults you up and over with most of your speed (`vaultT`, `wallTop`); leaning into a wall slides down it slowly; wall kicks in a
    row get faster and higher (`kicks`, up to four); a hop out of a slide adds 6% speed, so slide hops chain; jumping away from where you aim is a backflip, higher and longer.
  - *Two feels (`FEEL`, `map.feel`):* `open` for the four big arenas: less gravity, a softer longer climb, weaker steering, 25% faster running, so you fly in arcs and have to plan them.
    `tight` for the cage, the tunnels, the race and the dig: the numbers from before, because those were built around them. Tune the table, not the code.
    Measured in `open`: run 547, jump 172 high, one tank 1755 high in 3 seconds, turning round in the air 0.68 seconds with the jets and 0.78 without (`tight`: 437, 125, 1330, 0.39, 0.65).
  - *Flat out (`f.flat`, people only):* fly and down held together in the air. The boots push forwards up to 950 and hold up only part of the weight, for more fuel: height turns into distance.
  - Measured in a hidden browser, not played by people yet: listen for "too floaty" or "too heavy" and tune `pull` and `thrust` in `FEEL`.
  - Not built: lying down (prone) and a dive roll.
- **Ragdolls (`goLimp`, `ragStep`, `drawRag`):** whoever is popped goes limp like a plush toy, keeps the speed they had and takes the push of the last hit. Eleven points held together by
  bones, plus two for the dropped weapon, bump into the arena as it is at that moment, so they roll down hills, float in cocoa, slide on syrup and fall when the floor breaks. Shots jolt them, blasts
  throw them (`blowRags`), runners push them along. After 5 seconds they puff into hearts. They wear the same body as a living fighter, laid over the points (`drawBodyLimp`), and shrink away at the end instead of fading. Only for looks: every device works out its own and nothing is sent. At most 8, 4 on slow devices.
  Not in the race or the dig. No blood, ever. `drawRag` draws from the points alone, so new fighter art only has to replace that one function.
- **Momentum:** speed won from a slide, dive, swing, slash or shot is kept until you steer against it (`with2`, `keepUp` in `updateFighter`).
  - *Slide:* down while running fast. A push at the start, little friction, downhill speeds up, uphill slows. Jumping out keeps the speed.
  - *Dive and swoop:* holding down in the air falls faster; flying plus a direction out of a fast fall turns it into forward speed.
  - *Slopes:* landing on one turns the fall into speed down it, running downhill is faster, jumping off an uphill ramp goes higher (`slopeAt`).
  - *Flying:* going on one way builds up to 25% more speed (`f.soar`).
- **Recoil:** every shot pushes the shooter the other way, by `recoil` in `GUNS`: light guns barely, heavy ones (shotguns, snipers, launchers) a real
  shove. Counts for 1.3x in the air, less when ducking. Shooting the floor with a heavy gun is a jump. Never past `RECOIL_TOP`. Keep it useful, not over the top.
- **Flying stamina:** a slim curved bar beside your own fighter (`drawStamina`), only visible while some fuel is gone. Blue, honey, pink; a pale piece
  shows what was just used, and it blinks when empty. It is the only place that shows fuel.
- **Gadgets** (`TOOLS`, `BAG`, `useTool`): everybody always carries all three and steps through them with one press. The one picked in the menu is out first.
  The ribbon hook is not one of them any more (Preg-B): it has its own button. It keeps its place (1) in `TOOLS`, `BAG` leaves it out.
  *Cupcake bombs* (3), *Jelly pop-up* (throw down a trampoline that bounces everybody, 8 seconds, ready again after 7), *Fizzy bottle* (shoots you
  off where you aim and bowls rivals over, ready again after 3.2).
  Each is the real object (`cupcake`, `grapnel`, `jellyMould`, `fizzBottle`): a cupcake in a pleated paper case with a cherry bomb on top, whose fuse burns while
  it flies; a steel grapnel on a satin ribbon that tumbles on the way out and digs in when it bites; a fluted jelly on a gold-rimmed plate with cream and a cherry;
  a glass bottle of orange fizz, held out with its cap backwards and foam behind it for as long as the ride lasts.
- **Movement skill, keep it rewarding:** every trick has a moment to hit, and a small word or sound when you do.
  - *Perfect swing:* letting go while the ribbon carries you up and forwards adds speed and fuel. Hooking on keeps the speed you came with.
  - *Stomp jump:* jumping within 0.38 seconds after a slam lands shoots you up twice as high.
  - *Wall kick:* press fly again right after touching a wall in the air. *Late jump:* a jump still counts for 0.1 seconds after leaving an edge (`coy`).
- **Ribbon hook:** every fighter has it all the time, rivals included, on a button of its own that throws it and lets go (E, J, left bumper, the pink Hook button). Bombs and the other gadgets
  work while hanging on it. Without aiming it goes up and forwards, or straight up when nothing else is in reach. Not in the race or the dig. Grabs isles, waffle blocks, clouds and sky rings, never the ground. The ribbon passes through everything, so
  whole circles round the hook are possible. Left or right pushes you round, over the top and on. Holding fly (jump) reels in, and a shorter
  ribbon spins faster: half the length is twice the speed (angular momentum). The length is set the moment the hook lands and never gets longer, by nothing at
  all; holding jump is the only thing that changes it. The jet boots are off from the throw until the ribbon is gone. The hook button lets go and keeps the speed. See `swing`.
  Rivals take a short swing now and then, more often on the way up, and only throw when there is something to hold.
- **Fireball mode:** only with the hook. Going faster than `BLAZE_AT` while swinging (moving on the ribbon is enough to get there), or in the
  air just after, sets the fighter alight; touching a rival then hurts and knocks them away. A bar under the fighter shows swing speed.
- **Slam:** Ctrl (or C) in the air lets go of the hook, winds up for 0.8 seconds (`WIND_UP`) and then shoots you straight down, through clouds and through rivals, who are hurt on
  the way. The wind-up: hanging in the air, curled up, two somersaults, a closing ring and a rising sound; you can still drift a little to pick the spot.
  Being zapped or bubbled, throwing the hook or a fizzy bottle calls it off. Landing makes a shock wave that hurts everyone near; the higher the drop, the bigger (`startSlam`, `dive`, `slamLand`).
- **Sugar Rush (our own twist):** popped fighters drop 3 hearts. Each heals a little; 6 hearts give
  7 seconds of endless flying, more speed and 1.5x damage. Hearts are lost when popped.
- **Ducking:** hold down on solid ground: smaller, slower, steadier aim.
- **Reloading:** a bar with the seconds left sits right above your own fighter ("Cooling" on a cannon).
- **Pickups:** every kind has its own shape and colour (`TREAT`, `treat`): cake is a mint plate with a plus, bombs an orange triangle, a
  weapon a lilac present with that very weapon floating on it, a one-off weapon a dark hexagon with golden rays, loot a cream star circle. Picking up
  holds it high above your head with a burst of its own, plus a card with name and explanation for yourself.
  White doilies always bring back the same treat 12 to 17 seconds after it is taken; a few extras appear at random.
- **Rivals:** 0, 1, 3, 5 or 7 computer rivals; Sweet, Spicy or Savage. They change weapons and clothes, find
  their way through caves and towers, use the cannons, slam now and then and use one-off weapons.

## Accessories (one after every level)

After every level each fighter, rivals too, gets three random accessories and keeps one until they go back to the menu, so a collection grows over a night of playing
(`EXTRAS`, `dealAll`, `takeExtra`, `drawDraft`). One of each at most. They are drawn on the fighter (`dressUp`). Not the same as the old accessories from the wardrobe, which were
only for looks and are gone. Common ones turn up most, rare ones less, dazzling ones seldom; whoever ended low on the scoreboard has a little more luck.
Pick with a click or tap, with 1 2 3, or with left and right and fly. Whoever does not pick gets one of the three anyway. Keep every one small.

- **Common:** Jingle collar (4% faster), Springy laces (jump 10% higher), Sugar locket (15 extra health at the start of a life), Bomb purse (one more bomb, one back for
  every pop), Candy wristwatch (gadgets 25% sooner), Stomp anklets (slams 25% harder).
- **Rare:** Heart glasses (15% harder while a rival is above 80 health), Cloud scarf (15% less fuel), Lucky brooch (two more hearts from a pop), Candy fangs (slashes heal 10),
  Marzipan halo (back a second sooner).
- **Dazzling:** Encore earrings (a pop fills your weapon and heals 15), Pocket star (zaps rivals close by), Icing badge (blocks one heavy hit every 12 seconds).
- In the race and the dig only collar, laces and scarf do something. A collection is one number with a bit for each (`trin`), so new ones go at the END.
- Each is the real thing (`TRINKETS`, `extraPic`): a stitched leather collar with a brass bell, coiled elastic laces, a gold locket on a chain, a quilted clutch, a
  steel watch on candy beads, a gold chain with star charms, acetate sunglasses, a knitted scarf, an enamel brooch, wax fangs, a marzipan ring, a pear-cut stone on a
  gold hook, a faceted gold star, an iced biscuit. `body` is painted once; what hangs or moves is a piece of its own, moved by how the fighter moves (`hang`, `more`):
  bell, locket, stone, charms and the scarf's end swing, the watch's red hand ticks, light runs across the glasses, the halo floats a little behind the head, the
  star turns as it circles, the badge is pale and cracked while it rests. Keep the footprint: 17 to the sides, 19 up and down.

## Talents

A small talent tree under Powers in the menu, with ready-made trees on top, for each player on the screen, remembered on the device and sent along to a room. Five points, three
branches of four talents (`BRANCHES`, `TALENTS`, `buildTal`). The first of a branch opens the two in the middle, one of those opens the last. A tree is one
number with a bit per talent (`readTal` refuses impossible ones), so new branches go at the END. Keep every talent small: skill decides, not the tree.

- **Zoom:** Quick Boots (6% faster), Big Tank (fly a third longer), Buttered Soles (longer slides, quicker sprint), Comet Tail (very fast flying sets you alight).
- **Boom:** Quick Hands (reload 20% faster), Steady Paws (30% tighter shots), Bomb Baker (5 bombs, they reach further), Last Crumbs (last quarter of a magazine hits 35% harder).
- **Bloom:** Thick Icing (8% less damage), Sweet Tooth (food heals half as much again), Cotton Stitching (mends up to 60 health), Encore (once a life, survive the hit that should pop you).
- Ready-made trees for whoever does not want to think: All-rounder (the default), Speedster, Sharpshooter, Marshmallow. Rivals get 2, 4 or 5 random points by toughness.

## Toys in the arenas

Few and special on purpose: two poles, two rings and one pinata per arena (none of the poles in the tunnels). Do not add lots of them.

- **Candy pole:** hold up to climb (costs no fuel, refills it), down slides, left or right leaps off, the top flings you up with a somersault.
- **Sky ring:** flying through gives a full tank and a push; then it rests 5 seconds. The hook can hold it.
- **Star pinata:** hangs from balloons near the top. Shoot it open for a one-off weapon, cake and hearts. Back after 25 seconds.

## Breakable arenas

- Every isle, block and cloud is split into sections, and the ground into strips, that slowly wear down from shots (a
  little) and explosions (more). `addSections`, `bruise`, `crumble`, `reshape`. Each round starts with a whole arena.
- **Stages:** cracks, then deeper cracks with holes and falling crumbs, then a red flashing glow and a warning sign, then
  1.6 seconds of shaking with the danger zone marked in red below ("Look out above!"). Then it falls.
- **Falling pieces** pop whoever is underneath ("Falling Cliff"); the pop goes to whoever damaged it last. They shatter on
  the first hard floor and damage that too. People standing on top just drop.
- Clouds burst and drift back after 28 seconds. The ground sinks in dents, at most 48 deep, except under pools, lifts,
  jelly pads and the towers. Cannons, poles and doilies drop to the next floor when theirs is gone. Hooks let go.
- Rivals run out from under loose pieces. Speed of wear: `hp` in `addSections`, and the 0.45 in `chipAt`.
- **Bites and craters:** explosions, slams, hard shots and falling pieces dig real hollows, each with a rough edge of its own: craters in the ground,
  bites out of the top or bottom of isles and blocks (`gouge` on the device that decides, `carve` everywhere). They add up, people walk through them, and a
  piece that is nearly bitten through gives way sooner. At most 220 a round. Ground under pools, lifts, pads and towers stays whole (`m.soft`).
- **Coming down:** a piece breaks into two to four jagged shards, cut near the spot that was hit (`shards`, `drawShard`). Each tips, falls and
  shatters for itself. The neighbours lose a fifth of their strength, so a long isle can come down piece after piece.
- Cracks spread from where a piece was hit. Clouds are rows of puffs that burst one by one, and grow back.

## Fluffle the seal

One cute, shy seal pup lives in every arena except the race and the dig, starting each round at a random spot away from everybody. She cannot be hurt and never scores for anybody.
Keep it that way. Our own design. Rebuilt from scratch when Tactic-Al said the first one was no good, so the bar is high: cute, detailed, smooth and clever.

- **Look** (`drawSeal`): plump and fluffy, cream fur with heart-shaped spots, a heart for a nose, huge wet eyes with lashes, worried brows, whiskers, a bow with ribbon tails.
  The head is always drawn from the front and the face slides over it, so she can look anywhere, also over her shoulder.
- **Animation** (`wobbleSeal`): no fixed poses. Everything is a weight in `s.a` that glides, with springs for squash and head nods. She moves in waves, lies along slopes, blinks,
  breathes, flaps in the air and lands with a bump. Nothing may snap.
- **Calm** (`sealMind`, `sealDecide`): she picks real places to go to (a treat to sniff at, a pool, another ledge), stops at edges, and plans hops that really land
  (`sealHops`, `sealArc`), up and down isles and clouds. In between she naps, looks about, claps, rolls over or bounces a ball on her nose. In cocoa she swims and leaps.
- **Shy:** somebody in sight but not close makes her sit up and stare with a "?". Closer than that and she squeaks, cries and takes the best way out (`sealFlee`): left, right or a hop,
  whichever ends farthest from everybody. With no way out she hides behind her flippers, peeks, then dashes past. Shots, the jawbreaker and loose cliffs scare her too, and she hops
  off the street in Biscuit Lane when the oven heats up. Ducking gets you closer, and asleep she notices you late.
- Moods 0 to 7 are listed above `newSeal`. In a room the host thinks and moves, every device does the looks and sounds itself.

## Silly loot (things to wear)

Eight funny wearables lie about in starry circles. Always optional: press down beside one (or X, B for player 2, left stick
click, or the Wear it button) to put it on; the same button takes it off. One at a time. Each is drawn on the fighter, gets
plasters, cracks and flickering as it wears out, and falls apart after 60 seconds. A popped wearer drops it with the time
that is left. The i explains them; in play there is a name and tip, a ring with seconds, and a
badge beside rivals who wear one. All in `GEAR`, `GEAR_ART` and `useGear`. Our own jokes: do not copy items from a book or game.

- **Lonely Moon Boot:** holding fly rockets you left or right (the arrow on the boot), very fast, and no other way.
- **Trampoline Trousers:** every landing bounces; landing on heads hurts.
- **Grumpy Goose Hat:** honks close rivals away. **Magnet Tiara:** pulls in hearts and treats, and rivals' bombs.
- **Bathtub Armour:** slow, takes under half damage, safe from cocoa and falling cliffs.
- **Two-Way Cape:** shots also fire out behind, a bit weaker. **Beanie Copter:** slow flying that never runs out.
- **Rental Snail Shell:** ducking hides you from shots (not while shooting) and rolls you away fast.
- Rivals wear them too, except the boot and the shell.

## Weapons (28 to choose: 20 main, 8 sidearms, plus 5 one-offs)

Real-life weapon types with cute names and pastel colours: SMGs, drum gun, assault rifles, bullpup,
burst, battle rifle, carbine, pump / automatic / double-barrel shotguns, lever-action, two snipers,
machine gun, minigun, grenade launcher, rocket launcher, flamethrower; pistol, revolver, twin pistols,
derringer, machine pistol, sawn-off, hand crossbow, flare gun. All in the `GUNS` table.

- **Tiers:** 1 Snack, 2 Treat, 3 Feast, 4 Showstopper (`TIERS`, `BOOK`), shown as stars in a colour everywhere: menu, presents, cards, weapon name. Tiers 3 and 4
  stand in a beam of light. Every weapon has a job of its own in `BOOK`; a new one needs a job no other has.
- **Loot grows during a round** (`lootLevel`, `growLoot`): with the clock or the best score, whichever is quicker, at 20%, 45% and 72%. The narrator announces it.
  `ODDS` has the chances per tier; even at the start there is about an 8% chance of something from the top two tiers. One-off weapons also turn up more often later on.
- **Picking a strong weapon in the menu:** until the loot has grown far enough you carry its little sister (`SISTER`), then yours arrives by itself (`equip`).
- A present weaker than your own weapon is left alone unless you press down beside it.
- **Traits:** Ribbon PDW shots curl after rivals, Jazz Drum Gun and Giggle Gun bounce, Duchess and both Swans go through people, Cocoa Rifle and Party Popper shove,
  Triple Kiss heals you, Rodeo Rose hits flyers harder, Layer Cake gets steadier while you hold on, S'more Maker sets alight.
- Every weapon is built as the real thing it is named after, with its theme made into it and never stuck on (`ARMOURY`, `drawGun`): the Lollipop SMG is cocked
  with a lollipop, the Jazz Drum Gun ends in a trumpet bell, the Cotton Carbine wears a quilted cover, the Double Scoop breaks open, the barrels of the
  Merry-Go-Minigun turn. A model says where its muzzle, bore, hands, magazine and port are (`e`, `y`, `far`, `near`, `mag`, `port`) and how it is loaded (`load`),
  and has its moving parts as pieces of their own. Lengths stayed what they were, so shots start where they did.
- **Every weapon moves** (`gunUse`, `LOADS`, `BOLT`): on every frame the state is worked out (time since the shot, shots fired, how far the reload is, sway, heat)
  and the model moves by it. Slides and bolts go back, pumps and levers are worked by the hand that holds them, cylinders turn, bows are drawn, magazines leave
  with the free hand and come back, break-actions open, and the spent case flies out of the port when the action works (`spentShell`, `eject`). The mounted gun
  moves the same way for whoever is on it. A new weapon needs a model here, with a reload that fits how it loads.
- In `LOOKS` every weapon has its own shots (swirls, petals, carrots, notes, candles and
  so on, with four pictures each), its own muzzle flash and its own mark where it hits (`HEADS`, `drawFlash`, `splat`).
- **Bloom:** holding the trigger opens up the aim, short bursts and ducking keep it sharp (`aimWide`).
- **One-off weapons** (`SPECIALS`, `moveOdd`): found in the arena only, a few shots, no reloading, then gone and your main weapon comes back.
  Jitterbug (a zapping bug that bounces off walls and freezes whoever it hits), Bubble Trouble (traps in a floating bubble; holding fly gets
  you out sooner, a hit bursts it), Croissant Comeback (flies out and back), Black Forest Hole (drags everyone in, then bursts), Big Boop (a spring mitten that
  punches people far away, or you off a wall).

## Melee

A button of its own, with any gun in hand (`BLADES`, `startCut`, `cutHits`, `drawSlash`). Without aiming, it goes for somebody close by, else the way you steer.
Everybody has the Butter Knife. The others are pickups on a blue shield (at most two lying about, a new one every 9 to 15 seconds), kept until popped and
then dropped. With a good one in hand, down beside another swaps them. Preg-B wanted well known game memes: they are nods with our own names and art, no copies.

- **Butter Knife:** quick swipes. **Go-Alone Sword** (the hero sword): the slash shoots you forwards, also in the air (weaker each time
  until you land), and at full health it throws a wave. **Bonk Bat:** sends rivals flying. **Unreasonable Sword:** huge, slow, one spin hits all round.
- **Respect Shovel:** aimed down it bounces you off floors and heads; a pop leaves an F. **Sus Spatula:** huge damage from behind.
- Slashes also chip the arena and open pinatas. Rivals pick blades up and use them close by.
- Each is the real object (`BLADE_ART`, `drawBlade`): a table knife with a pat of butter on it, a longsword with gilded wings and blue enamel in the fuller, an ash
  bat with pink grip tape, a slab of hammered iron with a sticking plaster, a digging spade stamped F, a fish slice whose two slots look like narrowed eyes.
  Each moves in its own way through a slash (`SWING`): the knife flicks, the sword's point trails the hand, the bat rings in the hands after the hit, the slab
  starts late and smears, the spade turns its face, the spatula flips. With reduced motion they only sweep.

## Sound and music

- **Narrator:** one deep arena voice for the whole match, heard and seen by everybody (rivals' feats too). A small voice machine in code (`proclaim`, `PHON`), our own
  lines in `CALLS`: first pop, 2 to 6 pops in quick succession, 3 / 5 / 7 / 10 / 13 pops in a row, and ending a run of 5 or more. One line at a time, the
  biggest first, with a large banner (`drawHerald`), and the music steps back. The host decides (`judge`). Do not use another game's lines.
- **Mixing desk** (`audio`, `applyMix`): effects, voices and music each have a fader (Off, Low, Normal, Loud on the pause card) and meet in one glue stage and limiter.
  The music ducks under its own kick drum, steps back for voices and big bangs (`stepBack`), opens up in a fight and goes far away when you are nearly popped.
- **Places:** every sound comes from where it happens: left or right, duller with distance or behind a wall (`strip`). Each arena has a room of its own (`ROOMS`):
  open air, castle hall or tunnel with echoes.
- **Weapons** are layered (snap, crack, body, deep punch, tail) by family (`VOICES`), plus one signature sound per weapon (`SPICE`). Higher tiers hit harder.
  Steps differ on cake, waffle and cloud. Jet boots, fast swings, syrup and the jawbreaker have running sounds.
- **Every sound has an end:** tails fade out, and running sounds stop when their cause does. `hushAll` lets everything trail off at the end of a match, on the way
  to the menu and when sound is turned off; with the page out of sight the sound sleeps (not for a host). Any new running sound must be ended there too.
- One voice machine (`utter`) speaks for the narrator and the emotes, which now really say their lines, spelled out by `spellOut`.
- **Voices:** every emote babbles in its own made-up voice with its own lines (`VOICE`) when hit, popping, picking up, popped or slamming. Quiet,
  one line at a time with a pause between, and only for the person who plays that fighter, in a little bubble beside the head. Never for others.
- **Realistic moments:** about every 15 to 30 seconds, for a second or two, shots, explosions, steps, eating, reloading and
  pops sound startlingly real (`real`). Just for fun, asked for by Preg-B.
- **Music:** ten bands in `TUNES`, each with its own speed, scale, chords, beat and instruments. A new melody is made up for
  every round and the band always changes, so two rounds in a row never sound alike. Its name shows as the round starts.
  Everyone in a room hears the same tune. The last 30 seconds go a little faster.
- **Menu theme:** one fixed, written-out tune (`THEME`). It starts with the first touch or key, because browsers do not allow it earlier.
  There is a Sound button in the menu.

## Combat feedback, screen and camera

- **Landing hits:** four hit markers (`drawMark`; on the crosshair, or on the target without a mouse): thin ticks for a hit, thick wedges for a heavy hit, a blue
  shield for blocked, red with a heart for a pop. Plus damage numbers that add up, a tick that gets higher as the target weakens, "Blocked" on a shield.
- **Taking hits:** red arcs around you point at the attacker, pink screen edges, a heartbeat glow at low health.
  Nearly popped fighters leak little hearts. After a pop: who did it, with what, and the view glides to them.
- **Pops:** "You popped ..." for yourself; multi pops and streaks are the narrator's.
- **Score feed** (`drawFeed`): under the scoreboard. Emote and name of who scored, a picture of the weapon or cause (with its name on wide screens), emote
  and name of who was popped. Lines with you in them are pink.
- **Aiming:** the crosshair is minimalist on purpose (Preg-B): a small dot and four short ticks, white with a thin dark edge so it shows in every level, that open a little with spread, bloom and recoil.
  No ring, no colours, no decoration. Ammo is on the card, "... left" under you when it runs low, reloading is the bar over your head.
  Cupcake bombs close to you get a ring and an exclamation mark.
- **Clean screen, keep it that way:** every fact is shown in one place only, and things that matter for a moment show for a moment. Hints are small rounded
  tags (`pill`) and come one at a time. All buttons are explained behind the i, nothing of that is written across the screen.
- **Your card:** top left, small, on a frosted panel (`panel`): emote, name, health, hearts, weapon picture, ammo, melee weapon if you found one, ribbon hook, gadget. The hook (golden glow while it is out)
  and the gadget wear a tiny tag with their key (`keyName`); on touch screens the buttons do that job, so the hook is not on the card there. The name
  of a weapon shows for two seconds when you take it out, and what you wear has a ring with seconds below the card. The health bar has the number beside it, a pale piece
  for what was just lost and a golden end for extra health. Your accessories show below it for the first 7 seconds of a level only.
- **The leader** wears a golden bow over their name (not in teams).
- **Between two levels** (`breakPlan`): scoreboard and accessories beside each other when there is room, otherwise the accessories on top. The touch buttons step aside (`body.resting`).
- **Scoreboard:** top right corner, above the score feed. A bar on top with time left, round and pops to win, in teams a pink and blue bar below it, then the
  top 5 (3 on low screens), always including you, with crowns and a soft bar for how far everybody is. Your own row
  is a solid hot pink bar with white letters and a YOU tag (P1 to P4 on a shared screen).
- **Big scoreboard** (`drawRoster`): while Tab is held, or for 5 seconds after a tap on the little one. Everybody, with pops, times popped, damage done (`f.dealt`, counted in `hitFx` on every device) and
  levels won. Not in the race or the dig. The narrator's banner moves down on small screens while your own pop recap is up.
- **After a pop:** who did it, with what, and a ring that closes until you are back. Below it up to three emotes with a number: who hurt you most in that life (`f.took` in `hitFx`, `f.recap` in `popFx`; a heart stands for the arena or yourself).
- **Indicators borrowed as ideas from big arena games (Mike), drawn our own way:** a notch for every 25 on health bars; the gadget on your card waits under a shade that sweeps away, with the seconds, and
  gets a golden ring when it works again; on the scoreboard a popped fighter's emote fades under the seconds until they are back, a golden heart marks a Sugar Rush, and a dial beside the clock
  fills until the level's beat comes round; a bar under you runs out while you are zapped or in a bubble (`f.heldTop`); the Powers tile shows a golden +N while points are unspent.
- **Your name:** always in your top left corner with your emote, and above your fighter. Typed under Emote on the Fighter page or in the
  Online card (the same name); when empty it is the name of your emote.
- **Help:** the yellow i. Top right in the menu; while playing in the bottom right corner with pause beside it, or next to the scoreboard on touch screens. Rest the
  mouse on it to look, click or H to keep it open. The controls come first, for one way of playing at a time, as little key caps (`BUTTONS`, `keyCaps`), and only the eight that matter
  on the level you are on (the race and the dig show theirs). Below are eight folds (`buildHelp`, it was eighteen): all the other buttons, moves and gadgets, things in a level, weapons and loot, the levels,
  body parts with talents and accessories, signs on the screen, coins. How to earn coins is only explained in the coin card. Offline the game waits while it is open. Keep it up to date with every new thing.
- **Camera, how far:** Normal shows about 15 fighters on top of each other in the open arenas and the tunnels, Close 12, Wide 19 (`CAM_SIZES`). It was 9. On small screens and split views nobody gets smaller than
  `LEAST`. The cage keeps its own close view, and the race and the dig theirs (`map.near`, `NEAR_SIZES`).
- **Camera:** follows the fighter a little behind, so speed can be seen; they stand a little below the middle. The ground is only a strip along the bottom (`strip`: 16% of the height, 25% on touch screens
  because of the thumbs), never half the screen. **With a mouse the view belongs to the crosshair** (`byMouse`): it follows it in a straight line with no dead middle (crosshair at the edge
  of the screen puts the fighter near the other edge), the size never changes, nothing runs ahead, shoves or dips, and the crosshair can pull the view down past the strip of
  ground. So what is under the crosshair stays under it. Do not add zoom or sway back for mouse players. With thumbs, a stick or automatic aim it still leans towards the stick or the auto-aimed rival, runs gently
  ahead of movement, dips on hard landings, gets a shove from recoil, and zooms out at speed, with snipers and for a rival just out of view. After a pop it stays with your
  own limp body for 1.3 seconds, then glides to whoever did it. Shake is a smooth rumble. Close, Normal or Wide and shake on or off are on the pause card. See `aimCamera`.

## Levels (arenas)

Order of play (`LADDER`): 1 Macaron Hills, 2 Teacup Towers, 3 Moonbow Valley, 4 Biscuit Lane, 5 Gingerdread Cage, 6 Taffy Tunnels, 7 Sprinkle Dash, 8 Sweetie Dig.
A new one goes at the END of `MAPS` (saves and rooms name them by number) and anywhere in `LADDER`. Each level has a look and one thing of its own that it does.
Three have a "beat" (`beat`, `beatNow`, `moveLevel`): something that happens every so often, with a warning first.

Sized like a classic 2D jetpack shooter: about 3 screens wide and 2 to 3 tall, with the camera pulled far back and leaning towards where you aim. All mirrored left to right, except the tunnels, Macaron Hills, Teacup Towers and Moonbow Valley (`whole` on an arena: written out in full, its two halves are different places).
The four open arenas are written down small in `MAPS` (4000 x 1700, 3600 x 1900, 4400 x 1920, 3800 x 1700) and built 1.3 times as big (`ROOMY`, `grown` in `makeMap`), so distances between things grew with the view
while fighters stayed the same. Lay them out in the small numbers: one screen is about 1370 x 770 of them. The hook and pellets reach further there by the same factor (`map.size`).
The cage and the tunnels are built as written.
The layouts are our own; do not copy another game's maps.

- **Macaron Hills:** not mirrored. Five places in a row, each a different height and shape:
  - *West wall:* a shelf with the bubble lift, a ramp down into the deepest bowl with a jelly pad at its far end, and a leaning stack of two big
    macarons over the ramp (mint, lemon on top). The lift goes up to the top one.
  - *West hill:* the big cake hill with a candy pole on top. A running jump off it carries through the sky ring on to the middle.
  - *Middle:* one enormous pink macaron, the highest ground. The cannon stands on it and the tunnel with the cocoa runs under it.
  - *Cocoa lake:* a sharp rim east of the tunnel hides a wide lake. A lilac macaron floats over the cocoa as the stepping stone, then a cloud,
    then the bank. The second sky ring hangs over it.
  - *East:* a flat-topped mesa with the second pole, lower than the west hill, and behind it a small yard at the wall with a jelly pad under a
    zigzag ladder of three little macarons that climbs to the top of the sky.
  The macaron, the rim and the two hills hide each place from the next. A sugar breeze blows through every 26 seconds and carries everybody who
  is in the air; in the two seconds before it the petals already drift the way it will blow and the ribbon on each candy pole lifts that way.
  Giant macarons are solid isles with a look of their own (`mac` on an isle, built with `macaron()`, drawn by `drawMacaron` from `drawIsle`):
  thick dark edge, they crack and break like cake, nothing grows on them. Only this arena has them.
  The hills are steep, so lollipops and candy canes (scenery that stands on a stick) grow on the hillsides too (`hilly` on the arena).
- **Teacup Towers:** not mirrored. Four places in a row, tall in the west, low and long in the east:
  - *West:* one tall tower of four rooms on a rise. The holes in its floors never line up, every room has a door or an open side, and a bubble
    lift runs up its east side to the roof. A second lift stands at the west wall.
  - *Court and dam:* low ground with a jelly pad, then the dam with a candy pole on it that holds the cocoa in.
  - *Middle:* a giant teacup on a saucer over the moat. The saucer is the bridge, the cannon stands on the cup, and the handle is a step down.
  - *East:* a long low tea house with a hole in its roof and a bubble lift through it, a pole on the roof, and plates that climb the east wall
    like stairs. The ground here lies higher than the yard at the east wall, so nobody shoots along it from the dam.
  The bubble lifts boil over every 24 seconds and shoot people up twice as fast.
  The giant teacup is a solid isle with a look of its own (`cup: true` on an isle, drawn by `drawCup` from `drawIsle`): white porcelain, a pink
  band of hearts, a gold rim, tea in it. Thick dark edge, it cracks and breaks like cake, nothing grows on it.
- **Moonbow Valley:** not mirrored. Closed in and low in the west, open and high in the east:
  - *West:* caves under two hanging cliffs, with a bubble shaft between them and a chimney up the wall.
  - *Hollow and hill:* a dip with a jelly pad, then a hill with a candy pole on it, which hides the west from the pool.
  - *Middle:* the moonbow itself, a solid rainbow that arches over the cocoa pool. The cannon stands on its back and a stone lies in the pool under it.
  - *East:* a rise, a second hollow with a jelly pad, and stones that float up like stairs to a high mesa with a pole, the highest ground.
  Lighter gravity (`float`), so everybody jumps higher and floats.
  The solid rainbow is an isle with a look of its own (`bow: true` on an isle, drawn by `drawBow` from `drawIsle`): seven sugar bands on a body of
  cloud, with the thick dark edge. The pale rainbow in the sky stays scenery.
- **Gingerdread Cage:** a locked fighting cage in an old gingerbread castle cellar, tiny on purpose (1680 x 980) and as good as black outside the light (`dim` in `TH`): you see what your candle, your lamp or a lit lantern shows you and nothing else. Everybody holds up a candle,
  which gives soft, warm light around them that creeps a little round corners (`CANDLE`), and has a lamp on the gun, which lights a cone where they aim. Wall
  lanterns (`lamps`) light a small circle for 5 seconds when somebody comes near, and show everybody there. Keep the light soft and warm: candles, not torches. Walls stop the light; shots, fire and bangs light things up for a
  moment (`drawGloom`). Nothing gives away somebody you cannot see: no names, arrows or automatic aim, and rivals need their light too (`spotted`). Far-off
  candles are tiny sparks. Harmless spooks: eyes in the dark (`watchers`), chains, creaks, gingerbread graves, the two creepy bands. Spooky and cute, never gory.
- **Taffy Tunnels:** one endless slide (6600 x 2460). Three tunnels run downhill, split and meet again, and syrup carries everybody to the right (`slick`, `flowFor`).
  Steering left brakes, right races, flying is the way into another tunnel. Pink boost strips throw forwards, purple ones up; giant gumballs bounce people away;
  the doughnut portal at the bottom end leads back to the top at the same speed. Every 14 to 22 seconds a siren sounds and a giant jawbreaker rolls down one
  tunnel and flattens whoever is in its way. Shots push it, and the pop goes to whoever shot it last. All under "The slide" in the code (`rideSlide`, `rollBall`, `moveSlide`, `drawSlide`).
- **Sprinkle Dash:** the odd one out: a 3D race seen from behind over a candy obstacle course in the sky. Our own take on wobbly obstacle races, own art and names.
  Spinning lollipops, floating and wandering biscuits, rows of biscuit doors (only the cracked ones burst), a hill with rolling gumballs, a narrow candy cane with
  swinging lollipops, jelly pads, then the finish. Falling in the cocoa brings you back to the last checkpoint.
  - What makes it ours: jet boots to hover for a moment, a dive that bowls people over, a shove, and a gun whose shots make people stumble or, fired behind you,
    kick you forwards. Nobody is popped. Body parts and talents that are about moving count here too.
  - Starts after a 3.4 second countdown, closes 25 seconds after the first finisher, 170 seconds at most. First over the line wins; in teams, the team of that person.
  - Code: "The race" (`COURSE`, `runRacer`, `thinkRace`, `drawRace`, `drawRaceHud`). Fighters use `z` for the way along the course and `-y` for height. All obstacles hang
    on `clock` alone, so every device sees them in the same place. No items, seal, gadgets or loot.
- **Sweetie Dig** (Big City Egg): the incremental one. Everybody digs in one big pit of square tiles, 36 wide and 56 deep, with a spade instead of a gun. Nobody is popped.
  - *The loop:* sweeties go into your bag, the bag buys upgrades, upgrades get you deeper, where sweeties are worth far more. Seven layers of eight rows (`LAYERS`): Sponge Cake,
    Strawberry Cream, Mint Fudge, Chewy Toffee, Nut Nougat, Dark Chocolate, Rock Candy. Each is about 3 times as hard and its sweeties about 3.4 times as good as the one above.
  - *Digging:* push into a tile (sideways, down, or up with the boots), or point and hold the shoot button. Tiles hold crumbs, one sweetie, three, a jar worth ten, or popping
    candy that blows a hole. Three Sugar Hearts lie at the very bottom. You can see what is in a tile, so choosing a way down is part of the game.
  - *Four upgrades* (`UPGRADES`), bought at any moment, no shop and no pause: Spade (half as strong again, and a new look and name every three, `SPADES`), Elbows (15% faster, 10 at
    most), Scoop (wider, 4 at most), Mole (gummy moles that bring sweeties in by themselves). A card turns yellow when you can pay for it.
  - *Winning:* the most sweeties found in 4.5 minutes (`DIG_TIME`); spending costs no points. In teams both teams add theirs up.
  - *Bonk* (the melee button): knocks a rival close by over and moves 8% of their bag into yours, from their score to yours as well. Then they are safe for 5 seconds. Not for teammates.
  - *Golden spoons:* the part you keep. After every dig 1 to 7 of them, by how deep you got. Saved on the device for each player; each makes sweeties worth 1% more, 50 at most.
  - Rolling-pin arm digs 15% harder, Quick Hands digs 10% faster, and what is about running, jumping and flying counts too.
  - Code: "The dig" (`runDigger`, `stab`, `wearOut`, `thinkDig`, `drawDig`, `drawDigHud`), the pit itself above `MAPS` (`pit`, `freshPit`). What lies where follows from one number, the
    seed, so every device builds the same pit. No items, seal, gadgets, guns or loot.

Pieces: solid ground, solid "isles" (floating masses with slopes, also cave roofs) and waffle blocks, cream
clouds (fly up through, press down to drop), jelly pads (big bounce with a somersault), bubble lifts (carry
you up and refill the boots, hold down to sink), hot cocoa pools (hurt while you are in them) and Sprinkle
Cannons (press down beside one to hold it; moving, flying or swapping lets go; it cools instead of running out).
In the code only the left half of an arena is written down in `MAPS`; `makeMap` mirrors it and adds scenery.

**How to read an arena, never break this:** a thick dark edge means solid. A warm golden glow means it does something (`useful`). Pale and
misty means scenery only (`mist`), and nothing is ever drawn in front of the fighters except the see-through cocoa.

**How to lay out an arena.** The camera follows one fighter and shows about 1370 x 770 of an open arena as it is written in `MAPS` (1780 x 1000 as built), never the whole of it. The numbers below are in the written size. So think in screens:

- *No long flat lane.* The ground does not run more than about one screen without a step as tall as a fighter (100 or more). Two fighters standing on
  the ground should not have a clear shot at each other from much more than a screen and a half apart; the ground under a tower or a house, a dam or a
  mound in the middle are good places for a step. The spot that sees furthest (a crest, a roof, the cannon) is small and open from several sides.
- *Stack, do not spread.* Every screenful has at least four levels to stand on (ground, floors, isles, clouds), and no ceiling lower than about 140 over a floor.
- *A second way out.* No roofed room or cave deeper than about 200 with only one opening: a gap at the wall, a hole in the roof or a lift shaft will do.
  A small overhang with a treat under it is fine.
- *Something to tell the place by.* In a mirrored arena both halves are the same, so every screenful needs one big thing of its own (a tower, the dam, the arch,
  the sunken square) to show how far from the middle you are.
- On purpose not like this: the cage (one room) and the tunnels (a slide).

## Keep it simple

Preg-B: the game had become very complex and less intuitive, so it was consolidated. Nothing was taken out of play; there is just less to look at first. For everything new:

- The way in is: pick a hero, press Play. Everything else is optional and one tap further.
- The Fighter page has five tiles and no more. Something new to choose becomes a tab in one of them.
- The i and the pause card have a fixed set of folds. Something new goes under a heading in one of those, not in a new fold. Say a thing in one place only.
- One button for everything lying or standing beside you: down.
- **First match** (`LESSONS`, `learn`, `lessonNow`): seven short tips, one at a time, ticked off by doing them: move, fly, shoot, ribbon hook, gadget, down beside glowing things, how to win. Each makes way after 14 seconds.
  Whoever had the tips before the hook got its own button sees only the hook tip, once (saved as `hooked`).
  Seen once for each device (saved as `taught`), alone on the screen or online, not in the race or the dig, which have hints of their own.

## The menu

One screen, few steps. Your fighter stands on the left (on top on a phone), always shows what you have now, zooms in on what you are changing and does a trick when
tapped. The bottom bar is always there: the match button (`#matchBtn`: a picture of the level, its name and the match in a few words) swaps the picker for the Level page and back (`showPage`; tapping a tile also goes back), then Online, small, and Play, the only big button. Little is shown until it is wanted: the menu opens on the ready-made heroes, Keep only appears beside Surprise me once that has been pressed or something is kept (`mixed`), and the lines under the fighter only say what a choice does, never that it is only for looks. Without a pointer: up and down go through everything that can be opened (`nextSub`), left and right (or the wheel over the fighter) change it, Enter plays, 1 and 2 or Esc switch pages; a controller does the same with the d-pad or stick, A to play, Y for the level, B back (`menuPad`). On wide screens the arrows sit beside the name of what they change. Every tile has its word under it at every size. Slots is a coin counter in the top right corner (it opens the coin card with slots, shop and goals); Sound is in the top left. On the Level page the levels are pictures with a name, the four kinds of match are one press each, and the single rules sit folded under "Players on this screen, rivals and more" (`#custom`).

- **Fighter, everything on one page** (Preg-B: the best of how roguelites and dungeon crawlers do it, in our own way). Five tiles in one row show what you have now (`TILES`, it was twelve):
  Heroes, Emote (with your name), Clothes (tabs: hat, outfit, colour), Weapons (main, sidearm, gadget) and Powers (body parts, talents). What a tile holds is in `SUBS`. The row is under the fighter (`#rail`);
  a golden dot marks one with something kept in Surprise me. Tapping a tile puts its choices in the one picker (`openSub`, `#tray`), which never moves, with the tabs on top, on the tab it was last left on. The menu is one screen at every size: the page never scrolls, only the picker (or the level list) does; a window under 470px high, a phone on its side, falls back to a scrolling page. Cards in the picker show a picture and a name; what a choice is and does is said once, under the fighter (`sayLook`); only heroes, body parts and gadgets have a line on the card as well, on screens with room for it. Tapping a part of the fighter itself opens the tile for it.
- **Heroes** (`HEROES`, `heroOf`, `beHero`): six ready-made fighters, the first thing the menu shows, each with a line that says how they play; they leave the emote alone. Above the picker is Surprise me, which skips
  everything marked "Keep in Surprise me" (`lock`, the bits are listed at `SUBS`; the four places for body parts are kept together).
- **Bars** under the fighter (`powers`): speed, flying, firepower, toughness. Green or amber for a moment when a choice makes them better or worse. A rough picture, not exact.
- All nine body parts are on one tab. A tap puts one on or takes it off; a third takes the place of the oldest, and the page says so.
- The arrows beside the fighter, or Left and Right on the keyboard, go to the next one of whatever is open (`flick`); Up and Down go to the next tab or tile, 1 and 2 pick a page.
  The words under the fighter say what it is and does (`sayLook`). Play starts at once, without a card in between. Keep it that way: no new pages, no steps before playing.

## Candy coins: earning, slot machine, shop and goals

chum bucket pikky: every pop pays a global currency, to be spent on a slot machine on the main menu. Preg-B: build it out so it is robust and fun.

- **One purse** for the device, shared by everybody on the screen, kept for good (`purse`, saved as `purse`, checked by `readPurse`, so older saves stay good). A new one holds 90, three
  spins. Fields: `c` coins, `p` prize hats, `m` spins since a hat, `tr` and `bg` what was bought, `g` the goals, `d` the last day with the daily bonus. Two tabs share it (`storage`).
- **Everything about coins is local.** Each device hangs its own coins, only its own people see and catch them, and it pays them itself, host or guest. Nobody can take yours and nothing
  about coins goes through a room. All earning goes through `payOut`. Amounts are in `COIN`, the explanations for players in `COIN_WAYS` (used by the coin card).
- **Pops** (`payPop`): 10 (`POP_COINS`), 5 more for each step of a multi pop, 10 / 20 / 35 / 60 / 100 more at 3 / 5 / 7 / 10 / 13 in a row, 20 more for ending a run of 5, 10 more for the
  wearer of the golden bow.
- **Coins to catch** (`coins`, `hangCoins`, `moveCoins`), in every level with pops. They fly to you from close by, and from far with the Magnet Tiara; each one in a row sounds a step higher.
  - *Coin ribbons:* nine coins on a pink ribbon near you every 9 to 14 seconds, in five shapes (jump, wave, along the floor, loop, straight up). All nine pay 12 more.
  - *Coin rain:* every 75 seconds for 8 seconds, called by the narrator. *Big candy coin:* one a level, worth 25, glowing. *Loose coins:* popped rivals drop 3 or more, pinatas 10.
- **Race:** coins at fixed places over the course (`raceCoins`), a big one between the swinging lollipops, 5 for a checkpoint, 20 for the finish.
- **Dig:** 10 for the first new layer, 20 for the next and so on, 3 for a jar, 50 for a Sugar Heart.
- **End of a level** (`payLevel`, only for who took part): 60, 40, 25 for the first three, 10 for the rest; 30, 15, 10 with two or three fighters. Teams 40, 25 for a draw, 15. A quarter more against
  Spicy rivals, half more against Savage. The first level of the day pays 50 more.
- **Goals** (`GOALS`, `goalStep`): three at a time, 50 to 80 coins each, paid the moment they are done, then a new one takes the place. Swap trades one for free. New ones at the END.
- **Shown** only when it matters: a small tag below your card for three seconds after earning (`drawCash`: purse, how much, what for), a line on the scoreboard with what the level paid
  and from what (`haulText`), the pause card (coins, and the goals folded away) and the Slots button.
- **The coin card** has three pages: Slots, Shop, Goals (`showCoins`).
- **Shop** (`buildShop`, `drawShop`): 7 jet trails (`TRAILS`, 120 to 800) and 6 pop styles (`BURSTS`, 150 to 800), only for looks. Bought once for the whole device, worn by each player on
  their own (`setup.players[i].tr`, `.bg`). A tap shows it on your fighter in a small live show; buying needs the button. Rivals wear some as a teaser, friends in a room see yours. New ones at the END.
- **The machine** (Lucky Lolly, `openSlots`, `spin`, `drawSlots`): a card opened by the Slots button beside Online, not a page. A spin costs 30 (`SPIN_COST`). Button, lever, tap on the
  machine, Enter or Space. What comes out is drawn first, paid and saved at once; the reels only show it.
- **What it pays** (`WINS`, with the real chances, which the machine shows too): any two the same 10, cherries 60, candy canes 90, cupcakes 200, stars 400, three Fluffles 1000, and
  three bows a prize hat. On average a little less than a spin costs, so playing stays the way to get rich.
- **Prize hats:** 8 (from `FIRST_PRIZE` on in `HATS`): Cherry on top, Unicorn horn, Doughnut hat, Rainbow mohawk, Disco ball, Teapot, Baby Fluffle, Jackpot crown. Only for looks.
  Never the same one twice, and one for sure within 10 spins (the hearts on the machine, `LUCKY_AT`) until all are won; after that three bows pay 60 coins. Until won they are
  faint in the hat tray, and tapping one opens the machine. Rivals wear them too, as a teaser.
- Play coins only: they come from playing, cannot be bought and are worth nothing outside the game. Keep it that way, and keep the chances honest and in sight.

## Dress up and body parts

10 hats and 8 prize hats (`HATS`), 8 outfits (`OUTFITS`), 9 outfit colours (`PAINTS`; teams wear their own colour), all only for looks, and 9 body parts (`PARTS`) that do something.
Everyone picks at most 2 parts, one for each place. They replaced the old accessories of the wardrobe. Each player on the screen has their own, it is remembered on the device as a
short text (`fitText`, `readFit`), and friends in a room see it. New things go at the END of these lists, or saved outfits change. A new outfit also needs its cut in `SUITS` (see "Art style"). Keep the effects small.

- **Legs:** Bunny legs (jump higher), Roller skates (8% faster on the ground), Frog legs (a second hop in the air).
- **Back:** Sugar wings (glide on an empty tank), Soda tank (boots refill 35% faster), Fluffy tail (turn sharper in the air, reel in faster).
- **Arm:** Rolling-pin arm (slashes and shoves hit harder), Oven mitts (fire, cocoa and hot streets hurt half).
- **Body:** Marshmallow belly (less damage, a bit slower).

## Controls

- **Touch:** left thumb moves (push up to fly, down to drop, duck or use a cannon), right thumb aims and shoots (just holding
  aims by itself), a pink Hook button nearest to the thumb (it says Let go while the ribbon is out), a button with the name of your gadget, Melee, and further in Next gadget and Swap.
  Slam is only there in the air, Wear it only beside loot.
  Each has a picture and a word (`thumbFace`); a shadow goes round the gadget button until it is ready again.
- **In the race:** WASD or the left thumb runs, Space or the right thumb jumps and hovers when held, C dives, V shoves, F shoots. Player 2: arrows, Enter, L, K, Period.
  Controller: left stick, A, left bumper, right bumper, right trigger. Touch has Dive, Shove and Shoot buttons (`steerRace`).
- **In the dig:** move and fly as always, pushing digs. Upgrades: 1 to 4, a click or a tap on the cards; player 2 comma, slash, M, L; controller Y, B, X, left bumper
  (`DIG_KEYS`). Bonk is the melee button. Touch has only Bonk as a button.
- **Ribbon hook:** E, player 2 J, controller left bumper, touch Hook. The same button lets go.
- **Melee:** V, player 2 K, controller right bumper, touch Melee. **Slide:** down while running fast.
- **Silly loot:** down beside it, or X (player 2: B, controller: left stick click, touch: the Wear it button).
- **Keyboard and mouse:** A D move, hold W, Space or the right mouse button to fly, S drop, duck or use a cannon, mouse aims and shoots, G or a middle click
  uses the gadget, T takes the next one, E ribbon hook, Q or wheel swap, R reload, Ctrl or C slam, H help. F shoots with automatic aim, so no mouse is
  needed. Once the mouse has moved, the aim is always the crosshair, however long it rests; pressing F hands it back to automatic aim (`mouse.live`). Alone, the arrows with period, slash and comma also work. P or Esc pauses.
- Ctrl with W closes a browser page, so the page asks first when Ctrl was pressed just before. C does the same slam without that.
- **Player 2:** arrows, period or Enter shoots, slash uses the gadget, N takes the next one, comma swap, M reload, right Ctrl or L slam.
- **Controllers:** left stick, right stick aims, right trigger shoots, A or left trigger flies, B uses the gadget, left bumper ribbon hook, right stick click slam
  (in the race and the dig the left bumper is still dive and Mole), Back takes the next gadget, Y swap, right bumper melee, X reload, Start pauses.

## Multiplayer

**Same screen:** up to 4 people, split into a view each. Players 1 and 2 can share a keyboard; 3 and 4
need controllers. Needs no connection.

**One of several games on the same site:** the round button with the arrow, top left of the first screen (`gamesLink`),
goes back to the page where people pick a game ("../"). That page's Host button opens this game with `?host=1`,
which makes a room straight away (`openLink`); keep both working.

**Online:** the Online button on the first screen. Up to 16 people, one per device. Make a room (random 5-character
code) or join by code or by a link ending in `?room=<code>`; the pause card shows the link. Nothing connects before
someone chooses to play online or opens such a link.

- All devices talk through one relay (`RELAY`), which only passes messages on. The host's device runs the whole
  game and sends it about 15 times a second (`roomState`); one-time things such as shots, hits and sounds go along as
  events (`tell` on the host, `hearEvent` on the others). Damage to the arena is one letter per section (`wearText`), and every bite or crater
  is an `x` event; newcomers get the whole list (`c` in `sendWorld`). The seal goes along as `z`, the next arena as `n`. The others send only what they press (`sendKeys`) and draw
  what they hear, gliding between messages (`glide`). Anything new that happens in the game needs both sides: `packFighter` with `unpackFighter`,
  `roomState` with `hearState`, `tell` with `hearEvent`.
- Newer events: `l` slide (0 boost, 1 gumball, 2 portal, 3 jawbreaker warning), `w` better loot, `r` encore. The jawbreaker goes along as `g` in the state, the
  talent tree as `tal` in the hello. Letters in use: h j b e q y o x v p f c a g i n k u t z l w r d m s.
- Accessories: the host deals. In the break the state has `p` (who, what they own, what they took, the three on offer), a guest sends `k: 'a'` with the one they pick, and
  what everybody owns goes along as the last thing of each fighter in `sendWorld`. Event `s` is the pocket star.
- Candy coins never go through a room, see above. Only the jet trail and pop style somebody wears do, as `tr` and `bg` in the hello.
- `d` is a gadget at work (who, what, where) and `m` something in the race (what, who, which). In the state `j` holds the jelly pop-ups and `d` the broken race
  doors. `packFighter` has gadget, bottle and slam values from place 38 on, and only in the race its own eight from 42 on. In `sendKeys` `z` is forwards and bit 16 is
  jump, both for the race. The clock is nudged, not jerked, because the race obstacles hang on it.
- The dig: the seed goes along as `sd` in `sendWorld`, which tiles are gone as `u` in the state (six tiles a letter, `pitText`), and each fighter has seven values of their own from
  place 42 on (bag, four upgrades, the tile they dig at, how cracked it is). Event `G` is a tile that breaks (who, which, how much), `B` a bonk. Golden spoons are `sp` in the
  hello, and a short message `k: 'sp'` after a dig.
- The host's menu settings count. Each friend who joins replaces a rival. Rounds never stop online. In team
  matches newcomers join the smaller team.
- When the host leaves, the next one carries on from the last state (`becomeHost`). The game does not stop for the
  pause card. A host's computer keeps going in the background; phones leave the room when hidden and hop back in.
- Emotes made from pictures are sent to the room as small copies. Online rivals use the built-in emotes only.
- Not yet tried with real people on real devices: listen for reports of lag or stuck rooms.

## Art style

One style only: candy toys lit like real ones. Sponge and waffle with a real surface, wet icing, soft shadows, glossy cocoa that mirrors people, light
from the upper left, glow from shots and fire. It grew out of the Sticker Book style when Preg-B asked for hyper realistic graphics. Still all pink and
cute, with thin dark outlines so fighters stay easy to see. No other styles should be added. Each arena has its own colours (`TH`).
"Hyper realistic" means about a fifth more real than the plain candy look (Preg-B): light, shine and shadow, never a photo look. Effects are over the top but
quick and subtle, and made of what is in this world: icing, sugar, hearts, crumbs, steam.

**Weapons, gadgets and accessories are real things** (Mike): believable objects in blued steel, brass, gold, walnut, glass, leather, satin and porcelain, lit
from above, with fine hairlines in place of the thick toy outline, so they read as objects in a fighter's hands. What makes one a lollipop gun or a jazz gun is
part of how it is built. The tools are under "Real things" in the code: `STUFF` (the materials), `shape`, `pipe`, `bar`, `wood`, `bead`, `lens`, `within`, and
`thing(key, body)`, which paints something once at four times its size, trims it, gives it a thin dark rim and stamps it from then on. The eight Silly loot
wearables are still toys.

**Two sizes of every one.** In play a fighter is some 55 pixels tall, and there a hairline is nothing and the thing turns to mist. So `thing` keeps each
picture twice: the fine one, for when it is seen large (the menu, the help, a close camera), and one with a proper dark outline (`PLAY_RIM`) on a picture half
the size, which it stamps whenever a unit is drawn under `LOD` screen pixels. It reads the size from the pen itself, so nothing that draws one has to say.
A weapon in a fighter's hands, or dropped by one, is drawn `HELD` (1.2) times its size, as the fighters are stout; `gunLength` is still the true length, so
multiply by `HELD` wherever a muzzle is needed. Look at any new item at game size before it is called done.

**Kind to the pen.** A fighter is painted through the pen on every frame, so an item does nothing there but stamp pictures and draw plain lines. No picture
is larger than 256 pixels (`fit` in `cutOut`), because up to that size the pen keeps them together on its sheets. A part seen through a window, such as a
bolt in its port, is not cut to the window on every frame: `behind` keeps a picture for each quarter step of its travel.

- The still parts of an arena are painted once into square pictures (`drawTiles`); anything that moves is drawn in `drawMoving` and `drawToys`.
- `ink` with a top and bottom lights a shape, `stamp` is soft light or shadow, `drawLit` lights a whole fighter, `texture` makes the materials.
- Devices that cannot keep up lower the picture step by step by themselves, see "Speed". The lowest steps are `lite`: no materials, reflections or extra light, same game.
- Text on the canvas goes through `label` (with an edge, over the arena) or `plain` (on a panel or tag).

Fighters are not drawn from a list of frames. Everything is worked out from how they really move (`animate`, `footPose`,
`drawBody`), so running, sprinting, braking, backing away, ducking, jumping, falling, flying, landing, rolling, swinging, climbing, slamming, flinching, cheering, being bored,
zapped or bubbled all look different and flow into each other. Turning round takes a few frames, the head follows a moment later, and the free hand travels
from one job to the next instead of jumping (`a.pose`, `a.hand`). Nothing may snap from one pose to another.

A fighter has to read as one body, not as parts (Mike). Since v26 every fighter is drawn by `drawBody`: `drawFighter` hands over to it on its first
line, and the fighter in loose parts below that line is the old art, no longer drawn (only when `RIG` is set to 0). `drawBody` works out a skeleton
from the hips (waist, chest, neck, shoulders, hip joints; the sizes are in `BUILDS`, the one in use is `BUILDS[RIG]`, an athletic build), bends
the spine and puts one skin over it. An arm or a leg is one tapered shape that bends (`boneLine`, `hose`), and parts that belong together share one
outline (`wrap`), so there is one line round the body and not one round every piece. The neck and the hands take their colour from the emote
(`toneOf`), and everything of one colour shares one fall of light (`bodyTone`). The emote is the head and sits on the neck; it tilts towards the aim,
nods with the recoil and is never mirrored. The body leans into the aim and the shoulders go with it. Standing still, they visibly breathe.

- The outfits are cut for this body in `SUITS`, in the same order as `OUTFITS` (which still gives the names and the leg colours). A new outfit needs
  an entry in both, or it wears the first suit.
- The weapon, the hands that hold it, reloading, hats, body parts and gear are placed inside `drawBody`. A change to how a fighter holds or wears
  something goes there, not in the old lines of `drawFighter`.
- Popped fighters wear the same body over the ragdoll's points (`drawBodyLimp`, called by `drawRag`).
- The gun pivot (`shoulder`), `HW` and `FH` are rules of play, not looks: the body is drawn round them and does not move them.
- Fighters are about 58 pixels tall on a 1600 wide screen. Anything new on a fighter has to read at that size.
- In a match (`quickBody`, switched on by `drawLit` and `drawRag`) an arm or a leg is two thick lines with round ends (`stick`), hands are plain
  circles, and limbs get one flat shade each (`flat`). The tapered shapes (`hose`) are only for the menu, the wardrobe and cards, where one
  fighter is painted now and then. Timed on a laptop graphics chip: a filled curved shape costs three times a thick line and ten times a
  circle, a stroked curved outline five times, and cutting to a shape (`clip`) more than any of them. The dark line round a shape is
  therefore that shape again, a little fatter, painted first (`inkHose`), never a stroke, and a suit cuts to the trunk at most once (its
  `on`). One fighter takes 1.2 ms to paint on that chip, against 1.05 for the old fighter and 1.9 for the
  first version of this body. New things on a fighter: lines, circles and cached pictures.
- Flying on the jet boots (`footPose`, `animate`): one boot pushes at a time. The leg that pushes is stretched out along the exhaust with a
  long flame, the other is tucked up in front with its boot only ticking over, and they change places every half second (`a.lead`), or at
  once when the push changes sides. Both legs swing against the push (`a.jway`): straight down in a hover, trailing behind in fast flight,
  out in front when flying backwards, nearly level when flat out. Each boot turns with its leg, so a flame always points the way its sole
  does, and the trail and the glow (`jetGlow`) come from the boot that is pushing. The flame has a yellow middle so it shows against a
  pink sky. Straight down it must stay inside the picture of the fighter (`BOX` ends 28 below the feet). Looks only: nothing here changes how the boots fly.

Keep all of this when changing how fighters are drawn.

**Title:** the big title is drawn in code (`drawTitle`): letters crash down one by one, dance on the beat, and every few seconds an emote rockets through
them. Below it the fighter shows off on a little stage. Over the top on purpose. It keeps still for people who ask their device for less motion.

## Speed

The goal is a steady 60 frames a second with the look kept as it is. The rule for anything new: whatever looks the same every time is painted once and copied
after that. No gradient, shadow or edged text on every frame if a picture can do it.

- **The pen** (`makePen`): the screen is painted by the graphics card through WebGL. `g` still takes the calls of a normal canvas, so drawing code is written as always.
  It collects them as triangles and hands those over in about a hundred lumps a frame. What to know when adding something:
  - Shadows, `overlay`, filters and reading pixels back do not work on the screen. They belong in a picture painted once on a canvas from `blank()`.
  - Call `getContext` again before painting on such a canvas a second time. That is how the pen notices that it changed.
  - A picture that is painted anew all the time (a fighter, the dark, the sky light) comes from `redrawn(w, h)`, not `blank()`: sending a canvas to the graphics card every frame is dear.
  - A kept path (`new Path2D()`) works as long as it is built from calls, not from a text. Pictures painted to a clip with an odd shape get hard edges.
  - Every different text, size and colour becomes a small picture. A text that grows smoothly makes many of them, so scale it with `g.scale`.
  - `?gl=0` behind the address shows the game without it. Devices without WebGL get the normal canvas by themselves, so both have to look right.
- **Paint once:** `cached` (small things by name), `thing` (weapons, gadgets, accessories and each of their moving parts), `label` (texts that keep coming back), `sheen` (gradients), `drape` (soft colour over a whole view), `streakPic`, `headPic`.
  A sprite is kept by its key, so everything that changes how it looks has to be in the key.
- **Sky:** the light is a half-size picture painted again about 7 times a second, the scenery three long strips that only slide by (`skyLight`, `skyStrip`).
- **Arena:** square pictures painted in pieces, at most two a frame (`drawTiles`, `patch`). A crater or crack repaints only the patch round it (`spoil`, `inkCracks`);
  until a new picture is ready a rough one of the whole arena stands in (`drawSketch`).
- **Cellar of the Cage** (`cellar`): bars, rails, bolts, windows and chains are pictures, only their places are worked out anew.
- **Fighters:** with more than 3 in view, rivals get a new pose every second frame while still gliding on every one (`drawLit`). Your own is painted every frame.
- **Rules:** "is this solid?" looks only at the isles in that column (`islesNear`). Rivals think once a frame and look for a way at different moments.
- **Keeping up** (`keepPace`, `QUALITY`): while playing, too slow twice in a row goes one of five steps down (sharpness first, then light), a good while without trouble
  tries one step up. The step is remembered on the device. A screen that shows fewer than 60 by itself (a power saver) keeps the best picture. Never fewer than 0.7 pixels for each step of the screen, so names stay readable.
- **Measured** (v24, a laptop with Intel graphics, 1920 by 1080, five rivals): the rules and rivals take 0.3 ms of a frame and the game's own code about 2 ms. The rest is painting.
  In v26 a whole frame takes 8 to 18 ms on a normal canvas and 3 to 6 ms with the pen, 2 to 3.8 times as fast depending on the arena.
  Without the pen a round-ended line stroked costs 15 to 30 microseconds, a bow or a swirl 50 to 70, a filled disc or a copied picture about 3.
  So straight lines with round ends go through `rod` (filled, not stroked), bows are pictures (`bow`), and swirls that come nearer all the time use `swirlAt`.
- **Still slow somewhere?** Ask for the device and the arena; the frame counter on the pause card gives the number.

## Skins

- 13 original built-in emotes drawn in code: Giggles, Grumps, Shades, Smitten, Waterworks, Snoozy,
  Gasp, Bonehead, Mochi, Ribbit, Boo, Honk, Sofa Dad.
- Sofa Dad (ginger moustache, comb-over, sleepy eyes, big laugh) is our own goofy cartoon dad, made when
  the group asked for a famous TV one. Keep him looking like himself, not like an existing character.
- Players add their own pictures with the + tile or by pasting on the menu. Up to 24, kept on that
  device only, and used first as rivals. Moving pictures show as still ones.
- The builder cannot see the Discord server (emotes, polls or members), so its real emotes are NOT
  built in. The + tile is how the group gets them in. Saved data keeps the old `ltc.` prefix so emotes
  added in the first game are still there.

## Decisions so far

- Zap Zap Zac: the server's emotes as character skins (via the + tile).
- Preg-B: a jetpack shooter with twice as many weapons as usual, multiplayer, big idea first and
  details later. One art style. Rounds that never stop but can be
  restarted. Arenas with the size, spacing and interaction of a classic 2D jetpack shooter, themed and
  polished; fluid movement. Combat indicators, hit markers and a camera in the spirit of that genre, 25% more speed.
  Real online play. Arenas that slowly break, with cliffs that fall on people. More and finer sounds with
  the odd hyper realistic one. Funny optional wearables that change how you play and last 60 seconds.
- Preg-B, the big polish: hyper realistic light on the candy look, solid things and items clear against the background, clearer screens,
  score feed with names and item, a few unique arena toys, bullets and effects with a style and several pictures each, many more movements, the help
  corner, one-off weapons with little ammo, tiny voice lines for the player alone, pickups that show what they are, retuned weapons
  and movement, dress up with head, body and 3 accessories, a menu theme and an over the top title.
- Preg-B, moving about: recoil for each gun that can be used to move but is not over the top, a subtle polished stamina bar for flying, a melee button with a
  knife and game-meme weapons (a hero sword that shoots you forwards), and more to play with in flying, falling, sliding and running.
- Preg-B, the tidy-up: an arena picker when setting up a match, a small dark medieval brawl cage with candle and gun light and a horror mood, a better camera
  with less ground in view, consolidated and tidier screens with the controls behind an i bubble (score feed and scoreboard stay where they are), and more and finer destruction.
- Preg-B, the audio and power update: all sound reworked like a game audio engineer would, a slide arena with crossing tunnels, diverse weapons that get stronger
  as time goes on with a rare chance of early loot, and a talent tree when choosing a character.
- Preg-B, level by level: no story (it was an accident), just numbered levels with a scoreboard after each. A new gingerbread level, every level its own style and
  interaction, softer candle light that shows more, about 20% more realism, smoother movement with more frames, sounds that end when they should, effects in the style
  of the game (over the top but subtle), four polished gadgets, a skilful hook and slam, one level as a 3D obstacle race, polished hit markers and screens, and a
  menu with fewer steps that shows your fighter as you change it, with 1 or 2 body parts that do something instead of accessories.
- Preg-B, the character creator and the big tidy of every screen: a whole fighter made on one page, one random accessory out of three after every level, and
  menu, level page, card in play, pause, scoreboard, room, help and touch buttons all polished.
- Preg-B, the candy coins built out: coins to catch in every level, prizes at the end of a level, goals, and a shop for jet trails and pop styles beside the slot machine.
- Preg-B, the consolidation: the game had got too complex and less intuitive, so fewer choices up front, merged tiles, help and pause, plain names, and tips in the first match. See "Keep it simple".
- Preg-B, the hook and the controls: the ribbon hook was buried among the gadgets, so every fighter now has it on a button of its own; controls reviewed around that. A minimalist crosshair.
- Tactic-Al: a cute seal that roams every arena and gets scared when you come near. Later: make her better, so she got a new look, new animation and a mind of her own.
- Tactic-Al: a gadget switch between bombs and a swinging hook that cannot hold the ground (the hook has since got its own button), fireball mode from
  swing speed, and the scoreboard above the pop messages. Your own name always clear and highlighted, different music
  every round, and no harm after coming back until you move. The ribbon passes through terrain for full circles, holding jump reels in and spins you
  faster, moving on the ribbon is enough for fireball mode, and Ctrl lets go and slams down with damage on the way and around.
- Tactic-Al, later: the ribbon's length is fixed when the hook lands and only holding jump shortens it (letting out with down is gone), no jet boots
  while the ribbon is out, and a 0.8 second wind-up before the slam.
- Tactic-Al and Preg-B, the speed pass: as close to a steady 60 frames a second as each device allows, at low cost and with the quality kept (see Speed).
- Big City Egg: super pink and girly, kawaii. Later: an incremental level where you dig up sweeties and upgrade your spade to dig more easily (Sweetie Dig).
- chum bucket pikky: jet boots, side view, loads of real-life weapon types, but clearly its own thing.
  A reload bar with the time left next to your fighter. A global narrator for multi pops and streaks, in the spirit of arena shooters.
  Later: every pop pays a lasting currency (candy coins) for a slot machine on the main menu.
- Cool Piss Guy小便: a cartoon sitcom dad emote (built as Sofa Dad).
- Mike (the host), built by hand: movement and camera closer to the classic 2D jetpack shooter, then improved with modern parkour. See "Momentum first" and "Camera".
  Later: the camera much further away, like the newest games of that kind, levels to match, more physics in the movement, and ragdolls. The gingerbread cage keeps its own style.
- Mike (the host), built by hand: fighters have to feel like one single body, not floating pieces, and be animated in every move. Redrawn as one body
  with one outline (`drawBody`, an athletic build). See "Art style".
- Mike (the host), built by hand: the jet boots have to show which leg is pushing, with the legs moving to match, clear at game size. See "Art style".
- Mike (the host), built by hand: rules for how an arena is laid out, for a camera that follows the fighter (see "How to lay out an arena"), and the three
  arenas that broke them reshaped: Teacup Towers, Biscuit Lane and the cave ends of Moonbow Valley.
- Mike (the host), built by hand: the first level rebuilt. Macaron Hills now has real macarons to stand on, hills tall enough to be cover, a line to
  ride from the wall to the cannon, and a breeze you can see coming. Then no longer mirrored: every section is its own place.
- Mike (the host), built by hand: the second level rebuilt the same way. Teacup Towers has one tall tower, a giant teacup to stand on and a tea house, and is no longer mirrored.
- Mike (the host), built by hand: the third level rebuilt the same way. Moonbow Valley has caves in the west, a solid rainbow over the pool and floating stones up to a high mesa in the east, and is no longer mirrored.
- Mike (the host), built by hand: the Gingerdread Cage is much darker outside the light, so you have to get close or aim your lamp. Lanterns light less and for a shorter time.
- Mike (the host), built by hand: every weapon, gadget and accessory redrawn as the real object it is named after, hyper realistic, redesigned where that brought
  it closer to its idea, each with its own animation. See "Weapons", "Melee", "Accessories" and "Art style".

## Ideas for later

- More levels, a second race course. A capture mode. Balance of weapons, tiers, talents, body parts, accessories, gadgets, the race and the speed of the slide after playing.
- More prizes for the slot machine (outfits, colours) once people own all the hats, more for the shop. Whether what coins pay (`COIN`, goals) and what a spin
  and the shop cost feels right after playing: none of it has been tried yet, and the coins in the race may hang too high or too far to the side.
- The dig has never been played by the builder: prices, how hard the layers are and how far a good player gets in 4.5 minutes (meant: just about the bottom) need a look after playing.
