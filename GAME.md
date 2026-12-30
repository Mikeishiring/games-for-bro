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
- **Rounds:** never stop by default. After a round there is a 7 second break (nobody can be hurt), then
  the next arena starts by itself. Round winners earn crowns, kept until someone goes back to the menu.
  "One match" in the menu gives the old single match with a results card.
- **Pause screen:** Restart round (scores reset, crowns stay) and a player count, so people on the same
  screen can join or leave in the middle of a round.
- **Fighter:** 100 health, jet boots with fuel that refills (faster on the ground), a main weapon, a
  sidearm, and one gadget at a time. Popped fighters come back after 2.6 seconds and cannot be hurt until they move,
  shoot or throw (`safe`, a pink bubble with hearts); after that the bubble lasts one more second.
  Everybody runs and flies 25% faster than in the first versions (`SWIFT`).
- **Gadget:** cupcake bombs (3) or the ribbon hook, switched at any moment with one press. The hook grabs isles,
  waffle blocks and clouds, never the ground. While it holds: left and right swing, up pulls in (which speeds
  the swing up), down lets out, the gadget button lets go. Speed is kept until landing. About 3 in 10 rivals carry it.
- **Fireball mode:** only with the hook. Going faster than `BLAZE_AT` while swinging, or in the air just after,
  sets the fighter alight; touching a rival then hurts and knocks them away. A bar under the fighter shows swing speed.
- **Sugar Rush (our own twist):** popped fighters drop 3 hearts. Each heals a little; 6 hearts give
  7 seconds of endless flying, more speed and 1.5x damage. Hearts are lost when popped.
- **Ducking:** hold down on solid ground: smaller, slower, steadier aim.
- **Reloading:** a bar with the seconds left sits right above your own fighter ("Cooling" on a cannon).
- **Pickups:** cake heals, gift gives a random main weapon, cupcakes give bombs. White doilies on the map
  always bring back the same treat 12 to 17 seconds after it is taken; a few extras appear at random.
- **Rivals:** 0, 1, 3, 5 or 7 computer rivals; Sweet, Spicy or Savage. They change weapons each life, find
  their way through caves and towers, and sometimes use the cannons.

## Breakable arenas

- Every isle, block and cloud is split into sections, and the ground into strips, that slowly wear down from shots (a
  little) and explosions (more). `addSections`, `bruise`, `crumble`, `reshape`. Each round starts with a whole arena.
- **Stages:** cracks, then deeper cracks with holes and falling crumbs, then a red flashing glow and a warning sign, then
  1.6 seconds of shaking with the danger zone marked in red below ("Look out above!"). Then it falls.
- **Falling pieces** pop whoever is underneath ("Falling Cliff"); the pop goes to whoever damaged it last. They shatter on
  the first hard floor and damage that too. People standing on top just drop.
- Clouds burst and drift back after 28 seconds. The ground sinks in dents, at most 48 deep, except under pools, lifts,
  jelly pads and the towers. Cannons and doilies drop to the next floor when theirs is gone. Hooks let go.
- Rivals run out from under loose pieces. Speed of wear: `hp` in `addSections`, and the 0.45 in `chipAt`.

## Silly loot (things to wear)

Eight funny wearables lie about in starry circles. Always optional: press down beside one (or X, B for player 2, left stick
click, or the Wear it button) to put it on; the same button takes it off. One at a time. Each is drawn on the fighter, gets
plasters, cracks and flickering as it wears out, and falls apart after 60 seconds. A popped wearer drops it with the time
that is left. The Silly loot page in the menu explains them; in play there is a name and tip, a ring with seconds, and a
badge beside rivals who wear one. All in `GEAR`, `GEAR_ART` and `useGear`. Our own jokes: do not copy items from a book or game.

