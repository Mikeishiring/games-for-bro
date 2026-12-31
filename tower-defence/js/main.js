// Ties it together: input, screens, online rooms and the frame loop.
(function () {
  const TD = window.TD;
  const $ = (id) => document.getElementById(id);
  const NAME_KEY = 'tower-defence.name', BEST_KEY = 'tower-defence.best';
  const canvas = $('stage'), dialog = $('rooms'), book = $('storyBook');
  const story = TD.story, UNITS = TD.UNITS;
  const clock = () => performance.now() / 1000;
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)'), touchQuery = matchMedia('(pointer: coarse)');

  const TILE_TEXT = {
    high: 'High ground', ground: 'Low ground',
    lane: ['Lane', 'Enemies follow the arrows along here. A Bulwark beside it, facing it, can hold them on it.'],
    gate: ['Enemy gate', 'Enemies come out of here. It breathes in first.'],
    goal: ['The core', 'This is the star. Do not let them reach it.'],
    blocked: ['Landmark', 'Nothing can be built here.'],
  };
  // Said as the doors open, the first time something new comes out.
  const WAVE_TEXT = {
    1: 'Scamps! Their colour says how many layers they have left. Pink is the last one.',
    2: 'Coins come from every layer you pop. Click a unit to upgrade it.',
    3: 'Doormen block frontal bolts. Shoot from the side, or bring shells, slams and cold light.',
    5: 'Kites fly over the roofs, and over Bulwarks. Lookouts hit them, Stargazers slow them.',
    7: 'The Bailiff is here about the star. Every coat he loses has four Scamps in it.',
  };
  const PICTURES = [ // the units, on their cards
    'M3 8h11v5H3zM14 9h8v3h-8zM8 13h3v5H8zM4 18h11v3H4z',
    'M4 4l8-2 8 2v9l-8 9-8-9zM11 6v9h2V6z',
    'M8 2h9l-1 11H8zM4 14h16l-2 8H6zM10 16v3h4v-3z',
    'M2 14l12-8 3 5-12 7zM16 4l2-1 4 7-2 1zM9 17h3l4 6h-3l-2-3-2 3H6z',
  ];
  const FOES = [ // the enemies, in the preview and the legend
    'M12 4a7 7 0 0 1 0 14a7 7 0 0 1 0-14zM7 18h4v3H7zM13 18h4v3h-4zM9 9h2v3H9zM13 9h2v3h-2z',
    'M5 8a7 6 0 0 1 14 0v14H5zM14 13h2v3h-2zM8 9h8v2H8z',
    'M12 2l8 8-8 9-8-9zM11 18h2v5h-2z',
    'M7 3h10v11h4v4H3v-4h4zM7 10v2h10v-2z',
  ];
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
      if (!room.hosting) { session.restart(); session.sandbox = session.fast = false; }
      session.sim.shots = '';
      waitingPings = []; waitingOrders = []; lastOrder = -10; dirty = true; lastChoice = clock();
      paused = false;
      startPlaying();
      TD.sound.hello();
      if (wantsLink) { if (!dialog.open) dialog.showModal(); }
      else {
        if (dialog.open) dialog.close();
        toast(peers.length ? "You're in! Coins are shared, so spend them together." : "You're in. Nobody else is here yet.");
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
  const SLOWEST = 0.2, HITSTOP = 0.025;
  let beat = 0;
  let slow = 0; // eases to 1 while a unit is being carried
  let hold = 0; // seconds still to stand still, after a Bailiff breaks
  let paused = false;

  // How fast the battle runs right now. Alone it waits while paused, in the menu or while a window
  // is open, and slows while a unit is carried. In a room nobody can hold up the others.
  function tempo() {
    if (alone() && (paused || atHome || book.open || dialog.open || !$('menuPop').hidden)) return 0;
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
  function sendWave(what) {
    if (session.sim.phase !== 'wave') command(what);
    canvas.focus({ preventScroll: true });
  }
  function pause(on) {
    paused = on && alone() && session.sim.phase === 'wave';
    canvas.focus({ preventScroll: true });
  }
  function stopClock() {
    if (!story.done || session.sim.clockUsed || session.sim.phase !== 'wave') return;
    command('clock');
    canvas.focus({ preventScroll: true });
  }

  // Sound, shaking and messages for what just happened. The picture gets the same list.
  const told = new Set(); // tips said once
  const tip = (key, text) => { if (!told.has(key)) { told.add(key); toast(text); } };
  function hear(events) {
    const sim = session.sim, sound = TD.sound;
    const shake = (much) => { if (!calmQuery.matches) rig.bump(much); };
    let pops = 0, slams = 0;
    for (const event of events) {
      if (event.type === 'pop') {
        pops++;
        if (event.kind === 1 && event.tier === 3) { sound.burst(); shake(0.004); } else sound.pop(event.tier, event.kind === 3);
        if (event.kind === 3 && !calmQuery.matches) {
          shake(event.dead ? 0.02 : 0.009);
          if (TD.look.hitstop) hold = HITSTOP;
        }
      } else if (event.type === 'bolt') sound.bolt();
      else if (event.type === 'rail') sound.rail();
      else if (event.type === 'slam') { sound.slam(); slams++; }
      else if (event.type === 'lob') sound.lob();
      else if (event.type === 'blast') { sound.blast(); slams++; }
      else if (event.type === 'pulse') sound.pulse();
      else if (event.type === 'drive') { sound.drive(); shake(0.016); }
      else if (event.type === 'clink') { sound.clink(); tip('clink', 'Clink! That door faces your Lookout. Shoot from the side, or crack it with shells, slams or cold light.'); }
      else if (event.type === 'slip') { sound.slip(); tip('slip', 'One slipped past! A Bulwark only holds so many. Peel them earlier, or slow them down.'); }
      else if (event.type === 'clock') { sound.clock(); toast('The Sky Clock stops. So does everyone else.'); }
      else if (event.type === 'leak') {
        sound.leak();
        shake(event.kind === 3 ? 0.022 : 0.008);
      } else if (event.type === 'open') {
        sound.breath();
        if (sim.wave === 1) spoiled = false;
        if (sim.show) toast('A parade of 360! They only want to look at the star.');
        else if (!session.units.size) toast('Nobody is guarding the star! Take a unit from the row below and put it on a lit tile.');
        else if (WAVE_TEXT[sim.wave]) toast(WAVE_TEXT[sim.wave]);
      } else if (event.type === 'clear') {
        paused = false;
        if (!sim.wave && !sim.show) { toast('The battle started over.'); continue; }
        sound.cleared();
        if (sim.show) toast('The parade went home.');
        else {
          if (sim.wave > best && !spoiled && !session.sandbox) {
            best = sim.wave;
            try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* private browsing */ }
          }
          toast('Wave ' + sim.wave + ' held! The town pays you ' + TD.Sim.wavePay(sim.wave) + ' coins.');
        }
      } else if (event.type === 'lost') {
        paused = false;
        sound.lost();
        shake(0.03);
        toast('They took the star, on wave ' + sim.wave + '. Try again with a fresh board!');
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
        tip('drive', 'Your ' + UNITS[unit.type].name + "'s ring is full! " + (touchQuery.matches ? 'Tap' : 'Click') + ' the gold bolt over it for an Overdrive.');
      }
    }
    for (const tile of fullRings) if (!session.unitAt(tile)) fullRings.delete(tile);
  }

  let warShown = '', previewShown = -1, doorsAhead = []; // doorsAhead: the gates the next wave comes out of
  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  function showWar() {
    const sim = session.sim, wave = sim.phase === 'wave', lost = sim.phase === 'lost', left = sim.left, purse = Math.floor(sim.purse);
    if (paused && !(wave && alone())) paused = false;
    const key = [sim.phase, sim.wave, sim.lives, left, sim.show, best, purse, session.units.size, session.cap, session.sandbox, session.fast,
      paused, room.status, room.hosting, sim.clockUsed, story.done].join();
    if (key === warShown) return;
    warShown = key;
    document.body.classList.toggle('fighting', wave);
    setText($('warLives'), sim.lives + '/' + TD.Sim.LIVES);
    $('warLives').parentNode.classList.toggle('low', sim.lives <= 6);
    setText($('warCoins'), session.sandbox ? 'Free' : String(purse));
    setText($('warUnits'), session.units.size + (session.sandbox ? '' : '/' + session.cap));
    setText($('warWave'), lost ? 'The star is gone' : wave ? (sim.show ? 'Parade' : 'Wave ' + sim.wave) + ': ' + left + ' left'
      : sim.wave ? 'Wave ' + sim.wave + ' held' : 'The doors are shut');
    const next = lost ? 1 : sim.wave + 1;
    if (next !== previewShown) {
      previewShown = next;
      const gates = board.ofKind('gate');
      doorsAhead = TD.Sim.doorsOf(next).map((i) => gates[i]);
      const chips = TD.Sim.forecast(next).map(({ kind, tier, count }) => {
        const chip = document.createElement('span');
        chip.className = 'chip';
        chip.style.color = TIER_CSS[tier];
        chip.title = count + ' ' + TD.Sim.NAMES[kind] + (count === 1 ? '' : 's') + ', up to ' + tier + (tier === 1 ? ' layer' : ' layers');
        chip.innerHTML = picture(FOES[kind], 18);
        chip.append(String(count));
        return chip;
      });
      $('preview').replaceChildren('Wave ' + next, ...chips);
    }
    $('go').hidden = wave;
    setText($('go'), lost ? 'Try again' : 'Start wave ' + (sim.wave + 1));
    $('pause').hidden = !wave || !alone();
    setText($('pause').querySelector('span'), paused ? 'Go on' : 'Pause');
    $('pause').classList.toggle('main', paused);
    $('rate').hidden = !wave;
    setText($('rate').querySelector('span'), session.fast ? '2×' : '1×');
    $('rate').setAttribute('aria-pressed', String(session.fast));
    $('skyClock').hidden = !story.done || !wave || sim.clockUsed;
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
    if (tile) TD.sound.hop(tile.height);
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
    story.fill($('pages'), $('storyNote'), board, $('talk'));
    if (!book.open) book.showModal();
    book.scrollTop = 0;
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

  function face(dir) {
    const unit = chosenUnit();
    if (unit && order('turn', unit.tile, dir)) TD.sound.turn();
  }
  function turn(by) { const unit = chosenUnit(); if (unit) face((unit.dir + by + 4) % 4); }
  function changeAim() {
    const unit = chosenUnit();
    if (unit && order('aim', unit.tile, (unit.aim + 1) % TD.PRIORITY.length)) TD.sound.turn();
  }
  function upgrade(branch) {
    const unit = chosenUnit(), level = unit && session.steps(unit)[branch];
    if (!level) return;
    const { cost } = UNITS[unit.type].up[level - 1];
    if (order('up', unit.tile, level)) TD.sound.upgrade();
    else { TD.sound.no(); toast('That costs ' + cost + ' coins. Pop more layers first.'); }
  }
  function takeBack() {
    const unit = chosenUnit();
    if (unit && order('take', unit.tile)) TD.sound.take();
  }
  function overdrive(unit) {
    if (!unit) return;
    if (unit.charge < 1) { toast('Not charged yet. Every hit fills the ring a little.'); return; }
    if (session.sim.phase !== 'wave') { toast('Save it for the wave!'); return; }
    command('drive', unit.tile.c, unit.tile.r);
  }

  // ---- placing a unit from the dock ------------------------------------------
  // Drag one onto the board, or tap it and then press a tile. That pins it there. Dragging away from
  // the tile then aims it, and letting go puts it down; a quick tap aims for you. Until it is down
  // the battle holds its breath (see tempo).
  // carry: { type, dir, auto, tile, spot, pinned, pointer, fromX, fromY, moved }; auto is the way it
  // would face by itself, pointer is null while nothing is pressed.
  let carry = null;
  const freeFor = (type, tile) => TD.fits(type, tile) && !session.unitAt(tile);
  const freshStats = (type, tile) => TD.statsOf(type, 0, tile);

  const dock = UNITS.map((unit, type) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cut unit';
    button.title = unit.say;
    button.innerHTML = '<kbd>' + (type + 1) + '</kbd>' + picture(PICTURES[type], 30) + '<b>' + unit.name + '</b><span class="line"><span class="cost"></span><span class="badge">' + unit.badge + '</span></span>';
    $('dock').append(button);
    return { button, cost: button.querySelector('.cost') };
  });
  let dockShown = '';
  function showDock() {
    const slot = mySlot();
    const key = [carry ? carry.type : -1, session.sandbox, UNITS.map((u, type) => session.snag(slot, type) + Math.ceil(session.waitFor(slot, type)))].join();
    if (key === dockShown) return;
    dockShown = key;
    dock.forEach(({ button, cost }, type) => {
      const left = session.waitFor(slot, type);
      button.setAttribute('aria-pressed', String(!!carry && carry.type === type));
      button.classList.toggle('poor', !!session.snag(slot, type));
      button.style.setProperty('--cool', Math.round(left / TD.Session.COOLDOWN * 100) + '%');
      setText(cost, session.sandbox ? 'Free' : left ? Math.ceil(left) + ' s' : String(UNITS[type].cost));
      cost.classList.toggle('coin', !session.sandbox && !left);
    });
  }

  function whyNot(type) {
    const slot = mySlot(), snag = session.snag(slot, type), { name, cost } = UNITS[type];
    return snag === 'full' ? 'All ' + session.cap + ' places are taken. Retreat somebody first.'
      : snag === 'wait' ? 'The next ' + name + ' is ready in ' + Math.ceil(session.waitFor(slot, type)) + ' seconds.'
        : snag === 'cost' ? 'A ' + name + ' costs ' + cost + ' coins. You have ' + Math.floor(session.sim.purse) + '.' : '';
  }
  function putAway() { carry = null; }
  function pickUp(type, pointer, x, y) {
    if (atHome || !renderer) return;
    const why = whyNot(type);
    if (why) { TD.sound.no(); toast(why); return; }
    carry = { type, dir: 0, auto: 0, tile: null, spot: null, pinned: false, pointer, fromX: x, fromY: y, moved: false };
    hover = null;
    popUp(null);
    TD.sound.lift();
  }
  function carryOver(tile) {
    if (tile === carry.tile) return;
    carry.tile = tile;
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
  function aimAt(x, y) {
    const { c, r, height } = carry.tile, up = height + 0.1, middle = rig.project([c + 0.5, up, r + 0.5]);
    if (!middle) return;
    const dx = x - middle[0], dy = y - middle[1];
    let dir = carry.auto, most = -Infinity, near = Infinity;
    TD.DIRS.forEach(([ax, az], i) => {
      const end = rig.project([c + 0.5 + ax, up, r + 0.5 + az]);
      if (!end) return;
      const ex = end[0] - middle[0], ey = end[1] - middle[1], length = Math.hypot(ex, ey) || 1, along = (dx * ex + dy * ey) / length;
      near = Math.min(near, length);
      if (along > most) { most = along; dir = i; }
    });
    if (Math.hypot(dx, dy) < Math.max(18, near * 0.55)) dir = carry.auto;
    if (dir === carry.dir) return;
    carry.dir = dir;
    TD.sound.turn();
  }
  function missed() {
    const { type, tile } = carry;
    TD.sound.no();
    toast(session.unitAt(tile) ? 'Somebody is already standing there.' : 'A ' + UNITS[type].name + ' needs '
      + (type === 1 ? 'low ground, beside a lane.' : type === 3 ? 'high or low ground.' : 'high ground, with the metal frame.'));
  }
  // Puts it down where it is, facing the way it faces.
  function deploy() {
    const { type, tile, dir } = carry;
    if (!freeFor(type, tile)) { missed(); return; }
    const why = whyNot(type);
    putAway();
    if (why || !order('place', tile, dir, type)) { TD.sound.no(); if (why) toast(why); return; }
    choose(tile);
    TD.sound.place();
  }
  // Picked up without dragging: with the keyboard, or by a tap.
  function pickUpByKey(type) {
    if (carry && carry.type === type) { putAway(); return; }
    pickUp(type, null, 0, 0);
    if (!carry) return;
    const start = myTile();
    carryOver(freeFor(type, start) ? start : board.tiles.find((tile) => freeFor(type, tile) && board.reach(tile, board.bestFacing(tile, freshStats(type, tile)), freshStats(type, tile)).some((t) => t.kind === 'lane')) || null);
    tip('keys', 'Arrows move it, R turns it, F puts it down. Or use the mouse: press a tile and drag to aim.');
    canvas.focus({ preventScroll: true });
  }

  dock.forEach(({ button }, type) => {
    // A finger hides what is under it, so a touched unit hangs a little above it.
    const above = (event) => event.clientY - (event.pointerType === 'mouse' ? 0 : 48);
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      if (carry) { const same = carry.type === type; putAway(); if (same) return; }
      try { button.setPointerCapture(event.pointerId); } catch (e) { /* pointer already gone */ }
      pickUp(type, event.pointerId, event.clientX, event.clientY);
    });
    button.addEventListener('pointermove', (event) => {
      if (!carry || carry.pointer !== event.pointerId) return;
      if (!carry.moved && Math.hypot(event.clientX - carry.fromX, event.clientY - carry.fromY) < 10) return;
      carry.moved = true;
      carryTo(event.clientX, above(event));
    });
    button.addEventListener('pointerup', (event) => {
      if (!carry || carry.pointer !== event.pointerId) return;
      carry.pointer = null;
      if (!carry.moved) tip('press', 'Press a lit tile, drag to aim, and let go. A quick tap aims for you.');
      else if (freeFor(type, carry.tile)) {
        carry.pinned = true;
        TD.sound.turn();
        tip('aim', touchQuery.matches ? 'Now drag the way it should face, or just tap.' : 'Now point the way it should face and click. Click the tile itself to let it choose.');
      } else { if (carry.tile) missed(); putAway(); }
      canvas.focus({ preventScroll: true });
    });
    button.addEventListener('pointercancel', (event) => { if (carry && carry.pointer === event.pointerId) putAway(); });
    button.addEventListener('click', (event) => { if (event.detail === 0) pickUpByKey(type); }); // Enter or Space on the button
    button.addEventListener('contextmenu', (event) => event.preventDefault());
    button.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') dockHover = type; });
    button.addEventListener('pointerleave', () => { if (dockHover === type) dockHover = -1; });
    button.addEventListener('focus', () => { if (button.matches(':focus-visible')) dockHover = type; });
    button.addEventListener('blur', () => { if (dockHover === type) dockHover = -1; });
  });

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
      } else {
        const box = dock[type].button.getBoundingClientRect();
        tile = homeOf[type];
        lead = 'Bonus: ';
        if (box.height) at = [box.left + box.width / 2, box.top - 8];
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
    const x = Math.max(pillHalf + 6, Math.min(innerWidth - pillHalf - 6, at[0])), y = Math.max(44, at[1]);
    pill.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-100%)';
  }

  // ---- the card --------------------------------------------------------------
  const pad = [...$('aimPad').querySelectorAll('button')];
  const ups = [$('up0'), $('up1')];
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

  let cardShown = '';
  function showCard() {
    const fight = session.sim.phase === 'wave', mine = myTile(), tile = carry ? carry.tile : mine || hover, unit = carry ? null : session.unitAt(tile);
    const own = !!unit && tile === mine; // only the chosen unit gets its buttons
    const steps = own ? session.steps(unit) : [];
    if (own) {
      const text = unit.charge >= 1 ? 'Overdrive!' : 'Overdrive ' + Math.floor(unit.charge * 100) + '%';
      setText($('drive').querySelector('span'), text);
      $('drive').classList.toggle('main', unit.charge >= 1);
      $('drive').style.setProperty('--charge', Math.floor(unit.charge * 100) + '%');
    }
    const key = [atHome, fight, room.status, session.sandbox, tile ? tile.c + ',' + tile.r : '', carry ? 'carry' + carry.type : '', tile === mine,
      unit ? [unit.type, unit.level, own, own ? unit.dir + ',' + unit.aim + ',' + unit.paid + steps.map((level) => session.affords(UNITS[unit.type].up[level - 1].cost)) : ''].join() : ''].join('|');
    if (key === cardShown) return;
    cardShown = key;

    const page = tile && !unit && !carry ? story.pageAt(tile) : null, district = tile ? story.district(tile) : null;
    // The camera stays where the player left it. It only leans in to read a story page.
    rig.inspect(!atHome && !fight && page && tile === mine ? tile : null);
    $('card').classList.toggle('empty', !tile && !carry);
    $('card').classList.toggle('manned', !!unit); // a unit's card is a small one
    $('tileStats').replaceChildren(...(unit ? badgesFor(unit) : []));
    $('ping').hidden = alone() || !mine || !!carry;
    $('unitBar').hidden = !own;
    $('tilePlace').textContent = district && !unit ? district.name : '';
    $('tilePlace').style.color = district ? district.css : '';
    $('tileStory').textContent = !fight && page ? page.text : '';
    const perked = district && !unit && (tile.kind === 'high' || tile.kind === 'ground' || (tile.kind === 'lane' && tile.zone === 3));
    $('tilePerk').textContent = perked ? district.perk : '';

    if (carry) {
      const { name, say, cost } = UNITS[carry.type];
      $('tileName').textContent = name + (session.sandbox ? '' : ', ' + cost + ' coins');
      $('tileText').textContent = say;
      return;
    }
    if (!tile) {
      $('tileName').textContent = 'Guard the star';
      $('tileText').textContent = touchQuery.matches ? '' : 'Take a unit from the row below, or press 1 to 4. Drag or WASD moves the view, the wheel zooms, Q and E turn it.';
      return;
    }
    const spot = ' ' + String.fromCharCode(65 + tile.c) + (tile.r + 1);
    if (!unit) {
      const words = TILE_TEXT[tile.kind], open = typeof words === 'string';
      $('tileName').textContent = (page ? page.title : open ? words : words[0]) + spot;
      $('tileText').textContent = open ? 'Free for a ' + TD.fitting(tile).map((u) => u.name).join(', ').replace(/, ([^,]*)$/, ' or $1') + '.' : page && !fight ? '' : words[1];
      return;
    }
    const { name, up, drive } = UNITS[unit.type];
    $('tileName').textContent = name + (unit.level ? ', ' + up[unit.level - 1].name : '');
    $('tileText').textContent = '';
    if (!own) return;
    for (const button of pad) button.setAttribute('aria-pressed', String(Number(button.dataset.dir) === unit.dir));
    $('priority').textContent = 'Target: ' + TD.PRIORITY[unit.aim];
    $('priority').hidden = unit.type === 1 || unit.type === 3; // these two hit everyone in front of them
    $('drive').title = 'Overdrive: ' + drive;
    $('take').querySelector('span').textContent = 'Retreat' + (unit.paid ? ' +' + session.refund(unit) : '');
    ups.forEach((button, i) => {
      const next = steps[i] && up[steps[i] - 1];
      button.hidden = !next;
      if (!next) return;
      button.querySelector('b').textContent = next.name + (session.sandbox ? '' : ' ' + next.cost);
      button.querySelector('small').textContent = next.say;
      button.classList.toggle('poor', !session.affords(next.cost));
    });
  }

  // The Look panel ends above the card, and the legend sits above everything at the bottom.
  function measure() {
    const top = (el) => { const box = el.getBoundingClientRect(); return box.height ? Math.max(0, Math.round(innerHeight - box.top)) : 0; };
    document.body.style.setProperty('--card', top($('card')) + 'px');
    document.body.style.setProperty('--deck', top($('deck')) + 'px');
  }
  if (window.ResizeObserver) { const watch = new ResizeObserver(measure); watch.observe($('card')); watch.observe($('deck')); }

  // ---- screens -------------------------------------------------------------
  let toastTimer = 0;
  function toast(text) {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600 + text.length * 28);
  }

  // The menu and the legend: one at a time, or null for neither. Opening one closes the Look panel
  // too, and opening that closes these (see showLook).
  let restartAsked = false;
  function popUp(id) {
    if (id) showLook(false, true);
    for (const [pop, button] of [['menuPop', 'menu'], ['legend', 'legendOpen']]) {
      $(pop).hidden = pop !== id;
      $(button).setAttribute('aria-expanded', String(pop === id));
    }
    restartAsked = false;
    $('restart').textContent = 'Restart';
  }

  function frameView() {
    const tall = innerHeight > innerWidth;
    rig.goal.sx = atHome && !tall ? 0.27 : 0;
    rig.goal.sy = tall ? (atHome ? 0.24 : 0.14) : atHome ? 0 : 0.06;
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
    canvas.focus({ preventScroll: true });
    if (!session.units.size && alone()) tip('start', 'Take a unit from the row below and put it on a lit tile. Drag to aim it.');
  }

  function goHome() {
    atHome = true;
    hover = null;
    held.clear();
    putAway();
    popUp(null);
    document.body.classList.add('at-home');
    $('home').hidden = false;
    $('hud').hidden = true;
    rig.recenter();
    rig.inspect(null);
    frameView();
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
    $('online').textContent = label;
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
    $('closeRooms').textContent = atHome ? 'Back' : 'Back to the board';
    if (room.status === 'idle') $('roomNote').textContent = '';
    drawRooms();
    if (!dialog.open) dialog.showModal();
  }

  $('play').addEventListener('click', startPlaying);
  $('homeOnline').addEventListener('click', openRooms);
  $('online').addEventListener('click', openRooms);
  $('menu').addEventListener('click', () => { putAway(); held.clear(); popUp($('menuPop').hidden ? 'menuPop' : null); });
  $('resume').addEventListener('click', () => { popUp(null); canvas.focus({ preventScroll: true }); });
  $('restart').addEventListener('click', () => {
    if (!hasSay()) return;
    if (!restartAsked && (session.units.size || session.sim.wave)) { restartAsked = true; $('restart').textContent = 'Really clear it all?'; return; }
    session.restart();
    paused = false; dirty = true;
    popUp(null);
    choose(null);
    toast('A clean board and a full purse.');
    canvas.focus({ preventScroll: true });
  });
  $('toTitle').addEventListener('click', goHome);
  $('legendOpen').addEventListener('click', () => popUp($('legend').hidden ? 'legend' : null));
  $('legendClose').addEventListener('click', () => popUp(null));
  for (const el of document.querySelectorAll('[data-foe]')) el.innerHTML = picture(FOES[el.dataset.foe], 24);

  for (const [id, act] of [['ping', ping], ['priority', changeAim], ['take', takeBack], ['drive', () => overdrive(chosenUnit())],
    ['up0', () => upgrade(0)], ['up1', () => upgrade(1)], ['pause', () => pause(!paused)], ['rate', () => command('fast', session.fast ? 0 : 1)], ['skyClock', stopClock]]) {
    $(id).addEventListener('click', () => { act(); canvas.focus({ preventScroll: true }); });
  }
  for (const button of pad) button.addEventListener('click', () => { face(Number(button.dataset.dir)); canvas.focus({ preventScroll: true }); });
  // stay: leave the keyboard where it is, for when something else is opening.
  function showLook(open, stay) {
    if (open) popUp(null);
    $('look').hidden = !open;
    document.body.classList.toggle('looking', open);
    $('lookToggle').setAttribute('aria-expanded', String(open));
    measure();
    if (!open && !stay) canvas.focus({ preventScroll: true });
  }
  $('go').addEventListener('click', () => sendWave('go'));
  $('parade').addEventListener('click', () => sendWave('show'));
  $('sandbox').addEventListener('change', () => {
    if (!hasSay()) return;
    session.sandbox = $('sandbox').checked;
    if (session.sandbox) spoiled = true;
    dirty = true;
    toast(session.sandbox ? 'Sandbox on: everything is free, and best waves do not count.' : 'Sandbox off. Coins matter again.');
  });
  $('storyOpen').addEventListener('click', openStory);
  $('closeStory').addEventListener('click', () => book.close());
  book.addEventListener('close', () => { if (!atHome) canvas.focus({ preventScroll: true }); });
  showStoryCount();
  $('lookToggle').addEventListener('click', () => showLook($('look').hidden));
  $('lookClose').addEventListener('click', () => showLook(false));
  TD.lookPanel(toast);
  TD.swapPanel(toast);
  $('center').addEventListener('click', () => {
    choose(null);
    rig.recenter();
    canvas.focus({ preventScroll: true });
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
  dialog.addEventListener('close', () => { takeName(); if (!atHome) canvas.focus({ preventScroll: true }); });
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
    canvas.focus({ preventScroll: true });
    popUp(null);
    try { canvas.setPointerCapture(event.pointerId); } catch (e) { /* pointer already gone */ }
    if (carry && carry.pinned && pointers.size) { carry.pinned = false; carry.pointer = null; } // a second finger: they want to zoom
    else if (carry && carry.pointer === null && !pointers.size && event.button === 0) {
      if (!carry.pinned) {
        carryTo(event.clientX, event.clientY);
        carry.pinned = freeFor(carry.type, carry.tile);
      }
      if (carry.pinned) { carry.pointer = event.pointerId; aimAt(event.clientX, event.clientY); }
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, sx: event.clientX, sy: event.clientY, button: event.button, moved: false });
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
    if (carry && carry.pinned && carry.pointer === event.pointerId) {
      p.x = event.clientX; p.y = event.clientY;
      aimAt(p.x, p.y);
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
    if (carry && carry.pinned && carry.pointer === event.pointerId) {
      carry.pointer = null;
      if (tapped) deploy(); else carry.pinned = false;
      return;
    }
    if (!p || !tapped || p.moved || atHome) return;
    if (carry) {
      // Tapped where it does not fit. Beside the board, or with the other button, puts it back.
      if (p.button !== 0 || !carry.tile) putAway(); else missed();
      return;
    }
    if (p.button !== 0) return;
    const ready = boltUnder(event);
    if (ready) { canvas.classList.remove('pointing'); overdrive(ready); return; }
    const tile = tileUnder(event), unit = session.unitAt(tile), again = !!tile && tile === myTile();
    const charged = !!unit && unit.charge >= 1 && session.sim.phase === 'wave';
    if (!again) choose(tile);
    else if (!charged && !unit && !alone()) ping();
    else if (!charged) choose(null); // tapping it again closes its card
    if (charged) overdrive(unit);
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
    KeyG: () => sendWave('go'),
    KeyF: () => {
      if (carry) { deploy(); return; }
      const tile = myTile(), type = UNITS.findIndex((unit, i) => freeFor(i, tile));
      if (type >= 0) pickUpByKey(type);
    },
    KeyT: () => changeAim(), KeyB: () => openStory(), KeyL: () => showLook($('look').hidden),
    KeyU: () => upgrade(0), KeyI: () => upgrade(1), KeyP: () => pause(!paused), KeyZ: () => stopClock(),
    KeyV: () => { if (session.sim.phase === 'wave') command('fast', session.fast ? 0 : 1); },
    KeyX: () => { if (carry) putAway(); else takeBack(); }, Delete: () => takeBack(),
    Digit1: () => pickUpByKey(0), Digit2: () => pickUpByKey(1), Digit3: () => pickUpByKey(2), Digit4: () => pickUpByKey(3),
  };
  addEventListener('keydown', (event) => {
    if (atHome || dialog.open || book.open || event.ctrlKey || event.metaKey || event.altKey) return;
    const from = event.target instanceof Element ? event.target : null;
    // In the Look panel the keys belong to its sliders.
    if (from && from.closest('#look')) {
      if (event.code === 'Escape') showLook(false);
      return;
    }
    if (event.code === 'Escape') {
      if (!$('menuPop').hidden || !$('legend').hidden) { popUp(null); canvas.focus({ preventScroll: true }); }
      else if (carry) putAway();
      else choose(null);
      event.preventDefault();
      return;
    }
    if (!$('menuPop').hidden && event.code !== 'KeyL') return; // L swaps the menu for the Look panel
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

  // Full sharpness is capped at 2x; slow devices step down until it runs smoothly (steady.js).
  const steady = new TD.Steady();
  let frames = 0, spent = 0;
  // Only the picture changes size here: nothing on the page, and not the view.
  function sharpen() {
    if (!renderer) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2) * steady.scale;
    // Even sizes when scaled down, so the half-size glow lines up with it.
    const fit = (v) => (steady.grade ? 2 * Math.round(v * scale / 2) : v * scale);
    renderer.resize(fit(rig.w), fit(rig.h));
    renderer.frugal = steady.scale < 0.7;
  }
  function resize() {
    rig.resize(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight); // as laid out, not as guessed
    sharpen();
    frameView();
    measure();
  }
  function watchSpeed(ms) {
    if (steady.feed(ms, session.sim.phase === 'wave')) sharpen();
    if (ms > 250) return; // the tab was away
    frames++; spent += ms;
    if (frames < 45) return;
    const crowd = session.sim.enemies.size;
    const count = Math.round(1000 * frames / spent) + ' frames a second, ' + (renderer ? renderer.drawCalls : 0) + ' draw calls, '
      + crowd + (crowd === 1 ? ' enemy' : ' enemies') + (steady.grade ? ', picture at ' + Math.round(steady.scale * 100) + '%' : '');
    if (!$('look').hidden) $('speed').textContent = count;
    // The corner counter: when switched on, and always while the parade is out.
    $('counter').hidden = !(TD.look.counter || (session.sim.show && session.sim.phase === 'wave'));
    $('counter').textContent = count;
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
    // Everything about the battle moves by `step`: slower while a unit is carried, faster at 2x, and
    // not at all when paused or for the blink after a Bailiff breaks. In a room only the picture blinks.
    slow += ((carry ? 1 : 0) - slow) * (1 - Math.exp(-dt * 14));
    const pace = tempo(), halt = Math.min(hold, dt);
    hold -= halt;
    const step = (dt - halt) * pace;
    beat += step;
    march(now, pace, halt);
    const events = session.sim.events.splice(0);
    if (alone()) session.sim.shots = ''; // nobody to tell
    hear(events);
    watchRings();
    // Somebody else may have taken the tile a unit was meant for.
    if (carry && carry.pinned && !freeFor(carry.type, carry.tile)) { carry.pinned = false; carry.pointer = null; }
    showWar();
    showDock();
    showCard();
    showPill();
    const myLight = COLOURS[mySlot()].light;
    const units = [...session.units.values()].map((u) => Object.assign({}, u, { colour: COLOURS[u.slot].light, stats: TD.statsOf(u.type, u.level, u.tile) }));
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
