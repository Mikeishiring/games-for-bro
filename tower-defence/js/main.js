// Ties it together: input, screens, online rooms and the frame loop.
(function () {
  const TD = window.TD;
  const $ = (id) => document.getElementById(id);
  const NAME_KEY = 'tower-defence.name', BEST_KEY = 'tower-defence.best';
  const canvas = $('stage'), dialog = $('rooms'), book = $('storyBook');
  const story = TD.story, UNITS = TD.UNITS, FLAGS = TD.Sim.FLAGS, FINAL = TD.Sim.FINAL;
  const clock = () => performance.now() / 1000;
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)'), touchQuery = matchMedia('(pointer: coarse)');

  const TILE_TEXT = {
    high: 'High ground', ground: 'Low ground',
    lane: ['Lane', 'Enemies follow the arrows along here. A Lamplighter or a Bulwark can stand right in their way.'],
    gate: ['Enemy gate', 'Enemies come out of here. It breathes in first.'],
    goal: ['The core', 'This is the star. Do not let them reach it.'],
    blocked: ['Landmark', 'Nothing can be built here.'],
  };
  // Said as the doors open, the first time something new comes out.
  const WAVE_TEXT = {
    1: 'Scamps! Their colour says how many layers they have left. Pink is the last one.',
    2: 'Every layer you pop pays 1 gold. ' + (touchQuery.matches ? 'Tap' : 'Click') + ' a unit to spend it on upgrades.',
    3: 'Doormen block frontal bolts. Shoot from the side, or bring shells, slams and beams.',
    5: 'Kites fly over the roofs, and over your lane units. Lookouts hit them, Stargazers slow them.',
    6: 'Camo! Those half-there Scamps need a Stargazer nearby, Night Eyes, or a flare.',
    7: 'The Bailiff is here about the star. Every coat he loses has four Scamps in it.',
    8: 'Iron! Bolts clink right off it. Mortar shells, slams and beams break it.',
    9: 'Regrow! Leave the leafy ones alone for 3 seconds and they get a layer back.',
  };
  const PICTURES = [ // the units, on their cards
    'M9 1h6v2h-2v2h3l2 4v9l-2 3H8l-2-3V9l2-4h3V3H9zM9 10v7h6v-7z',
    'M4 4l8-2 8 2v9l-8 9-8-9zM11 6v9h2V6z',
    'M3 8h11v5H3zM14 9h8v3h-8zM8 13h3v5H8zM4 18h11v3H4z',
    'M8 2h9l-1 11H8zM4 14h16l-2 8H6zM10 16v3h4v-3z',
    'M2 14l12-8 3 5-12 7zM16 4l2-1 4 7-2 1zM9 17h3l4 6h-3l-2-3-2 3H6z',
  ];
  const CLASSES = [ // what each one is for: a flag, a shield, a crosshair, a burst, a cross
    'M4 1h3v22H4zM8 3h13l-4 5 4 5H8z',
    'M12 1l9 3v8c0 5-4 9-9 11-5-2-9-6-9-11V4z',
    'M10.500 1h3v4h-3zM10.500 19h3v4h-3zM1 10.500h4v3H1zM19 10.500h4v3h-4zM12 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12zM12 9a3 3 0 1 1 0 6a3 3 0 1 1 0-6z',
    'M12 0l3 7 7-3-3 8 3 8-7-3-3 7-3-7-7 3 3-8-3-8 7 3z',
    'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z',
  ];
  const FOES = [ // the enemies, in the preview and the legend
    'M12 4a7 7 0 0 1 0 14a7 7 0 0 1 0-14zM7 18h4v3H7zM13 18h4v3h-4zM9 9h2v3H9zM13 9h2v3h-2z',
    'M5 8a7 6 0 0 1 14 0v14H5zM14 13h2v3h-2zM8 9h8v2H8z',
    'M12 2l8 8-8 9-8-9zM11 18h2v5h-2z',
    'M7 3h10v11h4v4H3v-4h4zM7 10v2h10v-2z',
    'M9 1h6v4H9zM12 5c6 0 11 2.500 11 5.500S18 16 12 16 1 13.500 1 10.500 6 5 12 5zM7 18h10v4H7z',
  ];
  const TRAITS = { // what else an enemy can be
    [FLAGS.CAMO]: ['Camo', '#7fe0ee', 'M12 2a10 10 0 0 1 10 10h-4a6 6 0 0 0-6-6zM12 22A10 10 0 0 1 2 12h4a6 6 0 0 0 6 6z'],
    [FLAGS.IRON]: ['Iron', '#c3cfda', 'M7 2h10l5 10-5 10H7L2 12zM12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z'],
    [FLAGS.REGROW]: ['Regrow', '#6ee88a', 'M12 22C4 17 2 10 2 3c7 0 10 5 10 9 0-4 3-9 10-9 0 7-2 14-10 19z'],
  };
  const TIER_CSS = ['', '#ff5a9c', '#8df03e', '#ff9d35', '#a673ff'];
  const picture = (path, size) => '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" aria-hidden="true"><path d="' + path + '" fill="currentColor" fill-rule="evenodd"/></svg>';

  // One colour per player slot: css for the page, linear light for the board.
  const COLOURS = ['#ffb13d', '#4fd0ff', '#ff6f9f', '#8be35a', '#b58cff', '#ff7a45', '#3fe0b0', '#ffe45c',
    '#6f9bff', '#ff9bd8', '#c3f25e', '#ff5757', '#5ff0ee', '#e0b48a', '#d678ff', '#e8f0f6'].map((css) => ({
    css, light: [1, 3, 5].map((i) => Math.pow(parseInt(css.slice(i, i + 2), 16) / 255, 2.2)),
  }));

  const board = TD.createBoard();
  const session = new TD.Session(board);
  const rig = new TD.CameraRig(board);
  let renderer = null;
  let atHome = true, hover = null;
  let dirty = false, lastSent = 0, lastChoice = -10, lastPing = -10;
  let waitingPings = [];
  let waitingOrders = [], lastOrder = -10; // things done to units, on their way to the host
  let wantsLink = false; // show the share sheet once the room opens

  let myName = 'Player';
  try { myName = TD.Session.cleanName(localStorage.getItem(NAME_KEY)); } catch (e) { /* private browsing */ }
  $('name').value = myName === 'Player' ? '' : myName;

  // ---- people and rooms ----------------------------------------------------
  const room = new TD.Room({
    open(peers) {
      const tile = myTile(0);
      session.clear();
      if (!room.hosting) for (const peer of peers) session.add(peer.id, peer.name);
      session.add(room.me, myName);
      if (room.hosting) for (const peer of peers) session.add(peer.id, peer.name);
      session.look(room.me, tile && [tile.c, tile.r]);
      // A host brings their units along; a guest gets the room's.
      // The same goes for a battle that is under way.
      if (!room.hosting) { session.restart(); session.sandbox = session.fast = session.auto = false; }
      session.sim.shots = '';
      waitingPings = []; waitingOrders = []; lastOrder = -10; dirty = true; lastChoice = clock();
      paused = false;
      startPlaying();
      TD.sound.hello();
      if (wantsLink) { if (!dialog.open) dialog.showModal(); }
      else {
        if (dialog.open) dialog.close();
        toast(peers.length ? "You're in! Gold and DP are shared, so spend them together." : "You're in. Nobody else is here yet.");
      }
      drawRooms('');
    },
    join(id, name) {
      session.add(id, name);
      dirty = true;
      toast(TD.Session.cleanName(name) + ' joined');
      TD.sound.hello();
      drawRooms();
    },
    leave(id, nowHosting) {
      const gone = session.players.get(id);
      session.remove(id);
      dirty = true;
      if (gone) toast(gone.name + ' left' + (nowHosting ? '. The room carries on from your screen.' : ''));
      drawRooms();
    },
    data(from, data) {
      const now = clock();
      if (room.hosting) {
        if (data.k !== 'input') return;
        if (!session.players.has(from)) session.add(from, data.name);
        session.rename(from, data.name);
        session.look(from, data.tile);
        let heard = false;
        if (Array.isArray(data.pings)) for (const spot of data.pings.slice(0, 4)) heard = session.ping(from, spot, now) || heard;
        if (heard) TD.sound.ping();
        let moved = false;
        if (Array.isArray(data.orders)) for (const row of data.orders.slice(0, 8)) moved = session.order(from, row) || moved;
        if (moved) TD.sound.turn();
        dirty = true;
      } else if (from === room.host && data.k === 'state') {
        const mine = session.players.get(room.me);
        const fresh = session.restore(data, now, now - lastChoice < 0.9 ? room.me : null,
          waitingOrders.length > 0 || now - lastOrder < 0.9);
        if (mine && !session.players.has(room.me)) session.players.set(room.me, mine);
        if (fresh) TD.sound.ping();
      } else return;
      drawRooms();
    },
    closed(wasOpen) {
      goSolo();
      const text = wasOpen
        ? 'The connection dropped. You can carry on alone, or join again.'
        : "Couldn't reach that room. Check your internet, or it may be full.";
      drawRooms(text);
      if (!dialog.open) toast(text);
    },
  });

  function myId() { return room.status === 'open' ? room.me : 0; }
  function myTile(id) { const p = session.players.get(id === undefined ? myId() : id); return p ? p.tile : null; }
  function mySlot() { const p = session.players.get(myId()); return p ? p.slot : 0; }
  function alone() { return room.status !== 'open'; }
  function hasSay() { return alone() || room.hosting; }

  function goSolo() {
    const mine = session.players.get(room.me) || session.players.get(0);
    const tile = mine && mine.tile;
    session.clear();
    session.add(0, myName);
    session.look(0, tile && [tile.c, tile.r]);
    waitingPings = [];
    waitingOrders = [];
  }

  function connect(code, makeLink) {
    wantsLink = makeLink;
    // Keep the chosen tile under id 0 so it survives moving between rooms.
    goSolo();
    room.open(code, myName);
    if (room.status === 'connecting') drawRooms(makeLink ? 'Making your room...' : 'Joining...');
  }

  // Runs about 15 times a second while in a room.
  function talk() {
    if (alone()) return;
    const now = clock();
    session.expire(now);
    // Browsers stop drawing a tab that is out of sight, but a host's battle must go on.
    if (document.hidden) { march(now, tempo(), 0); session.sim.events.length = 0; }
    if (room.hosting) {
      if (!dirty && session.sim.phase !== 'wave' && now - lastSent < 0.5) return;
      room.send(session.snapshot());
    } else {
      if (!dirty && !waitingPings.length && !waitingOrders.length && now - lastSent < 2) return;
      const tile = myTile();
      room.send({
        k: 'input', name: myName, tile: tile ? [tile.c, tile.r] : null,
        pings: waitingPings.splice(0, 4), orders: waitingOrders.splice(0, 8),
      });
    }
    dirty = false;
    lastSent = now;
  }
  setInterval(talk, 66);

  // ---- the battle ----------------------------------------------------------
  let best = 0;
  let spoiled = false; // the sandbox was used in this run, so it does not count as a best wave
  try { best = Math.max(0, Math.min(9999, parseInt(localStorage.getItem(BEST_KEY), 10) || 0)); } catch (e) { /* private browsing */ }

  // The battle's own clock, for everything drawn about it. It slows down and stops with the battle.
  const SLOWEST = 0.15, HITSTOP = 0.025;
  let beat = 0;
  let slow = 0; // eases to 1 while a unit is being carried, or one is chosen during a wave
  let hold = 0; // seconds still to stand still, after something huge breaks
  let paused = false;
  const popOpen = () => !$('menuPop').hidden || !$('legend').hidden;

  // How fast the battle runs right now. Alone it waits while paused, in the menu or while a window
  // is open, and slows while a unit is in hand. In a room nobody can hold up the others.
  function tempo() {
    if (alone() && (paused || atHome || book.open || dialog.open || popOpen())) return 0;
    return (alone() ? 1 - (1 - SLOWEST) * slow : 1) * (session.fast ? 2 : 1);
  }

  // Moves the battle on to now, standing still for the first `halt` seconds.
  let lastMarch = clock();
  function march(now, pace, halt) {
    const gone = Math.max(0, now - lastMarch);
    lastMarch = now;
    if (!pace) return;
    if (!hasSay()) session.advance(Math.min(gone, 1.2) * pace, true);
    else if (!alone()) session.advance(Math.min(gone, 1.2) * pace);
    else session.advance(Math.max(0, Math.min(gone, 0.1) - halt) * pace);
  }

  // Something only the one who decides may do. Everyone else asks for it and sees it when it happens.
  function command(...row) {
    if (hasSay()) { if (!session.order(myId(), row)) return false; dirty = true; }
    else if (!waitingOrders.some((other) => other[0] === row[0] && other[1] === row[1] && other[2] === row[2])) waitingOrders.push(row);
    return true;
  }
  const toBoard = () => canvas.focus({ preventScroll: true });
  let againAt = -10;
  function sendWave(what) {
    const now = clock();
    if (session.sim.phase === 'lost' && what === 'go') {
      // Trying again only clears the board. The doors wait for a second, separate press, and so does Auto-start.
      if (command('again')) {
        againAt = now;
        putAway();
        choose(null);
        announce('A fresh board! Place your units, then open wave 1.' + (session.auto ? ' Auto-start waits until you do.' : ''));
      }
    } else if (session.sim.phase !== 'wave' && now - againAt > 0.7) command(what);
    toBoard();
  }
  function pause(on) {
    paused = on && alone() && session.sim.phase === 'wave';
    toBoard();
  }
  function stopClock() {
    if (!story.done || session.sim.clockUsed || session.sim.phase !== 'wave') return;
    command('clock');
    toBoard();
  }
  function switchAuto() {
    command('auto', session.auto ? 0 : 1);
    if (hasSay()) toast(!session.auto ? 'Auto-start off. You open the doors.' : session.sim.wave && session.sim.phase !== 'lost' ? 'Auto-start on. The next wave comes 4 seconds after the last one.'
      : 'Auto-start on. It takes over once you have opened wave 1.');
    toBoard();
  }

  // Sound, shaking and messages for what just happened. The picture gets the same list. Waves and what is
  // new in them are announced at the top; everything that passes is a small toast low down, so a toast can
  // never push an announcement away.
  const told = new Set(); // tips said once
  const tip = (key, text, say) => { if (!told.has(key)) { told.add(key); (say || toast)(text); } };
  function hear(events) {
    const sim = session.sim, sound = TD.sound;
    const shake = (much) => { if (!calmQuery.matches) rig.bump(much); };
    let pops = 0, slams = 0;
    for (const event of events) {
      if (event.type === 'pop') {
        pops++;
        const huge = event.kind >= 3;
        if (event.kind === 1 && event.tier === 3) { sound.burst(); shake(0.004); } else sound.pop(event.tier, huge);
        if (huge && !calmQuery.matches) {
          shake(event.dead ? 0.02 : 0.009);
          if (TD.look.hitstop) hold = HITSTOP;
        }
      } else if (event.type === 'bolt') sound.bolt();
      else if (event.type === 'rail') sound.rail();
      else if (event.type === 'jab') sound.jab();
      else if (event.type === 'slam') { sound.slam(); slams++; }
      else if (event.type === 'lob') sound.lob();
      else if (event.type === 'blast') { sound.blast(); slams++; }
      else if (event.type === 'pulse') sound.pulse();
      else if (event.type === 'heal') sound.heal();
      else if (event.type === 'dew') sound.dew();
      else if (event.type === 'drive') { sound.drive(); shake(0.016); }
      else if (event.type === 'wound') sound.wound();
      else if (event.type === 'fall') {
        sound.fall();
        shake(0.012);
        const { name, redeploy } = UNITS[event.id] || UNITS[0];
        toast('Your ' + name + ' went down! The next one is ready in ' + redeploy + ' seconds.');
      } else if (event.type === 'clink') { sound.clink(); tip('clink', 'Clink! Doors stop bolts from the front, and iron stops them all. Use shells, slams or beams.'); }
      else if (event.type === 'slip') { sound.slip(); tip('slip', 'One slipped past! A lane unit only holds so many. Peel them earlier, or slow them down.'); }
      else if (event.type === 'clock') { sound.clock(); toast('The Sky Clock stops. So does everyone else.'); }
      else if (event.type === 'leak') {
        sound.leak();
        shake(event.kind >= 3 ? 0.022 : 0.008);
      } else if (event.type === 'open') {
        sound.breath();
        if (sim.wave === 1) spoiled = false;
        if (sim.show) { announce('A parade of 360! They only want to look at the star.'); continue; }
        if (!session.units.size) toast('Nobody is guarding the star! Drag a unit out of the row at the bottom.');
        if (sim.wave % 10 === 0) {
          sound.boss();
          banner('The Landlord is here', sim.wave === FINAL ? 'Two airships, and the last wave. Hold it and Tidewick is safe.' : 'His airship is packed with Doormen. Nobody can hold it, so shoot it down.');
        } else if (WAVE_TEXT[sim.wave]) announce(WAVE_TEXT[sim.wave]);
      } else if (event.type === 'clear') {
        paused = false;
        if (!sim.wave && !sim.show) { announce('The battle started over.'); continue; }
        if (sim.show) { sound.cleared(); announce('The parade went home.'); continue; }
        if (sim.wave > best && !spoiled && !session.sandbox) {
          best = sim.wave;
          try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* private browsing */ }
        }
        if (sim.wave === FINAL) {
          sound.won();
          banner('Tidewick holds!', 'All ' + FINAL + ' waves, and the star is still here. Freeplay starts whenever you like.');
        } else {
          sound.cleared();
          announce('Wave ' + sim.wave + ' held! The town pays you ' + TD.Sim.wavePay(sim.wave) + ' gold, and everyone is patched up.');
        }
      } else if (event.type === 'lost') {
        paused = false;
        sound.lost();
        shake(0.03);
        announce('They took the star, on wave ' + sim.wave + '. Try again with a fresh board!');
      }
    }
    if (session.sandbox) spoiled = true;
    // A slam into a crowd can just be felt.
    if (slams && pops >= 4) shake(Math.min(0.005, 0.0012 + pops * 0.0003));
  }

  // A chime when somebody's charge ring fills up.
  const fullRings = new Set();
  function watchRings() {
    for (const [tile, unit] of session.units) {
      if (unit.charge < 1) fullRings.delete(tile);
      else if (!fullRings.has(tile)) {
        fullRings.add(tile);
        TD.sound.full();
        tip('drive', 'Your ' + UNITS[unit.type].name + ' is charged! ' + (touchQuery.matches ? 'Tap' : 'Click') + ' its gold button at the bottom left, or the bolt over it.');
      }
    }
    for (const tile of fullRings) if (!session.unitAt(tile)) fullRings.delete(tile);
  }

  // A soft ping when somebody is nearly down. Once each, until they have been patched up a bit.
  const weak = new Set();
  function watchHealth() {
    const fight = session.sim.phase === 'wave';
    for (const [tile, unit] of session.units) {
      const share = unit.hp / TD.statsOf(unit.type, unit.level, tile).hp;
      if (!fight || share > TD.LOW_HP + 0.1) weak.delete(tile);
      else if (share < TD.LOW_HP && !weak.has(tile)) { weak.add(tile); TD.sound.alert(); }
    }
    for (const tile of weak) if (!session.unitAt(tile)) weak.delete(tile);
  }

  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const PAUSE_ICON = 'M5 3h5v18H5zM14 3h5v18h-5z', PLAY_ICON = 'M6 3l15 9-15 9z';
  let warShown = '', previewShown = '', doorsAhead = []; // doorsAhead: the gates the next wave comes out of
  function showWar() {
    const sim = session.sim, wave = sim.phase === 'wave', lost = sim.phase === 'lost', left = sim.left, purse = Math.floor(sim.purse);
    if (paused && !(wave && alone())) paused = false;
    const boss = sim.boss, share = boss ? Math.ceil(boss.share * 200) / 200 : 0, count = session.counting ? Math.ceil(session.countdown) : 0;
    const key = [sim.phase, sim.wave, sim.lives, left, sim.show, best, purse, session.units.size, session.cap, session.sandbox, session.fast, session.auto,
      paused, room.status, room.hosting, sim.clockUsed, story.done, boss && boss.name, share, count].join();
    if (key === warShown) return;
    warShown = key;
    document.body.classList.toggle('fighting', wave);
    setText($('warLives'), String(sim.lives));
    $('warLives').parentNode.classList.toggle('low', sim.lives <= 6);
    setText($('warCoins'), session.sandbox ? 'Free' : String(purse));
    setText($('warUnits'), session.units.size + (session.sandbox ? '' : '/' + session.cap) + ' units');
    const which = 'Wave ' + sim.wave + (sim.wave > FINAL ? ', freeplay' : '/' + FINAL);
    setText($('warWave'), lost ? 'The star is gone' : wave ? (sim.show ? 'Parade' : which) + ' · ' + (paused ? 'paused' : left + ' left')
      : sim.wave ? which + ' held' : 'Hold for ' + FINAL + ' waves');
    $('boss').hidden = !boss;
    $('preview').hidden = !!boss;
    if (boss) {
      setText($('bossName'), boss.name);
      $('bossBar').style.transform = 'scaleX(' + share + ')';
    }
    const next = lost ? 1 : sim.wave + 1, ahead = wave ? 'fight' : String(next);
    if (ahead !== previewShown) {
      previewShown = ahead;
      // The line stays as tall as it was while a wave is on, so the board does not jump.
      if (wave) $('preview').replaceChildren();
      else {
        const gates = board.ofKind('gate'), { kinds, traits } = TD.Sim.forecast(next);
        doorsAhead = TD.Sim.doorsOf(next).map((i) => gates[i]);
        const chipOf = (colour, path, text, title) => {
          const chip = document.createElement('span');
          chip.className = 'chip';
          chip.style.color = colour;
          chip.title = title;
          chip.innerHTML = picture(path, 16);
          chip.append(text);
          return chip;
        };
        const chips = kinds.map(({ kind, tier, count: many }) => chipOf(TIER_CSS[tier], FOES[kind], String(many),
          many + ' ' + TD.Sim.NAMES[kind] + (many === 1 ? '' : 's') + ', up to ' + tier + (tier === 1 ? ' layer' : ' layers')));
        for (const [flag, [name, css, path]] of Object.entries(TRAITS)) if (traits & flag) chips.push(chipOf(css, path, '', 'Some of them: ' + name));
        $('preview').replaceChildren('Next', ...chips);
      }
    }
    $('go').hidden = wave;
    const go = lost ? 'Try again' : 'Wave ' + (sim.wave + 1) + (count ? ' in ' + count : '');
    setText($('go').querySelector('span'), go);
    $('go').setAttribute('aria-label', lost ? 'Try again with a fresh board' : 'Start ' + go.toLowerCase());
    $('auto').setAttribute('aria-pressed', String(session.auto));
    const waits = session.auto && (lost || (!wave && !sim.wave));
    $('auto').classList.toggle('waits', waits);
    $('auto').title = waits ? 'Auto-start waits until you open wave 1 (N)' : 'Auto-start: the next wave comes by itself (N)';
    $('pause').hidden = !wave || !alone();
    $('pause').querySelector('path').setAttribute('d', paused ? PLAY_ICON : PAUSE_ICON);
    $('pause').setAttribute('aria-label', paused ? 'Go on' : 'Pause');
    $('pause').classList.toggle('main', paused);
    setText($('rate'), session.fast ? '2×' : '1×');
    $('rate').setAttribute('aria-pressed', String(session.fast));
    skyClock.hidden = !story.done || !wave || sim.clockUsed;
    $('parade').disabled = wave;
    $('sandbox').checked = session.sandbox;
    $('sandbox').disabled = !hasSay();
    $('restart').disabled = !hasSay();
    setText($('bestWave'), !hasSay() ? 'Only the host can restart.' : best ? 'Best wave held: ' + best : 'Alone, the battle waits for you.');
  }

  // ---- choosing tiles ------------------------------------------------------
  function choose(tile) {
    session.look(myId(), tile && [tile.c, tile.r]);
    lastChoice = clock(); dirty = true;
    if (!tile) return;
    if (!$('look').hidden) showLook(false, true); // the drawer may need that side
    TD.sound.hop(tile.height);
    if (story.find(tile, clock())) {
      TD.sound.page(story.done);
      showStoryCount();
      toast(story.done ? 'That was the last page. The Sky Clock is awake: once a run, it can stop everyone for 2 seconds.'
        : 'You found a page. ' + (story.total - story.count) + ' to go.');
    }
  }

  // ---- the story -----------------------------------------------------------
  function showStoryCount() { $('storyOpen').textContent = 'Story ' + story.count + '/' + story.total; }
  function openStory() {
    held.clear();
    putAway();
    popUp(null);
    story.fill($('pages'), $('storyNote'), board, $('talk'));
    if (!book.open) book.showModal();
    $('reading').scrollTop = 0;
  }

  // Pings are for showing other people something, so there are none when you play alone.
  function ping() {
    const tile = myTile(), now = clock();
    if (alone() || !tile || now - lastPing < 0.25) return;
    lastPing = now;
    if (hasSay()) {
      if (session.ping(myId(), [tile.c, tile.r], now)) TD.sound.ping();
      dirty = true;
    } else waitingPings.push([tile.c, tile.r]);
  }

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

  function turn(by) {
    const unit = chosenUnit();
    if (unit && order('turn', unit.tile, (unit.dir + by + 4) % 4)) TD.sound.turn();
  }
  function setAim(aim) {
    const unit = chosenUnit();
    if (unit && UNITS[unit.type].picks && unit.aim !== aim && order('aim', unit.tile, aim)) TD.sound.turn();
  }
  function changeAim(by) {
    const unit = chosenUnit(), all = TD.PRIORITY.length;
    if (unit) setAim((unit.aim + by + all) % all);
  }
  function upgrade(path) {
    const unit = chosenUnit(), tier = unit ? TD.nextTier(unit.level, path) : 0;
    if (!tier) { if (unit) TD.sound.no(); return; }
    const { cost } = UNITS[unit.type].paths[path].up[tier - 1];
    if (order('up', unit.tile, path * 4 + tier)) TD.sound.upgrade();
    else { TD.sound.no(); toast('That costs ' + cost + ' gold. Pop more layers first.'); }
  }
  function takeBack() {
    const unit = chosenUnit();
    if (!unit || !order('take', unit.tile)) return;
    TD.sound.take();
    choose(null);
  }
  function overdrive(unit) {
    if (!unit) return;
    if (unit.charge < 1) { toast('Not charged yet. Every hit fills it a little.'); return; }
    if (session.sim.phase !== 'wave') { toast('Save it for the wave!'); return; }
    // Out of the slow motion, to watch it land.
    if (command('drive', unit.tile.c, unit.tile.r) && alone() && chosenUnit() === unit) choose(null);
  }

  // ---- Overdrives along the bottom left --------------------------------------
  // One row of eight places, each with its own key and one unit: its ring sweeps round as the unit charges
  // up. A unit keeps its place, and so its key, for as long as it stands. When it leaves, the place stays
  // empty and the next unit gets it.
  const SKILL_KEYS = ['Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'KeyJ', 'KeyK', 'KeyM'];
  const crew = () => [...session.units.values()];
  const seats = SKILL_KEYS.map(() => null); // the tile of the unit in each place
  const seated = (i) => session.unitAt(seats[i]);
  function seatUnits() {
    seats.forEach((tile, i) => { if (tile && !session.unitAt(tile)) seats[i] = null; });
    for (const [tile, unit] of session.units) {
      if (seats.includes(tile)) continue;
      let free = seats.indexOf(null);
      // More units than places, which only a room or the sandbox can have: your own go before a friend's.
      // Whoever has no place still has the gold bolt and the drawer.
      if (free < 0 && !alone() && unit.slot === mySlot()) {
        for (let i = seats.length - 1; i >= 0 && free < 0; i--) if (seated(i).slot !== unit.slot) free = i;
      }
      if (free >= 0) seats[free] = tile;
    }
  }
  const skyClock = document.createElement('button');
  skyClock.type = 'button';
  skyClock.className = 'skill clock';
  skyClock.title = 'Sky Clock: once a run, everyone stops for 2 seconds';
  skyClock.setAttribute('aria-label', 'Sky Clock, stop everyone');
  skyClock.innerHTML = picture('M12 1a11 11 0 1 0 0 22a11 11 0 1 0 0-22zM12 4a8 8 0 1 1 0 16a8 8 0 1 1 0-16zM11 6h2v6l4 2-1 2-5-3z', 26) + '<kbd>Z</kbd>';
  skyClock.hidden = true;
  skyClock.addEventListener('click', stopClock);
  $('skills').append(skyClock);
  const skills = SKILL_KEYS.map((code, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'skill';
    button.hidden = true;
    button.innerHTML = '<span></span><kbd>' + code.slice(-1) + '</kbd>';
    button.addEventListener('click', () => { overdrive(seated(i)); toBoard(); });
    button.addEventListener('pointerenter', (event) => { const unit = seated(i); if (event.pointerType === 'mouse' && unit) hover = unit.tile; });
    button.addEventListener('pointerleave', () => { hover = null; });
    $('skills').insertBefore(button, skyClock); // the Sky Clock comes last, so it moves nobody when it appears
    return { button, face: button.firstElementChild, type: -1, key: '' };
  });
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
        skill.button.classList.remove('ready');
        skill.button.title = 'Empty. The next unit you place goes here.';
        skill.button.setAttribute('aria-label', 'Empty place for an Overdrive');
        return;
      }
      const { name, drive } = UNITS[unit.type];
      if (skill.type !== unit.type) { skill.type = unit.type; skill.face.innerHTML = picture(PICTURES[unit.type], 26); skill.button.title = name + ': ' + drive; }
      skill.button.classList.toggle('ready', full);
      skill.button.style.setProperty('--charge', percent + '%');
      skill.button.setAttribute('aria-label', name + ' Overdrive, ' + (full ? 'ready' : percent + ' percent charged'));
    });
  }

  // ---- placing a unit from the dock ------------------------------------------
  // Drag one over a tile and hold it there for a moment, or let go of it there: the wheel opens on that
  // tile. Then drag towards one of its four corners and let go to put the unit down facing that way.
  // Tapping a unit and then a tile works too, and a quick tap on the tile aims by itself. Letting go
  // anywhere it does not fit puts it back. Until the unit is down the battle nearly stands still (see
  // tempo), and a finger or the left button never moves the view.
  // carry: { type, dir, auto, tile, since, spot, pinned, near, pointer, fromX, fromY, moved }; auto is the
  // way it would face by itself, since is when it got to this tile, pinned means the wheel is open, near
  // that the pointer has been close to it since it was pressed, and pointer is null while nothing is pressed.
  let carry = null;
  const DWELL = 0.3, LET_GO = 2.3; // seconds over a tile until the wheel opens; tiles away until it closes again
  const freeFor = (type, tile) => TD.fits(type, tile) && !session.unitAt(tile);
  const freshStats = (type, tile) => TD.statsOf(type, 0, tile);

  const dock = UNITS.map((unit, type) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cut unit';
    button.title = unit.name + ', ' + unit.role + ' (' + unit.badge + '). ' + unit.say;
    button.innerHTML = '<span class="role">' + picture(CLASSES[type], 17) + '</span><kbd>' + (type + 1) + '</kbd><span class="cost">' + unit.cost + '</span>'
      + picture(PICTURES[type], 34) + '<b>' + unit.name + '</b><span class="cool" hidden></span>';
    $('dock').append(button);
    return { button, cost: button.querySelector('.cost'), cool: button.querySelector('.cool') };
  });
  let dockShown = '', dpShown = '';
  function showDock() {
    const slot = mySlot(), sim = session.sim, dp = Math.floor(sim.dp + 1e-6);
    // The number, and the thin white line that fills up once per DP.
    const most = sim.phase === 'wave' && !sim.show ? TD.Sim.DP_MOST : TD.Sim.DP_REST, resting = session.sandbox || sim.phase === 'lost' || sim.dp >= most;
    const line = resting ? 1 : Math.round((sim.dp - dp) * 60) / 60, now = [dp, line, resting, session.sandbox].join();
    if (now !== dpShown) {
      dpShown = now;
      setText($('dp'), session.sandbox ? 'Free' : String(dp));
      $('dpTick').classList.toggle('idle', resting);
      $('dpTick').firstElementChild.style.transform = 'scaleX(' + Math.max(0, line).toFixed(3) + ')';
    }
    const waits = UNITS.map((unit, type) => session.waitFor(slot, type));
    const key = [carry ? carry.type : -1, session.sandbox, UNITS.map((u, type) => session.snag(slot, type)), waits.map((left) => Math.round(left * 12))].join();
    if (key === dockShown) return;
    dockShown = key;
    dock.forEach(({ button, cost, cool }, type) => {
      const left = waits[type];
      button.setAttribute('aria-pressed', String(!!carry && carry.type === type));
      button.classList.toggle('poor', !!session.snag(slot, type));
      setText(cost, session.sandbox ? '0' : String(UNITS[type].cost));
      cool.hidden = !left;
      if (!left) return;
      cool.style.setProperty('--done', Math.max(0, 100 - left / UNITS[type].redeploy * 100).toFixed(1) + '%');
      setText(cool, String(Math.ceil(left)));
    });
  }

  function whyNot(type) {
    const slot = mySlot(), snag = session.snag(slot, type), { name, cost } = UNITS[type];
    return snag === 'full' ? 'All ' + session.cap + ' places are taken. Retreat somebody first.'
      : snag === 'wait' ? 'The next ' + name + ' is ready in ' + Math.ceil(session.waitFor(slot, type)) + ' seconds.'
        : snag === 'cost' ? 'A ' + name + ' costs ' + cost + ' DP. You have ' + Math.floor(session.sim.dp) + ', and it fills up by itself.' : '';
  }
  function putAway() { carry = null; }
  function pickUp(type, pointer, x, y) {
    if (atHome || !renderer) return;
    const why = whyNot(type);
    if (why) { TD.sound.no(); toast(why); return; }
    carry = { type, dir: 0, auto: 0, tile: null, since: 0, spot: null, pinned: false, near: false, pointer, fromX: x, fromY: y, moved: false };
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
    if (freeFor(carry.type, tile)) carry.dir = carry.auto = board.bestFacing(tile, freshStats(carry.type, tile));
  }
  // Follows the pointer. Only the board itself counts, not the panels over it.
  function carryTo(x, y) {
    const { origin, dir } = rig.ray(x, y);
    const t = dir[1] < -0.05 ? (0.75 - origin[1]) / dir[1] : 0;
    carry.spot = t > 0 ? [0, 1, 2].map((i) => origin[i] + dir[i] * t) : null;
    carryOver(document.elementFromPoint(x, y) === canvas ? board.raycast(origin, dir) : null);
  }
  // Faces the pinned unit towards the pointer, or its own way while that is still on the tile.
  // Returns how far away the pointer is, in tiles.
  function aimAt(x, y) {
    const { c, r, height } = carry.tile, up = height + 0.1, middle = rig.project([c + 0.5, up, r + 0.5]);
    if (!middle) return 0;
    const dx = x - middle[0], dy = y - middle[1], far = Math.hypot(dx, dy);
    let dir = carry.auto, most = -Infinity, near = Infinity;
    TD.DIRS.forEach(([ax, az], i) => {
      const end = rig.project([c + 0.5 + ax, up, r + 0.5 + az]);
      if (!end) return;
      const ex = end[0] - middle[0], ey = end[1] - middle[1], length = Math.hypot(ex, ey) || 1, along = (dx * ex + dy * ey) / length;
      near = Math.min(near, length);
      if (along > most) { most = along; dir = i; }
    });
    if (far < Math.max(18, near * 0.5)) dir = carry.auto;
    if (dir !== carry.dir) { carry.dir = dir; TD.sound.turn(); }
    return far / Math.max(near, 30);
  }
  function missed() {
    const { type, tile } = carry;
    TD.sound.no();
    toast(session.unitAt(tile) ? 'Somebody is already standing there.' : 'A ' + UNITS[type].name + ' needs ' + UNITS[type].needs + '.');
  }
  // Puts it down where it is, facing the way it faces.
  function deploy() {
    const { type, tile, dir } = carry;
    if (!freeFor(type, tile)) { missed(); return; }
    const why = whyNot(type);
    putAway();
    if (why || !order('place', tile, dir, type)) { TD.sound.no(); if (why) toast(why); return; }
    if (myTile()) choose(null);
    TD.sound.place();
  }
  // The pointer that holds the unit moves: aims while the wheel is open, or takes the unit along. Dragging
  // well away from the wheel closes it, to pick another tile.
  function dragCarry(x, y) {
    carry.moved = true;
    if (carry.pinned) {
      if (aimAt(x, y) < LET_GO) { carry.near = true; return; }
      if (!carry.near) return; // pressed far from an open wheel: only pointing the way
      carry.pinned = carry.near = false;
      carry.tile = null;
    }
    carryTo(x, y);
  }
  // ... and lets go: down it goes, or the wheel opens, or it is put back.
  function dropCarry() {
    carry.pointer = null;
    if (carry.pinned) {
      deploy();
      if (carry) putAway();
    } else if (freeFor(carry.type, carry.tile)) {
      carry.pinned = true;
      TD.sound.turn();
      tip('aim', touchQuery.matches ? 'Now drag the way it should face, or just tap.' : 'Now point the way it should face and click. Click the tile itself to let it choose.');
    } else {
      if (carry.tile) missed();
      putAway();
    }
  }
  // Picked up without dragging: with the keyboard, or by a tap.
  function pickUpByKey(type) {
    if (carry && carry.type === type) { putAway(); return; }
    const start = myTile();
    pickUp(type, null, 0, 0);
    if (!carry) return;
    // Somewhere useful to begin: the chosen tile, the middle of a lane, or the first tile that covers some lane.
    const free = board.tiles.filter((tile) => freeFor(type, tile));
    const useful = UNITS[type].base.block ? free.find((tile) => tile.toGoal === 8)
      : free.find((tile) => board.reach(tile, board.bestFacing(tile, freshStats(type, tile)), freshStats(type, tile)).some((t) => t.kind === 'lane'));
    carryOver(freeFor(type, start) ? start : useful || free[0] || null);
    if (start) choose(null);
    tip('keys', 'Arrows move it, R turns it, F puts it down. Or use the mouse: press a tile and drag to aim.');
    toBoard();
  }

  dock.forEach(({ button }, type) => {
    // A finger hides what is under it, so a touched unit hangs a little above it.
    const above = (event) => event.clientY - (event.pointerType === 'mouse' ? 0 : 48);
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      if (carry) { const same = carry.type === type; putAway(); if (same) return; }
      try { button.setPointerCapture(event.pointerId); } catch (e) { /* pointer already gone */ }
      pickUp(type, event.pointerId, event.clientX, event.clientY);
      if (carry && myTile()) choose(null);
    });
    button.addEventListener('pointermove', (event) => {
      if (!carry || carry.pointer !== event.pointerId) return;
      const x = event.clientX, y = above(event);
      if (!carry.moved && Math.hypot(x - carry.fromX, event.clientY - carry.fromY) < 10) return;
      dragCarry(x, y);
    });
    button.addEventListener('pointerup', (event) => {
      if (!carry || carry.pointer !== event.pointerId) return;
      if (carry.moved) dropCarry();
      else {
        carry.pointer = null; // only tapped: it waits for a tile
        tip('press', 'Press a lit tile, drag to aim, and let go. A quick tap aims for you.');
      }
      toBoard();
    });
    button.addEventListener('pointercancel', (event) => { if (carry && carry.pointer === event.pointerId) putAway(); });
    button.addEventListener('click', (event) => { if (event.detail === 0) pickUpByKey(type); }); // Enter or Space on the button
    button.addEventListener('contextmenu', (event) => event.preventDefault());
    button.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') dockHover = type; });
    button.addEventListener('pointerleave', () => { if (dockHover === type) dockHover = -1; });
    button.addEventListener('focus', () => { if (button.matches(':focus-visible')) dockHover = type; });
    button.addEventListener('blur', () => { if (dockHover === type) dockHover = -1; });
  });

  // The wheel: a diamond in four pieces that lies flat over the tile, one piece for each way to face.
  const wheel = TD.DIRS.map(() => ['', 'tip'].map((name) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    if (name) path.setAttribute('class', name);
    $('wheel').append(path);
    return path;
  }));
  function drawWheel() {
    const open = !!carry && carry.pinned && freeFor(carry.type, carry.tile);
    if ($('wheel').hasAttribute('hidden') !== !open) $('wheel').toggleAttribute('hidden', !open);
    if (!open) return;
    const { c, r, height } = carry.tile, OUT = 1.42, IN = 0.5;
    TD.DIRS.forEach(([dx, dz], i) => {
      const [nx, nz] = TD.DIRS[(i + 1) % 4], pop = i === carry.dir ? 1.08 : 1;
      // along the way it faces, and sideways, in tiles
      const spot = (along, side) => {
        const at = rig.project([c + 0.5 + (dx * along + nx * side) * pop, height + 0.08, r + 0.5 + (dz * along + nz * side) * pop]);
        return at ? at[0].toFixed(1) + ' ' + at[1].toFixed(1) : '0 0';
      };
      const shape = (...points) => 'M' + points.map(([along, side]) => spot(along, side)).join('L') + 'Z', gap = 0.03;
      const [wedge, arrow] = wheel[i];
      wedge.setAttribute('d', shape([OUT, 0], [OUT / 2 + gap, OUT / 2 - gap], [IN / 2 + gap, IN / 2 - gap], [IN + gap, 0], [IN / 2 + gap, gap - IN / 2], [OUT / 2 + gap, gap - OUT / 2]));
      arrow.setAttribute('d', shape([1.14, 0], [0.86, 0.17], [0.92, 0], [0.86, -0.17]));
      for (const path of [wedge, arrow]) path.classList.toggle('on', i === carry.dir);
    });
  }

  // ---- the perk pill ---------------------------------------------------------
  // One line that says what a district does for a unit: over the tile it would stand on, or over the
  // dock, naming the district that suits it, while it is not over the board yet.
  let dockHover = -1;
  let pillShown = '', pillHalf = 0;
  const homeOf = UNITS.map((unit, type) => board.tiles.find((tile) => tile.zone === unit.home && TD.fits(type, tile)));
  function showPill() {
    const pill = $('perk'), type = carry ? carry.type : dockHover;
    let tile = null, at = null, lead = '';
    if (!atHome && type >= 0) {
      if (carry && carry.tile) {
        tile = carry.tile;
        if (freeFor(type, tile)) at = rig.project([tile.c + 0.5, tile.height + 1.45, tile.r + 0.5]);
      } else if (carry || !document.body.classList.contains('panelled')) {
        const box = dock[type].button.getBoundingClientRect();
        tile = homeOf[type];
        lead = 'Bonus: ';
        if (box.height && tile) at = [box.left + box.width / 2, innerHeight - floorUp - 4];
      }
    }
    const key = at ? [type, tile.zone, tile.kind, lead].join() : '';
    if (key !== pillShown) {
      pillShown = key;
      pill.hidden = !at;
      if (at) {
        const perk = TD.perkOf(type, tile), { name, css } = story.district(tile);
        pill.classList.toggle('idle', !perk.helps);
        pill.firstElementChild.textContent = lead + perk.text;
        pill.lastElementChild.textContent = ' · ' + name.replace(/^The /, '');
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
  // Opens for a chosen unit, with everything that can be done to it, and between waves for any other
  // tile, to say what it is or to read a page of the story.
  const drawer = $('drawer'), ups = [$('up0'), $('up1')];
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
    const { stats, note } = TD.badgesOf(unit.type, TD.statsOf(unit.type, unit.level, unit.tile)), perk = TD.perkOf(unit.type, unit.tile);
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
    if (perk.helps) out.push(make('stat bonus', perk.text, story.district(unit.tile).name + ': ' + story.district(unit.tile).perk));
    out.push(make('note', note));
    return out;
  }

  // One upgrade path: its name, three pips, and the next tier with its price.
  function fillPath(unit, path) {
    const button = ups[path], { name, up } = UNITS[unit.type].paths[path], got = TD.pathsOf(unit.level)[path], tier = TD.nextTier(unit.level, path);
    const next = tier && up[tier - 1], shut = !tier && got < 3; // the other path took the last tier
    button.querySelector('em').textContent = name;
    button.querySelectorAll('.pips i').forEach((pip, i) => { pip.classList.toggle('on', i < got); pip.classList.toggle('shut', shut && i >= got); });
    button.querySelector('.price').textContent = next ? (session.sandbox ? 'Free' : next.cost) : '';
    button.querySelector('b').textContent = next ? next.name : got ? up[got - 1].name : name;
    button.querySelector('small').textContent = next ? next.say : shut ? 'Only one path can have all 3' : 'All 3 bought';
    button.classList.toggle('done', !next);
    button.classList.toggle('poor', !!next && !session.affords(next.cost));
    button.setAttribute('aria-disabled', String(!next));
    button.title = next ? (path ? 'I' : 'U') : '';
  }

  let drawerShown = '';
  function showDrawer() {
    const fight = session.sim.phase === 'wave', tile = carry ? null : myTile(), unit = session.unitAt(tile);
    const page = tile && !unit ? story.pageAt(tile) : null, open = !atHome && !!tile && (!!unit || !fight);
    // The camera stays where the player left it. It only leans in to read a story page.
    rig.inspect(open && page ? tile : null);
    if (drawer.hidden === open) drawer.hidden = !open;
    if (!open) { drawerShown = ''; return; }
    if (unit) {
      const most = TD.statsOf(unit.type, unit.level, tile).hp, full = unit.charge >= 1;
      setText($('unitHp'), Math.ceil(unit.hp) + '/' + most);
      setText($('unitPops'), String(unit.pops));
      setText($('drive').querySelector('span'), full ? 'Overdrive!' : 'Overdrive ' + Math.floor(unit.charge * 100) + '%');
      $('drive').classList.toggle('main', full);
      $('drive').style.setProperty('--charge', Math.floor(unit.charge * 100) + '%');
    }
    const key = [tile.c, tile.r, fight, room.status, session.sandbox,
      unit ? [unit.type, unit.level, unit.aim, unit.paid, ...[0, 1].map((path) => {
        const tier = TD.nextTier(unit.level, path);
        return tier && session.affords(UNITS[unit.type].paths[path].up[tier - 1].cost);
      })].join() : ''].join('|');
    if (key === drawerShown) return;
    drawerShown = key;

    const district = story.district(tile);
    $('unitBar').hidden = !unit;
    $('placeInfo').hidden = !!unit;
    $('ping').hidden = alone();
    $('tilePlace').style.color = unit ? '' : district.css;
    if (!unit) {
      const words = TILE_TEXT[tile.kind], plain = typeof words === 'string', spot = ' ' + String.fromCharCode(65 + tile.c) + (tile.r + 1);
      $('unitIcon').replaceChildren();
      $('tileName').textContent = (page ? page.title : plain ? words : words[0]) + spot;
      $('tilePlace').textContent = district.name;
      $('tileStory').textContent = page ? page.text : '';
      $('tileText').textContent = plain ? 'Free for a ' + TD.fitting(tile).map((u) => u.name).join(', ').replace(/, ([^,]*)$/, ' or $1') + '.' : page ? '' : words[1];
      $('tilePerk').textContent = plain || (tile.kind === 'lane' && tile.zone > 2) ? district.perk : '';
      return;
    }
    const { name, role, picks, drive } = UNITS[unit.type];
    $('unitIcon').innerHTML = picture(PICTURES[unit.type], 28);
    $('tileName').textContent = name;
    $('tilePlace').textContent = role + ' · ' + TD.pathsOf(unit.level).join('-');
    $('tileStats').replaceChildren(...badgesFor(unit));
    $('cycler').classList.toggle('still', !picks);
    $('aimNote').textContent = picks ? '' : unit.type === TD.TYPE.stargazer ? 'Heals whoever is worst off' : 'Hits whoever it holds';
    aims.forEach((button, i) => button.setAttribute('aria-pressed', String(!!picks && unit.aim === i)));
    ups.forEach((button, path) => fillPath(unit, path));
    $('drive').title = 'Overdrive: ' + drive;
    const gold = session.goldBack(unit), dp = session.dpBack(unit);
    $('take').querySelector('span').textContent = 'Retreat' + (dp ? ', +' + dp + ' DP' : '') + (gold ? ' +' + gold + ' gold' : '');
  }

  // The drawer sits on the side of the screen its tile is not on, and changes sides if the tile is
  // moved under it. On an upright phone it is a sheet: along the bottom, or along the top for low tiles.
  let placedFor = null, placeAgain = 0;
  function placeDrawer(now) {
    if (drawer.hidden) {
      placedFor = null;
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
      const skills = Math.max(12, up($('skills'))); // after --squad, which they may stand on
      tell('--skills', skills);
      floorUp = sheeted && low ? up(drawer) : Math.max(squad, skills);
      tell('--floor', floorUp);
    }
    // On a wide screen the units sit in the empty corner beside the board, so only a sliver is kept free,
    // and a bit more on a squarer one, where the board's front corner would reach under them.
    const tall = innerHeight > innerWidth, top = atHome ? 0 : bar;
    const bottom = atHome ? 0 : tall ? squad + (innerWidth <= 900 ? 64 : 0) : innerWidth < innerHeight * 1.7 ? 60 : 14;
    if (rig.pad.top === top && rig.pad.bottom === bottom) return;
    rig.pad = { top, bottom };
    rig.resize(rig.w, rig.h);
    frameView();
  }
  if (window.ResizeObserver) { const watch = new ResizeObserver(measure); for (const id of ['top', 'squad', 'skills']) watch.observe($(id)); }

  // ---- screens -------------------------------------------------------------
  // Three places for words: announce() at the top for waves and what is new in them, banner() in the
  // middle for the big moments, toast() small and low down for errors, hints and everything that passes.
  let toastTimer = 0;
  const news = { el: $('news'), left: 0 }, big = { el: $('banner'), left: 0 }; // left: seconds still to show
  function announce(text) {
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
    const covered = dialog.open || book.open || (innerWidth <= 640 && document.body.classList.contains('panelled'));
    for (const words of [news, big]) {
      if (atHome) words.left = 0;
      if (words.left > 0 && !covered) words.left -= seconds;
      words.el.classList.toggle('show', words.left > 0 && !covered);
    }
  }
  function toast(text) {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600 + text.length * 28);
  }

  // The menu and the legend: one at a time, or null for neither. Opening one closes the Look panel
  // and the drawer too, and opening those closes these (see showLook).
  let restartAsked = false;
  const markPanels = () => document.body.classList.toggle('panelled', popOpen() || !$('look').hidden);
  function popUp(id) {
    if (id) { showLook(false, true); if (myTile()) choose(null); }
    $('menuPop').hidden = id !== 'menuPop';
    $('legend').hidden = id !== 'legend';
    markPanels();
    $('menu').setAttribute('aria-expanded', String(id === 'menuPop'));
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
    else if (!session.units.size && alone()) tip('start', 'Drag a Lamplighter onto the lane to hold them up, and a Lookout onto high ground to shoot.', announce);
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

  let roomsShown = '';
  function drawRooms(note) {
    if (note !== undefined) $('roomNote').textContent = note;
    const open = room.status === 'open', busy = room.status === 'connecting';
    const people = open ? [...session.players.values()] : [];
    const label = open ? 'Room ' + room.code + ' (' + people.length + ')' : 'Online';
    const key = room.status + label + people.map((p) => p.id + p.name + p.slot).join('|');
    if (key === roomsShown) return;
    roomsShown = key;
    $('online').textContent = open ? 'Room (' + people.length + ')' : label;
    $('homeOnline').textContent = label;
    $('outside').hidden = open;
    $('inside').hidden = !open;
    for (const id of ['make', 'join', 'code']) $(id).disabled = busy;
    $('closeRooms').textContent = atHome ? 'Back' : 'Back to the board';
    if (!open) return;
    $('roomCode').textContent = room.code;
    $('link').value = roomLink();
    $('people').replaceChildren(...people.map((p) => {
      const li = document.createElement('li');
      li.textContent = p.name + (p.id === room.me ? ' (you)' : '');
      li.style.setProperty('--who', COLOURS[p.slot].css);
      return li;
    }));
  }

  function openRooms() {
    held.clear();
    putAway();
    popUp(null);
    $('closeRooms').textContent = atHome ? 'Back' : 'Back to the board';
    if (room.status === 'idle') $('roomNote').textContent = '';
    drawRooms();
    if (!dialog.open) dialog.showModal();
  }

  $('play').addEventListener('click', startPlaying);
  $('homeOnline').addEventListener('click', openRooms);
  $('online').addEventListener('click', openRooms);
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
    paused = false; dirty = true;
    popUp(null);
    choose(null);
    announce('A clean board. Hold for ' + FINAL + ' waves!');
    toBoard();
  });
  $('toTitle').addEventListener('click', goHome);
  $('legendOpen').addEventListener('click', () => popUp('legend'));
  $('legendClose').addEventListener('click', () => { popUp(null); toBoard(); });
  for (const el of document.querySelectorAll('[data-foe]')) el.innerHTML = picture(FOES[el.dataset.foe], 24);
  for (const el of document.querySelectorAll('[data-trait]')) { const [, css, path] = TRAITS[el.dataset.trait]; el.innerHTML = picture(path, 24); el.style.color = css; }

  for (const [id, act] of [['ping', ping], ['aimPrev', () => changeAim(-1)], ['aimNext', () => changeAim(1)], ['turnLeft', () => turn(-1)], ['turnRight', () => turn(1)],
    ['take', takeBack], ['drive', () => overdrive(chosenUnit())], ['up0', () => upgrade(0)], ['up1', () => upgrade(1)], ['drawerClose', () => choose(null)],
    ['pause', () => pause(!paused)], ['rate', () => command('fast', session.fast ? 0 : 1)], ['auto', switchAuto]]) {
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
  $('go').addEventListener('click', () => sendWave('go'));
  $('parade').addEventListener('click', () => sendWave('show'));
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
  const showSound = () => {
    $('sound').textContent = TD.sound.on ? 'Sound on' : 'Sound off';
    $('sound').setAttribute('aria-pressed', String(TD.sound.on));
  };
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
    link.select();
    let copied = false;
    try { await navigator.clipboard.writeText(link.value); copied = true; } catch (e) {
      try { copied = document.execCommand('copy'); } catch (e2) { /* select it by hand */ }
    }
    $('roomNote').textContent = copied ? 'Link copied. Send it to your friends.' : 'Press and hold the link to copy it.';
  });
  $('leave').addEventListener('click', () => {
    room.leave();
    goSolo();
    drawRooms('You left the room.');
  });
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
  const tileUnder = (event) => {
    // A loose page floats well above its tile, so it can be tapped itself, and so can a tall unit.
    const raised = new Map([...session.units.keys()].map((tile) => [tile, 1.05]));
    let best = null, near = 20;
    for (const { tile, age } of renderer ? story.loose(board, clock()) : []) {
      if (age < 0) raised.set(tile, TD.clearOf(tile) + 0.26);
      const spot = age < 0 && rig.project(renderer.pageSpot(tile));
      const gap = spot ? Math.hypot(spot[0] - event.clientX, spot[1] - event.clientY) : Infinity;
      if (gap < near) { near = gap; best = tile; }
    }
    if (best) return best;
    const { origin, dir } = rig.ray(event.clientX, event.clientY);
    return board.raycast(origin, dir, raised);
  };
  // The charged unit whose gold bolt is under the pointer.
  const boltUnder = (event) => {
    let best = null, near = Infinity;
    for (const unit of renderer ? session.units.values() : []) {
      if (unit.charge < 1) continue;
      const { spot, half } = renderer.badgeAt(unit.tile), at = rig.project(spot);
      const gap = at ? Math.hypot(at[0] - event.clientX, at[1] - event.clientY) : Infinity;
      if (gap < Math.max(22, half) && gap < near) { near = gap; best = unit; }
    }
    return best;
  };

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    if (atHome) return;
    toBoard();
    popUp(null);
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
        carry.near = aimAt(x, y) < LET_GO;
        if (!carry.near && !board.raycast(origin, dir)) putAway(); // well beside the board
      } else {
        carryTo(x, y);
        carry.pinned = carry.near = freeFor(carry.type, carry.tile);
        if (carry.pinned) aimAt(x, y);
      }
      if (carry) { carry.pointer = event.pointerId; carry.moved = false; }
    }
    pointers.set(event.pointerId, { x, y, sx: x, sy: y, button: event.button, moved: false, spent });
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
      if (event.pointerType !== 'mouse') return;
      const ready = carry ? null : boltUnder(event);
      canvas.classList.toggle('pointing', !!ready);
      if (!carry) hover = ready ? ready.tile : tileUnder(event);
      else if (carry.pointer === null) { if (carry.pinned) aimAt(event.clientX, event.clientY); else carryTo(event.clientX, event.clientY); }
      return;
    }
    if (carry && carry.pointer === event.pointerId) {
      p.x = event.clientX; p.y = event.clientY;
      dragCarry(p.x, p.y);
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
      if (tapped) dropCarry(); else { carry.pointer = null; carry.pinned = false; }
      return;
    }
    if (!p || !tapped || p.moved || p.spent || atHome) return;
    if (carry) { putAway(); return; } // a click with the other button puts it back
    if (p.button !== 0) return;
    const ready = boltUnder(event);
    if (ready) { canvas.classList.remove('pointing'); overdrive(ready); return; }
    const tile = tileUnder(event), unit = session.unitAt(tile), again = !!tile && tile === myTile();
    if (!again) choose(tile);
    else if (!unit && !alone()) ping();
    else choose(null); // tapping it again closes its drawer
  }
  canvas.addEventListener('pointerup', (event) => release(event, true));
  canvas.addEventListener('pointercancel', (event) => release(event, false));
  canvas.addEventListener('pointerleave', () => { hover = null; canvas.classList.remove('pointing'); });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    if (atHome) return;
    const amount = Math.max(-240, Math.min(240, event.deltaY * (event.deltaMode === 1 ? 24 : 1)));
    rig.zoomBy(Math.exp(amount * 0.0014), event.clientX, event.clientY);
  }, { passive: false });

  // ---- keyboard ------------------------------------------------------------
  const held = new Set();
  // The board sits corner-on, so each arrow follows a board edge.
  const ARROWS = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] };
  const ONCE = { // keys that do one thing when pressed, and nothing more while held
    KeyG: () => sendWave('go'), KeyN: () => switchAuto(),
    KeyF: () => {
      if (carry) { deploy(); return; }
      const tile = myTile(), type = UNITS.findIndex((unit, i) => freeFor(i, tile));
      if (type >= 0) pickUpByKey(type);
    },
    KeyT: () => changeAim(1), KeyB: () => openStory(), KeyL: () => showLook($('look').hidden),
    KeyU: () => upgrade(0), KeyI: () => upgrade(1), KeyP: () => pause(!paused), KeyZ: () => stopClock(),
    KeyV: () => command('fast', session.fast ? 0 : 1),
    KeyX: () => { if (carry) putAway(); else takeBack(); }, Delete: () => takeBack(),
  };
  UNITS.forEach((unit, type) => { ONCE['Digit' + (type + 1)] = () => pickUpByKey(type); });
  SKILL_KEYS.forEach((code, i) => { ONCE[code] = () => overdrive(seated(i)); });
  addEventListener('keydown', (event) => {
    if (atHome || dialog.open || book.open || event.ctrlKey || event.metaKey || event.altKey) return;
    const from = event.target instanceof Element ? event.target : null;
    // In the Look panel the keys belong to its sliders.
    if (from && from.closest('#look')) {
      if (event.code === 'Escape') showLook(false);
      return;
    }
    if (event.code === 'Escape') {
      if (popOpen()) { popUp(null); toBoard(); }
      else if (carry) putAway();
      else choose(null);
      event.preventDefault();
      return;
    }
    if (popOpen() && event.code !== 'KeyL') return; // L swaps the menu for the Look panel
    const unit = carry ? null : chosenUnit();
    if (event.code === 'KeyE' && unit) { if (!event.repeat) overdrive(unit); }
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
      if (carry) { carry.dir = (carry.dir + by + 4) % 4; TD.sound.turn(); } else turn(by);
    } else if (ONCE[event.code]) { if (!event.repeat) ONCE[event.code](); }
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
  function drawTags() {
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
        tag.style.color = COLOURS[p.slot].css;
        tag.style.transform = 'translate(' + at[0].toFixed(1) + 'px,' + at[1].toFixed(1) + 'px) translate(-50%,-100%)';
      }
    }
    for (const [id, tag] of tags) if (!live.has(id)) { tag.remove(); tags.delete(id); }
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
    // The small counter: when switched on, and always while the parade is out. It is in the top bar and over
    // the units; style.css shows whichever there is room for.
    const brief = rate + ' fps · ' + (renderer ? renderer.drawCalls : 0) + ' draws · ' + crowd + (crowd === 1 ? ' enemy' : ' enemies') + (steady.grade ? ' · lite' : '');
    for (const el of document.querySelectorAll('.counter')) {
      el.hidden = !(TD.look.counter || (session.sim.show && session.sim.phase === 'wave'));
      el.textContent = brief;
    }
    frames = 0; spent = 0;
  }

  function cannotDraw(error) {
    console.warn('The 3D board could not start.', error);
    renderer = null;
    if (!atHome) goHome();
    if (dialog.open) dialog.close();
    if (book.open) book.close();
    room.leave();
    $('pitch').textContent = "This browser can't draw the 3D board. Try the newest Chrome, Edge, Firefox or Safari.";
    $('play').disabled = true;
    $('homeOnline').disabled = true;
  }

  let last = performance.now();
  function frame(stamp) {
    requestAnimationFrame(frame);
    const ms = Math.max(0, stamp - last);
    last = stamp;
    if (!renderer) return;
    watchSpeed(ms);
    const dt = Math.min(ms / 1000, 0.05), now = clock();
    panWithKeys(dt);
    rig.update(dt, now);
    session.expire(now);
    // Everything about the battle moves by `step`: slower while a unit is in hand or chosen, faster at
    // 2x, and not at all when paused or for the blink after a Bailiff breaks. In a room only the picture blinks.
    const holding = !!carry || (session.sim.phase === 'wave' && !!chosenUnit());
    slow += ((holding ? 1 : 0) - slow) * (1 - Math.exp(-dt * 14));
    const pace = tempo(), halt = Math.min(hold, dt);
    hold -= halt;
    const step = (dt - halt) * pace;
    beat += step;
    march(now, pace, halt);
    const events = session.sim.events.splice(0);
    if (alone()) session.sim.shots = ''; // nobody to tell
    hear(events);
    watchRings();
    watchHealth();
    if (carry && !freeFor(carry.type, carry.tile)) {
      // Somebody else may have taken the tile a unit was meant for.
      if (carry.pinned) { carry.pinned = false; carry.pointer = null; }
    } else if (carry && !carry.pinned && carry.pointer !== null && carry.moved && now - carry.since > DWELL) {
      carry.pinned = carry.near = true; // held still over a tile: the wheel opens under the pointer
      TD.sound.turn();
      tip('wheel', 'Drag towards a corner of the wheel and let go. Drag further away to pick another tile.');
    }
    if (!atHome) { showWar(); showDock(); showSkills(); }
    showDrawer();
    placeDrawer(now);
    ageWords(Math.min(ms, 250) / 1000);
    showPill();
    drawWheel();
    const myLight = COLOURS[mySlot()].light;
    const units = crew().map((u) => Object.assign({}, u, { colour: COLOURS[u.slot].light, stats: TD.statsOf(u.type, u.level, u.tile) }));
    // What the renderer needs to know about a tile someone points at or has chosen.
    const outline = (tile) => units.find((u) => u.tile === tile) || { tile, colour: myLight };
    const chosen = myTile();
    try {
      renderer.render(rig, {
        time: now, beat, step, slow: alone() ? slow : 0,
        calm: calmQuery.matches,
        look: TD.look,
        rain: calmQuery.matches ? 0 : TD.rainAt(now),
        pages: story.loose(board, now),
        complete: story.done,
        home: atHome, doors: atHome ? [] : doorsAhead,
        sim: session.sim, events, // the battle, and what happened in it since the last frame
        units,
        plan: !atHome && !carry && session.unitAt(chosen) ? outline(chosen) : null,
        hover: atHome || carry || !hover || hover === chosen ? null : outline(hover),
        carry: carry && {
          type: carry.type, tile: carry.tile, dir: carry.dir, spot: carry.spot, pinned: carry.pinned, colour: myLight,
          stats: freshStats(carry.type, carry.tile),
          ok: freeFor(carry.type, carry.tile), tiles: board.tiles.filter((tile) => freeFor(carry.type, tile)),
        },
        players: atHome ? [] : [...session.players.values()].map((p) => ({ id: p.id, tile: p.tile, colour: COLOURS[p.slot].light })),
        pings: atHome ? [] : session.pings.map((g) => {
          const owner = session.players.get(g.id);
          return { tile: g.tile, at: g.at, colour: COLOURS[owner ? owner.slot : 0].light };
        }),
      });
    } catch (error) { cannotDraw(error); return; }
    drawTags();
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
  resize();
  startRenderer();
  Object.assign(rig.now, rig.goal); // start framed, no opening swoop
  requestAnimationFrame(frame);

  // Opened from an invite, or told to host straight away.
  if (renderer) {
    const asked = new URLSearchParams(location.search);
    const code = TD.tidyCode(asked.get('room'));
    if (code) { startPlaying(); toast('Joining room ' + code + '...'); connect(code, false); }
    else if (asked.get('host') === '1') { startPlaying(); toast('Making your room...'); connect(TD.newCode(), true); }
  }
})();