- **Lonely Moon Boot:** holding fly rockets you left or right (the arrow on the boot), very fast, and no other way.
- **Trampoline Trousers:** every landing bounces; landing on heads hurts.
- **Grumpy Goose Hat:** honks close rivals away. **Magnet Tiara:** pulls in hearts and treats, and rivals' bombs.
- **Bathtub Armour:** slow, takes under half damage, safe from cocoa and falling cliffs.
- **Two-Way Cape:** shots also fire out behind, a bit weaker. **Beanie Copter:** slow flying that never runs out.
- **Rental Snail Shell:** ducking hides you from shots (not while shooting) and rolls you away fast.
- Rivals wear them too, except the boot and the shell.

## Sound and music

- All sound is made in code and goes through one limiter. Weapons sound by family (`VOICES`) with a pitch of their own;
  far ones are duller. Steps differ on cake, waffle and cloud. Jet boots and fast swings have a running sound.
- **Realistic moments:** about every 15 to 30 seconds, for a second or two, shots, explosions, steps, eating, reloading and
  pops sound startlingly real (`real`). Just for fun, asked for by Preg-B.
- **Music:** ten bands in `TUNES`, each with its own speed, scale, chords, beat and instruments. A new melody is made up for
  every round and the band always changes, so two rounds in a row never sound alike. Its name shows as the round starts.
  Everyone in a room hears the same tune. The last 30 seconds go a little faster.

## Combat feedback and camera

- **Landing hits:** hit marker (on the crosshair, or on the target without a mouse; bigger with a heart for a pop),
  damage numbers that add up, a tick that gets higher as the target weakens, "Blocked" on a shield.
- **Taking hits:** red arcs around you point at the attacker, pink screen edges, a heartbeat glow at low health.
  Nearly popped fighters leak little hearts. After a pop: who did it, with what, and the view glides to them.
- **Pops:** "You popped ...", double / triple / quad pops and streaks. Your own pops are pink in the pop messages.
- **Aiming:** the crosshair opens with spread and recoil; its ring shows ammo or reloading. "Low ammo" under you.
  Cupcake bombs close to you get a ring and an exclamation mark. Pickups say what they gave.
- **Scoreboard:** top right corner, above the pop messages: top 5 (3 on low screens), always including you. Your own row
  is a solid hot pink bar with white letters and a YOU tag (P1 to P4 on a shared screen).
- **Your name:** always in your top left corner with your emote, and above your fighter. Typed on the Emote page or in the
  Online card (the same name); when empty it is the name of your emote.
- **Camera:** hugs the fighter, leans far towards the crosshair (or stick, or auto-aimed rival), runs ahead of
  movement, gets a shove from recoil, and zooms out at speed and with snipers. See `aimCamera`.

## Arenas

Sized like a classic 2D jetpack shooter: about 3 to 4 screens wide and 2 to 3 tall (4000 x 1700, 3600 x 1900,
4400 x 1920), with the camera pulled back and leaning towards where you aim. All mirrored left to right.
The layouts are our own; do not copy another game's maps.

- **Macaron Hills:** rolling hills, a tunnel under the middle hill, floating hills above. Cannon on the hill.
- **Teacup Towers:** two hollow towers with floors, windows and roof holes, a bridge over a moat. Cannon on it.
- **Moonbow Valley:** caves under both cliffs with a shaft each, a great arch over a wide pool. Cannon on top.

Pieces: solid ground, solid "isles" (floating masses with slopes, also cave roofs) and waffle blocks, white
clouds (fly up through, press down to drop), jelly pads (big bounce with a somersault), bubble lifts (carry
you up and refill the boots, hold down to sink), hot cocoa pools (hurt while you are in them) and Sprinkle
Cannons (press down beside one to hold it; moving, flying or swapping lets go; it cools instead of running out).
In the code only the left half of an arena is written down in `MAPS`; `makeMap` mirrors it and adds scenery.

## Weapons (28: 20 main, 8 sidearms)

Real-life weapon types with cute names and pastel colours: SMGs, drum gun, assault rifles, bullpup,
burst, battle rifle, carbine, pump / automatic / double-barrel shotguns, lever-action, two snipers,
machine gun, minigun, grenade launcher, rocket launcher, flamethrower; pistol, revolver, twin pistols,
derringer, machine pistol, sawn-off, hand crossbow, flare gun. All in the `GUNS` table.

## Controls

