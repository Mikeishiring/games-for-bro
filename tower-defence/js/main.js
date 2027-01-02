// Ties it together: input, screens, online rooms and the frame loop.
(function () {
  const TD = window.TD;
  const $ = (id) => document.getElementById(id);
  const NAME_KEY = 'tower-defence.name', BEST_KEY = 'tower-defence.best', TOLD_KEY = 'tower-defence.told';
  const AGAIN = ['slow', 'crowd']; // tips that are about this visit, not about how to play
  const canvas = $('stage'), dialog = $('rooms'), book = $('storyBook'), recap = $('summary'), banners = $('profile');
  const story = TD.story, UNITS = TD.UNITS, Sim = TD.Sim, FLAGS = Sim.FLAGS, FINAL = Sim.FINAL, PING = TD.Session.PING;
  const { COLOURS, picture } = TD;
  const clock = () => performance.now() / 1000;
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)'), touchQuery = matchMedia('(pointer: coarse)');

  const TILE_TEXT = { // what it is called, what it does, and for some a big word above and a note below
    high: 'High ground', ground: 'Low ground',
    lane: ['Lane', 'Enemies walk here, the way the arrows point. Put a Lamplighter, Bulwark or Tide Pusher in their path to hold them up.'],
    gate: ['Enemy gate', 'Enemies come out of this door. Listen for it: it breathes in first.'],
    goal: ['The core', 'The star lives here. Every enemy that reaches it costs it health.'],
    blocked: ['Landmark', 'Nothing can stand here.'],
    pit: ['Pit', 'Put a Tide Pusher across the lane, facing the pit. Anyone it shoves over the edge is gone, layers and all.', 'SPLASH!',
      'Doormen and Bailiffs are too heavy without Heavy Surge. Crowned Elites never fall.'],
  };
  const ROAD_TEXT = { // the long ways out of a fork: what each is called, and what it is like
    wind: ['Windy Road', 'The long way round, with the wind behind them: everyone on it walks 35% faster.'],
    mist: ['Misty Road', 'The long way round, in the mist: units only see whoever is within ' + Math.floor(Sim.MIST_SIGHT) + ' tiles of them here. A Stargazer, a flare or the Lighthouse lights them up.'],
  };
  const WORK_TEXT = {
    lighthouse: 'Light it, and its beam shows every Camo enemy it passes over. Units in the beam charge 25% faster.',
    bell: 'Hang it, and anyone can ring it once every ' + Sim.BELL_WAVES + ' waves. Every enemy then walks at half speed for 3 seconds.',
  };
  // Said as the doors open, the first time something new comes out.
  const WAVE_TEXT = {
    1: 'Scamps! Their colour tells you how many layers are left. Pink is the last.',
    2: 'Every layer you pop pays 1 gold. ' + (touchQuery.matches ? 'Tap' : 'Click') + ' a unit to spend it on upgrades.',
    3: 'Doormen block frontal bolts. Shoot from the side, or bring shells, slams and beams.',
    4: 'Kites! They fly over your lane units. Lookouts, Harpooners and Glass Harmonicas can hit them.',
    5: 'Most units cannot see Camo. A Stargazer, Night Eyes or a flare shows it. And Ember Slingers shoot whoever you placed last!',
    7: 'The Bailiff has come about the star. Every coat he loses drops four Scamps.',
    8: 'Iron! Bolts bounce off it. Shells, slams and beams break it.',
    9: 'Regrow! Leave the leafy ones alone for 3 seconds and they grow a layer back.',
  };
  const FOES = [ // the enemies, in the preview and the legend
    'M12 4a7 7 0 0 1 0 14a7 7 0 0 1 0-14zM7 18h4v3H7zM13 18h4v3h-4zM9 9h2v3H9zM13 9h2v3h-2z',
    'M5 8a7 6 0 0 1 14 0v14H5zM14 13h2v3h-2zM8 9h8v2H8z',
    'M12 2l8 8-8 9-8-9zM11 18h2v5h-2z',
    'M7 3h10v11h4v4H3v-4h4zM7 10v2h10v-2z',
    'M9 1h6v4H9zM12 5c6 0 11 2.500 11 5.500S18 16 12 16 1 13.500 1 10.500 6 5 12 5zM7 18h10v4H7z',
    'M12 1c1 4 7 7 7 13.500C19 20 16 23 12 23s-7-3-7-8.500c0-3 1.500-5 3-6.500 0 2 .5 3 1.500 3.500C9 8 10 4 12 1zM12 13a4 4 0 1 0 0 8a4 4 0 1 0 0-8z',
  ];
  const TRAITS = { // what else an enemy can be
    [FLAGS.CAMO]: ['Camo', '#7fe0ee', 'M12 2a10 10 0 0 1 10 10h-4a6 6 0 0 0-6-6zM12 22A10 10 0 0 1 2 12h4a6 6 0 0 0 6 6z'],
    [FLAGS.IRON]: ['Iron', '#c3cfda', 'M7 2h10l5 10-5 10H7L2 12zM12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z'],
    [FLAGS.REGROW]: ['Regrow', '#6ee88a', 'M12 22C4 17 2 10 2 3c7 0 10 5 10 9 0-4 3-9 10-9 0 7-2 14-10 19z'],
    [FLAGS.CROWN]: ['Crowned, and it carries a relic', '#ffd24a', 'M4 20L2 6l6 5 4-8 4 8 6-5-2 14z'],
  };
  const TIER_CSS = ['', '#ff5a9c', '#8df03e', '#ff9d35', '#a673ff'];
  const FOE_TEXT = [ // in the same order as the enemies: armour, and the one thing to know
    ['', 'Small and quick.'], ['Door in front', 'The door stops bolts from the front. Three Scamps wait behind it.'], ['Flies', 'Passes over your lane units. Lookouts, Harpooners and Glass Harmonicas can hit it.'],
    ['Coats', 'Every coat he loses drops four Scamps.'], ['Hull', 'Full of Doormen, and nobody can hold it. Shoot it down.'], ['Shoots', 'Shoots the unit you placed last, if it is in reach.'],
  ];
  const TRAIT_TEXT = {
    [FLAGS.CAMO]: 'Most units cannot see it. A Stargazer, Night Eyes or a flare shows it. Bursts hurt it anyway.', [FLAGS.IRON]: 'Bolts bounce off. Shells, slams and beams break it.',
    [FLAGS.REGROW]: 'Grows a layer back every 3 seconds you leave it alone.', [FLAGS.CROWN]: 'Three times as tough. Beat it to pick a relic.',
  };

  // The title always begins on the first map. The rest of the Match Settings are as this player left them.
  let soloMap = 0;
  const myRules = () => Object.assign(TD.keptRules(), { map: soloMap });
  const session = new TD.Session(myRules());
  let board = session.board; // always session.board; a new one comes with another map, see takeBoard()
  const rig = new TD.CameraRig(board);
  let renderer = null;
  let atHome = true, hover = null, boltHover = null; // boltHover: the tile whose gold bolt is pointed at, here or at the bottom left
  let dirty = false, lastSent = 0, lastChoice = -10, lastPing = -10;
  let waitingPings = [];
  let waitingOrders = [], lastOrder = -10; // things done to units, on their way to the host
  // In a room: between coming in and hearing from the host what is going on there, and whether the room was
  // still in its lobby a moment ago.
  let arriving = false, wasStaging = false;

  let myName = 'Player';
  try { myName = TD.Session.cleanName(localStorage.getItem(NAME_KEY)); } catch (e) { /* private browsing */ }
  $('name').value = myName === 'Player' ? '' : myName;

  // ---- people and rooms ----------------------------------------------------
  const room = new TD.Room({
    open(peers) {
      const old = session.players.get(0), tile = old && old.tile;
      session.clear();
      if (room.hosting) {
        // A host brings along their units, their purse, and a battle that is under way.
        session.add(room.me, myName, old && old.slot);
        for (const peer of peers) session.add(peer.id, peer.name);
        openLobby();
      } else {
        // A guest gets the room's.
        session.sim.banks.clear();
        session.restart();
        session.sandbox = session.fast = session.auto = false;
        session.add(room.me, myName);
      }
      session.lead = room.host;
      arriving = !room.hosting;
      wasStaging = false;
      takeBoard();
      session.look(room.me, tile && [tile.c, tile.r]);
      session.sim.shots = '';
      waitingPings = []; waitingOrders = []; lastOrder = -10; dirty = true; lastChoice = clock();
      paused = false;
      TD.sound.hello();
      showRooms(arriving ? 'Joining...' : '');
    },
    join(id, name) {
      if (room.hosting) session.add(id, name); // everyone else hears it from the host
      dirty = true;
      if (!dialog.open) toast(TD.Session.cleanName(name) + ' joined');
      TD.sound.hello();
      if (room.hosting && !session.staging && session.players.size >= CROWD && session.next.map < BIG_MAP) {
        tip('crowd', 'There are ' + session.players.size + ' of you! ' + TD.MAPS[bestMap()].name + ' is made for that. Pick it under Match Settings in the gear.', announce);
      }
      drawRooms();
    },
    leave(id, nowHosting) {
      const gone = session.players.get(id);
      session.remove(id);
      session.lead = room.host;
      dirty = true;
      if (nowHosting && arriving) { arriving = false; openLobby(); } // whoever had the answer is gone
      if (gone && !dialog.open) toast(gone.name + ' left' + (nowHosting ? '. The room carries on from your screen.' : ''));
      drawRooms(nowHosting ? '' : undefined);
    },
    data(from, data) {
      const now = clock();
      if (room.hosting) {
        if (data.k !== 'input') return;
        if (!session.players.has(from)) session.add(from, data.name);
        session.rename(from, data.name);
        session.dress(from, data.who);
        session.look(from, data.tile, data.ghost);
        let heard = false;
        if (Array.isArray(data.pings)) for (const spot of data.pings.slice(0, 4)) heard = session.ping(from, spot, now, Array.isArray(spot) ? spot[2] : undefined) || heard;
        if (heard) TD.sound.ping();
        let moved = false;
        if (Array.isArray(data.orders)) for (const row of data.orders.slice(0, 8)) moved = session.order(from, row) || moved;
        if (moved) TD.sound.turn();
        dirty = true;
      } else if (from === room.host && data.k === 'state') {
        const mine = session.players.get(room.me);
        const fresh = session.restore(data, now, room.me, now - lastChoice < 0.9, waitingOrders.length > 0 || now - lastOrder < 0.9);
        if (mine && !session.players.has(room.me)) session.players.set(room.me, mine);
        session.lead = room.host;
        takeBoard();
        if (fresh) TD.sound.ping();
        if (arriving) {
          arriving = false;
          drawRooms('');
          if (!session.staging) { enterMatch(); toast('You\'re in! Your units, gold and DP are your own.'); }
        }
      } else return;
      drawRooms();
    },
    closed(wasOpen) {
      const code = room.code;
      arriving = false;
      goSolo();
      if (session.untouched) freshSolo();
      $('code').value = code;
      showRooms(!wasOpen ? "Couldn't reach that room. Check your internet, or it may be full."
        : session.untouched ? 'The connection dropped.' : 'The connection dropped. Join again, or close this and carry on alone.');
    },
  });
  // From CROWD players on the big map is the one to recommend, and from THRONG on the huge one.
  const CROWD = 4, THRONG = 6, BIG_MAP = TD.MAPS.findIndex((map) => map.id === 'harbour'), HUGE_MAP = TD.MAPS.findIndex((map) => map.id === 'junction');
  const bestMap = () => (session.players.size >= THRONG ? HUGE_MAP : session.players.size >= CROWD ? BIG_MAP : -1);

  function myId() { return room.status === 'open' ? room.me : 0; }
  function myTile(id) { const p = session.players.get(id === undefined ? myId() : id); return p ? p.tile : null; }
  function mySlot() { const p = session.players.get(myId()); return p ? p.slot : 0; }
  const myBank = () => session.sim.bankOf(mySlot()); // my gold, DP and relics
  // The kind of unit the doors are padded against, in words, or nothing.
  const paddedFor = () => (session.sim.wise >= 0 && !session.sim.show ? UNITS[session.sim.wise].name + 's' : '');
  const nameOf = (slot) => session.sim.bankOf(slot).name || 'Somebody';
  const colourOf = (slot) => COLOURS[session.hueOf(slot)];
  function alone() { return room.status !== 'open'; }
  function hasSay() { return alone() || room.hosting; }

  function goSolo() {
    const mine = session.players.get(room.me) || session.players.get(0);
    const tile = mine && mine.tile, slot = mine ? mine.slot : 0;
    session.clear();
    session.add(0, myName, slot);
    session.adopt(slot);
    session.lead = 0;
    session.look(0, tile && [tile.c, tile.r]);
    waitingPings = [];
    waitingOrders = [];
  }

  // Alone, and nothing of the room is left: what "Leave room" comes down to.
  function freshSolo() {
    session.clear();
    session.sim.banks.clear();
    session.sandbox = session.fast = session.auto = false;
    session.next = TD.Session.cleanRules(myRules());
    session.restart();
    session.sim.banks.clear();
    session.add(0, myName);
    session.lead = 0;
    waitingPings = []; waitingOrders = []; paused = false;
    takeBoard();
    putAway();
    dress();
  }

  function connect(code, mine) {
    // Keep the chosen tile under id 0 so it survives moving between rooms.
    goSolo();
    room.open(code, myName);
    if (room.status === 'connecting') showRooms(mine ? 'Making your room...' : 'Joining...');
  }
  // I am the host of a room that nobody plays in yet. The co-op map is the one to begin with, unless I bring
  // a battle along.
  function openLobby() {
    session.staging = true;
    session.lead = room.host;
    if (session.untouched) session.setRules(Object.assign({}, session.next, { map: BIG_MAP }));
  }
  // From the lobby onto the board.
  function enterMatch() {
    if (dialog.open) dialog.close();
    if (atHome) startPlaying();
  }
  // Everyone goes along when the host starts, wherever on the title they were.
  function watchLobby() {
    const staging = !alone() && !arriving && session.staging;
    if (wasStaging && !staging && !alone()) {
      enterMatch();
      if (session.untouched) announce('Everyone is here. Place your units.');
      tip('calls', touchQuery.matches ? 'Press the ping button, then a tile, to call something out.' : 'Alt+click a tile to call something out.');
    }
    if (calling && alone()) closeCalls();
    wasStaging = staging;
  }
  // A battle that somebody would lose by leaving.
  const underWay = () => !session.staging && !session.untouched;

  // What is in my hand, for the others to see.
  const myGhost = () => (carry && carry.tile && freeFor(carry.type, carry.tile) ? [carry.tile.c, carry.tile.r, trapOf(carry.type) < 0 ? carry.type : TD.Session.IN_HAND + trapOf(carry.type), carry.dir] : null);
  let ghostTold = '';

  // Runs about 15 times a second while in a room.
  function talk() {
    if (alone()) return;
    const now = clock();
    session.expire(now);
    // Browsers stop drawing a tab that is out of sight, but a host's battle must go on.
    if (document.hidden) { march(now, tempo(), 0); session.sim.events.length = 0; }
    const tile = myTile(), ghost = myGhost();
    if (String(ghost) !== ghostTold) { ghostTold = String(ghost); dirty = true; }
    if (room.hosting) {
      session.look(room.me, tile && [tile.c, tile.r], ghost);
      if (!dirty && session.sim.phase !== 'wave' && now - lastSent < 0.5) return;
      room.send(session.snapshot());
    } else {
      if (!dirty && !waitingPings.length && !waitingOrders.length && now - lastSent < 2) return;
      room.send({
        k: 'input', name: myName, who: TD.profile.look, tile: tile ? [tile.c, tile.r] : null, ghost,
        pings: waitingPings.splice(0, 4), orders: waitingOrders.splice(0, 8),
      });
    }
    dirty = false;
    lastSent = now;
  }
  setInterval(talk, 66);

  // ---- maps and the rules of a run -------------------------------------------
  // The session puts a new board under everything when a run starts on another map.
  function takeBoard() {
    if (board === session.board) return;
    board = session.board;
    rig.setBoard(board);
    if (renderer) renderer.setBoard(board);
    seats.fill(null);
    for (const marks of [fullRings, weak, greeted]) marks.clear();
    hover = null; carry = null; placedFor = null;
    turnsSeen = -1;
    doorsAhead = [];
    warShown = previewShown = drawerShown = pillShown = '';
    homeOf = homesOn(board);
    frameView();
  }
  // The turntables have gone round: everything the page remembers by its tile goes along with the unit on it,
  // so nobody loses their key, says hello again, or finds their drawer about another unit.
  let turnsSeen = -1;
  function watchTables() {
    const { turns } = session.sim, by = turnsSeen < 0 ? 0 : (turns - turnsSeen + 64) % 64;
    turnsSeen = turns;
    if (!by || !board.tables.length) return;
    const on = (tile) => { for (let i = 0; i < by % 4; i++) tile = board.turned(tile); return tile; };
    seats.forEach((tile, i) => { if (tile) seats[i] = on(tile); });
    for (const marks of [fullRings, weak]) { const all = [...marks].map(on); marks.clear(); all.forEach((tile) => marks.add(tile)); }
    const hellos = [...greeted].map(([tile, type]) => [on(tile), type]);
    greeted.clear();
    for (const [tile, type] of hellos) greeted.set(tile, type);
    for (const line of speech) line.tile = on(line.tile);
    const mine = myTile();
    if (mine && mine.spins >= 0 && session.unitAt(on(mine))) { const to = on(mine); session.look(myId(), [to.c, to.r]); lastChoice = clock(); dirty = true; }
    if (!atHome) { listenToTile(board.tables[0].tiles[0]); TD.sound.turn(); TD.sound.lock(); TD.sound.from(); }
  }
  function setRules(change) {
    if (!hasSay()) return;
    session.setRules(Object.assign({}, session.next, change));
    if (alone() && change.map !== undefined) soloMap = change.map;
    TD.keepRules(session.next);
    takeBoard();
    dirty = true;
    drawRules();
  }
  const pickMap = (map) => {
    setRules({ map });
    if (session.changing && session.next.map !== session.rules.map && !atHome) toast(TD.MAPS[map].name + ' is next. It starts with the next run.');
  };
  const showMaps = ['homeMaps', 'matchMaps', 'roomMaps'].map((id) => TD.mapPicker($(id), pickMap));
  const showMatch = ['matchRows', 'lobbyRows'].map((id) => TD.matchPanel($(id), (key, value) => setRules({ [key]: value })));
  let rulesShown = '';
  function drawRules() {
    const next = session.next, locked = !hasSay(), crowd = bestMap(), other = next.map !== session.rules.map;
    const key = [Object.values(next), locked, crowd, session.changing, other, session.untouched, session.staging].join();
    if (key === rulesShown) return;
    rulesShown = key;
    for (const show of showMaps) show(next.map, locked, crowd);
    for (const show of showMatch) show(next, locked);
    $('matchNote').textContent = locked ? 'Only the host can change these.' : session.untouched ? '' : 'Changes count from the next run.';
    $('matchStart').hidden = locked || !session.changing;
    $('lobbyBrief').textContent = TD.rulesBrief(next);
    $('play').textContent = session.staging ? 'Back to the lobby' : session.untouched ? 'Play' : other && !locked ? 'New run' : 'Carry on';
  }
  // After anything that clears the board.
  function afresh(text) {
    paused = false; dirty = true;
    popUp(null);
    takeBoard();
    putAway();
    choose(null);
    if (recap.open) recap.close();
    announce(text);
    toBoard();
  }

  // ---- the battle ----------------------------------------------------------
  let best = 0;
  let spoiled = false; // the sandbox was used in this run, so it does not count as a best wave
  try { best = Math.max(0, Math.min(9999, parseInt(localStorage.getItem(BEST_KEY), 10) || 0)); } catch (e) { /* private browsing */ }

  // The battle's own clock, for everything drawn about it. It slows down and stops with the battle.
  const SLOWEST = 0.15;
  let beat = 0;
  let slow = 0; // eases to 1 while a unit is being carried, or one is chosen during a wave
  let hold = 0; // seconds still to stand still, after something heavy lands
  let paused = false;
  const POPS = ['menuPop', 'legend', 'match'];
  const popOpen = () => POPS.some((id) => !$(id).hidden);
  const windowOpen = () => dialog.open || book.open || recap.open || banners.open;

  // How fast the battle runs right now. Alone it waits while paused, in the menu, while a window is open or
  // while there is a relic to pick, and slows while a unit is in hand. In a room only a called pause stops it.
  function tempo() {
    if (session.staging || arriving) return 0;
    if (alone()) { if (paused || atHome || windowOpen() || popOpen() || myBank().draft) return 0; } else if (session.holdLeft > 0) return 0;
    return (alone() ? 1 - (1 - SLOWEST) * slow : 1) * (session.fast ? 2 : 1);
  }

  // Moves the battle on to now, standing still for the first `halt` seconds.
  let lastMarch = clock();
  function march(now, pace, halt) {
    const gone = Math.max(0, now - lastMarch);
    lastMarch = now;
    if (!alone()) session.tick(Math.min(gone, 1.2), hasSay());
    if (!pace) return;
    if (!hasSay()) session.advance(Math.min(gone, 1.2) * pace, true);
    else if (!alone()) session.advance(Math.min(gone, 1.2) * pace);
    else session.advance(Math.max(0, Math.min(gone, 0.1) - halt) * pace);
  }

  // Something only the one who decides may do. Everyone else asks for it and sees it when it happens.
  function command(...row) {
    const many = row[0] === 'gift' || row[0] === 'fund'; // twice means twice
    if (hasSay()) { if (!session.order(myId(), row)) return false; dirty = true; }
    else if (many || !waitingOrders.some((other) => other[0] === row[0] && other[1] === row[1] && other[2] === row[2])) waitingOrders.push(row);
    return true;
  }
  const toBoard = () => canvas.focus({ preventScroll: true });
  let againAt = -10;
  // The gold button at the top, and G: the next wave, calling it early, being ready, or what now after a loss.
  function go() {
    const { sim } = session, { ready } = myBank();
    if (sim.phase === 'lost') { openRecap('lost'); return; }
    if (sim.phase === 'wave') { if (sim.canCall && hasSay()) command('call'); }
    else if (clock() - againAt < 0.7) { /* the same press twice */ }
    else if (hasSay() && (alone() || sim.here.length < 2)) command('go');
    else if (!ready || !hasSay()) { againAt = clock() - 0.3; command('ready', ready ? 0 : 1); }
    else command('rush', session.lift ? 0 : 1);
    toBoard();
  }
  function parade() {
    if (hasSay() && session.sim.phase !== 'wave') command('show');
    toBoard();
  }
  function newRun() {
    // This only clears the board. The doors wait for a second, separate press, and so does Auto-start.
    if (!hasSay()) return;
    if (!command('again')) session.restart();
    againAt = clock();
    afresh('A fresh board! Place your units, then open wave 1.' + (session.auto ? ' Auto-start waits until you do.' : ''));
  }
  // Alone the battle simply waits. In a room everyone gets one pause of ten seconds in every wave.
  const mayHold = () => session.sim.phase === 'wave' && (session.holdLeft > 0 ? session.holdBy === mySlot() : !myBank().paused);
  function pause(on) {
    if (alone()) paused = on && session.sim.phase === 'wave';
    else if (mayHold()) command('hold');
    toBoard();
  }
  function stopClock() {
    const { sim } = session, bank = myBank();
    if (!story.done || skyClock.hidden) return;
    if (!sim.clockReady) { TD.sound.no(); toast('The Sky Clock can be wound up again in wave ' + sim.clockAt + '.'); }
    else if (!session.sandbox && bank.dp < sim.clockCost) { TD.sound.no(); toast('Winding it up again costs ' + sim.clockCost + ' DP. You have ' + Math.floor(bank.dp) + '.'); }
    else command('clock');
    toBoard();
  }
  function ringBell() {
    if (session.sim.bellReady) command('bell');
    toBoard();
  }
  function switchAuto() {
    if (!hasSay()) return;
    command('auto', session.auto ? 0 : 1);
    toast(!session.auto ? 'Auto-start off. You open the doors.' : session.sim.wave && session.sim.phase !== 'lost' ? 'Auto-start on. The next wave comes 4 seconds after the last one.'
      : 'Auto-start on. It takes over once you have opened wave 1.');
    toBoard();
  }
  function switchSpeed() { if (hasSay()) command('fast', session.fast ? 0 : 1); }

  // Sound, shaking and messages for what just happened. The picture gets the same list. Waves and what is
  // new in them are announced at the top; everything that passes is a small toast low down, so a toast can
  // never push an announcement away.
  const told = new Set(); // tips said once, on this computer
  try { for (const key of JSON.parse(localStorage.getItem(TOLD_KEY)) || []) told.add(key); } catch (e) { /* private browsing */ }
  const tip = (key, text, say) => {
    if (told.has(key)) return;
    told.add(key);
    (say || toast)(text, key);
    try { localStorage.setItem(TOLD_KEY, JSON.stringify([...told].filter((one) => !AGAIN.includes(one)))); } catch (e) { /* private browsing */ }
  };
  // Somebody just did what a tip is about: it has done its work, and goes away at once.
  function learned(...keys) {
    if (keys.includes(news.key)) news.left = 0;
    if (keys.includes(toastKey)) { clearTimeout(toastTimer); $('toast').classList.remove('show'); toastKey = ''; }
  }
  const PLAIN_SOUNDS = new Set(['bolt', 'rail', 'jab', 'lob', 'pulse', 'heal', 'dew', 'wound', 'gust', 'splash', 'aim', 'assist', 'surge', 'thud', 'toss', 'slipup', 'harpoon', 'chime']); // event and sound have the same name
  const ABOUT_FOES = new Set(['pop', 'hurt', 'leak', 'clink', 'slip', 'shatter', 'freeze']); // events that carry an enemy instead of a place
  // Where on the screen something is, from left to right, and how close: what is out of sight is further off.
  function listenTo(x, y, z) {
    const at = rig.project([x, y, z]);
    if (!at) { TD.sound.from(0, 0.4); return; }
    const across = at[0] / rig.w * 2 - 1, down = at[1] / rig.h * 2 - 1, out = Math.max(0, Math.abs(across) - 1, Math.abs(down) - 1);
    TD.sound.from(Math.max(-1, Math.min(1, across)) * 0.7, Math.max(0.3, 1 - out * 0.7));
  }
  const listenToTile = (tile) => listenTo(tile.c + 0.5, tile.height + 0.5, tile.r + 0.5);
  function listenToEvent(event) {
    const foe = ABOUT_FOES.has(event.type) && renderer ? renderer.swarm.views.get(event.id) : null;
    if (foe) listenTo(foe.x, foe.mid, foe.z);
    else if (ABOUT_FOES.has(event.type)) TD.sound.from();
    else if (event.tile) listenToTile(event.tile);
    else if (event.x !== undefined) listenTo(event.x, 0.4, event.z);
    else TD.sound.from();
  }
  // What the band should be playing.
  function mood() {
    const { sim } = session;
    if (atHome) return 'home';
    if (sim.phase !== 'wave' || sim.show) return 'calm';
    if (sim.wave % 10 === 0) return 'boss'; // the Landlord's own waves
    return sim.wave >= 8 || sim.lives <= sim.mostLives * 0.35 ? 'late' : 'wave';
  }
  // What heavy things do besides their sound: a nudge of a few pixels, and the battle holds its breath.
  // rare: for what can happen many times a second, so that it never adds up to a slower battle.
  const GAP = 0.15, LONG_GAP = 0.6; // seconds from one stop to the next
  let struckAt = -9, crackAt = -9, comboAt = -9, comboStep = 0;
  function strike(pixels, still, rare) {
    if (calmQuery.matches) return;
    rig.bump(2 * pixels / rig.w);
    if (!TD.look.hitstop || clock() - struckAt < (rare ? LONG_GAP : GAP)) return;
    struckAt = clock();
    hold = Math.max(hold, still);
  }
  // Reactions that follow each other quickly climb a few notes together.
  function reacted(name, key, text) {
    const now = clock();
    comboStep = now - comboAt < 1.2 ? Math.min(4, comboStep + 1) : 0;
    comboAt = now;
    TD.sound[name]();
    TD.sound.combo(comboStep);
    tip(key, text);
  }
  function hear(events) {
    const sim = session.sim, sound = TD.sound, me = mySlot();
    const shake = (much) => { if (!calmQuery.matches) rig.bump(much); };
    let pops = 0, slams = 0;
    const doors = (early) => {
      sound.breath();
      if (early || sim.dare) sound.early();
      if (sim.show) { announce('A parade of 360! They only want to look at the star.'); return; }
      if (!session.units.size) toast('Nobody is guarding the star! Drag a unit out of the row at the bottom.');
      if (sim.wave % 10 === 0) {
        sound.boss();
        banner('The Landlord is here', sim.wave === FINAL ? 'Two airships, and the last wave. Hold it and Tidewick is safe.' : 'His airship is packed with Doormen. Nobody can hold it, so shoot it down.');
      } else if (WAVE_TEXT[sim.wave] && (sim.wave !== 2 || !told.has('spend'))) announce(WAVE_TEXT[sim.wave], sim.wave === 2 ? 'spend' : '');
      else if (early) announce('Wave ' + sim.wave + ', early!' + (sim.called ? ' ' + (alone() ? 'You get' : 'Everyone gets') + ' ' + sim.called.dp + ' DP and ' + sim.called.gold + ' gold.' : ''));
      else if (sim.dare) announce('Wave ' + sim.wave + ', dared! Every pop pays double.');
      if (board.tables.length && sim.wave === 1) tip('table', 'The gold plate in the middle is a turntable. Units on it see 2 tiles further, but it turns them a quarter every ' + Sim.SPIN_TIME + ' seconds.');
      if (board.forks.length && sim.wave === Sim.FORK_FROM) tip('forks', 'From now on some of them pick their own road: the Windy Road is long but fast, and on the Misty Road units only see nearby.', announce);
      if (paddedFor()) tip('padded', 'These doors are padded: ' + paddedFor() + ' hit for 40% less. Let other units do some of the popping.');
    };
    for (const event of events) {
      const { type, id } = event;
      listenToEvent(event);
      if (type === 'pop') {
        pops++;
        const huge = Sim.isHuge(event.kind);
        if (event.kind === 1 && event.tier === 3) {
          sound.burst();
          // One door after another goes off: that is felt.
          if (clock() - crackAt < 0.3) strike(2, 0.035, true); else shake(0.002);
          crackAt = clock();
        } else sound.pop(event.tier, huge, event.dead);
        if (huge) { if (event.kind === Sim.AIRSHIP) strike(3, 0.055); else strike(event.dead ? 2.5 : 2, 0.045); }
      } else if (type === 'hurt') { // not through yet: doors and big ones let you hear it
        const foe = sim.enemies.get(id);
        if (foe && (Sim.isHuge(foe.kind) || (foe.kind === 1 && foe.tier === 3))) sound.knock(foe.kind === 1);
      } else if (PLAIN_SOUNDS.has(type)) {
        sound[type]();
        if (type === 'aim') tip('aim2', 'The red arc shows whom an Ember Slinger is about to shoot: whoever was placed last.');
        else if (type === 'slipup') tip('slipup', 'Flat on the ground nobody hides behind a door, and shells, slams and shoves do more.');
        else if (type === 'assist') tip('assist', 'Assist! Slow, show up or heal for each other, and both of you get gold and charge.');
      } else if (type === 'slam') { sound.slam(); slams++; }
      else if (type === 'blast') { sound.blast(); slams++; }
      else if (type === 'spring') { sound.spring(id >> 6, !(id & 63)); tip('trap', 'A trap leaves its element on whoever walks over it. Hit them with a different element and the two react.'); }
      else if (type === 'steam') { reacted('steam', 'steam', 'Steam Burst! Ember and Brine on one enemy hurt everyone round it.'); shake(0.002); }
      else if (type === 'shatter') reacted('shatter', 'shatter', 'Shatter! Glass hits harder on whoever stands in a Stargazer\'s light.');
      else if (type === 'freeze') reacted('freeze', 'freeze', 'Deep Freeze! Brine and Starlight together stop an enemy cold.');
      else if (type === 'solar') { reacted('solar', 'solar', 'Solar Flare! Ember and Starlight together show Camo and melt iron.'); shake(0.002); }
      else if (type === 'astray') tip('astray', board.forks.length ? 'Slipped and confused! It forgets where it was going, and may take the other road.' : 'Slipped and confused! It wanders back the way it came for a moment.');
      else if (type === 'drive') {
        const early = id < 100; // let go before it was full: id says how strong it was
        sound.drive(early);
        if (!early) strike(1.5, 0.035, true); else tip('early', 'An early Overdrive! That one was only ' + id + '% as strong. Full ones hit hardest.');
        const unit = session.unitAt(event.tile);
        if (unit) speak(unit, UNITS[unit.type].shouts);
      } else if (type === 'link') {
        sound.link(id);
        strike(3, 0.045);
        if (id > 1) banner('LINK OVERDRIVE ×' + id + '!', ''); // 1: two of your own, with Starlight Resonance
      } else if (type === 'save') {
        sound.save();
        const unit = session.unitAt(event.tile);
        if (unit) toast(nameOf(id) + ' pulled ' + UNITS[unit.type].who + ' back from the brink!');
      } else if (type === 'starflare') {
        sound.flare();
        shake(0.03);
        banner('STAR FLARE', 'The star threw them back, and ' + (alone() ? 'gives you' : 'gives everyone') + ' 12 DP. It can only do that once.');
      } else if (type === 'crown') {
        tip('crown', 'A Crowned Elite! Three times as tough. Beat it and ' + (alone() ? 'you pick' : 'everyone picks') + ' a relic.', announce);
      } else if (type === 'timeout') {
        sound.clock();
        announce((id === me ? 'You call' : nameOf(id) + ' calls') + ' a pause: ten seconds to think.');
      } else if (type === 'gift') {
        const from = id >> 6, to = (id & 63) >> 1, what = id & 1 ? TD.Session.GIFTS[1] + ' DP' : TD.Session.GIFTS[0] + ' gold';
        if (from === me) { sound.coin(); toast('You gave ' + nameOf(to) + ' ' + what + '.'); } else if (to === me) { sound.coin(); toast(nameOf(from) + ' gave you ' + what + '!'); }
      } else if (type === 'bell') {
        sound.bell();
        shake(0.012);
        announce((alone() ? 'The' : nameOf(id) + ' rang the') + ' Flood Bell' + (alone() ? ' rings' : '') + '. Everyone walks at half speed for 3 seconds.');
      } else if (type === 'sluice') {
        sound.sluice();
        const { name } = board.sluices[id & 3] || { name: 'sluice' };
        toast((id >> 2 === me ? 'You sent' : nameOf(id >> 2) + ' sent') + ' the ' + name + ' the other way.');
      } else if (type === 'built') {
        sound.coin();
        const work = event.tile && board.works[event.tile.work];
        if (id & 1 && work) {
          sound.relic();
          banner(work.name, work.what === 'lighthouse' ? 'Lit! Camo cannot hide from its beam, and units in its light charge faster.' : 'It hangs! Press ' + (touchQuery.matches ? 'the bell at the bottom left' : 'H') + ' in a wave to slow everyone.');
        }
      } else if (type === 'fall') {
        sound.fall();
        shake(0.012);
        const { name, who } = UNITS[id] || UNITS[0];
        toast(who + ' the ' + name + ' went down!' + (alone() ? ' The next one is ready in ' + Math.ceil(TD.restOf(id, myBank())) + ' seconds.' : ''));
      } else if (type === 'clink') {
        const foe = sim.enemies.get(id);
        if (foe && foe.iron) sound.iron(); else sound.clink();
        tip('clink', 'Clink! Doors stop bolts from the front, and iron stops them all. Use shells, slams or beams.');
      } else if (type === 'slip') { sound.slip(); tip('slip', 'One slipped past! Each lane unit holds only a few. Pop more of them sooner, or slow them down.'); }
      else if (type === 'clock') { sound.clock(); toast('The Sky Clock stops. So does everyone else.'); }
      else if (type === 'leak') {
        sound.leak();
        shake(Sim.isHuge(event.kind) ? 0.022 : 0.008);
      } else if (type === 'open') {
        if (sim.wave === 1) spoiled = false;
        doors(false);
      } else if (type === 'early') doors(true);
      else if (type === 'clear') {
        paused = false;
        if (!sim.wave && !sim.show) { announce('The battle started over.'); continue; }
        if (sim.show) { sound.cleared(); announce('The parade went home.'); continue; }
        if (sim.wave > best && !spoiled && !session.sandbox) {
          best = sim.wave;
          try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* private browsing */ }
        }
        if (sim.wave === FINAL) {
          sound.won();
          bringIn(Sim.wavePay(sim.wave));
          banner('Tidewick holds!', 'All ' + FINAL + ' waves, and the star is still here. Freeplay starts whenever you like.');
          setTimeout(() => { if (session.sim.phase === 'calm' && session.sim.wave === FINAL) openRecap('won'); }, 3800);
        } else {
          sound.cleared();
          bringIn(Sim.wavePay(sim.wave));
          announce('Wave ' + sim.wave + ' held! The town pays ' + (alone() ? 'you' : 'each of you') + ' ' + Sim.wavePay(sim.wave) + ' gold, and everyone is patched up.'
            + (paddedFor() ? ' But your ' + paddedFor() + ' did nearly all the work, so the next doors are padded against them: mix your units!' : ''));
          if (sim.wave === 2) tip('teamwork', 'Teamwork: when different kinds of units hit the same enemy, every hit does up to 30% more.');
        }
      } else if (type === 'lost') {
        paused = false;
        sound.lost();
        shake(0.03);
        announce('Game over! They took the star, on wave ' + sim.wave + '.');
        setTimeout(() => { if (session.sim.phase === 'lost') openRecap('lost'); }, 1500);
      }
    }
    TD.sound.from();
    if (session.sandbox) spoiled = true;
    // A slam into a crowd can just be felt.
    if (slams && pops >= 4) shake(Math.min(0.005, 0.0012 + pops * 0.0003));
  }

  // The town's gold for a wave comes in coin by coin, from the star to the counter at the top, which only
  // counts each one as it lands.
  let incoming = 0;
  function bringIn(gold) {
    const star = board.ofKind('goal')[0], from = rig.project([star.c + 0.5, 0.7, star.r + 0.5]), purse = $('warCoins').parentNode.firstElementChild;
    const to = purse.getBoundingClientRect();
    if (session.sandbox || calmQuery.matches || atHome || document.hidden || !from || !to.width) return;
    const many = Math.max(4, Math.min(10, Math.round(gold / 12)));
    const at = (x, y, size) => 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-50%) scale(' + size + ')';
    incoming += gold;
    for (let i = 0; i < many; i++) {
      const el = document.createElement('i'), share = Math.floor(gold * (i + 1) / many) - Math.floor(gold * i / many);
      const turn = i * 2.4, out = 20 + 14 * (i % 3), time = 720 + i * 60;
      el.innerHTML = TD.art.coin('gold', 18);
      $('haul').append(el);
      // They hop out of the star, hang for a blink and are off.
      el.animate([
        { transform: at(from[0], from[1], 0.3), opacity: 0, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
        { transform: at(from[0] + Math.cos(turn) * out, from[1] - 22 + Math.sin(turn) * out * 0.6, 1), opacity: 1, offset: 0.34, easing: 'cubic-bezier(0.6, 0, 0.75, 0.5)' },
        { transform: at(to.left + to.width / 2, to.top + to.height / 2, 0.95), opacity: 1 },
      ], { duration: time, fill: 'both' });
      setTimeout(() => {
        el.remove();
        incoming -= share;
        TD.sound.haul(i);
        purse.animate([{ transform: 'none' }, { transform: 'scale(1.28)' }, { transform: 'none' }], { duration: 170, easing: 'ease-out' });
      }, time);
    }
  }

  // A chime when somebody's charge ring fills up.
  const fullRings = new Set();
  function watchRings() {
    for (const [tile, unit] of session.units) {
      if (unit.charge < 1) fullRings.delete(tile);
      else if (!fullRings.has(tile)) {
        fullRings.add(tile);
        if (!session.mayTouch(mySlot(), unit)) continue;
        TD.sound.full();
        tip('drive', 'Your ' + UNITS[unit.type].name + ' is charged! ' + (touchQuery.matches ? 'Tap' : 'Click') + ' its glowing button at the bottom left, or the bolt over it.');
      }
    }
    if (!atHome && surgeable().length) tip('surge2', 'See the blue arrows over your ' + UNITS[surgeable()[0].type].name + '? ' + (touchQuery.matches ? 'Tap' : 'Click') + ' them: a Surge takes ' + Sim.SURGE_DP + ' DP and fills its Overdrive at once.', announce);
    for (const tile of fullRings) if (!session.unitAt(tile)) fullRings.delete(tile);
  }

  // A soft ping when somebody is nearly down. Once each, until they have been patched up a bit.
  const weak = new Set();
  function watchHealth() {
    const fight = session.sim.phase === 'wave';
    for (const [tile, unit] of session.units) {
      const share = unit.hp / session.sim.stats(unit).hp;
      if (!fight || share > TD.LOW_HP + 0.1) weak.delete(tile);
      else if (share < TD.LOW_HP && !weak.has(tile)) { weak.add(tile); TD.sound.alert(); }
    }
    for (const tile of weak) if (!session.unitAt(tile)) weak.delete(tile);
  }

  // ---- what units say ----------------------------------------------------------
  // A short line over a unit when it lands and when it lets its Overdrive go.
  const speech = []; // { tile, el, until }
  function speak(unit, lines) {
    if (atHome) return;
    const { who, pitch } = UNITS[unit.type], line = lines[Math.floor(Math.random() * lines.length)];
    const el = document.createElement('span'), name = document.createElement('b');
    el.className = 'says';
    name.textContent = who + ' ';
    name.style.color = colourOf(unit.slot).css;
    el.append(name, line);
    $('tags').append(el);
    for (let i = speech.length - 1; i >= 0; i--) if (speech[i].tile === unit.tile || i < speech.length - 2) { speech[i].el.remove(); speech.splice(i, 1); }
    speech.push({ tile: unit.tile, el, until: clock() + 2.3 });
    listenToTile(unit.tile);
    TD.sound.voice(pitch, Math.min(5, 1 + line.split(' ').length));
    TD.sound.from();
  }
  const greeted = new Map(); // tile -> the kind of unit that has said hello there
  function watchArrivals() {
    const fresh = [];
    for (const tile of [...greeted.keys()]) if (!session.unitAt(tile)) greeted.delete(tile);
    for (const [tile, unit] of session.units) if (greeted.get(tile) !== unit.type) { greeted.set(tile, unit.type); fresh.push(unit); }
    if (fresh.length < 3) for (const unit of fresh) speak(unit, UNITS[unit.type].greets); // more at once: a room's whole board arrived
  }

  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const PAUSE_ICON = 'M5 3h5v18H5zM14 3h5v18h-5z', PLAY_ICON = 'M6 3l15 9-15 9z';
  let hintFor = null; // what the small card is about right now
  let warShown = '', previewShown = '', doorsAhead = [], kitesAhead = false; // doorsAhead: the gates the next wave comes out of
  function showWar() {
    const sim = session.sim, wave = sim.phase === 'wave', lost = sim.phase === 'lost', left = sim.left, bank = myBank(), purse = Math.max(0, Math.floor(bank.gold) - incoming), say = hasSay();
    if (paused && !(wave && alone())) paused = false;
    const boss = sim.boss, share = boss ? Math.ceil(boss.share * 200) / 200 : 0, count = session.counting ? Math.ceil(session.countdown) : 0;
    const mine = session.countOf(mySlot()), cap = session.capOf(mySlot()), dearer = session.roomCost(mySlot()), pausing = session.holdLeft > 0 ? Math.ceil(session.holdLeft) : 0, calls = wave && say && sim.canCall, prize = calls ? sim.callPrize : null;
    // In a room everybody opens the doors together: see go().
    const here = alone() ? 1 : sim.here.length, ready = here > 1 ? sim.here.filter((other) => other.ready).length : 0, lift = session.lift ? Math.ceil(session.lift) : 0;
    const key = [sim.phase, sim.wave, sim.lives, sim.mostLives, left, sim.show, best, purse, mine, cap, dearer, session.sandbox, session.fast, session.auto,
      paused, room.status, room.hosting, sim.clockUsed, sim.clockAt, bank.dp >= sim.clockCost, story.done, boss && boss.name, share, count, pausing, session.holdBy, calls, prize && prize.gold, prize && prize.dp, here, ready, lift, bank.ready, bank.paused, sim.bellReady, sim.heads, sim.dare, sim.daring,
      Object.values(session.rules)].join();
    if (key === warShown) return;
    warShown = key;
    document.body.classList.toggle('fighting', wave);
    document.body.classList.toggle('calling', !!calls);
    setText($('warLives'), String(sim.lives));
    $('warLives').parentNode.classList.toggle('low', sim.lives <= 5);
    setText($('warCoins'), session.sandbox ? 'Free' : String(purse));
    // How many units stand and how many may. Once every place is taken, the gold the next unit takes on top of
    // its DP stands beside it. Nothing is bought here: placing the unit pays. Pressing it says so.
    const costs = dearer > 0 && dearer < Infinity && !lost, tally = $('warUnits');
    setText($('unitCount'), mine + (session.sandbox ? '' : '/' + cap));
    tally.lastElementChild.hidden = !costs;
    tally.classList.toggle('can', costs && purse >= dearer);
    if (costs) setText($('placeCost'), String(dearer));
    tally.setAttribute('aria-label', mine + (session.sandbox ? '' : ' of ' + cap) + ' units' + (costs ? '. The next one takes ' + dearer + ' gold as well as its DP' : ''));
    const which = 'Wave ' + sim.wave + (sim.wave > FINAL ? ', freeplay' : '/' + FINAL);
    setText($('warWave'), lost ? 'The star is gone' : wave ? (sim.show ? 'Parade' : which + (sim.dare ? ' · Dare' : '')) + ' · ' + (pausing ? nameOf(session.holdBy) + "'s pause: " + pausing : paused ? 'paused' : left + ' left')
      : sim.wave ? which + ' held' : 'Hold for ' + FINAL + ' waves');
    $('boss').hidden = !boss;
    $('preview').hidden = !!boss;
    if (boss) {
      setText($('bossName'), boss.name);
      $('bossBar').style.transform = 'scaleX(' + share + ')';
    }
    showAhead(wave, lost ? 1 : sim.wave + 1);
    // One button in one place, always as wide. It opens the doors, or calls the next wave while this one is
    // nearly over. With friends it says that you are ready, and the doors open once everyone is; whoever is
    // the host can then start a countdown for the rest.
    const waveWord = 'Wave ' + (sim.wave + (wave ? 0 : 1)), shared = !wave && !lost && here > 1, hurries = shared && say && bank.ready, button = $('go');
    const words = lost ? 'Game over' : wave ? (sim.show ? 'Parade' : session.rules.early && sim.wave !== FINAL && !sim.dare ? 'Call Early' : waveWord)
      : lift || count ? waveWord + ' in ' + (lift || count) : hurries ? 'Start anyway' : shared && bank.ready ? 'Ready ' + ready + '/' + here : waveWord;
    setText(button.querySelector('span'), words);
    button.querySelector('small').innerHTML = calls ? TD.art.coin('gold', 12) + prize.gold + ' ' + TD.art.coin('dp', 12) + prize.dp : shared && (hurries || lift || !bank.ready) ? (ready ? ready + '/' + here + ' ready' : '') : '';
    button.disabled = wave && !calls;
    button.setAttribute('aria-label', lost ? 'The run is over: what now?' : calls ? 'Call the next wave early, for ' + prize.gold + ' gold and ' + prize.dp + ' DP. It pays less the fewer are left'
      : hurries ? (lift ? 'Stop the countdown' : 'Start the wave in 5 seconds, ready or not') : shared ? (bank.ready ? 'You are ready. Press to take it back' : 'Say that you are ready for ' + waveWord.toLowerCase()) : wave ? words : 'Start ' + words.toLowerCase());
    button.title = calls ? 'Call the next wave early (G). The more of this one is still walking, the more it pays' : wave ? (session.rules.early && sim.wave !== FINAL && !sim.dare ? 'Once most of this wave is out, the next one can be called early' : '')
      : hurries ? (lift ? 'Stop the countdown (G)' : 'Start in 5 seconds (G)') : shared ? 'Ready (G)' : lost ? '' : 'Open the doors (G)';
    button.classList.toggle('calls', !!calls);
    button.classList.toggle('main', !wave && !(shared && bank.ready) || !!calls);
    // Every other button keeps its place, and is only dimmed while it has nothing to do.
    $('auto').hidden = $('rate').hidden = !say;
    $('auto').setAttribute('aria-pressed', String(session.auto));
    const waits = session.auto && (lost || (!wave && !sim.wave));
    $('auto').classList.toggle('waits', waits);
    $('auto').title = waits ? 'Auto-start waits until you open wave 1 (N)' : 'Auto-start: the next wave comes by itself (N)';
    $('pause').disabled = !wave || !(alone() || mayHold());
    $('pause').querySelector('path').setAttribute('d', paused || pausing ? PLAY_ICON : PAUSE_ICON);
    $('pause').setAttribute('aria-label', paused || pausing ? 'Resume' : 'Pause');
    $('pause').title = alone() ? 'Pause (Space)' : 'Your pause: ten seconds, once in every wave (P)';
    $('pause').classList.toggle('main', paused || !!pausing);
    setText($('rate'), session.fast ? '2×' : '1×');
    $('rate').setAttribute('aria-pressed', String(session.fast));
    // Once it was used, its ring fills up again wave by wave, where it can be wound up at all.
    const rests = Math.max(0, sim.clockAt - sim.wave), price = session.sandbox ? 0 : sim.clockCost;
    skyClock.hidden = !story.done || !wave || (sim.clockUsed && !sim.rewinds);
    skyClock.classList.toggle('cooling', !sim.clockReady);
    skyClock.classList.toggle('poor', bank.dp < price);
    skyClock.style.setProperty('--charge', (sim.clockReady ? 100 : 100 - rests / Sim.REWIND_WAVES * 100) + '%');
    skyClock.lastElementChild.innerHTML = sim.clockReady && price ? TD.art.coin('dp', 11) + price : '';
    skyClock.title = 'Sky Clock (Z): everyone stops for 2 seconds' + (sim.clockReady ? '' : '. Ready again in wave ' + sim.clockAt);
    floodBell.hidden = !sim.bellReady;
    $('parade').disabled = wave || !say;
    $('sandbox').checked = session.sandbox;
    $('sandbox').disabled = !say;
    $('restart').disabled = !say;
    setText($('bestWave'), !say ? 'Only the host can restart.' : best ? 'Best wave held: ' + best : 'Alone, the battle waits for you.');
  }

  // The dare sits with what is coming, so the danger and the prize are read together. Whoever starts the
  // waves arms it, for one wave; everyone else sees that it is armed.
  const DARE_CARD = { title: 'Dare', tags: [['+50% enemies', '#ff8a7a'], ['+25% speed', '#ff8a7a'], ['Pops pay ×2', '#ffd166']], text: '' };
  function dare() {
    const { sim } = session;
    if (sim.phase !== 'calm' || !hasSay()) return;
    const on = !sim.daring;
    closeHint($('dare'));
    if (command('dare', on ? 1 : 0) && on) announce('Dare: half as many again, a quarter faster. Every pop pays double.');
  }
  function dareChip(wave, any) {
    const { sim } = session, words = 'Dare ' + TD.art.coin('gold', 12) + '×2';
    if (wave) {
      if (!sim.dare) return [];
      const tag = document.createElement('span');
      tag.className = 'dare on';
      tag.innerHTML = words;
      return [tag];
    }
    if (!any || sim.phase !== 'calm' || !(hasSay() || sim.daring)) return [];
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.id = 'dare';
    chip.className = 'dare' + (sim.daring ? ' on' : '');
    chip.innerHTML = words;
    chip.disabled = !hasSay();
    chip.setAttribute('aria-pressed', String(sim.daring));
    chip.setAttribute('aria-label', 'Dare the next wave: half as many again and a quarter faster, and every pop pays double');
    chip.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') openHint(chip, DARE_CARD); });
    chip.addEventListener('pointerleave', () => closeHint(chip));
    chip.addEventListener('focus', () => { if (chip.matches(':focus-visible')) openHint(chip, DARE_CARD); });
    chip.addEventListener('blur', () => closeHint(chip));
    chip.addEventListener('click', dare);
    return [chip];
  }

  // What comes next, or what this wave is made of while it is on, and the landmarks further along.
  function showAhead(wave, next) {
    const { sim } = session, n = wave ? sim.wave : next, ahead = [wave, sim.show, n, sim.heads, sim.phase, sim.dare, sim.daring, sim.wise, hasSay(), Object.values(session.rules)].join();
    if (ahead === previewShown) return;
    previewShown = ahead;
    const gates = board.ofKind('gate'), { kinds, traits, doors } = sim.forecast(n);
    if (!wave) {
      doorsAhead = doors.map((i) => gates[i]).filter(Boolean);
      kitesAhead = kinds.some(({ kind }) => kind === Sim.KITE);
    }
    const chipOf = (css, path, count, label, card) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.style.color = css;
      chip.innerHTML = picture(path, 17);
      chip.append(count);
      chip.setAttribute('aria-label', label);
      hintOn(chip, () => card);
      return chip;
    };
    const chips = sim.show && wave ? [] : kinds.map(({ kind, tier, count }) => {
      const name = Sim.NAMES[kind], layers = 'Up to ' + tier + (tier === 1 ? ' layer' : ' layers'), [armour, text] = FOE_TEXT[kind];
      return chipOf(TIER_CSS[tier], FOES[kind], wave ? '' : String(count), (wave ? '' : count + ' ') + name + '. ' + layers + '. ' + text,
        { title: name, tags: [[layers, TIER_CSS[tier]], ...(armour ? [[armour, '#c3cfda']] : [])], text });
    });
    if (chips.length) for (const [flag, [name, css, path]] of Object.entries(TRAITS)) {
      if (traits & flag) chips.push(chipOf(css, path, '', name + '. ' + TRAIT_TEXT[flag], { title: name.split(',')[0], tags: [['Some of them', css]], text: TRAIT_TEXT[flag] }));
    }
    // The doors have learned whom to fear: a shield, and that unit's face.
    if (chips.length && paddedFor()) {
      const text = 'Nearly every pop of a whole wave was theirs, so the doors are padded: they hit for 40% less. Let other kinds of units do a third of the popping and it stops.';
      const chip = chipOf('#ffb36b', TRAITS[FLAGS.IRON][2], '', 'Doors padded against ' + paddedFor() + '. ' + text, { title: 'Padded against ' + paddedFor(), tags: [['−40% from ' + paddedFor(), '#ffb36b']], text });
      chip.insertAdjacentHTML('beforeend', TD.art.portrait(sim.wise, 20));
      chips.push(chip);
    }
    const held = document.activeElement === $('dare');
    $('preview').replaceChildren(...(wave || !chips.length ? [] : ['Next']), ...chips, ...dareChip(wave, chips.length));
    if (held && $('dare')) $('dare').focus({ preventScroll: true });

    // Twenty waves as twenty small marks: a diamond pays a relic, a tall red one brings a boss.
    const from = n > FINAL ? n - ((n - 1) % FINAL) : 1, marks = [], soon = [];
    for (let i = from; i < from + FINAL; i++) {
      const { relic, boss } = sim.markOf(i), mark = document.createElement('i');
      mark.className = (relic ? 'relic-wave ' : '') + (boss ? 'boss-wave ' : '') + (i < n ? 'past' : i === n ? 'now' : '');
      marks.push(mark);
      if (i >= n && relic && !soon.some((one) => one[1] === 'relic')) soon.push([i, 'relic', 'Relic pick']);
      if (i >= n && boss && !soon.some((one) => one[1] === 'boss')) soon.push([i, 'boss', boss]);
    }
    const words = soon.map(([i, , what]) => 'Wave ' + i + ': ' + what);
    $('rail').replaceChildren(...marks);
    $('rail').setAttribute('aria-label', 'Coming up. ' + words.join('. '));
    railCard = { title: 'Coming up', tags: soon.map(([i, sort, what]) => ['Wave ' + i + ' · ' + what, sort === 'relic' ? '#c9b6ff' : '#ff8a7a']), text: '' };
  }
  let railCard = null;
  hintOn($('rail'), () => railCard);
  // What the count over the units means, and what one more costs.
  hintOn($('warUnits'), () => {
    const slot = mySlot(), cost = session.roomCost(slot), many = session.countOf(slot);
    if (session.sandbox) return { title: many + (many === 1 ? ' unit' : ' units'), tags: [], text: 'In the sandbox you can place as many as you like.' };
    return {
      title: many + ' of ' + session.capOf(slot) + ' units', tags: cost > 0 && cost < Infinity ? [['Next unit: +' + cost + ' gold', '#ffcf5a']] : [],
      text: !session.placesLeft(slot) ? session.capOf(slot) + ' is the most you can have. Retreat one to make room for another.'
        : 'Your first ' + session.share + ' cost only DP. After that, each extra unit also takes gold, and a little more every time. The place stays yours for the run.',
    };
  });

  // ---- a small card for whatever is pointed at ---------------------------------
  // For a mouse it is there at once, and for the keyboard; a finger taps to open it and taps again to close it.
  // about() gives { title, tags: [[words, colour, icon]], text }.
  function hintOn(el, about) {
    el.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') openHint(el, about()); });
    el.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') closeHint(el); });
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) openHint(el, about()); });
    el.addEventListener('blur', () => closeHint(el));
    el.addEventListener('click', () => { if (!touchQuery.matches || hintFor !== el) openHint(el, about()); else closeHint(el); });
  }
  function openHint(el, about) {
    if (!about) return;
    const card = $('hint'), { title, tags, text } = about;
    hintFor = el;
    card.querySelector('b').textContent = title;
    card.querySelector('.tags').replaceChildren(...tags.map(([words, css, icon]) => {
      const tag = document.createElement('span');
      if (icon) tag.innerHTML = picture(icon, 12);
      tag.append(words);
      tag.style.setProperty('--who', css);
      return tag;
    }));
    card.querySelector('p').textContent = text;
    card.hidden = false;
    const at = el.getBoundingClientRect(), { width, height } = card.getBoundingClientRect();
    const x = Math.max(8, Math.min(innerWidth - width - 8, at.left + at.width / 2 - width / 2)), under = at.bottom + 8;
    card.style.left = x + 'px';
    card.style.top = (under + height < innerHeight - 8 && !$('squad').contains(el) ? under : at.top - height - 8) + 'px'; // never over the units
  }
  function closeHint(el) {
    if (!hintFor || (el && el !== hintFor)) return;
    hintFor = null;
    $('hint').hidden = true;
  }
  addEventListener('pointerdown', (event) => { if (hintFor && !hintFor.contains(event.target)) closeHint(); }, true);

  // ---- choosing tiles ------------------------------------------------------
  function choose(tile) {
    session.look(myId(), tile && [tile.c, tile.r]);
    lastChoice = clock(); dirty = true;
    aimedPath = -1;
    if (!tile) return;
    if (!$('look').hidden) showLook(false, true); // the drawer may need that side
    TD.sound.hop(Math.max(0, tile.height));
    if (story.find(tile, clock())) {
      TD.sound.page(story.done);
      showStoryCount();
      toast(story.done ? 'That was the last page. The Sky Clock is awake: in a wave, it can stop everyone for 2 seconds.'
        : 'You found a page. ' + (story.total - story.count) + ' to go.');
    }
  }

  // ---- the story -----------------------------------------------------------
  function showStoryCount() { $('storyOpen').textContent = 'Story ' + story.count + '/' + story.total; }
  function openStory() {
    held.clear();
    putAway();
    popUp(null);
    story.fill($('pages'), $('storyNote'), $('talk'));
    if (!book.open) book.showModal();
    $('reading').scrollTop = 0;
  }

  // Pings are for showing other people something, so there are none when you play alone. Emotes are for fun,
  // so those always work.
  function signal(tile, kind) {
    const now = clock();
    if (atHome || !tile || now - lastPing < 0.25) return;
    lastPing = now;
    if (hasSay()) {
      if (session.ping(myId(), [tile.c, tile.r], now, kind)) { if (kind === undefined || kind >= PING.call) TD.sound.ping(); else TD.sound.emote(); }
      dirty = true;
    } else waitingPings.push(kind === undefined ? [tile.c, tile.r] : [tile.c, tile.r, kind]);
  }
  function ping() { if (!alone()) signal(hover || myTile()); }
  let emoting = 0; // until when Y waits for a number
  function emote(n) {
    emoting = 0;
    signal(hover || myTile() || board.ofKind('goal')[0], PING.emote + n);
  }
  [...$('emotes').children].forEach((button, n) => button.addEventListener('click', () => { emote(n); toBoard(); }));

  // ---- the team, and my relics ---------------------------------------------------
  const team = new TD.TeamStrip($('teamRows'), (slot, dp) => { command('gift', slot, dp); toBoard(); });
  // Lines for a few players; only crests and counts from five on, or on a phone. Null: nobody chose yet.
  let teamLines = null, sideShown = '', relicsShown = '', setsShown = [];
  const linesNow = () => (teamLines === null ? innerWidth > 640 && session.sim.here.length < 5 : teamLines);
  function showSide(now) {
    const together = !alone() && !session.staging, bank = myBank(), { sim } = session, lines = together && linesNow();
    if (together) {
      const banks = [bank, ...sim.here.filter((other) => other !== bank)];
      team.show(banks, bank.slot, bank, sim.phase === 'calm', (slot) => session.countOf(slot), (slot) => (session.sandbox ? '' : session.capOf(slot)));
    }
    const touch = touchQuery.matches, emotes = together ? lines : emoting > now, key = [together, lines, emotes, emoting > now, touch].join();
    if (bank.sig !== relicsShown) {
      relicsShown = bank.sig;
      const sets = TD.relicStrip(bank, hintOn, setsShown);
      $('relics').replaceChildren(...sets);
      $('relics').hidden = !sets.length;
      setsShown = bank.sets.slice();
    }
    if (key === sideShown) return;
    sideShown = key;
    $('team').hidden = !together;
    $('team').classList.toggle('pills', !lines);
    $('teamToggle').setAttribute('aria-expanded', String(lines));
    $('pingMode').hidden = !(together && touch);
    $('emotes').hidden = !emotes;
    $('emotes').classList.toggle('waiting', emoting > now);
    document.body.classList.toggle('side-open', lines);
  }
  $('teamToggle').addEventListener('click', () => { teamLines = !linesNow(); toBoard(); });

  // ---- calls: four words to put on a tile, in a room ---------------------------------
  // Alt and a press opens them round the pointer; a finger presses the ping button first. Drag towards one
  // and let go, or let go and then press one.
  const wheelOf = $('calls'), petals = [...wheelOf.children], PULL = 26; // pixels from the middle until one is meant
  let calling = null; // { tile, pointer, where it was pressed: x, y, and when the finger left it: up }
  const pingMode = (on) => $('pingMode').setAttribute('aria-pressed', String(on)), pinging = () => $('pingMode').getAttribute('aria-pressed') === 'true';
  function openCalls(event, tile) {
    const side = 112, x = Math.max(side, Math.min(innerWidth - side, event.clientX)), y = Math.max(barDown + 74, Math.min(innerHeight - 74, event.clientY));
    calling = { tile, x: event.clientX, y: event.clientY, pointer: event.pointerId };
    wheelOf.style.left = x + 'px';
    wheelOf.style.top = y + 'px';
    wheelOf.hidden = false;
    pingMode(false);
    TD.sound.lock();
  }
  function closeCalls() {
    if (!calling) return;
    calling = null;
    wheelOf.hidden = true;
    for (const petal of petals) petal.classList.remove('on');
  }
  // Up, right, down, left, in the order of the buttons, or -1 in the middle.
  function calledAt(event) {
    const dx = event.clientX - calling.x, dy = event.clientY - calling.y;
    return Math.hypot(dx, dy) < PULL ? -1 : Math.abs(dx) > Math.abs(dy) * 1.6 ? (dx > 0 ? 1 : 3) : dy < 0 ? 0 : 2;
  }
  function makeCall(n) {
    const { tile } = calling;
    closeCalls();
    signal(tile, PING.call + n);
    learned('calls');
    toBoard();
  }
  // A tap's own click comes right after the finger leaves, and must not press a word that just opened under it.
  petals.forEach((petal, n) => petal.addEventListener('click', () => { if (calling && !(clock() - calling.up < 0.12)) makeCall(n); }));
  $('pingMode').addEventListener('click', () => { pingMode(!pinging()); toBoard(); });
  addEventListener('pointermove', (event) => {
    if (calling && calling.pointer === event.pointerId) { const n = calledAt(event); petals.forEach((petal, i) => petal.classList.toggle('on', i === n)); }
  });
  addEventListener('pointerup', (event) => {
    if (!calling || calling.pointer !== event.pointerId) return;
    const n = calledAt(event);
    if (n >= 0) makeCall(n); else { calling.pointer = null; calling.up = clock(); }
  });
  addEventListener('pointerdown', (event) => { if (calling && event.target !== canvas && !wheelOf.contains(event.target)) closeCalls(); }, true);

  // Three cards, once the town or a Crowned Elite hands them out. Alone the battle waits behind a dim, soft
  // board; in a room it goes on, so there it is only dimmed. Presses count once the cards have landed.
  const DEAL = 0.3, SETTLE = 150; // seconds until a card can be taken; ms from the press until it is
  let draftShown = '', picked = '', dealtAt = 0;
  function showDraft() {
    const bank = myBank(), draft = atHome ? null : bank.draft, key = draft ? draft.join() + '|' + bank.relics.length : '';
    if (key !== draftShown) {
      draftShown = key;
      picked = '';
      $('draft').hidden = $('scrim').hidden = !draft;
      $('draft').classList.toggle('online', !alone());
      document.body.classList.toggle('drafting', !!draft);
      document.body.classList.toggle('waits', !!draft && alone());
      document.body.classList.toggle('fast', TD.look.graphics === 'fast' || !!(renderer && renderer.software)); // no soft focus there
      if (draft) {
        if (alone()) { putAway(); popUp(null); }
        if (myTile()) choose(null);
        closeHint(); closeCalls();
        dealtAt = clock();
        const mine = [...session.units.values()].filter(isMine);
        $('draftCards').replaceChildren(...TD.relicCards(draft, pickRelic, bank, mine));
        $('draftHave').replaceChildren(...bank.relics.map((i) => TD.relicChip(i, hintOn)));
        $('draftHave').parentNode.hidden = !bank.relics.length;
        asideCards(false);
        TD.sound.deal();
      } else if (peeking) asideCards(false);
      if (!draft && waiting) { const [text, tipKey] = waiting; waiting = null; toast(text, tipKey); }
    }
    if (!draft) return;
    setText($('draftTime'), alone() ? '' : Math.ceil(bank.left) + ' s');
    $('reroll').hidden = bank.rolled || peeking;
    $('reroll').disabled = !session.sandbox && bank.gold < Sim.REROLL;
    $('draft').classList.toggle('busy', !alone() && session.sim.phase === 'wave'); // there the number keys pick up units
  }
  // The cards step aside for a look at the board, and come back.
  let peeking = false;
  function asideCards(on) {
    peeking = on;
    closeHint();
    document.body.classList.toggle('peeks', on);
    setText($('peek'), on ? 'Back to the cards' : 'See the board');
  }
  $('peek').addEventListener('click', () => { asideCards(!peeking); showDraft(); toBoard(); });
  // Three others instead, once in every pick.
  function reroll() {
    const bank = myBank();
    if (peeking) { asideCards(false); return; }
    if (!bank.draft || bank.rolled || picked === draftShown || clock() - dealtAt < DEAL) return;
    if (!session.sandbox && bank.gold < Sim.REROLL) { TD.sound.no(); return; }
    if (command('reroll')) TD.sound.reroll();
    toBoard();
  }
  $('reroll').innerHTML = '<kbd>R</kbd><span>Reroll</span><small>' + TD.art.coin('gold', 12) + Sim.REROLL + '</small>';
  $('reroll').addEventListener('click', reroll);
  function pickRelic(n) {
    const { draft } = myBank();
    if (draft && peeking) { asideCards(false); return; }
    if (!draft || draft[n] === undefined || picked === draftShown || clock() - dealtAt < DEAL) return;
    const now = picked = draftShown;
    [...$('draftCards').children].forEach((card, i) => { card.disabled = true; card.classList.add(i === n ? 'taken' : 'left'); });
    TD.sound.relic();
    setTimeout(() => { if (draftShown === now && picked === now) command('relic', n); }, SETTLE);
    toBoard();
  }

  // ---- the end of a run ------------------------------------------------------------
  // Everyone who stood on the board in this run, also those who left it again, with the layers they popped.
  const ledger = new Map();
  function watchLedger() {
    const { sim } = session;
    if (!sim.wave && sim.phase !== 'wave') ledger.clear();
    for (const unit of session.units.values()) ledger.set(unit.seq, unit);
  }
  let recapOf = '';
  function openRecap(kind) {
    if (atHome || !renderer) return;
    const { sim } = session, won = kind === 'won', say = hasSay(), together = !alone();
    const crew = together ? [myBank(), ...sim.here.filter((bank) => bank !== myBank())] : [myBank()];
    const mvp = [...ledger.values()].reduce((best, unit) => (unit.pops > (best ? best.pops : 0) ? unit : best), null);
    recapOf = kind;
    held.clear(); putAway(); popUp(null);
    TD.summary($('summaryBody'), { wave: sim.wave, of: sim.wave > FINAL ? 0 : FINAL, place: board.map.name, crew, together, mvp: mvp && { unit: mvp, owner: sim.bankOf(mvp.slot) } });
    $('summaryTitle').textContent = won ? 'Tidewick holds!' : 'Game over';
    recap.querySelector('.body').scrollTop = 0;
    $('summaryNote').textContent = won ? '' : say ? 'The star is gone. A new run starts from wave 1.' : 'The host starts the next run.';
    $('freeplay').hidden = !won;
    $('newRun').hidden = !say;
    $('newRun').classList.toggle('main', !won);
    $('summaryTools').hidden = !won && !say;
    if (!recap.open) recap.showModal();
    ([...$('summaryTools').children].find((button) => !button.hidden && say) || $('closeSummary')).focus();
  }
  function watchRecap() {
    const { phase } = session.sim;
    if (recap.open && (recapOf === 'lost' ? phase !== 'lost' : phase === 'wave')) recap.close(); // the host has decided
  }
  $('newRun').addEventListener('click', newRun);
  for (const id of ['freeplay', 'closeSummary']) $(id).addEventListener('click', () => recap.close());
  recap.addEventListener('close', () => { if (!atHome) toBoard(); });

  // ---- units ---------------------------------------------------------------
  // Done at once on this screen, then told to the host.
  function order(what, tile, ...rest) {
    const row = [what, tile.c, tile.r, ...rest];
    if (!session.order(myId(), row)) return false;
    if (!hasSay()) { waitingOrders.push(row); lastOrder = clock(); }
    dirty = true;
    return true;
  }
  const chosenUnit = () => session.unitAt(myTile());
  const isMine = (unit) => session.mayTouch(mySlot(), unit);
  // The chosen unit if it is mine to give orders; otherwise says whose it is.
  function myChosen() {
    const unit = chosenUnit();
    if (!unit || isMine(unit)) return unit;
    TD.sound.no();
    toast('That one is ' + nameOf(unit.slot) + "'s. Only they can give it orders.");
    return null;
  }

  function turn(by) {
    const unit = myChosen();
    if (unit && order('turn', unit.tile, (unit.dir + by + 4) % 4)) TD.sound.turn();
  }
  // Straight to one of the four ways, from an arrow beside it or a drag from the unit itself.
  function turnTo(unit, dir) {
    if (order('turn', unit.tile, dir)) { TD.sound.turn(); learned('turnit'); }
  }
  function setAim(aim) {
    const unit = myChosen();
    if (unit && UNITS[unit.type].picks && unit.aim !== aim && order('aim', unit.tile, aim)) TD.sound.turn();
  }
  function changeAim(by) {
    const unit = chosenUnit(), all = TD.PRIORITY.length;
    if (unit) setAim((unit.aim + by + all) % all);
  }
  function upgrade(path) {
    const unit = myChosen(), tier = unit ? TD.nextTier(unit.level, path) : 0;
    if (!tier) { if (unit) TD.sound.no(); return; }
    const { cost } = UNITS[unit.type].paths[path].up[tier - 1];
    if (order('up', unit.tile, path * 8 + tier)) { TD.sound.upgrade(tier, calmQuery.matches); told.add('spend'); learned('spend'); }
    else { TD.sound.no(); toast('That costs ' + cost + ' gold. You have ' + Math.floor(myBank().gold) + '. Pop more layers first.'); }
  }
  function takeBack() {
    const unit = myChosen();
    if (!unit || !order('take', unit.tile)) return;
    TD.sound.take();
    choose(null);
  }
  function overdrive(unit) {
    if (!unit) return;
    if (!isMine(unit)) { toast('That one is ' + nameOf(unit.slot) + "'s."); return; }
    if (unit.charge < Sim.EARLY) { toast('Not charged yet. From ' + Math.round(Sim.EARLY * 100) + '% on you can let it go early, far weaker.'); return; }
    if (session.sim.phase !== 'wave') { toast('Save it for the wave!'); return; }
    // Out of the slow motion, to watch it land. Somebody else's drawer stays as it is.
    if (!command('drive', unit.tile.c, unit.tile.r)) return;
    learned('drive');
    if (alone() && chosenUnit() === unit) choose(null);
  }

  // Some charge and a burst of speed for one of your units, for DP. A full ring keeps the drawer open: the
  // Overdrive is next.
  function surge(unit) {
    const { sim } = session, dp = Math.floor(myBank().dp);
    if (!unit) return;
    if (!isMine(unit)) { toast('That one is ' + nameOf(unit.slot) + "'s."); return; }
    if (sim.phase !== 'wave') { toast('Save it for the wave!'); return; }
    if (unit.surge > 0) { TD.sound.no(); return; }
    if (!session.sandbox && dp < Sim.SURGE_DP) { TD.sound.no(); toast('A Surge costs ' + Sim.SURGE_DP + ' DP. You have ' + dp + '.'); return; }
    const full = unit.charge + Sim.SURGE_CHARGE >= 1;
    if (command('surge', unit.tile.c, unit.tile.r) && alone() && !full && chosenUnit() === unit) choose(null);
  }

  // When a Surge is the thing to do: in a wave, on a unit of yours it would fill up, with the DP for it. The two
  // nearest to full, for the blue arrows over them.
  const SURGE_FROM = 1 - Sim.SURGE_CHARGE;
  const fillsUp = (unit) => unit.charge >= SURGE_FROM && unit.charge < 1 && !(unit.surge > 0);
  function surgeable() {
    const { sim } = session;
    if (sim.phase !== 'wave' || sim.show || (!session.sandbox && myBank().dp < Sim.SURGE_DP)) return [];
    return [...session.units.values()].filter((unit) => fillsUp(unit) && isMine(unit)).sort((a, b) => b.charge - a.charge).slice(0, 2);
  }
  // The line under the button: what it does for this unit right now, or what it is waiting for.
  function surgeWords(unit) {
    const { sim } = session, name = TD.art.driveName(unit.type), dp = Math.floor(myBank().dp), best = Math.round(SURGE_FROM * 100);
    return unit.charge >= 1 ? name + ' is ready, no Surge needed' : sim.phase !== 'wave' ? 'In a wave: ' + Sim.SURGE_DP + ' DP for +' + Math.round(Sim.SURGE_CHARGE * 100) + '% charge'
      : unit.surge > 0 ? 'Again in ' + Math.ceil(unit.surge) + ' s' : !session.sandbox && dp < Sim.SURGE_DP ? 'Needs ' + Sim.SURGE_DP + ' DP, you have ' + dp
        : fillsUp(unit) ? 'Now! It fills ' + name + ' at once' : 'Best from ' + best + '% charge, now ' + Math.floor(unit.charge * 100) + '%';
  }

  // ---- sluices and the team's landmarks ------------------------------------------
  const isGear = (tile) => !!tile && (tile.sluice >= 0 || tile.work >= 0);
  // What the button in the drawer says for this tile, and whether it would work.
  function gearWords(tile) {
    const { sim } = session, bank = myBank(), free = session.sandbox;
    if (tile.sluice >= 0) return sim.sluiceWait > 0 ? ['Ready in ' + Math.ceil(sim.sluiceWait) + ' s', false] : ['Send them the other way, ' + Sim.SLUICE_DP + ' DP', free || bank.dp >= Sim.SLUICE_DP];
    const work = board.works[tile.work], got = sim.works[tile.work];
    return got >= work.cost ? [work.what === 'bell' ? (sim.bellReady ? 'Ring it' : 'Next ring: wave ' + Math.max(sim.bellAt, sim.wave + (sim.phase === 'wave' ? 0 : 1))) : 'Lit', work.what === 'bell' && sim.bellReady]
      : ['Give ' + Sim.CHIP + ' gold (' + got + '/' + work.cost + ')', free || bank.gold >= Sim.CHIP];
  }
  function useGear() {
    const tile = myTile();
    if (!isGear(tile)) return;
    const [, works] = gearWords(tile), { sim } = session;
    if (!works) { TD.sound.no(); return; }
    if (tile.sluice >= 0) command('sluice', tile.sluice);
    else if (sim.works[tile.work] >= board.works[tile.work].cost) ringBell();
    else command('fund', tile.work);
  }

  // ---- Overdrives along the bottom left --------------------------------------
  // One row of eight places, each with its own key and one of your units: its ring sweeps round as the unit
  // charges up. A unit keeps its place, and so its key, for as long as it stands. When it leaves, the place
  // stays empty and the next unit gets it.
  const SKILL_KEYS = ['Digit0', 'KeyJ', 'KeyK', 'KeyM', 'KeyO', 'Comma', 'Period', 'Slash'], KEY_NAMES = { Comma: ',', Period: '.', Slash: '/' }; // 1 to 9 pick up units
  const crew = () => [...session.units.values()];
  const seats = SKILL_KEYS.map(() => null); // the tile of the unit in each place
  const seated = (i) => session.unitAt(seats[i]);
  function seatUnits() {
    seats.forEach((tile, i) => { const unit = tile && session.unitAt(tile); if (tile && !(unit && isMine(unit))) seats[i] = null; });
    for (const [tile, unit] of session.units) {
      if (seats.includes(tile) || !isMine(unit)) continue;
      // More units than places in the row, from a ninth one on: the rest have the gold bolt and the drawer.
      const free = seats.indexOf(null);
      if (free >= 0) seats[free] = tile;
    }
  }
  const special = (title, label, path, key, act) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'skill clock';
    button.title = title;
    button.setAttribute('aria-label', label);
    button.innerHTML = picture(path, 26) + '<kbd>' + key + '</kbd><em></em>';
    button.hidden = true;
    button.addEventListener('click', act);
    $('skills').append(button);
    return button;
  };
  const skyClock = special('', 'Sky Clock, stop everyone',
    'M12 1a11 11 0 1 0 0 22a11 11 0 1 0 0-22zM12 4a8 8 0 1 1 0 16a8 8 0 1 1 0-16zM11 6h2v6l4 2-1 2-5-3z', 'Z', stopClock);
  const floodBell = special('Flood Bell: every enemy walks at half speed for 3 seconds', 'Flood Bell, slow everyone',
    'M11 1h2v2c4 .5 6 3.500 6 7v5l3 4H2l3-4v-5c0-3.500 2-6.500 6-7zM9 20h6a3 3 0 0 1-6 0z', 'H', ringBell);
  const skills = SKILL_KEYS.map((code, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'skill';
    button.hidden = true;
    button.innerHTML = '<span></span><kbd>' + (KEY_NAMES[code] || code.slice(-1)) + '</kbd><em></em>';
    button.addEventListener('click', () => { overdrive(seated(i)); toBoard(); });
    button.addEventListener('pointerenter', (event) => { const unit = seated(i); if (event.pointerType === 'mouse' && unit) hover = boltHover = unit.tile; });
    button.addEventListener('pointerleave', () => { hover = boltHover = null; });
    $('skills').insertBefore(button, skyClock); // the Sky Clock and the bell come last, so they move nobody when they appear
    return { button, face: button.firstElementChild, word: button.lastElementChild, type: -1, key: '' };
  });
  // How strong its Overdrive would be right now, in percent: what the 'drive' event says afterwards.
  const strengthOf = (unit) => Math.round(Sim.powerOf(unit.charge) * 100);
  function showSkills() {
    seatUnits();
    const last = seats.reduce((most, tile, i) => (tile ? i : most), -1);
    skills.forEach((skill, i) => {
      const unit = seated(i), full = !!unit && unit.charge >= 1, percent = unit ? Math.floor(unit.charge * 100) : 0;
      const key = unit ? unit.type + ',' + percent : i < last ? 'empty' : '';
      if (key === skill.key) return;
      skill.key = key;
      skill.button.hidden = !key;
      skill.button.disabled = !unit;
      skill.button.classList.toggle('gone', !unit);
      if (!unit) {
        skill.type = -1;
        skill.face.replaceChildren();
        skill.word.textContent = '';
        skill.button.classList.remove('ready', 'early');
        skill.button.title = 'Empty. The next unit you place goes here.';
        skill.button.setAttribute('aria-label', 'Empty place for an Overdrive');
        return;
      }
      const { name, drive } = UNITS[unit.type];
      const called = TD.art.driveName(unit.type);
      if (skill.type !== unit.type) {
        skill.type = unit.type;
        skill.face.innerHTML = TD.art.drive(unit.type, 30);
        skill.word.textContent = called;
        skill.button.style.setProperty('--c', TD.art.colourOf(unit.type));
        skill.button.title = called + ' (' + name + '): ' + drive;
      }
      // From EARLY on it may be let go, and says how strong it would be.
      const early = !full && unit.charge >= Sim.EARLY;
      skill.button.classList.toggle('ready', full);
      skill.button.classList.toggle('early', early);
      skill.word.textContent = early ? strengthOf(unit) + '%' : called;
      skill.button.style.setProperty('--charge', percent + '%');
      skill.button.setAttribute('aria-label', called + ', the ' + name + "'s Overdrive, " + (full ? 'ready' : percent + ' percent charged' + (early ? ', would go off at ' + strengthOf(unit) + ' percent strength' : '')));
    });
  }

  // ---- placing a unit from the dock ------------------------------------------
  // Drag one over a tile and hold it there for a moment, or let go of it there: the wheel opens on that
  // tile. Then drag towards one of its four corners and let go to put the unit down facing that way.
  // Tapping a unit and then a tile works too, and a quick tap on the tile aims by itself. Letting go
  // anywhere it does not fit puts it back. Until the unit is down the battle nearly stands still (see
  // tempo), and a finger or the left button never moves the view.
  // carry: { type, dir, auto, tile, since, spot, pinned, near, pointer, fromX, fromY, moved, lifted }; auto is
  // the way it would face by itself, since is when it got to this tile, pinned means the wheel is open, near
  // that the pointer has been close to it since it was pressed, pointer is null while nothing is pressed, and
  // lifted means it hangs a little above the finger that drags it over the board. turned: you turned it by
  // hand (R, the mouse wheel or the buttons), so it keeps that way on every tile. press: where on a tile it was
  // pressed down; the way to face is read from there, so a plain click never turns it by accident. seen: where
  // the pointer was last.
  let carry = null;
  const DWELL = 0.3, LET_GO = 2.3; // seconds over a tile until the wheel opens; tiles away until it closes again
  const LIFT = 48;                 // pixels a unit hangs above a finger, which hides what is under it
  // A trap in the hand is carried the same way, with a type from TRAP0 on. It has no way to face, so it goes
  // down as soon as it is let go of over a lane tile: no wheel.
  const TRAPS = TD.TRAPS, TRAP0 = UNITS.length;
  const trapOf = (type) => (type >= TRAP0 ? type - TRAP0 : -1);
  const freeFor = (type, tile) => (trapOf(type) < 0 ? TD.fits(type, tile) && !session.unitAt(tile) : !!tile && session.trapSnag(mySlot(), trapOf(type), tile) !== 'spot');
  const freshStats = (type, tile) => (trapOf(type) < 0 ? TD.tuned(type, 0, tile, myBank()) : null);

  const dock = UNITS.map((unit, type) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cut unit';
    button.setAttribute('aria-label', unit.who + ' the ' + unit.name + ', ' + unit.role + ' (' + unit.badge + '). ' + unit.say);
    button.style.setProperty('--c', TD.art.colourOf(type));
    button.innerHTML = '<span class="stands">' + unit.stands.map((kind) => TD.art.ground(kind, 15)).join('') + '</span><kbd>' + (type + 1) + '</kbd><span class="cost">' + TD.art.coin('dp', 11) + '<span>' + unit.cost + '</span></span>'
      + TD.art.portrait(type, 42) + '<i class="element"></i><b>' + unit.name + '</b><span class="cool" hidden></span>';
    $('dock').append(button);
    return { button, cost: button.querySelector('.cost span'), cool: button.querySelector('.cool'), element: button.querySelector('.element') };
  });
  // The traps sit in the DP line, beside what pays for them: a drawing in its element's colour, and a price.
  const snares = TRAPS.map((trap, kind) => {
    const button = document.createElement('button'), element = TD.ELEMENTS[trap.element];
    button.type = 'button';
    button.className = 'cut trap';
    button.setAttribute('aria-label', trap.name + ', a trap for a lane tile. ' + element.name + '. ' + trap.does + '. Lasts ' + trap.uses + ' walkers. ' + trap.cost + ' DP. Shift and ' + (kind + 1));
    button.style.setProperty('--c', element.css);
    button.innerHTML = TD.art.trap(kind, 26) + '<span class="cost">' + TD.art.coin('dp', 9) + '<span>' + trap.cost + '</span></span>';
    $('traps').append(button);
    return { button, cost: button.querySelector('.cost span') };
  });
  // The sign of an element in its colour; named: with its name.
  const elementOf = (k, size, named) => '<i class="element" style="color:' + TD.ELEMENTS[k].css + '" title="' + TD.ELEMENTS[k].name + '">' + TD.iconOf(k, size) + (named ? '<span>' + TD.ELEMENTS[k].name + '</span>' : '') + '</i>';
  function showElement(el, k, size) {
    if (el.dataset.element === String(k)) return;
    el.dataset.element = k;
    el.innerHTML = TD.iconOf(k, size);
    el.title = TD.ELEMENTS[k].name;
    el.style.color = TD.ELEMENTS[k].css;
  }
  let dockShown = '', dpShown = '';
  function showDock() {
    const slot = mySlot(), sim = session.sim, bank = myBank(), dp = Math.floor(bank.dp + 1e-6);
    // The number, and the thin white line that fills up once per DP.
    const most = sim.phase === 'wave' && !sim.show ? Sim.DP_MOST : Sim.DP_REST, resting = session.sandbox || !sim.wave || sim.phase === 'lost' || bank.dp >= most;
    const line = resting ? 1 : Math.round((bank.dp - dp) * 60) / 60, now = [dp, line, resting, session.sandbox].join();
    if (now !== dpShown) {
      dpShown = now;
      setText($('dp'), session.sandbox ? 'Free' : String(dp));
      $('dpTick').classList.toggle('idle', resting);
      $('dpTick').firstElementChild.style.transform = 'scaleX(' + Math.max(0, line).toFixed(3) + ')';
    }
    const waits = UNITS.map((unit, type) => session.waitFor(slot, type));
    const key = [carry ? carry.type : -1, session.sandbox, bank.sig, UNITS.map((u, type) => session.snag(slot, type)), waits.map((left) => Math.round(left * 12)), TRAPS.map((trap) => bank.dp >= trap.cost)].join();
    if (key === dockShown) return;
    dockShown = key;
    snares.forEach(({ button, cost }, kind) => {
      button.setAttribute('aria-pressed', String(!!carry && carry.type === TRAP0 + kind));
      button.classList.toggle('poor', !session.sandbox && bank.dp < TRAPS[kind].cost);
      setText(cost, session.sandbox ? '0' : String(TRAPS[kind].cost));
    });
    dock.forEach(({ button, cost, cool, element }, type) => {
      const left = waits[type];
      showElement(element, TD.tuned(type, 0, null, bank).element, 13);
      button.setAttribute('aria-pressed', String(!!carry && carry.type === type));
      button.classList.toggle('poor', !!session.snag(slot, type));
      setText(cost, session.sandbox ? '0' : String(TD.costOf(type, bank)));
      cool.hidden = !left;
      if (!left) return;
      cool.style.setProperty('--done', Math.max(0, 100 - left / TD.restOf(type, bank) * 100).toFixed(1) + '%');
      setText(cool, String(Math.ceil(left)));
    });
  }

  function whyNot(type) {
    if (trapOf(type) >= 0) {
      const { name, cost } = TRAPS[trapOf(type)], dp = myBank().dp;
      return session.sandbox || dp >= cost ? '' : name + ': ' + cost + ' DP. You have ' + Math.floor(dp) + (session.sim.wave ? ', and it fills up by itself.' : '. More comes once wave 1 is open.');
    }
    const slot = mySlot(), snag = session.snag(slot, type), { name } = UNITS[type], bank = myBank();
    return snag === 'full' ? 'You cannot have more than ' + session.countOf(slot) + ' units. Retreat one to make room.'
      : snag === 'gold' ? 'An extra unit takes ' + session.roomCost(slot) + ' gold as well as its DP. You have ' + Math.floor(bank.gold) + '.'
      : snag === 'wait' ? 'The next ' + name + ' is ready in ' + Math.ceil(session.waitFor(slot, type)) + ' seconds.'
        : snag === 'cost' ? 'A ' + name + ' costs ' + TD.costOf(type, bank) + ' DP. You have ' + Math.floor(bank.dp) + (session.sim.wave ? ', and it fills up by itself.' : '. More comes once wave 1 is open.') : '';
  }
  // What a unit takes right now: its DP, and the gold for an extra place when every one is taken.
  function priceOf(type, size) {
    if (session.sandbox) return 'Free';
    const room = session.roomCost(mySlot());
    return TD.art.coin('dp', size) + TD.costOf(type, myBank()) + (room > 0 && room < Infinity ? TD.art.coin('gold', size) + room : '');
  }
  function putAway() { carry = null; }
  function pickUp(type, pointer, x, y) {
    if (atHome || !renderer) return;
    const why = whyNot(type);
    if (why) { TD.sound.no(); toast(why); return; }
    carry = { type, dir: 0, auto: 0, tile: null, since: 0, spot: null, pinned: false, near: false, pointer, fromX: x, fromY: y, moved: false, lifted: false, turned: false, press: null, seen: null };
    hover = null;
    popUp(null);
    if (!$('look').hidden) showLook(false, true);
    TD.sound.lift();
  }
  function carryOver(tile) {
    if (tile === carry.tile) return;
    carry.tile = tile;
    carry.since = clock();
    carry.pinned = false;
    carry.press = null;
    if (trapOf(carry.type) < 0 && !carry.turned && freeFor(carry.type, tile)) carry.dir = carry.auto = board.bestFacing(tile, freshStats(carry.type, tile));
  }
  function turnCarry(by) {
    if (!carry || trapOf(carry.type) >= 0) return;
    carry.dir = carry.auto = (carry.dir + by + 4) % 4;
    carry.turned = true;
    if (carry.pinned) carry.press = carry.seen; // from here on the pointer has to move on to turn it again
    TD.sound.turn();
  }
  // Follows the pointer. Only the board itself counts, not the panels over it.
  function carryTo(x, y) {
    const { origin, dir } = rig.ray(x, y);
    const t = dir[1] < -0.05 ? (0.75 - origin[1]) / dir[1] : 0;
    carry.spot = t > 0 ? [0, 1, 2].map((i) => origin[i] + dir[i] * t) : null;
    carryOver(document.elementFromPoint(x, y) === canvas ? board.raycast(origin, dir) : null);
  }
  // Which of the four ways a pointer shows, seen from a tile, or from where it was pressed down: { dir, far, near },
  // near being how long a tile looks on the screen. dir is `auto` while it is still close by.
  function wayTo({ c, r, height }, x, y, auto, press) {
    const up = height + 0.1, middle = rig.project([c + 0.5, up, r + 0.5]);
    if (!middle) return { dir: auto, far: 0, near: 1 };
    const dx = x - (press ? press.x : middle[0]), dy = y - (press ? press.y : middle[1]), far = Math.hypot(dx, dy);
    let dir = auto, most = -Infinity, near = Infinity;
    TD.DIRS.forEach(([ax, az], i) => {
      const end = rig.project([c + 0.5 + ax, up, r + 0.5 + az]);
      if (!end) return;
      const ex = end[0] - middle[0], ey = end[1] - middle[1], length = Math.hypot(ex, ey) || 1, along = (dx * ex + dy * ey) / length;
      near = Math.min(near, length);
      if (along > most) { most = along; dir = i; }
    });
    return { dir: far < Math.max(18, near * 0.5) ? auto : dir, far, near };
  }
  // Faces the pinned unit towards the pointer, or its own way while that is still on the tile.
  // Returns how far away the pointer is, in tiles.
  function aimAt(x, y) {
    carry.seen = { x, y };
    const { dir, far, near } = wayTo(carry.tile, x, y, carry.auto, carry.press);
    if (dir !== carry.dir) { carry.dir = dir; TD.sound.turn(); }
    return far / Math.max(near, 30);
  }
  function missed() {
    const { type, tile } = carry;
    TD.sound.no();
    if (trapOf(type) >= 0) {
      const old = session.trapAt(tile);
      toast(session.unitAt(tile) ? 'Somebody is already standing there.' : tile.sluice >= 0 ? 'The sluice needs that tile to itself.' : !TD.trapFits(tile) ? 'A trap needs a lane tile.'
        : old && old.slot !== mySlot() ? 'That one is ' + nameOf(old.slot) + "'s." : 'A fresh one lies there already.');
      return;
    }
    toast(session.unitAt(tile) ? 'Somebody is already standing there.' : tile.sluice >= 0 ? 'The sluice needs that tile to itself.' : 'A ' + UNITS[type].name + ' needs ' + UNITS[type].needs + '.');
  }
  // Puts it down where it is, facing the way it faces.
  function deploy() {
    const { type, tile, dir } = carry;
    if (!tile) return;
    if (!freeFor(type, tile)) { missed(); return; }
    const why = whyNot(type), kind = trapOf(type), room = kind < 0 ? session.roomCost(mySlot()) : 0; // gold for an extra place
    putAway();
    if (why || !(kind < 0 ? order('place', tile, dir, type) : order('lay', tile, kind))) { TD.sound.no(); if (why) toast(why); return; }
    if (myTile()) choose(null);
    if (kind >= 0) {
      listenToTile(tile);
      TD.sound.lay(kind);
      TD.sound.from();
      learned('lay', 'trapkeys');
      return;
    }
    listenToTile(tile);
    TD.sound.place(type);
    TD.sound.from();
    learned('start', 'press', 'aim', 'wheel', 'keys2');
    const next = session.roomCost(mySlot());
    if (room > 0) { TD.sound.coin(); toast('You paid ' + room + ' gold for an extra place. It stays yours for this run.'); }
    else if (next > 0 && next < Infinity) tip('room', 'You can still add units. From here each one takes gold as well as DP: ' + next + ' for the next.');
  }
  // The pointer that holds the unit moves: aims while the wheel is open, or takes the unit along. Dragging
  // well away from the wheel closes it, to pick another tile.
  function dragCarry(x, y) {
    carry.moved = true;
    if (carry.pinned) {
      if (aimAt(x, y) < LET_GO) { carry.near = true; return; }
      if (!carry.near) return; // pressed far from an open wheel: only pointing the way
      carry.pinned = carry.near = false;
      carry.lifted = true;
      carry.tile = null;
      carry.press = null;
    }
    carryTo(x, y);
  }
  // ... and lets go: down it goes, or the wheel opens, or it is put back.
  function dropCarry() {
    carry.pointer = null;
    carry.lifted = false;
    if (trapOf(carry.type) >= 0) { // a trap has no way to face: down it goes, or back
      if (carry.tile) deploy();
      if (carry) putAway();
    } else if (carry.pinned) {
      deploy();
      if (carry) putAway();
    } else if (freeFor(carry.type, carry.tile)) {
      carry.pinned = true;
      carry.press = null;
      TD.sound.lock();
      tip('aim', touchQuery.matches ? 'Now drag the way it should face, or just tap.' : 'Now point the way it should face and click. Click the tile itself to let it choose.');
    } else {
      if (carry.tile) missed();
      putAway();
    }
  }
  // Somewhere useful to begin: this tile, the middle of a lane, or the first tile that covers some lane.
  function startFor(type, start) {
    if (freeFor(type, start)) return start;
    const free = board.tiles.filter((tile) => freeFor(type, tile));
    const useful = trapOf(type) >= 0 || UNITS[type].base.block ? free.find((tile) => tile.toGoal === 8)
      : free.find((tile) => board.reach(tile, board.bestFacing(tile, freshStats(type, tile)), freshStats(type, tile)).some((t) => t.kind === 'lane'));
    return useful || free[0] || null;
  }
  // Picked up without dragging: with the keyboard, or by a tap.
  function pickUpByKey(type) {
    if (carry && carry.type === type) { putAway(); return; }
    const start = myTile();
    pickUp(type, null, 0, 0);
    if (!carry) return;
    carryOver(startFor(type, start));
    if (start) choose(null);
    if (trapOf(type) >= 0) tip('trapkeys', 'Arrows move it, F lays it down.');
    else tip('keys2', 'Arrows move it, R turns it, Tab takes the next unit, F puts it down. Or point at a tile and click.');
    toBoard();
  }
  // Tab: the next unit in the row that can be placed right now, in the hand, on the same tile if it fits there.
  function nextPiece(by) {
    const slot = mySlot(), many = UNITS.length, from = carry && trapOf(carry.type) < 0 ? carry.type : by > 0 ? -1 : many;
    for (let i = 1; i <= many; i++) {
      const type = (from + by * i + many * 2) % many;
      if (session.snag(slot, type)) continue;
      if (!carry) { pickUpByKey(type); return; }
      if (type === carry.type) break; // it is the only one
      const { tile, pinned } = carry;
      carry.type = type;
      carry.tile = null;
      carryOver(carry.spot ? tile : startFor(type, tile));
      carry.pinned = pinned && carry.pointer === null && freeFor(type, carry.tile);
      TD.sound.lift();
      return;
    }
    TD.sound.no();
    toast(carry ? 'No other unit is ready right now.' : whyNot(Math.max(0, UNITS.findIndex((unit, type) => session.snag(slot, type) === 'cost'))) || 'No unit is ready right now.');
  }
  for (const [id, act] of [['carryLeft', () => turnCarry(-1)], ['carryRight', () => turnCarry(1)], ['carryPlace', () => { if (carry) deploy(); }]]) $(id).addEventListener('click', () => { act(); toBoard(); });
  // While one is in the hand: how to turn it. With a mouse or keys that is a line of words; on a touch screen
  // it is two turn buttons and one to put it down, once it is over a tile.
  let carryBarShown = '';
  function showCarryBar() {
    const open = !atHome && !!carry && trapOf(carry.type) < 0, touch = touchQuery.matches, all = open && carry.type === TD.TYPE.harmonica;
    const key = !open || (touch && (!carry.tile || carry.pointer !== null)) ? '' : [touch, all, touch && freeFor(carry.type, carry.tile)].join();
    if (key === carryBarShown) return;
    carryBarShown = key;
    $('carryBar').hidden = !key;
    if (!key) return;
    $('carryBar').classList.toggle('keys', !touch);
    $('carryLeft').disabled = $('carryRight').disabled = all;
    $('carryPlace').disabled = !freeFor(carry.type, carry.tile);
    $('carryKeys').innerHTML = (all ? '<span>Plays all round, no need to turn it</span>' : '<span><kbd>R</kbd> or scroll: turn</span>') + '<span><kbd>Tab</kbd> next unit</span><span><kbd>Esc</kbd> put back</span>';
  }

  [...dock, ...snares].forEach(({ button }, type) => {
    const above = (event) => event.clientY - (event.pointerType === 'mouse' ? 0 : LIFT);
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      if (carry) { const same = carry.type === type; putAway(); if (same) return; }
      try { button.setPointerCapture(event.pointerId); } catch (e) { /* pointer already gone */ }
      pickUp(type, event.pointerId, event.clientX, event.clientY);
      if (carry && myTile()) choose(null);
    });
    button.addEventListener('pointermove', (event) => {
      if (!carry || carry.pointer !== event.pointerId) return;
      if (event.buttons & 2) { putAway(); return; } // the other button as well: never mind
      const x = event.clientX, y = above(event);
      if (!carry.moved && Math.hypot(x - carry.fromX, event.clientY - carry.fromY) < 10) return;
      dragCarry(x, y);
    });
    button.addEventListener('pointerup', (event) => {
      if (!carry || carry.pointer !== event.pointerId) return;
      if (carry.moved) dropCarry();
      else {
        carry.pointer = null; // only tapped: it waits for a tile
        if (trapOf(type) >= 0) tip('lay', 'Now press a lit lane tile.');
        else tip('press', 'Press a lit tile, drag to aim, and let go. A quick tap aims for you.');
      }
      toBoard();
    });
    button.addEventListener('pointercancel', (event) => { if (carry && carry.pointer === event.pointerId) putAway(); });
    button.addEventListener('click', (event) => { if (event.detail === 0) pickUpByKey(type); }); // Enter or Space on the button
    const point = () => { if (dockHover !== type) { dockHover = type; dockSince = clock(); } }, leave = () => { if (dockHover === type) dockHover = -1; };
    button.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') point(); });
    button.addEventListener('pointerleave', leave);
    button.addEventListener('focus', () => { if (button.matches(':focus-visible')) point(); });
    button.addEventListener('blur', leave);
  });

  // The wheel: a diamond in four pieces that lies flat over the tile, one piece for each way to face.
  const wheel = TD.DIRS.map(() => ['', 'tip'].map((name) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    if (name) path.setAttribute('class', name);
    $('wheel').append(path);
    return path;
  }));
  // Round a unit of yours that is chosen it is four arrows only: press one and the unit faces that way.
  const ARROW_AT = 0.84; // how far from the unit they lie, in tiles
  const turnable = () => { const unit = carry || atHome || calling ? null : chosenUnit(); return unit && unit.type !== TD.TYPE.harmonica && isMine(unit) ? unit : null; };
  function arrowUnder(event) {
    const unit = turnable();
    if (!unit) return -1;
    const { c, r, height } = unit.tile, spots = TD.DIRS.map(([dx, dz]) => rig.project([c + 0.5 + dx * ARROW_AT, height + 0.08, r + 0.5 + dz * ARROW_AT])), middle = rig.project([c + 0.5, height + 0.08, r + 0.5]);
    let best = -1, near = Infinity;
    spots.forEach((at, i) => {
      if (!at || !middle) return;
      const gap = Math.hypot(at[0] - event.clientX, at[1] - event.clientY), size = Math.hypot(at[0] - middle[0], at[1] - middle[1]) / ARROW_AT; // a tile on the screen
      if (gap < Math.max(event.pointerType === 'mouse' ? 13 : 18, size * 0.27) && gap < near) { near = gap; best = i; }
    });
    return best;
  }
  function drawWheel() {
    const held = !!carry && carry.pinned && carry.type !== TD.TYPE.harmonica && freeFor(carry.type, carry.tile), spun = held ? null : turnable(), open = held || !!spun;
    if ($('wheel').hasAttribute('hidden') !== !open) $('wheel').toggleAttribute('hidden', !open);
    if (!open) return;
    $('wheel').classList.toggle('arrows', !held);
    const { tile, dir } = held ? carry : spun, { c, r, height } = tile, OUT = 1.42, IN = 0.5;
    TD.DIRS.forEach(([dx, dz], i) => {
      const [nx, nz] = TD.DIRS[(i + 1) % 4], pop = held && i === dir ? 1.08 : 1;
      // along the way it faces, and sideways, in tiles
      const spot = (along, side) => {
        const at = rig.project([c + 0.5 + (dx * along + nx * side) * pop, height + 0.08, r + 0.5 + (dz * along + nz * side) * pop]);
        return at ? at[0].toFixed(1) + ' ' + at[1].toFixed(1) : '0 0';
      };
      const shape = (...points) => 'M' + points.map(([along, side]) => spot(along, side)).join('L') + 'Z', gap = 0.03;
      const [wedge, arrow] = wheel[i];
      if (held) wedge.setAttribute('d', shape([OUT, 0], [OUT / 2 + gap, OUT / 2 - gap], [IN / 2 + gap, IN / 2 - gap], [IN + gap, 0], [IN / 2 + gap, gap - IN / 2], [OUT / 2 + gap, gap - OUT / 2]));
      arrow.setAttribute('d', held ? shape([1.14, 0], [0.86, 0.17], [0.92, 0], [0.86, -0.17]) : shape([ARROW_AT + 0.2, 0], [ARROW_AT - 0.12, 0.21], [ARROW_AT - 0.03, 0], [ARROW_AT - 0.12, -0.21]));
      for (const path of [wedge, arrow]) path.classList.toggle('on', i === dir);
    });
  }

  // ---- the line and the card over the dock ----------------------------------------
  // One line on whoever is pointed at or in the hand: name, role, where it stands, what it is for, its price.
  const strip = $('strip');
  let stripShown = '';
  function showStrip() {
    const type = atHome ? -1 : carry ? carry.type : dockHover, open = type >= 0 && !document.body.classList.contains('panelled');
    const key = open ? [type, myBank().sig, session.sandbox, session.roomCost(mySlot())].join() : '';
    if (strip.hidden === (open && card.hidden)) {
      strip.hidden = !(open && card.hidden);
      document.body.classList.toggle('stripped', !strip.hidden); // a toast moves up for it
    }
    if (key === stripShown || !open) return;
    stripShown = key;
    if (trapOf(type) >= 0) { // a trap: its name, its element, what it does, how long it lasts, its price
      const trap = TRAPS[trapOf(type)];
      strip.style.setProperty('--c', TD.ELEMENTS[trap.element].css);
      strip.innerHTML = '<b>' + trap.name + '</b>' + elementOf(trap.element, 13, true) + '<span class="trait">' + trap.does + '</span><span class="where">' + TD.art.ground('lane', 13) + trap.uses + ' walkers</span><span class="cost">'
        + (session.sandbox ? 'Free' : TD.art.coin('dp', 12) + trap.cost) + '</span>';
      return;
    }
    const { name, role, place, trait, stands } = UNITS[type];
    strip.style.setProperty('--c', TD.art.colourOf(type));
    strip.innerHTML = '<b>' + name + '</b>' + elementOf(TD.tuned(type, 0, null, myBank()).element, 13, true) + '<span>' + role + '</span><span class="where">' + stands.map((kind) => TD.art.ground(kind, 13)).join('') + place + '</span><span class="trait">' + trait + '</span><span class="cost">' + priceOf(type, 12) + '</span>';
  }

  // Everything about a unit before it is bought: who it is, what it does, its Overdrive and both of its
  // paths, all four tiers of each. The line unfolds into it for a mouse that rests on a card in the dock, or
  // the keyboard on it. Not while a unit is in hand, and not while a drawer or a panel is in the way.
  const card = $('unitCard'), REST_FOR = 0.65;
  let cardShown = '', dockSince = 0;
  function showCard() {
    const type = carry || atHome || clock() - dockSince < REST_FOR || trapOf(dockHover) >= 0 ? -1 : dockHover, body = document.body.classList;
    const open = type >= 0 && innerWidth > 640 && innerHeight > 560 && !body.contains('panelled') && !(body.contains('drawer-open') && !drawer.classList.contains('left'));
    const bank = myBank(), key = open ? [type, bank.sig, session.sandbox, session.roomCost(mySlot())].join() : '';
    if (key === cardShown) return;
    cardShown = key;
    card.hidden = !open;
    if (!open) return;
    const unit = UNITS[type], stats = TD.tuned(type, 0, null, bank), home = homeOf[type];
    card.style.setProperty('--c', TD.art.colourOf(type));
    card.querySelector('.face').innerHTML = TD.art.portrait(type, 40);
    card.querySelector('h2').textContent = unit.name;
    card.querySelector('.who').textContent = unit.who + ' · ' + unit.role + ' · ' + unit.badge;
    card.querySelector('.cost').innerHTML = priceOf(type, 13);
    card.querySelector('.say').textContent = unit.say;
    card.querySelector('.stats').replaceChildren(...TD.badgesOf(type, stats).stats.map(([label, value]) => {
      const el = document.createElement('span'), bold = document.createElement('b');
      el.className = 'stat';
      el.textContent = label + ' ';
      bold.textContent = value;
      el.append(bold);
      return el;
    }));
    card.querySelector('.stats').insertAdjacentHTML('afterbegin', '<span class="stat">' + elementOf(stats.element, 12, true) + '</span>');
    const drive = card.querySelector('.drive');
    drive.firstElementChild.innerHTML = TD.art.drive(type, 26);
    drive.querySelector('b').textContent = TD.art.driveName(type);
    drive.querySelector('small').textContent = unit.drive;
    card.querySelector('.ways').innerHTML = unit.paths.map((way, path) => '<div><em>' + way.name + '</em><span class="tiers">'
      + way.up.map((up, tier) => '<i>' + TD.art.upgrade(type, path, tier, 21) + '</i>').join('') + '</span><small>' + way.up[TD.TIERS - 1].name + '</small></div>').join('');
    const perk = home ? TD.perkOf(type, home) : null;
    card.querySelector('.bonus').textContent = perk && perk.helps ? 'Best in ' + story.district(home).name + ': ' + perk.text : '';
  }

  // ---- the perk pill ---------------------------------------------------------
  // One line that says what a district does for a unit, over the tile it would stand on.
  let dockHover = -1;
  let pillShown = '', pillHalf = 0;
  const homesOn = (map) => UNITS.map((unit, type) => map.tiles.find((tile) => tile.zone === unit.home && TD.fits(type, tile)));
  let homeOf = homesOn(board);
  function showPill() {
    const pill = $('perk'), { type, tile } = !atHome && carry ? carry : { type: -1, tile: null };
    const at = tile && trapOf(type) < 0 && freeFor(type, tile) ? rig.project([tile.c + 0.5, tile.height + 1.45, tile.r + 0.5]) : null;
    const key = at ? [type, tile.zone, tile.kind, tile.spins >= 0, myBank().sig].join() : '';
    if (key !== pillShown) {
      pillShown = key;
      pill.hidden = !at;
      if (at) {
        const perk = TD.perkOf(type, tile, freshStats(type, tile)), { name, css } = story.district(tile);
        pill.classList.toggle('idle', !perk.helps);
        pill.firstElementChild.textContent = perk.text;
        pill.lastElementChild.textContent = ' · ' + (tile.spins >= 0 ? 'Turntable' : name.replace(/^The /, ''));
        pill.lastElementChild.style.color = css;
        pillHalf = pill.offsetWidth / 2;
      }
    }
    if (!at) return;
    const x = Math.max(pillHalf + 6, Math.min(innerWidth - pillHalf - 6, at[0]));
    let y = Math.max(barDown + 32, at[1]);
    // Never over words: it goes under an announcement and above a toast. It is about 24 pixels tall.
    for (const [el, under] of [[news.el, true], [$('toast'), false]]) {
      if (!el.classList.contains('show')) continue;
      const box = el.getBoundingClientRect();
      if (x + pillHalf > box.left - 4 && x - pillHalf < box.right + 4 && y > box.top - 4 && y - 24 < box.bottom + 4) y = under ? box.bottom + 32 : box.top - 6;
    }
    pill.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-100%)';
  }

  // ---- the drawer --------------------------------------------------------------
  // Opens for a chosen unit, with everything that can be done to it, for a sluice, a team landmark or a pit,
  // and between waves for any other tile, to say what it is or to read a page of the story.
  const drawer = $('drawer'), ups = [$('up0'), $('up1')];
  let aimedPath = -1; // the upgrade path that is pointed at, to show on the board what it would do
  let peek = null;    // [path, tier] of the tier tile the mouse is over, to read about it before it is its turn
  ups.forEach((button, path) => {
    button.querySelectorAll('.tiers i').forEach((tile, tier) => {
      tile.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') peek = [path, tier]; });
      tile.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse' && peek && peek[0] === path && peek[1] === tier) peek = null; });
      // A press on a tier that is not for sale yet shows what it is and buys nothing. That is how a finger reads ahead.
      tile.addEventListener('click', (event) => {
        const unit = chosenUnit(), next = unit ? TD.nextTier(unit.level, path) - 1 : -1;
        if (tier === next) { peek = null; return; }
        event.stopPropagation();
        peek = peek && peek[0] === path && peek[1] === tier && event.detail !== 0 && !tile.matches(':hover') ? null : [path, tier];
      });
    });
    const leave = () => { if (aimedPath === path) aimedPath = -1; };
    button.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') aimedPath = path; });
    button.addEventListener('pointerleave', leave);
    button.addEventListener('focus', () => { if (button.matches(':focus-visible')) aimedPath = path; });
    button.addEventListener('blur', leave);
  });
  // A level with one path moved to a tier, to tell what that tier changes.
  const levelWith = (level, path, tier) => level - (TD.pathsOf(level)[path] - tier) * (path ? 1 : 8);
  // The numbers the chosen unit would have with the upgrade that is pointed at, or null.
  function previewOf(unit) {
    if (!unit || aimedPath < 0 || drawer.hidden || !TD.nextTier(unit.level, aimedPath)) return null;
    return TD.tuned(unit.type, TD.raise(unit.level, aimedPath), unit.tile, session.sim.bankOf(unit.slot));
  }
  // Everyone a unit can be told to go for, side by side, with the one it goes for now lit up.
  const aims = TD.PRIORITY.map((word, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = word;
    button.addEventListener('click', () => { setAim(i); toBoard(); });
    $('aims').append(button);
    return button;
  });
  // A unit's numbers as small badges, then what the district adds, then a short note.
  function badgesFor(unit) {
    const { stats, note } = TD.badgesOf(unit.type, session.sim.stats(unit)), perk = TD.perkOf(unit.type, unit.tile, session.sim.stats(unit));
    const make = (kind, text, title) => {
      const el = document.createElement('span');
      el.className = kind;
      el.textContent = text;
      if (title) el.title = title;
      return el;
    };
    const out = stats.map(([label, value, why]) => {
      const el = make('stat', label + ' ', why), bold = document.createElement('b');
      bold.textContent = value;
      el.append(bold);
      return el;
    });
    if (perk.helps) out.push(make('stat bonus', perk.text, unit.tile.spins >= 0 ? 'The turntable: a quarter turn every ' + Sim.SPIN_TIME + ' seconds of a wave' : story.district(unit.tile).name + ': ' + story.district(unit.tile).perk));
    out.push(make('note', note));
    return out;
  }

  // One upgrade path: its name, all four tiers as pictures, and the words and price of one of them: the
  // tier the mouse is over, or else the next one to buy.
  function fillPath(unit, path, mine) {
    const button = ups[path], { name, up } = UNITS[unit.type].paths[path], got = TD.pathsOf(unit.level)[path], tier = TD.nextTier(unit.level, path);
    const next = tier && up[tier - 1], shut = !tier && got < TD.TIERS; // the other path took the big tiers
    const looked = peek && peek[0] === path ? peek[1] : -1, at = looked >= 0 ? looked : next ? tier - 1 : Math.min(got, TD.TIERS - 1), shown = up[at];
    // Only one path can go past its second tier: the rest is shut as soon as the other has done so, and
    // threatens to be while the other one's third is pointed at.
    const shutAt = TD.pathsOf(unit.level)[1 - path] > TD.SHARED ? TD.SHARED : TD.TIERS, closing = mine && shutAt === TD.TIERS && got <= TD.SHARED && aimedPath === 1 - path && TD.nextTier(unit.level, 1 - path) === TD.SHARED + 1;
    const bought = at < got, locked = at >= shutAt && at >= got, later = !bought && !locked && at !== tier - 1, short = next && mine && !session.affords(mySlot(), next.cost);
    button.querySelector('em').textContent = name;
    if (button.dataset.type !== String(unit.type)) {
      button.dataset.type = unit.type;
      button.querySelectorAll('.tiers i').forEach((tile, i) => { tile.innerHTML = TD.art.upgrade(unit.type, path, i, 25); tile.title = up[i].name + ': ' + up[i].say; });
    }
    button.querySelectorAll('.tiers i').forEach((tile, i) => {
      tile.classList.toggle('got', i < got);
      tile.classList.toggle('next', !!next && i === tier - 1);
      tile.classList.toggle('shut', i >= shutAt && i >= got);
      tile.classList.toggle('closing', closing && i >= TD.SHARED);
      tile.classList.toggle('seen', i === at);
    });
    button.querySelector('kbd').hidden = !next || !mine;
    button.querySelector('.need').textContent = short && !later && !bought && !locked && !session.sandbox ? 'Need ' + Math.ceil(next.cost - myBank().gold) + ' more' : '';
    button.querySelector('.price').innerHTML = bought || locked || !mine ? '' : session.sandbox ? 'Free' : TD.art.coin('gold', 14) + shown.cost;
    button.querySelector('.price').classList.toggle('later', later);
    button.querySelector('b').textContent = shown.name;
    // What it changes, in numbers, on this tile and with this player's relics.
    const bank = session.sim.bankOf(unit.slot), numbers = (level) => TD.tuned(unit.type, level, unit.tile, bank);
    const gains = locked ? ['Only one path can go past 2'] : TD.gainsOf(unit.type, numbers(levelWith(unit.level, path, at)), numbers(levelWith(unit.level, path, at + 1)));
    button.querySelector('small').replaceChildren(...gains.map((text) => Object.assign(document.createElement('span'), { textContent: text })));
    button.querySelector('small').classList.toggle('plain', locked);
    button.classList.toggle('done', !next || !mine);
    button.classList.toggle('poor', !!short);
    button.setAttribute('aria-disabled', String(!next || !mine));
    button.setAttribute('aria-label', name + ', ' + got + ' of ' + TD.TIERS + ' bought. ' + (next ? 'Next: ' + next.name + ', ' + next.say + ', ' + next.cost + ' gold. ' : shut ? 'Locked: only one path can go past 2. ' : 'All ' + TD.TIERS + ' bought. ')
      + 'The four tiers: ' + up.map((one) => one.name + ', ' + one.say).join('; ') + '.');
    button.title = next && mine ? (path ? 'I' : 'U') : '';
  }

  let drawerShown = '', surgeShown = '';
  $('surge').title = 'Surge: ' + Sim.SURGE_TIME + ' seconds at 60% more speed, and ' + Sim.SURGE_CHARGE * 100 + '% Overdrive charge';
  function showDrawer() {
    const fight = session.sim.phase === 'wave', tile = carry ? null : myTile(), unit = session.unitAt(tile), gear = isGear(tile);
    const page = tile && !unit ? story.pageAt(tile) : null, open = !atHome && !!tile && (!!unit || !fight || gear || tile.kind === 'pit');
    // The camera stays where the player left it. It only leans in to read a story page.
    rig.inspect(open && page ? tile : null);
    if (drawer.hidden === open) drawer.hidden = !open;
    if (!open) { drawerShown = ''; peek = null; return; }
    const mine = !!unit && isMine(unit);
    if (unit) {
      const most = session.sim.stats(unit).hp, full = unit.charge >= 1, early = !full && unit.charge >= Sim.EARLY && mine && fight;
      setText($('unitHp'), Math.ceil(unit.hp) + '/' + most);
      setText($('unitPops'), String(unit.pops));
      // Half charged it can go off already, and the button says with how little of its power.
      setText($('drive').querySelector('span'), early ? 'Early: ' + strengthOf(unit) + '% power' : TD.art.driveName(unit.type) + (full ? '!' : ' ' + Math.floor(unit.charge * 100) + '%'));
      $('drive').classList.toggle('main', full && mine);
      $('drive').classList.toggle('early', early);
      $('drive').style.setProperty('--charge', Math.floor(unit.charge * 100) + '%');
      $('drive').style.setProperty('--more', Math.min(100, Math.floor((unit.charge + Sim.SURGE_CHARGE) * 100)) + '%');
      const rests = Math.ceil(unit.surge), words = rests > 0 ? 'Surge <small>' + rests + ' s</small>' : 'Surge' + (session.sandbox ? '' : ' <small>' + Sim.SURGE_DP + TD.art.coin('dp', 12) + '</small>');
      if (words !== surgeShown) $('surge').querySelector('span').innerHTML = surgeShown = words;
      $('surge').disabled = !mine || !fight || rests > 0;
      $('surge').classList.toggle('poor', !session.sandbox && myBank().dp < Sim.SURGE_DP);
      const now = mine && fight && fillsUp(unit) && (session.sandbox || myBank().dp >= Sim.SURGE_DP);
      $('surge').classList.toggle('now', now);
      $('surgeNote').classList.toggle('now', now);
      $('surgeNote').hidden = !mine;
      if (mine) setText($('surgeNote'), surgeWords(unit));
    } else if (gear) {
      const [words, works] = gearWords(tile);
      setText($('work').querySelector('span'), words);
      $('work').disabled = !works;
      $('work').classList.toggle('main', works);
    }
    const key = [tile.c, tile.r, fight, room.status, session.sandbox, mine, peek ? peek.join('') : '', aimedPath, gear && tile.work >= 0 ? session.sim.built(board.works[tile.work].what) : '',
      unit ? [unit.type, unit.level, unit.aim, unit.paid, unit.slot, nameOf(unit.slot), session.sim.bankOf(unit.slot).sig, ...[0, 1].map((path) => {
        const tier = TD.nextTier(unit.level, path);
        return tier && Math.max(0, Math.ceil(UNITS[unit.type].paths[path].up[tier - 1].cost - myBank().gold)); // what is still missing
      })].join() : ''].join('|');
    if (key === drawerShown) return;
    drawerShown = key;

    const district = story.district(tile);
    $('unitBar').hidden = !unit;
    $('placeInfo').hidden = !!unit;
    $('work').hidden = !gear;
    $('ping').hidden = alone();
    $('tileElement').hidden = !unit;
    if (unit) showElement($('tileElement'), session.sim.stats(unit).element, 16);
    $('tilePlace').style.color = unit ? '' : district.css;
    if (!unit) {
      const words = TILE_TEXT[tile.kind], plain = typeof words === 'string', spot = ' ' + String.fromCharCode(65 + tile.c) + (tile.r + 1);
      const work = tile.work >= 0 ? board.works[tile.work] : null, sluice = tile.sluice >= 0 ? board.sluices[tile.sluice] : null;
      const table = tile.spins >= 0, fork = tile.fork >= 0 ? board.forks[tile.fork] : null, road = fork ? fork.road : tile.road, way = ROAD_TEXT[road];
      $('unitIcon').replaceChildren();
      $('tileName').textContent = work ? work.name : sluice ? sluice.name : fork ? fork.name : (table ? 'Turntable' : way ? way[0] : page ? page.title : plain ? words : words[0]) + spot;
      $('tilePlace').textContent = district.name;
      $('tileStory').textContent = page ? page.text : (!plain && words[2]) || '';
      $('tileText').textContent = work ? WORK_TEXT[work.what] + ' The whole team pays for it.'
        : sluice ? 'Throw it, and every enemy who has not got this far goes the other way. Anyone can throw it. Then ' + (board.sluices.length > 1 ? 'both sluices rest' : 'it rests') + ' for ' + Sim.SLUICE_REST + ' seconds.'
          : fork ? 'From wave ' + Sim.FORK_FROM + ' on they pick their own road here. Most take the short one to the turntable, some the ' + way[0] + '. Doormen and big ones never do. ' + way[1]
          : table ? 'A quarter turn every ' + Sim.SPIN_TIME + ' seconds of a wave, with everyone on it. So they look another way each time, but all of them see ' + TD.TURNED + ' tiles further.'
          : way ? way[1]
          : plain ? 'A ' + TD.fitting(tile).map((u) => u.name).join(', ').replace(/, ([^,]*)$/, ' or $1') + ' can stand here.' : page ? '' : words[1];
      $('tilePerk').textContent = fork ? 'Trip them with a banana and they get confused: they may take the other road.' : table ? 'Its range is instead of what the district gives.' : plain || (tile.kind === 'lane' && tile.zone > 2 && !sluice) ? district.perk : words[3] || '';
      return;
    }
    const { name, role, who, picks, drive } = UNITS[unit.type];
    $('unitIcon').innerHTML = TD.art.portrait(unit.type, 32);
    drawer.style.setProperty('--c', TD.art.colourOf(unit.type));
    $('tileName').textContent = name;
    $('tilePlace').textContent = who + ' · ' + role + ' · ' + TD.pathsOf(unit.level).join('-');
    drawer.classList.toggle('theirs', !mine); // somebody else's: to look at only
    $('owner').hidden = mine;
    if (!mine) {
      const { crest } = session.sim.bankOf(unit.slot);
      $('owner').style.setProperty('--who', colourOf(unit.slot).css);
      $('owner').innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="' + TD.CRESTS[crest].path + '" fill="currentColor"/></svg><span></span>';
      $('owner').lastElementChild.textContent = 'Owned by ' + nameOf(unit.slot);
    }
    $('tileStats').replaceChildren(...badgesFor(unit));
    $('cycler').classList.toggle('still', !picks);
    $('aimNote').textContent = picks ? '' : unit.type === TD.TYPE.stargazer ? 'Heals whoever is worst off' : unit.type === TD.TYPE.tide ? 'Shoves everyone in front of it' : unit.type === TD.TYPE.harmonica ? 'Plays for everyone round it' : 'Hits whoever it holds';
    aims.forEach((button, i) => button.setAttribute('aria-pressed', String(!!picks && unit.aim === i)));
    ups.forEach((button, path) => fillPath(unit, path, mine));
    for (const button of [$('turnLeft'), $('turnRight'), $('aimPrev'), $('aimNext'), $('drive'), $('take'), ...aims]) button.disabled = !mine;
    if (unit.type === TD.TYPE.harmonica) $('turnLeft').disabled = $('turnRight').disabled = true; // it reaches all round
    else if (mine) tip('turnit', 'To turn it, ' + (touchQuery.matches ? 'tap' : 'click') + ' an arrow beside it, or drag from the unit.');
    $('drive').title = TD.art.driveName(unit.type) + ' (Overdrive): ' + drive + '. From ' + Math.round(Sim.EARLY * 100) + '% charge you can let it go early, far weaker';
    const gold = session.goldBack(unit), dp = session.dpBack(unit);
    $('take').querySelector('span').innerHTML = 'Retreat' + (dp ? ' <small>+' + dp + TD.art.coin('dp', 12) + '</small>' : '') + (gold ? ' <small>+' + gold + TD.art.coin('gold', 12) + '</small>' : '');
  }

  // The drawer sits on the side of the screen its tile is not on, and changes sides if the tile is
  // moved under it. On an upright phone it is a sheet: along the bottom, or along the top for low tiles.
  let placedFor = null, placeAgain = 0;
  function placeDrawer(now) {
    document.body.classList.toggle('drawer-open', !drawer.hidden);
    if (drawer.hidden) {
      placedFor = null;
      document.body.classList.remove('drawer-left');
      if (sheeted) measure(); // what stepped aside for the sheet comes back
      return;
    }
    const tile = myTile(), fresh = tile !== placedFor;
    if (!tile || (!fresh && now < placeAgain)) return;
    placedFor = tile;
    placeAgain = now + 0.2;
    const at = rig.project([tile.c + 0.5, tile.height + 0.3, tile.r + 0.5]) || [0, 0], box = drawer.getBoundingClientRect(), sheet = innerWidth <= 640;
    // Going back down takes some more room, or a tall sheet, which is cut shorter at the top, would flip for ever.
    const low = at[1] < innerHeight - box.height - (!fresh && drawer.classList.contains('high') ? 180 : 60);
    let left = drawer.classList.contains('left');
    if (fresh) left = at[0] > innerWidth / 2;
    else if (left && at[0] < box.right + 24) left = false;
    else if (!left && at[0] > box.left - 24) left = true;
    for (const [side, on] of [['left', !sheet && left], ['right', !sheet && !left], ['low', sheet && low], ['high', sheet && !low]]) drawer.classList.toggle(side, on);
    document.body.classList.toggle('drawer-left', !sheet && left); // the team steps aside
    if (sheet || sheeted) measure();
  }

  // How much of the screen the bars take, for the panels, the words and the camera: the board goes in
  // between. Everything that must not cover something else is kept apart by these sizes (see style.css).
  let floorUp = 150, barDown = 52; // from the bottom to the top of what stands there; from the top to the end of the bar
  let sheeted = false;             // whether the drawer lies over the units, as on an upright phone
  const sizes = {};
  function measure() {
    const up = (el) => { const box = el.getBoundingClientRect(); return box.height ? Math.max(0, Math.round(innerHeight - box.top)) : 0; };
    const tell = (name, pixels) => { if (sizes[name] !== pixels) { sizes[name] = pixels; document.body.style.setProperty(name, pixels + 'px'); } };
    const bar = Math.round($('top').getBoundingClientRect().bottom), squad = up($('squad'));
    const low = drawer.classList.contains('low');
    sheeted = innerWidth <= 640 && !drawer.hidden;
    document.body.classList.toggle('sheet-low', sheeted && low);
    document.body.classList.toggle('sheet-high', sheeted && !low);
    if (bar) {
      barDown = bar;
      tell('--bar', bar);
      tell('--squad', squad);
      const skillsUp = Math.max(12, up($('skills'))); // after --squad, which they may stand on
      tell('--skills', skillsUp);
      floorUp = sheeted && low ? up(drawer) : Math.max(squad, skillsUp);
      tell('--floor', floorUp);
      // On an upright phone the team and the relics are right under the bar, and words go below them.
      const side = Math.round($('side').getBoundingClientRect().height);
      tell('--side', innerWidth <= 640 && side && !document.body.classList.contains('side-open') ? side + 6 : 0);
    }
    // On a wide screen the units sit in the empty corner beside the board, so only a sliver is kept free,
    // and a bit more on a squarer one, where the board's front corner would reach under them.
    const tall = innerHeight > innerWidth, top = atHome ? 0 : bar;
    const bottom = atHome ? 0 : tall ? squad + (innerWidth <= 1100 ? 64 : 0) : innerWidth < innerHeight * 1.7 ? 60 : 14;
    if (rig.pad.top === top && rig.pad.bottom === bottom) return;
    rig.pad = { top, bottom };
    rig.resize(rig.w, rig.h);
    frameView();
  }
  if (window.ResizeObserver) { const watch = new ResizeObserver(measure); for (const id of ['top', 'squad', 'skills', 'side']) watch.observe($(id)); }

  // ---- screens -------------------------------------------------------------
  // Three places for words: announce() at the top for waves and what is new in them, banner() in the
  // middle for the big moments, toast() small and low down for errors, hints and everything that passes.
  let toastTimer = 0, toastKey = ''; // toastKey: the tip it is, if it is one (see tip and learned)
  const news = { el: $('news'), left: 0, key: '' }, big = { el: $('banner'), left: 0 }; // left: seconds still to show
  function announce(text, key) {
    news.key = key || '';
    news.el.textContent = text;
    news.left = 3 + text.length * 0.03;
  }
  function banner(title, text) {
    big.el.firstElementChild.textContent = title;
    big.el.lastElementChild.textContent = text;
    big.left = 4.2;
  }
  // Announcements wait, instead of running out, while a window or (on an upright phone) a panel is over them.
  function ageWords(seconds) {
    const covered = windowOpen() || !$('draft').hidden || (innerWidth <= 640 && document.body.classList.contains('panelled'));
    for (const words of [news, big]) {
      if (atHome) words.left = 0;
      if (words.left > 0 && !covered) words.left -= seconds;
      words.el.classList.toggle('show', words.left > 0 && !covered);
    }
  }
  let waiting = null; // what came up while there were relics to pick from
  function toast(text, key) {
    if (!$('draft').hidden) { waiting = [text, key]; return; }
    const el = $('toast');
    toastKey = key || '';
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600 + text.length * 28);
  }

  // The menu, the legend and the Match Settings: one at a time, or null for none. Opening one closes the Look
  // panel and the drawer too, and opening those closes these (see showLook). The title has the Match Settings too.
  let restartAsked = false;
  const markPanels = () => document.body.classList.toggle('panelled', popOpen() || !$('look').hidden);
  function popUp(id) {
    if (id) { showLook(false, true); if (myTile()) choose(null); }
    for (const pop of POPS) $(pop).hidden = id !== pop;
    markPanels();
    $('menu').setAttribute('aria-expanded', String(id === 'menuPop'));
    $('homeMatch').setAttribute('aria-expanded', String(id === 'match'));
    restartAsked = false;
    $('restart').textContent = 'Restart';
    $('restart').classList.remove('asked');
  }

  function frameView() {
    const tall = innerHeight > innerWidth, { top, bottom } = rig.pad;
    rig.goal.sx = atHome && !tall ? 0.27 : 0;
    rig.goal.sy = atHome ? (tall ? 0.24 : 0) : (bottom - top) / rig.h;
    rig.goal.sway = atHome && !calmQuery.matches ? 1 : 0;
  }

  function startPlaying() {
    if (!renderer) return;
    atHome = false;
    document.body.classList.remove('at-home');
    $('home').hidden = true;
    $('hud').hidden = false;
    popUp(null);
    // Measure the screen afresh, and jump to the new framing instead of sliding there half cut off.
    resize();
    rig.now.sx = rig.goal.sx;
    rig.now.sy = rig.goal.sy;
    requestAnimationFrame(resize);
    toBoard();
    if (renderer.software && !told.has('slow')) tip('slow', 'Your browser is drawing this without your graphics card, so it will be slow. Turn on "hardware acceleration" in its settings and restart it.', announce);
    else if (!session.units.size && alone()) tip('start', 'Drag a Lamplighter onto the lane to hold enemies up. Then put a Lookout on high ground to shoot them.', announce);
  }

  function goHome() {
    atHome = true;
    hover = null;
    held.clear();
    putAway();
    popUp(null);
    showLook(false, true);
    if (myTile()) choose(null);
    document.body.classList.add('at-home');
    $('home').hidden = false;
    $('hud').hidden = true;
    for (const line of speech.splice(0)) line.el.remove();
    rig.recenter();
    rig.inspect(null);
    resize();
    $('play').focus({ preventScroll: true });
  }

  function roomLink() {
    const url = new URL(location.href);
    url.search = ''; url.hash = '';
    url.searchParams.set('room', room.code);
    return url.href;
  }

  // One window for everything online. Before a room: my name, and making or joining one. Then the lobby: who is
  // here, the map and the Match Settings. During a match only the link and the people are left.
  let roomsShown = '', leaveAsked = false;
  function drawRooms(note) {
    if (note !== undefined) $('roomNote').textContent = note;
    const open = room.status === 'open', busy = room.status === 'connecting' || arriving, { staging } = session, say = hasSay();
    const people = open && !arriving ? [...session.players.values()].map((p) => ({ p, bank: session.sim.bankOf(p.slot) })) : [];
    const label = open ? 'Room ' + room.code + (people.length ? ' (' + people.length + ')' : '') : 'Online';
    const key = [room.status, arriving, label, staging, say, leaveAsked, session.lead, underWay(), session.untouched, TD.profile.look,
      ...people.map(({ p, bank }) => [p.id, p.name, bank.hue, bank.crest, bank.doctrine, bank.ready])].join('|');
    if (key === roomsShown) return;
    roomsShown = key;
    $('online').textContent = open ? 'Room (' + people.length + ')' : label;
    $('homeOnline').textContent = label;
    $('roomsTitle').textContent = open ? 'Room' : 'Online';
    $('outside').hidden = open || busy;
    $('invite').hidden = !open;
    $('lobby').hidden = !(open && staging && !arriving);
    $('roomFoot').hidden = !open;
    if (!open) $('link').hidden = true;
    // Me first, then everyone else: crest, name, doctrine, and who is ready.
    const others = people.filter(({ p }) => p.id !== room.me), ready = others.filter(({ bank }) => bank.ready).length;
    const state = (el, p, bank) => {
      const host = p.id === session.lead;
      el.textContent = host ? 'Host' : !staging ? '' : bank.ready ? '✓ Ready' : 'Not ready';
      el.classList.toggle('yes', !host && staging && bank.ready);
    };
    const doctrine = (i) => (TD.DOCTRINES[i] || { name: '' }).name;
    const mine = people.find(({ p }) => p.id === room.me), look = mine ? mine.bank : TD.profile;
    $('me').style.setProperty('--who', COLOURS[look.hue].css);
    $('myCrest').innerHTML = picture(TD.CRESTS[look.crest].path, 24);
    $('me').querySelector('small').textContent = doctrine(mine && mine.bank.doctrine >= 0 ? mine.bank.doctrine : TD.profile.doctrine);
    if (mine) state($('me').querySelector('.state'), mine.p, mine.bank); else $('me').querySelector('.state').textContent = '';
    $('people').replaceChildren(...others.map(({ p, bank }) => {
      const li = document.createElement('li'), crest = document.createElement('i'), names = document.createElement('span'), name = document.createElement('b'), small = document.createElement('small'), tick = document.createElement('span');
      li.className = 'member';
      li.style.setProperty('--who', COLOURS[bank.hue].css);
      crest.className = 'crest';
      crest.innerHTML = picture(TD.CRESTS[bank.crest].path, 24);
      names.className = 'names';
      name.textContent = p.name;
      small.textContent = doctrine(bank.doctrine);
      tick.className = 'state';
      state(tick, p, bank);
      names.append(name, small);
      li.append(crest, names, tick);
      return li;
    }));
    if (!open) return;
    $('roomCode').textContent = room.code;
    $('link').value = roomLink();
    $('leave').textContent = leaveAsked ? 'Leave this match?' : 'Leave room';
    $('leave').classList.toggle('asked', leaveAsked);
    const begin = $('begin'), mineReady = !!mine && mine.bank.ready;
    begin.hidden = arriving || !staging;
    begin.querySelector('span').textContent = !say ? (mineReady ? 'Ready ✓' : 'Ready') : session.untouched ? 'Start Match' : 'Carry on';
    begin.querySelector('small').textContent = say && others.length ? ready + '/' + others.length + ' ready' : '';
    begin.classList.toggle('main', say || !mineReady);
    if (say) begin.removeAttribute('aria-pressed'); else begin.setAttribute('aria-pressed', String(mineReady));
    $('anew').hidden = !staging || !say || session.untouched || arriving;
  }

  // Opens the window, over the title unless a match is being played.
  function showRooms(note) {
    held.clear();
    putAway();
    popUp(null);
    leaveAsked = false;
    if (!atHome && (alone() || arriving || session.staging)) goHome();
    drawRooms(note);
    drawRules();
    if (!dialog.open) { dialog.showModal(); dialog.focus({ preventScroll: true }); } // not on Close, which would be first
  }
  const openRooms = () => showRooms(room.status === 'idle' ? '' : undefined);
  function leaveRoom() {
    room.leave();
    arriving = false;
    freshSolo();
    if (dialog.open) dialog.close();
    if (!atHome) goHome();
    drawRooms('');
    drawRules();
    $('play').focus({ preventScroll: true });
  }
  function openProfile() {
    held.clear();
    putAway();
    popUp(null);
    if (!banners.open) banners.showModal();
  }

  $('play').addEventListener('click', () => {
    if (session.staging || arriving) { openRooms(); return; }
    if (hasSay() && !session.untouched && session.next.map !== session.rules.map) { session.restart(); takeBoard(); dirty = true; }
    startPlaying();
  });
  $('homeOnline').addEventListener('click', openRooms);
  $('online').addEventListener('click', openRooms);
  $('homeProfile').addEventListener('click', openProfile);
  $('profileOpen').addEventListener('click', openProfile);
  $('closeProfile').addEventListener('click', () => banners.close());
  banners.addEventListener('close', () => { if (!atHome) toBoard(); });
  // My colour and crest at once, my doctrine as soon as the rules allow. A guest's go along with their input.
  function dress() { if (hasSay()) session.dress(myId(), TD.profile.look); }
  TD.profilePanel(() => { dress(); dirty = true; drawRooms(); });
  $('homeMatch').addEventListener('click', () => { drawRules(); popUp($('match').hidden ? 'match' : null); if (!$('match').hidden) $('matchClose').focus({ preventScroll: true }); });
  $('myCrest').addEventListener('click', openProfile);
  // The gear closes whatever is open under it, and opens the menu when nothing is.
  $('menu').addEventListener('click', () => {
    putAway();
    held.clear();
    if (!$('look').hidden) showLook(false); else popUp(popOpen() ? null : 'menuPop');
  });
  $('resume').addEventListener('click', () => { popUp(null); toBoard(); });
  $('restart').addEventListener('click', () => {
    if (!hasSay()) return;
    if (!restartAsked && (session.units.size || session.sim.wave)) {
      restartAsked = true;
      $('restart').textContent = 'Really clear it all?';
      $('restart').classList.add('asked');
      return;
    }
    session.restart();
    afresh('A clean board. Hold for ' + FINAL + ' waves!');
  });
  $('toTitle').addEventListener('click', goHome);
  $('matchOpen').addEventListener('click', () => { drawRules(); popUp('match'); });
  const closePop = () => { popUp(null); if (atHome) $('homeMatch').focus({ preventScroll: true }); else toBoard(); };
  $('matchClose').addEventListener('click', closePop);
  $('matchStart').addEventListener('click', () => {
    if (!hasSay()) return;
    if (atHome) { session.restart(); takeBoard(); dirty = true; startPlaying(); return; }
    session.restart();
    afresh('A new run on ' + session.board.map.name + '. Hold for ' + FINAL + ' waves!');
  });
  $('legendOpen').addEventListener('click', () => popUp('legend'));
  $('legendClose').addEventListener('click', () => { popUp(null); toBoard(); });
  for (const el of document.querySelectorAll('[data-coin]')) el.innerHTML = TD.art.coin(el.dataset.coin, el.dataset.size);
  for (const el of document.querySelectorAll('[data-foe]')) el.innerHTML = picture(FOES[el.dataset.foe], 24);
  for (const el of document.querySelectorAll('[data-pair]')) el.innerHTML = [...el.dataset.pair].map((k) => elementOf(Number(k), 14)).join('');
  for (const el of document.querySelectorAll('[data-trait]')) { const [, css, path] = TRAITS[el.dataset.trait]; el.innerHTML = picture(path, 24); el.style.color = css; }

  for (const [id, act] of [['ping', () => { if (!alone()) signal(myTile()); }], ['aimPrev', () => changeAim(-1)], ['aimNext', () => changeAim(1)], ['turnLeft', () => turn(-1)], ['turnRight', () => turn(1)],
    ['take', takeBack], ['drive', () => overdrive(chosenUnit())], ['surge', () => surge(chosenUnit())], ['up0', () => upgrade(0)], ['up1', () => upgrade(1)], ['drawerClose', () => choose(null)], ['work', useGear],
    ['pause', () => pause(!paused)], ['rate', switchSpeed], ['auto', switchAuto]]) {
    $(id).addEventListener('click', () => { act(); toBoard(); });
  }
  // stay: leave the keyboard where it is, for when something else is opening.
  function showLook(open, stay) {
    if (open) { popUp(null); if (myTile()) choose(null); }
    $('look').hidden = !open;
    markPanels();
    $('lookToggle').setAttribute('aria-expanded', String(open));
    if (!open && !stay) toBoard();
  }
  $('go').addEventListener('click', go);
  $('parade').addEventListener('click', parade);
  $('sandbox').addEventListener('change', () => {
    if (!hasSay()) return;
    session.sandbox = $('sandbox').checked;
    if (session.sandbox) spoiled = true;
    dirty = true;
    toast(session.sandbox ? 'Sandbox on: everything is free, and best waves do not count.' : 'Sandbox off. Gold and DP matter again.');
  });
  $('storyOpen').addEventListener('click', openStory);
  $('closeStory').addEventListener('click', () => book.close());
  book.addEventListener('close', () => { if (!atHome) toBoard(); });
  showStoryCount();
  $('lookToggle').addEventListener('click', () => showLook($('look').hidden));
  $('lookClose').addEventListener('click', () => showLook(false));
  TD.lookPanel(toast);
  TD.swapPanel(toast);
  $('center').addEventListener('click', () => {
    popUp(null);
    choose(null);
    rig.recenter();
    toBoard();
  });
  const showSound = () => { $('sound').textContent = TD.sound.label; };
  $('sound').addEventListener('click', () => { TD.sound.toggle(); showSound(); });
  showSound();

  const takeName = () => {
    const next = TD.Session.cleanName($('name').value);
    if (next === myName) return;
    myName = next;
    try { localStorage.setItem(NAME_KEY, myName); } catch (e) { /* private browsing */ }
    session.rename(myId(), myName);
    lastChoice = clock(); dirty = true;
    drawRooms();
  };
  $('name').addEventListener('change', takeName);
  $('name').addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); $('name').blur(); } });
  $('make').addEventListener('click', () => { takeName(); connect(TD.newCode(), true); });
  $('joinForm').addEventListener('submit', (event) => {
    event.preventDefault();
    takeName();
    // A pasted link works as well as a code.
    const typed = $('code').value.trim(), linked = /[?&]room=([^&#]+)/i.exec(typed);
    const code = TD.tidyCode(linked ? linked[1] : typed);
    if (!code) { $('roomNote').textContent = 'Type the code your friend sent you first.'; $('code').focus(); return; }
    connect(code, false);
  });
  $('copy').addEventListener('click', async () => {
    const link = $('link');
    link.hidden = false;
    link.select();
    let copied = false;
    try { await navigator.clipboard.writeText(link.value); copied = true; } catch (e) {
      try { copied = document.execCommand('copy'); } catch (e2) { /* select it by hand */ }
    }
    link.hidden = copied; // only to be copied by hand when the button may not
    $('copy').textContent = copied ? 'Copied ✓' : 'Copy Link';
    if (copied) setTimeout(() => { $('copy').textContent = 'Copy Link'; }, 1800); else link.select();
  });
  $('leave').addEventListener('click', () => {
    if (underWay() && !arriving && !leaveAsked) { leaveAsked = true; drawRooms(); return; }
    leaveRoom();
  });
  $('begin').addEventListener('click', () => {
    if (hasSay()) command('begin'); else command('ready', myBank().ready ? 0 : 1);
  });
  $('anew').addEventListener('click', () => { if (hasSay()) { session.restart(); takeBoard(); command('begin'); } });
  $('closeRooms').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { takeName(); if (!atHome) toBoard(); });
  addEventListener('pagehide', () => room.leave());

  // ---- mouse and touch -----------------------------------------------------
  const pointers = new Map();
  const pinch = { x: 0, y: 0, gap: 0, tilt: 0, twist: 0 };
  function readPinch() {
    const [a, b] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), tilt: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  // The unit whose body, or plinth, is under the pointer. A unit is a capsule on the screen, from its feet to
  // its head, and a bit slimmer at the top, so the tiles round it stay free to be pressed. Of two the nearer
  // one counts, and none behind a roof.
  const TALL = 0.92;
  const unitUnder = (event) => {
    if (!renderer || !session.units.size) return null;
    const x = event.clientX, y = event.clientY, { origin, dir } = rig.ray(x, y), wall = {}, least = event.pointerType === 'mouse' ? 9 : 16;
    board.raycast(origin, dir, null, wall);
    let best = null, near = Infinity;
    for (const unit of session.units.values()) {
      const px = unit.tile.c + 0.5, py = unit.tile.height, pz = unit.tile.r + 0.5;
      const foot = rig.project([px, py, pz]), head = rig.project([px, py + TALL, pz]), side = rig.project([px + rig.right[0] * 0.5, py, pz + rig.right[2] * 0.5]);
      if (!foot || !head || !side) continue;
      const dx = head[0] - foot[0], dy = head[1] - foot[1], up = Math.max(0, Math.min(1, ((x - foot[0]) * dx + (y - foot[1]) * dy) / (dx * dx + dy * dy || 1)));
      const gap = Math.hypot(x - foot[0] - dx * up, y - foot[1] - dy * up), tile = Math.hypot(side[0] - foot[0], side[1] - foot[1]) * 2;
      if (gap > Math.max(least, tile * (0.34 - 0.14 * up))) continue;
      const away = (px - origin[0]) * dir[0] + (py + TALL * up - origin[1]) * dir[1] + (pz - origin[2]) * dir[2];
      if (wall.tile !== unit.tile && wall.t < away - 0.7) continue;
      if (away < near) { near = away; best = unit; }
    }
    return best;
  };
  const tileUnder = (event) => {
    // A loose page floats well above its tile, so it can be tapped itself.
    const raised = new Map();
    let best = null, near = 20;
    for (const { tile, age } of renderer ? story.loose(board, clock()) : []) {
      if (age < 0) raised.set(tile, TD.clearOf(tile) + 0.26);
      const spot = age < 0 && rig.project(renderer.pageSpot(tile));
      const gap = spot ? Math.hypot(spot[0] - event.clientX, spot[1] - event.clientY) : Infinity;
      if (gap < near) { near = gap; best = tile; }
    }
    if (best) return best;
    const unit = unitUnder(event);
    if (unit) return unit.tile;
    for (const { tile } of board.sluices) raised.set(tile, 1.2); // the wheel that floats over it can be tapped too
    for (const tile of board.ofKind('pit')) raised.set(tile, 0.9); // up to just over the rim: high ground in front hides most of a pit
    const { origin, dir } = rig.ray(event.clientX, event.clientY);
    return board.raycast(origin, dir, raised);
  };
  // Your charged unit whose gold bolt is under the pointer, or the one with the blue arrows of a Surge.
  const boltUnder = (event) => signUnder(event, [...session.units.values()].filter((unit) => unit.charge >= 1 && isMine(unit)));
  const surgeUnder = (event) => signUnder(event, surgeable());
  const signUnder = (event, units) => {
    let best = null, near = Infinity;
    for (const unit of renderer ? units : []) {
      const { spot, half } = renderer.badgeAt(unit.tile), at = rig.project(spot);
      const gap = at ? Math.hypot(at[0] - event.clientX, at[1] - event.clientY) : Infinity;
      if (gap < (event.pointerType === 'mouse' ? Math.max(12, half * 1.1) : Math.max(22, half)) && gap < near) { near = gap; best = unit; }
    }
    return best;
  };

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    if (atHome) { popUp(null); return; }
    toBoard();
    popUp(null);
    if (calling) { closeCalls(); return; }
    if (!alone() && !carry && !pointers.size && event.button === 0 && (event.altKey || pinging())) {
      const tile = tileUnder(event);
      if (tile) openCalls(event, tile);
      event.preventDefault();
      return;
    }
    try { canvas.setPointerCapture(event.pointerId); } catch (e) { /* pointer already gone */ }
    const x = event.clientX, y = event.clientY;
    // spent: pressed with a unit in hand, so whatever becomes of that unit, this finger never moves the view.
    const spent = !!carry && event.button === 0;
    if (carry && pointers.size) {
      // A second finger: they want to zoom. The unit waits.
      if (carry.pointer === null || pointers.has(carry.pointer)) { carry.pinned = false; carry.pointer = null; }
    } else if (carry && carry.pointer === null && event.button === 0) {
      if (carry.pinned) {
        const { origin, dir } = rig.ray(x, y);
        carry.press = null;
        carry.near = aimAt(x, y) < LET_GO;
        if (!carry.near && !board.raycast(origin, dir)) putAway(); // well beside the board
      } else {
        carryTo(x, y);
        carry.pinned = carry.near = trapOf(carry.type) < 0 && freeFor(carry.type, carry.tile);
        if (carry.pinned) { carry.press = { x, y }; TD.sound.lock(); }
      }
      if (carry) { carry.pointer = event.pointerId; carry.moved = false; carry.lifted = false; }
    }
    // aims: pressed on the chosen unit, or an arrow beside it, so a drag turns that unit instead of the view.
    const mine = carry || pointers.size || event.button !== 0 ? null : turnable(), aims = mine && (unitUnder(event) === mine || arrowUnder(event) >= 0) ? mine.tile : null;
    pointers.set(event.pointerId, { x, y, sx: x, sy: y, button: event.button, moved: false, spent, aims });
    if (pointers.size === 2) {
      for (const p of pointers.values()) p.moved = true;
      Object.assign(pinch, readPinch(), { twist: 0 });
    }
    if (event.button === 1) event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (atHome) return;
    const p = pointers.get(event.pointerId);
    if (!p) {
      if (event.pointerType !== 'mouse' || calling) return;
      const ready = carry ? null : boltUnder(event), quick = carry || ready ? null : surgeUnder(event);
      boltHover = ready ? ready.tile : null;
      if (!carry) hover = ready ? ready.tile : quick ? quick.tile : tileUnder(event);
      canvas.classList.toggle('pointing', !carry && (!!session.unitAt(hover) || arrowUnder(event) >= 0));
      if (carry && carry.pointer === null) { if (carry.pinned) aimAt(event.clientX, event.clientY); else carryTo(event.clientX, event.clientY); }
      return;
    }
    if (carry && carry.pointer === event.pointerId) {
      if (event.buttons & 2) { putAway(); return; } // the other button as well: never mind
      p.x = event.clientX; p.y = event.clientY;
      dragCarry(p.x, p.y - (carry.lifted && event.pointerType !== 'mouse' ? LIFT : 0));
      return;
    }
    const dx = event.clientX - p.x, dy = event.clientY - p.y;
    if (pointers.size >= 2) {
      p.x = event.clientX; p.y = event.clientY;
      if (pointers.size > 2) return;
      const next = readPinch();
      rig.dragBy(next.x - pinch.x, next.y - pinch.y);
      rig.zoomBy(pinch.gap / next.gap, next.x, next.y);
      // Twisting two fingers turns the view, once it is clearly a twist and not a crooked pinch.
      const turned = Math.atan2(Math.sin(next.tilt - pinch.tilt), Math.cos(next.tilt - pinch.tilt)) * 180 / Math.PI;
      pinch.twist += turned;
      if (Math.abs(pinch.twist) > 9) rig.orbit(-turned);
      Object.assign(pinch, next);
      return;
    }
    // With a unit in hand only the other buttons, or two fingers, move the view.
    if (p.spent || (carry && p.button === 0)) { p.x = event.clientX; p.y = event.clientY; return; }
    if (!p.moved && Math.hypot(event.clientX - p.sx, event.clientY - p.sy) < 8) return;
    p.moved = true;
    hover = null;
    if (p.aims) {
      p.x = event.clientX; p.y = event.clientY;
      const unit = turnable();
      if (!unit || unit.tile !== p.aims) return;
      if (p.way === undefined) p.way = unit.dir; // in a room the answer takes a moment, so what was asked for counts
      const way = wayTo(unit.tile, p.x, p.y, p.way).dir;
      if (way !== p.way) { p.way = way; turnTo(unit, way); }
      return;
    }
    canvas.classList.add('dragging');
    p.x = event.clientX; p.y = event.clientY;
    rig.dragBy(dx, dy);
  });
  function release(event, tapped) {
    const p = pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    if (pointers.size === 2) Object.assign(pinch, readPinch(), { twist: 0 });
    if (!pointers.size) canvas.classList.remove('dragging');
    if (carry && carry.pointer === event.pointerId) {
      if (tapped) dropCarry(); else { carry.pointer = null; carry.pinned = false; carry.press = null; }
      return;
    }
    if (!p || !tapped || p.moved || p.spent || atHome) return;
    if (carry) { putAway(); return; } // a click with the other button puts it back
    if (p.button !== 0) return;
    const ready = boltUnder(event);
    if (ready) { canvas.classList.remove('pointing'); boltHover = null; overdrive(ready); return; }
    const quick = surgeUnder(event), way = arrowUnder(event), stood = unitUnder(event);
    if (quick) { surge(quick); return; }
    if (way >= 0 && (!stood || stood === chosenUnit())) { turnTo(chosenUnit(), way); return; }
    const tile = tileUnder(event), unit = session.unitAt(tile), again = !!tile && tile === myTile();
    if (!again) choose(tile);
    else if (!unit && !alone() && !isGear(tile)) signal(tile);
    else if (!unit) choose(null); // tapping a tile again closes its drawer; a unit's stays
  }
  canvas.addEventListener('pointerup', (event) => release(event, true));
  canvas.addEventListener('pointercancel', (event) => release(event, false));
  canvas.addEventListener('pointerleave', () => { hover = boltHover = null; canvas.classList.remove('pointing'); });
  $('hud').addEventListener('contextmenu', (event) => event.preventDefault());
  // One notch of a mouse wheel counts in full. A trackpad sends dozens of uneven little ones, so the more
  // has come in just now, the less the next one counts.
  // With a unit in hand the wheel turns that instead, one quarter for every notch; with Ctrl it still zooms.
  const spin = { heat: 0, at: 0, turned: 0 };
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    if (atHome) return;
    const now = clock(), raw = event.deltaY * (event.deltaMode === 1 ? 24 : 1) * (event.ctrlKey ? 4 : 1); // with ctrl it is a pinch on a trackpad
    if (carry && trapOf(carry.type) < 0 && !event.ctrlKey) {
      if (Math.abs(raw) > 3 && now - spin.turned > 0.16) { spin.turned = now; turnCarry(raw > 0 ? 1 : -1); }
      return;
    }
    spin.heat = Math.max(0, spin.heat - (now - spin.at) * 900);
    spin.at = now;
    const amount = Math.max(-140, Math.min(140, raw)) * Math.max(0.12, 1 - spin.heat / 420);
    spin.heat += Math.abs(amount);
    rig.zoomBy(Math.exp(amount * 0.0014), event.clientX, event.clientY);
  }, { passive: false });

  // ---- keyboard ------------------------------------------------------------
  const held = new Set();
  let tabFree = false; // Tab walks the buttons, as on any page, instead of the units
  // The board sits corner-on, so each arrow follows a board edge.
  const ARROWS = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] };
  const ONCE = { // keys that do one thing when pressed, and nothing more while held
    KeyG: () => go(), KeyN: () => switchAuto(),
    KeyF: () => {
      if (carry) { deploy(); return; }
      if (chosenUnit()) { surge(chosenUnit()); return; }
      const tile = myTile(), type = UNITS.findIndex((unit, i) => freeFor(i, tile));
      if (type >= 0) pickUpByKey(type);
    },
    KeyT: () => changeAim(1), KeyB: () => openStory(), KeyL: () => showLook($('look').hidden),
    KeyU: () => upgrade(0), KeyI: () => upgrade(1), KeyP: () => pause(!paused), KeyZ: () => stopClock(), KeyH: () => ringBell(),
    KeyV: () => switchSpeed(), KeyY: () => { emoting = emoting ? 0 : clock() + 3; },
    KeyX: () => { if (carry) putAway(); else takeBack(); }, Delete: () => takeBack(),
  };
  UNITS.forEach((unit, type) => { ONCE['Digit' + (type + 1)] = () => pickUpByKey(type); });
  SKILL_KEYS.forEach((code, i) => { ONCE[code] = () => overdrive(seated(i)); });
  addEventListener('keydown', (event) => {
    if (atHome && event.code === 'Escape' && popOpen() && !windowOpen()) { closePop(); event.preventDefault(); return; }
    if (atHome || windowOpen() || event.ctrlKey || event.metaKey || event.altKey) return;
    const from = event.target instanceof Element ? event.target : null;
    // In the Look panel the keys belong to its sliders.
    if (from && from.closest('#look')) {
      if (event.code === 'Escape') showLook(false);
      return;
    }
    if (event.code === 'Escape') {
      if (calling || pinging()) { closeCalls(); pingMode(false); }
      else if (popOpen()) { popUp(null); toBoard(); }
      else if (carry) putAway();
      else { tabFree = !myTile(); choose(null); }
      event.preventDefault();
      return;
    }
    if (event.code !== 'Tab' && event.key !== 'Shift') tabFree = false;
    if (popOpen() && event.code !== 'KeyL') return; // L swaps the menu for the Look panel
    const digit = /^Digit([1-4])$/.exec(event.code);
    if (digit && !event.repeat) {
      const n = Number(digit[1]) - 1;
      if (emoting > clock()) { emote(n); event.preventDefault(); return; }
      if (myBank().draft && n < 3 && (alone() || session.sim.phase === 'calm')) { pickRelic(n); event.preventDefault(); return; }
    }
    if (event.code === 'KeyR' && !carry && !chosenUnit() && myBank().draft) { if (!event.repeat) reroll(); event.preventDefault(); return; }
    // Tab, with the focus on the board: from one unit to the next while one is chosen, otherwise the next piece
    // out of the row. Escape with nothing in hand lets Tab go on to the buttons again.
    const onBoard = !from || from === canvas || from === document.body;
    if (event.code === 'Tab' && onBoard && !tabFree && !myBank().draft && !chosenUnit()) {
      nextPiece(event.shiftKey ? -1 : 1);
      event.preventDefault();
      return;
    }
    if (event.code === 'Tab' && !carry && chosenUnit() && onBoard) {
      const all = [...session.units.values()], mine = all.filter(isMine), line = isMine(chosenUnit()) ? mine : all;
      const at = line.indexOf(chosenUnit()), next = line[(at + (event.shiftKey ? line.length - 1 : 1)) % line.length];
      if (next && next !== line[at]) choose(next.tile);
      event.preventDefault();
      return;
    }
    const unit = carry ? null : chosenUnit();
    if (event.code === 'KeyE' && unit) { if (!event.repeat) overdrive(unit); }
    else if (event.code === 'KeyE' && !carry && isGear(myTile())) { if (!event.repeat) useGear(); }
    else if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(event.code)) held.add(event.code);
    else if (ARROWS[event.code]) {
      const now = (carry && carry.tile) || myTile(), [dc, dr] = ARROWS[event.code];
      const next = now ? board.at(now.c + dc, now.r + dr) : board.at(5, 3);
      if (next) { if (carry) carryOver(next); else choose(next); }
    } else if (event.code === 'Space' || event.code === 'Enter') {
      if (from && from.closest('button, a')) return;
      if (!event.repeat) {
        if (carry) deploy();
        else if (!alone()) ping();
        else if (event.code === 'Space') pause(!paused);
      }
    } else if (event.code === 'KeyR') {
      if (event.repeat) return;
      const by = event.shiftKey ? -1 : 1;
      if (carry) turnCarry(by); else turn(by);
    } else if (event.shiftKey && /^Digit[1-3]$/.test(event.code)) { if (!event.repeat) pickUpByKey(TRAP0 + Number(event.code.slice(5)) - 1); }
    else if (ONCE[event.code]) { if (!event.repeat) ONCE[event.code](); }
    else if (event.key === '+' || event.key === '=') rig.zoomBy(0.85);
    else if (event.key === '-' || event.key === '_') rig.zoomBy(1 / 0.85);
    else if (event.code === 'KeyC') rig.recenter();
    else return;
    event.preventDefault();
  });
  addEventListener('keyup', (event) => held.delete(event.code));
  addEventListener('blur', () => { held.clear(); if (carry && carry.pointer !== null) putAway(); });

  function panWithKeys(dt) {
    if (!held.size) return;
    rig.orbit(((held.has('KeyE') ? 1 : 0) - (held.has('KeyQ') ? 1 : 0)) * dt * 45);
    const right = (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0);
    const away = (held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0);
    const speed = dt * Math.min(14, rig.dist * 0.34) / (right && away ? Math.SQRT2 : 1);
    rig.slide(right * speed, away * speed * 1.4);
  }

  // ---- drawing -------------------------------------------------------------
  const tags = new Map();
  const hang = (el, at, up) => { el.style.transform = 'translate(' + at[0].toFixed(1) + 'px,' + (at[1] - up).toFixed(1) + 'px) translate(-50%,-100%)'; };
  function drawTags(now) {
    const live = new Set();
    if (!alone() && !atHome) {
      for (const p of session.players.values()) {
        const spot = p.id === room.me ? null : renderer.markerSpot(p.id);
        const at = spot && rig.project([spot[0], spot[1] + 0.32, spot[2]]);
        if (!at) continue;
        live.add(p.id);
        let tag = tags.get(p.id);
        if (!tag) { tag = document.createElement('span'); $('tags').append(tag); tags.set(p.id, tag); }
        if (tag.textContent !== p.name) tag.textContent = p.name;
        tag.style.color = colourOf(p.slot).css;
        hang(tag, at, 0);
      }
    }
    for (const [id, tag] of tags) if (!live.has(id)) { tag.remove(); tags.delete(id); }
    for (let i = speech.length - 1; i >= 0; i--) {
      const { tile, el, until } = speech[i], at = now < until && board.at(tile.c, tile.r) === tile ? rig.project([tile.c + 0.5, tile.height + 1.5, tile.r + 0.5]) : null;
      if (at) hang(el, at, 20); else { el.remove(); speech.splice(i, 1); }
    }
  }

  // The picture has every dot of the screen, up to 2x. Slow devices leave out other things first (see
  // steady.js). Only a very fine screen may get fewer dots, and never fewer than full HD, or 1.4 to a
  // point on a small one. Without a graphics card there is no such floor: slow is worse than soft.
  const steady = new TD.Steady(), FULL_HD = 1920 * 1080;
  let frames = 0, spent = 0;
  // Only the picture changes size here: nothing on the page, and not the view.
  function sharpen() {
    if (!renderer) return;
    const dense = Math.min(window.devicePixelRatio || 1, 2), points = rig.w * rig.h, dots = points * dense * dense;
    steady.fit(dots, renderer.software ? dots * 0.25 : Math.min(FULL_HD, points * 2));
    const { scale, rich, smooth } = steady.now;
    // Multiples of four when scaled down, so the small pictures of the glow line up with it.
    const fit = (v) => (scale < 1 ? 4 * Math.round(v * dense * scale / 4) : v * dense);
    renderer.resize(fit(rig.w), fit(rig.h));
    renderer.frugal = !rich;
    renderer.smooth = smooth;
  }
  function resize() {
    rig.resize(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight); // as laid out, not as guessed
    sharpen();
    measure();
    frameView();
    placedFor = null;
  }
  function watchSpeed(ms) {
    if (steady.feed(ms, session.sim.phase === 'wave')) sharpen();
    if (ms > 1000) return; // the tab was away
    frames++; spent += ms;
    if (frames < 45) return;
    const crowd = session.sim.enemies.size, rate = Math.round(1000 * frames / spent);
    const count = rate + ' frames a second, ' + (renderer ? renderer.drawCalls : 0) + ' draw calls, '
      + crowd + (crowd === 1 ? ' enemy' : ' enemies') + (steady.grade ? ', fewer extras' + (steady.now.scale < 1 ? ', picture at ' + Math.round(steady.now.scale * 100) + '%' : '') : '');
    if (!$('look').hidden) $('speed').textContent = count;
    // The small counter under the corner of the top bar: when switched on, and always while the parade is out.
    $('meter').hidden = !(TD.look.meter || (session.sim.show && session.sim.phase === 'wave'));
    $('meter').textContent = rate + ' fps · ' + (renderer ? renderer.drawCalls : 0) + ' draws' + (innerWidth > 640 ? ' · ' + crowd + (crowd === 1 ? ' enemy' : ' enemies') : '') + (steady.grade ? ' · lite' : '');
    frames = 0; spent = 0;
  }

  function cannotDraw(error) {
    console.warn('The 3D board could not start.', error);
    renderer = null;
    if (!atHome) goHome();
    for (const open of [dialog, book, recap, banners]) if (open.open) open.close();
    room.leave();
    $('pitch').textContent = "This browser can't draw the 3D board. Try the newest Chrome, Edge, Firefox or Safari.";
    $('pitch').classList.add('broken');
    $('play').disabled = true;
    $('homeOnline').disabled = true;
  }

  let last = performance.now(), dressAt = 0, cssShown = '';
  function frame(stamp) {
    requestAnimationFrame(frame);
    const ms = Math.max(0, stamp - last);
    last = stamp;
    if (!renderer) return;
    watchSpeed(ms);
    const dt = Math.min(ms / 1000, 0.05), now = clock();
    takeBoard();
    panWithKeys(dt);
    rig.update(dt, now);
    session.expire(now);
    if (now > dressAt) { dressAt = now + 0.5; dress(); }
    if (emoting && emoting < now) emoting = 0;
    // Everything about the battle moves by `step`: slower while a unit is in hand or chosen, faster at
    // 2x, and not at all when paused or for the blink after a Bailiff breaks. In a room only the picture blinks.
    const holding = !!carry || (session.sim.phase === 'wave' && (!!chosenUnit() || isGear(myTile())));
    slow += ((holding ? 1 : 0) - slow) * (1 - Math.exp(-dt * 14));
    const pace = tempo(), halt = Math.min(hold, dt);
    hold -= halt;
    const step = (dt - halt) * pace;
    beat += step;
    TD.sound.scene({
      mood: mood(), fast: session.fast && session.sim.phase === 'wave', rain: TD.rainAt(now),
      slow: alone() ? (atHome ? 0 : Math.max(slow, pace ? 0 : 0.45)) : session.holdLeft > 0 ? 1 : 0, // slow motion, and a little when it stands still
    });
    march(now, pace, halt);
    watchTables();
    const events = session.sim.events.splice(0);
    if (alone()) session.sim.shots = ''; // nobody to tell
    hear(events);
    watchRings();
    watchHealth();
    watchArrivals();
    watchRecap();
    watchLedger();
    if (carry && !freeFor(carry.type, carry.tile)) {
      // Somebody else may have taken the tile a unit was meant for.
      if (carry.pinned) { carry.pinned = false; carry.pointer = null; }
    } else if (carry && !carry.pinned && carry.pointer !== null && carry.moved && now - carry.since > DWELL && trapOf(carry.type) < 0) {
      carry.pinned = carry.near = true; // held still over a tile: the wheel opens under the pointer
      TD.sound.lock();
      tip('wheel', 'Drag towards a corner of the wheel and let go. Drag further away to pick another tile.');
    }
    watchLobby();
    drawRules();
    if (dialog.open || atHome) drawRooms();
    showDraft();
    if (!atHome) { showWar(); showDock(); showSkills(); showSide(now); }
    if (hintFor && (!hintFor.isConnected || atHome)) closeHint();
    const mineCss = colourOf(mySlot()).css;
    if (mineCss !== cssShown) { cssShown = mineCss; document.body.style.setProperty('--mine', mineCss); } // the colour of my units, and of the tiles they fit on
    showDrawer();
    placeDrawer(now);
    ageWords(Math.min(ms, 250) / 1000);
    showPill();
    showCard();
    showStrip();
    drawWheel();
    showCarryBar();
    const { sim } = session, myLight = colourOf(mySlot()).light;
    // glow and team: in a room a unit shines and is painted in its owner's colour, by yourself in its own.
    const units = crew().map((u) => Object.assign({}, u, { colour: colourOf(u.slot).light, glow: alone() ? null : colourOf(u.slot).light, team: alone() ? -1 : session.hueOf(u.slot), crest: sim.bankOf(u.slot).crest, stats: sim.stats(u) }));
    // What the renderer needs to know about a tile someone points at or has chosen.
    const outline = (tile) => units.find((u) => u.tile === tile) || { tile, colour: myLight };
    const chosen = myTile(), plan = !atHome && !carry ? session.unitAt(chosen) : null;
    const ghosts = atHome || alone() ? [] : [...session.players.values()].filter((p) => p.ghost && p.id !== room.me).map((p) => {
      const [c, r, type, dir] = p.ghost, tile = board.at(c, r), trap = type >= TD.Session.IN_HAND ? type - TD.Session.IN_HAND : -1;
      return { type, trap, tile, dir, colour: colourOf(p.slot).light, stats: trap < 0 ? TD.tuned(type, 0, tile, sim.bankOf(p.slot)) : null };
    }).filter((ghost) => ghost.tile && !session.unitAt(ghost.tile));
    try {
      renderer.render(rig, {
        time: now, beat, step, slow: alone() ? slow : 0,
        calm: calmQuery.matches,
        look: TD.look,
        rain: calmQuery.matches ? 0 : TD.rainAt(now),
        pages: story.loose(board, now),
        complete: story.done,
        home: atHome, doors: atHome ? [] : doorsAhead, kites: kitesAhead,
        together: !alone(), // in a room every unit wears its owner's crest
        sim, events, // the battle, and what happened in it since the last frame
        units, ghosts,
        traps: atHome ? [] : [...session.traps.values()].map((t) => ({ tile: t.tile, kind: t.kind, left: t.left, colour: colourOf(t.slot).light })),
        plan: plan ? outline(chosen) : null,
        preview: previewOf(plan), // its numbers with the upgrade that is pointed at
        bolt: atHome || carry ? null : boltHover,
        surges: atHome ? [] : surgeable().map((unit) => unit.tile), // whom a Surge would fill up right now
        hover: atHome || carry ? null : calling ? outline(calling.tile) : !hover || hover === chosen ? null : outline(hover),
        carry: carry && {
          type: carry.type, trap: trapOf(carry.type), tile: carry.tile, dir: carry.dir, spot: carry.spot, pinned: carry.pinned, colour: myLight,
          stats: freshStats(carry.type, carry.tile),
          ok: freeFor(carry.type, carry.tile), match: !!carry.tile && trapOf(carry.type) < 0 && TD.perkOf(carry.type, carry.tile, freshStats(carry.type, carry.tile)).helps, tiles: board.tiles.filter((tile) => freeFor(carry.type, tile)),
        },
        players: atHome ? [] : [...session.players.values()].map((p) => ({ id: p.id, tile: p.tile, colour: colourOf(p.slot).light })),
        pings: atHome ? [] : session.pings.map((g) => {
          const owner = session.players.get(g.id), slot = owner ? owner.slot : 0;
          return { tile: g.tile, at: g.at, kind: g.kind, colour: colourOf(slot).light, crest: sim.bankOf(slot).crest };
        }),
      });
    } catch (error) { cannotDraw(error); return; }
    drawTags(now);
  }

  function startRenderer() {
    try {
      renderer = new TD.SceneRenderer(canvas, board);
      resize();
      // Drawn on the processor: start with as little as there is, and do not expect that to be enough.
      if (renderer.software) { steady.helped = true; steady.move(steady.grades.length - 1); sharpen(); }
    } catch (error) { cannotDraw(error); }
  }
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); renderer = null; });
  canvas.addEventListener('webglcontextrestored', startRenderer);
  addEventListener('resize', resize);

  session.add(0, myName);
  dress();
  drawRules();
  resize();
  startRenderer();
  Object.assign(rig.now, rig.goal); // start framed, no opening swoop
  requestAnimationFrame(frame);

  // Opened from an invite, or told to host straight away.
  if (renderer) {
    const asked = new URLSearchParams(location.search);
    const code = TD.tidyCode(asked.get('room'));
    if (code) connect(code, false);
    else if (asked.get('host') === '1') connect(TD.newCode(), true);
  }
})();
