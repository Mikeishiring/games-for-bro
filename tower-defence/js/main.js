// Ties it together: input, screens, online rooms and the frame loop.
(function () {
  const TD = window.TD;
  const $ = (id) => document.getElementById(id);
  const NAME_KEY = 'tower-defence.name';
  const canvas = $('stage'), dialog = $('rooms'), book = $('storyBook');
  const story = TD.story;
  const clock = () => performance.now() / 1000;
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');

  const TILE_TEXT = {
    high: ['High ground', 'A Lookout fits here. It shoots three tiles ahead, and is the only one that reaches Kites.'],
    ground: ['Low ground', 'A Bulwark fits here. Its slam pops everything on foot in the row in front.'],
    lane: ['Lane', 'Enemies follow the arrows along here.'],
    gate: ['Enemy gate', 'Enemies come out of here. It breathes in first.'],
    goal: ['The core', 'This is the star. Do not let them reach it.'],
    blocked: ['Landmark', 'Nothing can be built here.'],
  };
  const UNIT_TEXT = {
    high: 'Shoots whoever is closest to the star. Every fifth shot is a rail beam that goes through all of them.',
    ground: "Slams the lit tiles and pops a layer off everyone there. It can't reach Kites.",
  };
  // Said as the doors open, the first time something new comes out.
  const WAVE_TEXT = {
    1: 'Scamps! Their colour says how many layers they have left. Pink is the last one.',
    3: 'Doormen brought their own doors. Break one and the bang pops everyone close by.',
    4: 'Kites fly over the roofs. Only Lookouts can hit them.',
    5: 'The Bailiff is here about the star. He has four layers and a very full briefcase.',
  };
  const BEST_KEY = 'tower-defence.best';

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
  let waitingOrders = [], lastOrder = -10; // units placed, turned or taken, on their way to the host
  let aim = { tile: null, dir: 0 };        // which way the hologram on the chosen tile faces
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
      if (!room.hosting) { session.units.clear(); session.sim.reset(); }
      session.sim.shots = '';
      waitingPings = []; waitingOrders = []; lastOrder = -10; dirty = true; lastChoice = clock();
      startPlaying();
      TD.sound.hello();
      if (wantsLink) { if (!dialog.open) dialog.showModal(); }
      else {
        if (dialog.open) dialog.close();
        toast(peers.length ? "You're in! Tap a tile so the others can see you." : "You're in. Nobody else is here yet.");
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
      showCard();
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
  function hasSay() { return room.status !== 'open' || room.hosting; }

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
    if (room.status !== 'open') return;
    const now = clock();
    session.expire(now);
    // Browsers stop drawing a tab that is out of sight, but a host's battle must go on.
    if (document.hidden) { march(now); session.sim.events.length = 0; }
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
  try { best = Math.max(0, Math.min(9999, parseInt(localStorage.getItem(BEST_KEY), 10) || 0)); } catch (e) { /* private browsing */ }

  // Moves the battle on to now. Alone, it waits while you are in the menu or a window is open.
  let lastMarch = clock();
  function march(now) {
    const gone = Math.max(0, now - lastMarch), alone = room.status !== 'open';
    lastMarch = now;
    if (!hasSay()) session.sim.coast(Math.min(gone, 1.2));
    else if (!alone || !(atHome || book.open || dialog.open)) session.sim.advance(Math.min(gone, alone ? 0.1 : 1.2), session.units);
  }

  function sendWave(what) {
    if (session.sim.phase === 'wave') return;
    if (hasSay()) { if (session.order(myId(), [what])) dirty = true; }
    else if (!waitingOrders.some((row) => row[0] === what)) waitingOrders.push([what]);
    canvas.focus({ preventScroll: true });
  }

  // Sound, shaking and messages for what just happened. The picture gets the same list.
  function hear(events) {
    const sim = session.sim, sound = TD.sound;
    for (const event of events) {
      if (event.type === 'pop') {
        if (event.kind === 1 && event.tier === 3) sound.burst();
        else sound.pop(event.tier, event.kind === 3);
        if (event.kind === 3 && !calmQuery.matches) rig.bump(event.dead ? 0.02 : 0.009);
      } else if (event.type === 'bolt') sound.bolt();
      else if (event.type === 'rail') sound.rail();
      else if (event.type === 'slam') sound.slam();
      else if (event.type === 'leak') {
        sound.leak();
        if (!calmQuery.matches) rig.bump(event.kind === 3 ? 0.022 : 0.008);
      } else if (event.type === 'open') {
        sound.breath();
        if (sim.show) toast('A parade of 360! They only want to look at the star.');
        else if (!session.units.size) toast('Nobody is guarding the star! Tap high or low ground beside a lane, then Place.');
        else if (WAVE_TEXT[sim.wave]) toast(WAVE_TEXT[sim.wave]);
      } else if (event.type === 'clear') {
        sound.cleared();
        if (sim.show) toast('The parade went home.');
        else {
          if (sim.wave > best) {
            best = sim.wave;
            try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* private browsing */ }
          }
          toast('Wave ' + sim.wave + ' held! The star shines a little brighter.');
        }
      } else if (event.type === 'lost') {
        sound.lost();
        if (!calmQuery.matches) rig.bump(0.03);
        toast('They took the star, on wave ' + sim.wave + '. Your units are still here. Try again!');
      }
    }
  }

  let warShown = '';
  function showWar() {
    const sim = session.sim, wave = sim.phase === 'wave', lost = sim.phase === 'lost', left = sim.left;
    const key = [sim.phase, sim.wave, sim.lives, left, sim.show, best].join();
    if (key === warShown) return;
    warShown = key;
    $('warWave').textContent = lost ? 'The star is gone' : wave ? (sim.show ? 'Parade' : 'Wave ' + sim.wave) + ': ' + left + ' left'
      : sim.wave ? 'Wave ' + sim.wave + ' held' : 'The doors are shut';
    $('warStar').textContent = 'Star ' + sim.lives + '/' + TD.Sim.LIVES + (best ? ', best wave ' + best : '');
    $('go').hidden = wave;
    $('go').textContent = lost ? 'Try again' : 'Start wave ' + (sim.wave + 1);
    $('parade').disabled = wave;
  }

  // ---- choosing tiles ------------------------------------------------------
  function choose(tile) {
    session.look(myId(), tile && [tile.c, tile.r]);
    lastChoice = clock(); dirty = true;
    if (tile) TD.sound.hop(tile.height);
    showCard();
    if (story.find(tile, clock())) {
      TD.sound.page(story.done);
      showStoryCount();
      toast(story.done ? 'That was the last page. The sky clock has something new on its empty arm.'
        : 'You found a page. ' + (story.total - story.count) + ' to go.');
    }
  }

  // ---- the story -----------------------------------------------------------
  function showStoryCount() { $('storyOpen').textContent = 'Story ' + story.count + '/' + story.total; }
  function openStory() {
    held.clear();
    story.fill($('pages'), $('storyNote'), board);
    if (!book.open) book.showModal();
    book.scrollTop = 0;
  }

  function ping() {
    const tile = myTile(), now = clock();
    if (!tile || now - lastPing < 0.25) return;
    lastPing = now;
    if (hasSay()) {
      if (session.ping(myId(), [tile.c, tile.r], now)) TD.sound.ping();
      dirty = true;
    } else waitingPings.push([tile.c, tile.r]);
  }

  // ---- units ---------------------------------------------------------------
  // Which way the unit on a tile faces, or would face if it were placed.
  function facing(tile) {
    const unit = session.unitAt(tile);
    if (unit) return unit.dir;
    return aim.tile === tile ? aim.dir : board.bestFacing(tile);
  }

  function order(what, tile, dir) {
    const row = [what, tile.c, tile.r, dir];
    if (!session.order(myId(), row)) return false;
    if (!hasSay()) { waitingOrders.push(row); lastOrder = clock(); }
    dirty = true;
    showCard();
    return true;
  }

  function place() {
    const tile = myTile();
    if (TD.unitFor(tile) && order('place', tile, facing(tile))) TD.sound.place();
  }

  function turn() {
    const tile = myTile();
    if (!TD.unitFor(tile)) return;
    const dir = (facing(tile) + 1) % 4;
    if (session.unitAt(tile)) order('turn', tile, dir);
    else aim = { tile, dir };
    TD.sound.turn();
  }

  function takeBack() {
    const tile = myTile(), dir = tile ? facing(tile) : 0;
    if (!tile || !order('take', tile, dir)) return;
    aim = { tile, dir }; // keep facing the same way if it goes straight back down
    TD.sound.take();
  }

  const cardShown = { tile: undefined };
  function showCard() {
    const tile = myTile(), plan = TD.unitFor(tile), unit = session.unitAt(tile);
    const key = tile ? tile.c + ',' + tile.r + (unit ? ' unit' : '') : 'none';
    if (cardShown.tile === key) return;
    cardShown.tile = key;
    rig.inspect(atHome ? null : tile);
    $('ping').hidden = !tile;
    $('turn').hidden = !plan;
    $('take').hidden = !unit;
    $('place').hidden = !plan || !!unit;
    if (plan) $('place').textContent = 'Place ' + plan.name;
    // Messages sit just above the card on phones, however tall it is.
    requestAnimationFrame(() => document.body.style.setProperty('--card', ($('card').offsetHeight || 172) + 'px'));
    const page = story.pageAt(tile), district = tile ? story.district(tile) : null;
    $('tilePlace').textContent = district ? district.name : '';
    $('tilePlace').style.color = district ? district.css : '';
    $('tileStory').textContent = page ? page.text : (district && !unit && district[tile.kind]) || '';
    $('tileStory').classList.toggle('page', !!page);
    if (!tile) {
      $('tileName').textContent = 'Pick a tile';
      $('tileText').textContent = matchMedia('(pointer: coarse)').matches
        ? 'Tap one to look closer. Drag to move, pinch to zoom.'
        : 'Click one to look closer. WASD or right-drag moves, scroll zooms.';
      return;
    }
    const [name, text] = TILE_TEXT[tile.kind];
    const keys = !plan || matchMedia('(pointer: coarse)').matches ? '' : unit ? ' R turns it, X takes it back.' : ' R turns it, F places it.';
    $('tileName').textContent = (unit ? plan.name : page ? page.title : name) + ' ' + String.fromCharCode(65 + tile.c) + (tile.r + 1);
    $('tileText').textContent = (unit ? UNIT_TEXT[tile.kind] : text) + keys;
  }

  // ---- screens -------------------------------------------------------------
  let toastTimer = 0;
  function toast(text) {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3600);
  }

  function frameView() {
    const tall = innerHeight > innerWidth;
    rig.goal.sx = atHome && !tall ? 0.27 : 0;
    rig.goal.sy = tall ? (atHome ? 0.24 : 0.04) : 0;
    rig.goal.sway = atHome && !calmQuery.matches ? 1 : 0;
  }

  function startPlaying() {
    if (!renderer) return;
    atHome = false;
    document.body.classList.remove('at-home');
    $('home').hidden = true;
    $('hud').hidden = false;
    frameView();
    rig.inspect(myTile());
    cardShown.tile = undefined;
    showCard();
    canvas.focus({ preventScroll: true });
  }

  function goHome() {
    atHome = true;
    hover = null;
    held.clear();
    document.body.classList.add('at-home');
    $('home').hidden = false;
    $('hud').hidden = true;
    rig.recenter();
    rig.inspect(null);
    cardShown.tile = undefined;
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
    $('closeRooms').textContent = atHome ? 'Back' : 'Back to the board';
    if (room.status === 'idle') $('roomNote').textContent = '';
    drawRooms();
    if (!dialog.open) dialog.showModal();
  }

  $('play').addEventListener('click', startPlaying);
  $('homeOnline').addEventListener('click', openRooms);
  $('online').addEventListener('click', openRooms);
  $('menu').addEventListener('click', goHome);
  for (const [id, act] of [['ping', ping], ['place', place], ['turn', turn], ['take', takeBack]]) {
    $(id).addEventListener('click', () => { act(); canvas.focus({ preventScroll: true }); });
  }
  function showLook(open) {
    $('look').hidden = !open;
    $('lookToggle').setAttribute('aria-expanded', String(open));
    if (!open) canvas.focus({ preventScroll: true });
  }
  $('go').addEventListener('click', () => sendWave('go'));
  $('parade').addEventListener('click', () => sendWave('show'));
  $('storyOpen').addEventListener('click', openStory);
  $('closeStory').addEventListener('click', () => book.close());
  book.addEventListener('close', () => { if (!atHome) canvas.focus({ preventScroll: true }); });
  showStoryCount();
  $('lookToggle').addEventListener('click', () => showLook($('look').hidden));
  TD.lookPanel(toast);
  $('center').addEventListener('click', () => {
    choose(null);
    rig.recenter();
    canvas.focus({ preventScroll: true });
  });
  const showSound = () => {
    $('sound').textContent = TD.sound.on ? 'Sound on' : 'Sound off';
    $('sound').setAttribute('aria-pressed', String(TD.sound.on));
  };
  $('sound').addEventListener('click', () => { TD.sound.toggle(); showSound(); canvas.focus({ preventScroll: true }); });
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
  const pinch = { x: 0, y: 0, gap: 0 };
  function readPinch() {
    const [a, b] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)) };
  }
  const tileUnder = (event) => {
    // A loose page floats well above its tile, so it can be tapped itself.
    let best = null, near = 20;
    for (const { tile, age } of renderer ? story.loose(board, clock()) : []) {
      const spot = age < 0 && rig.project(renderer.pageSpot(tile));
      const gap = spot ? Math.hypot(spot[0] - event.clientX, spot[1] - event.clientY) : Infinity;
      if (gap < near) { near = gap; best = tile; }
    }
    if (best) return best;
    const { origin, dir } = rig.ray(event.clientX, event.clientY);
    return board.raycast(origin, dir);
  };

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    if (atHome) return;
    canvas.focus({ preventScroll: true });
    try { canvas.setPointerCapture(event.pointerId); } catch (e) { /* pointer already gone */ }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, sx: event.clientX, sy: event.clientY, button: event.button, moved: false });
    if (pointers.size === 2) {
      for (const p of pointers.values()) p.moved = true;
      Object.assign(pinch, readPinch());
    }
    if (event.button === 1) event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (atHome) return;
    const p = pointers.get(event.pointerId);
    if (!p) {
      if (event.pointerType === 'mouse') hover = tileUnder(event);
      return;
    }
    const dx = event.clientX - p.x, dy = event.clientY - p.y;
    if (pointers.size >= 2) {
      p.x = event.clientX; p.y = event.clientY;
      if (pointers.size > 2) return;
      const next = readPinch();
      rig.dragBy(next.x - pinch.x, next.y - pinch.y);
      rig.zoomBy(pinch.gap / next.gap, next.x, next.y);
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
    if (pointers.size === 2) Object.assign(pinch, readPinch());
    if (!pointers.size) canvas.classList.remove('dragging');
    if (!p || !tapped || p.moved || p.button !== 0 || atHome) return;
    const tile = tileUnder(event);
    if (tile && tile === myTile()) ping();
    else choose(tile);
  }
  canvas.addEventListener('pointerup', (event) => release(event, true));
  canvas.addEventListener('pointercancel', (event) => release(event, false));
  canvas.addEventListener('pointerleave', () => { hover = null; });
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
  addEventListener('keydown', (event) => {
    if (atHome || dialog.open || book.open || event.ctrlKey || event.metaKey || event.altKey) return;
    // In the Look panel the keys belong to its sliders.
    if (event.target instanceof Element && event.target.closest('#look')) {
      if (event.code === 'Escape') showLook(false);
      return;
    }
    const onButton = event.target instanceof Element && event.target.closest('button, a');
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) held.add(event.code);
    else if (ARROWS[event.code]) {
      const now = myTile(), [dc, dr] = ARROWS[event.code];
      const next = now ? board.at(now.c + dc, now.r + dr) : board.at(5, 3);
      if (next) choose(next);
    } else if (event.code === 'Space' || event.code === 'Enter') {
      if (onButton) return;
      if (!event.repeat) ping();
    } else if (event.code === 'KeyG') { if (!event.repeat) sendWave('go'); }
    else if (event.code === 'KeyF') { if (!event.repeat) place(); }
    else if (event.code === 'KeyR') { if (!event.repeat) turn(); }
    else if (event.code === 'KeyX' || event.code === 'Delete') { if (!event.repeat) takeBack(); }
    else if (event.code === 'KeyL') { if (!event.repeat) showLook($('look').hidden); }
    else if (event.code === 'KeyT') { if (!event.repeat) openStory(); }
    else if (event.code === 'Escape') choose(null);
    else if (event.key === '+' || event.key === '=') rig.zoomBy(0.85);
    else if (event.key === '-' || event.key === '_') rig.zoomBy(1 / 0.85);
    else if (event.code === 'KeyC') rig.recenter();
    else return;
    event.preventDefault();
  });
  addEventListener('keyup', (event) => held.delete(event.code));
  addEventListener('blur', () => held.clear());

  function panWithKeys(dt) {
    if (!held.size) return;
    const right = (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0);
    const away = (held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0);
    const speed = dt * Math.min(14, rig.dist * 0.34) / (right && away ? Math.SQRT2 : 1);
    rig.slide(right * speed, away * speed * 1.4);
  }

  // ---- drawing -------------------------------------------------------------
  const tags = new Map();
  function drawTags() {
    const live = new Set();
    if (room.status === 'open' && !atHome) {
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

  // Full sharpness is capped at 2x; slow devices step down until it runs smoothly.
  let quality = 1, frames = 0, spent = 0;
  function resize() {
    const scale = Math.min(window.devicePixelRatio || 1, 2) * quality;
    rig.resize(innerWidth, innerHeight);
    if (renderer) {
      renderer.resize(innerWidth * scale, innerHeight * scale);
      renderer.frugal = quality < 0.7;
    }
    frameView();
  }
  function watchSpeed(ms) {
    if (ms > 250) return; // the tab was away
    frames++; spent += ms;
    if (frames < 45) return;
    const crowd = session.sim.enemies.size;
    if (!$('look').hidden) $('speed').textContent = Math.round(1000 * frames / spent) + ' frames a second, ' + crowd + ' enemies';
    // In a big fight a steady picture matters more than a sharp one.
    if (spent / frames > (crowd > 120 ? 21 : 27) && quality > 0.5) { quality = Math.max(0.5, quality - 0.17); resize(); }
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
    march(now);
    const events = session.sim.events.splice(0);
    if (room.status !== 'open') session.sim.shots = ''; // nobody to tell
    hear(events);
    showWar();
    const mine = session.players.get(myId()), myLight = COLOURS[mine ? mine.slot : 0].light;
    // What the renderer needs to know about a tile someone points at or has chosen.
    const outline = (tile) => {
      const unit = session.unitAt(tile);
      return { tile, dir: facing(tile), placed: !!unit, colour: unit ? COLOURS[unit.slot].light : myLight };
    };
    try {
      renderer.render(rig, {
        time: now,
        calm: calmQuery.matches,
        look: TD.look,
        rain: calmQuery.matches ? 0 : TD.rainAt(now),
        pages: story.loose(board, now),
        complete: story.done,
        sim: session.sim, events, // the battle, and what happened in it since the last frame
        units: [...session.units.values()].map((u) => ({ tile: u.tile, dir: u.dir, colour: COLOURS[u.slot].light })),
        plan: !atHome && TD.unitFor(myTile()) ? outline(myTile()) : null,
        hover: atHome || !hover || hover === myTile() ? null : outline(hover),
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
  showCard();
  requestAnimationFrame(frame);

  // Opened from an invite, or told to host straight away.
  if (renderer) {
    const asked = new URLSearchParams(location.search);
    const code = TD.tidyCode(asked.get('room'));
    if (code) { startPlaying(); toast('Joining room ' + code + '...'); connect(code, false); }
    else if (asked.get('host') === '1') { startPlaying(); toast('Making your room...'); connect(TD.newCode(), true); }
  }
})();
