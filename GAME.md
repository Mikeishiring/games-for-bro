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
  sidearm, 3 cupcake bombs. Popped fighters come back after 2.6 seconds with a short shield.
- **Sugar Rush (our own twist):** popped fighters drop 3 hearts. Each heals a little; 6 hearts give
  7 seconds of endless flying, more speed and 1.5x damage. Hearts are lost when popped.
- **Pickups:** cake heals, gift gives a random main weapon, cupcakes give bombs.
- **Rivals:** 0, 1, 3, 5 or 7 computer rivals; Sweet, Spicy or Savage. They change weapons each life.
- **Arenas:** Macaron Hills, Teacup Towers, Moonbow Valley. White clouds can be flown up through and
  dropped through (down); blocks are solid.

## Weapons (28: 20 main, 8 sidearms)

Real-life weapon types with cute names and pastel colours: SMGs, drum gun, assault rifles, bullpup,
burst, battle rifle, carbine, pump / automatic / double-barrel shotguns, lever-action, two snipers,
machine gun, minigun, grenade launcher, rocket launcher, flamethrower; pistol, revolver, twin pistols,
derringer, machine pistol, sawn-off, hand crossbow, flare gun. All in the `GUNS` table.

## Controls

- **Touch:** left thumb moves (push up to fly, down to drop), right thumb aims and shoots (just holding
  aims by itself), Bomb and Swap buttons.
- **Keyboard and mouse:** A D move, hold W or Space to fly, S drop, mouse aims and shoots, right click
  or G bomb, Q / E / wheel swap, R reload. F shoots with automatic aim, so no mouse is needed. Alone,
  the arrows with period, slash and comma also work. P or Esc pauses.
- **Player 2:** arrows, period or Enter shoots, slash bomb, comma swap, M reload.
- **Controllers:** left stick, right stick aims, right trigger shoots, A or left trigger flies, B bomb,
  Y swap, X reload, Start pauses.

## Multiplayer

Up to 4 people on ONE screen, split into a view each. Players 1 and 2 can share a keyboard; 3 and 4
need controllers. Playing online from separate devices is NOT built: the game is a plain static page
with no server. Do not tell the group it is online. Preg-B asked for an always-on hosted game everyone
joins from their own device; that needs a server, so never-ending rounds with a restart button and
drop-in players on one screen were built instead.

## Art styles

Three very different looks, picked in the menu or the pause screen: Sticker Book (default), Pocket
Pixel, Neon Dream. All are pink. The group has not chosen a favourite yet; ask which one to keep growing.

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
  details later; also three distinct art styles to choose from. Rounds that never stop but can be
  restarted. Still wants real online play (not possible on this page).
- Big City Egg: super pink and girly, kawaii.
- chum bucket pikky: jet boots, side view, loads of real-life weapon types, but clearly its own thing.
- Cool Piss Guy小便: a cartoon sitcom dad emote (built as Sofa Dad).

## Ideas for later

- Pick one art style and add detail to it. More arenas. A capture mode. Weapon balance after playing.