- **Touch:** left thumb moves (push up to fly, down to drop, duck or use a cannon), right thumb aims and shoots (just holding
  aims by itself), Bomb / Hook, Swap and gadget switch buttons.
- **Silly loot:** down beside it, or X (player 2: B, controller: left stick click, touch: the Wear it button).
- **Keyboard and mouse:** A D move, hold W or Space to fly, S drop, duck or use a cannon, mouse aims and shoots, right click
  or G bomb or hook, T switches between them, Q / E / wheel swap, R reload. F shoots with automatic aim, so no mouse is needed. Alone,
  the arrows with period, slash and comma also work. P or Esc pauses.
- **Player 2:** arrows, period or Enter shoots, slash bomb or hook, N switches, comma swap, M reload.
- **Controllers:** left stick, right stick aims, right trigger shoots, A or left trigger flies, B bomb or hook,
  Back or right stick click switches, Y swap, X reload, Start pauses.

## Multiplayer

**Same screen:** up to 4 people, split into a view each. Players 1 and 2 can share a keyboard; 3 and 4
need controllers. Needs no connection.

**Online:** the Online button on the first screen. Up to 16 people, one per device. Make a room (random 5-character
code) or join by code or by a link ending in `?room=<code>`; the pause card shows the link. Nothing connects before
someone chooses to play online or opens such a link.

- All devices talk through one relay (`RELAY`), which only passes messages on. The host's device runs the whole
  game and sends it about 15 times a second (`roomState`); one-time things such as shots, hits and sounds go along as
  events (`tell` on the host, `hearEvent` on the others). Damage to the arena is one letter per section (`wearText`). The others send only what they press (`sendKeys`) and draw
  what they hear, gliding between messages (`glide`). Anything new that happens in the game needs both sides.
- The host's menu settings count. Each friend who joins replaces a rival. Rounds never stop online. In team
  matches newcomers join the smaller team.
- When the host leaves, the next one carries on from the last state (`becomeHost`). The game does not stop for the
  pause card. A host's computer keeps going in the background; phones leave the room when hidden and hop back in.
- Emotes made from pictures are sent to the room as small copies. Online rivals use the built-in emotes only.
- Not yet tried with real people on real devices: listen for reports of lag or stuck rooms.

## Art style

One style only, Sticker Book: thick outlines, flat candy colours, all pink. Preg-B chose it so there is a single look
to improve; Pocket Pixel and Neon Dream were removed, and no other styles should be added. Each arena has its own colours (`TH`), layered cake ground with dripping
icing, moving skies with three layers of scenery. The still parts of an arena are painted once into square
pictures (`drawTiles`) so phones keep up; anything that moves is drawn in `drawMoving`.

Fighters are not drawn from a list of frames. Legs, arms, skirt, ribbons, leaning and squashing are worked
out from how they really move (`animate`, `footPose`, `drawFighter`), so running, backing away, ducking,
jumping, falling, flying, landing, throwing and reloading all look different and flow into each other.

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
  details later. One art style, Sticker Book. Rounds that never stop but can be
  restarted. Arenas with the size, spacing and interaction of a classic 2D jetpack shooter, themed and
  polished; fluid movement. Combat indicators, hit markers and a camera in the spirit of that genre, 25% more speed.
  Real online play (now built). Arenas that slowly break, with cliffs that fall on people. More and finer sounds with
  the odd hyper realistic one. Funny optional wearables that change how you play and last 60 seconds.
- Tactic-Al: a gadget switch between bombs and a swinging hook that cannot hold the ground, fireball mode from
  swing speed, and the scoreboard above the pop messages. Your own name always clear and highlighted, different music
  every round, and no harm after coming back until you move.
- Big City Egg: super pink and girly, kawaii.
- chum bucket pikky: jet boots, side view, loads of real-life weapon types, but clearly its own thing.
  A reload bar with the time left next to your fighter.
- Cool Piss Guy小便: a cartoon sitcom dad emote (built as Sofa Dad).

## Ideas for later

- More detail in the Sticker Book style. More arenas. A capture mode. Weapon balance after playing.
