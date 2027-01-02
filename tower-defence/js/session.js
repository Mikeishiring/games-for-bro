// Who is on the board, which tile each person is looking at, pings, the units and whose they are, and the
// rules of the run. One copy decides everything (yours when alone, the host's when online);
// everyone else restores from its snapshots.
(function (root) {
  const TD = root.TD = root.TD || {};
  const MAX_PLAYERS = 16;
  const PING_LIFE = 1.8, EMOTE_LIFE = 2.6, CALL_LIFE = 3; // seconds
  const CALLS = 3;       // tactical calls one player may have on the board at once
  const LIFT = 5;        // seconds the host's countdown gives whoever is not ready
  const CAPS = [6, 6, 4, 3, 3];  // units each player has room for at the start, by how many play; 2 from five players on
  const ROOM = [10, 10, 4, 3, 3]; // more places each of them may buy with gold on top of that; 2 from five players on
  // What the next place costs, in gold, when so many are bought already: 40, 60, 90, 130, 180, 240, 310, 390, 480, 580.
  // The first one is dearer than the cheapest upgrade (25 to 35) and the price climbs, so that one more unit
  // and a better unit both stay worth asking for all the way through a run.
  const placeCost = (bought) => 40 + 15 * bought + 5 * bought * bought;
  const REFUND = 0.75;   // share of the gold in a unit's upgrades that comes back when it leaves
  const DP_BACK = 0.6;   // share of its DP that comes back when it is called back (not when it is beaten)
  const REST = 4;        // seconds between waves with Auto-start on
  const KINDS = 8;       // room for this many kinds of unit in a waiting-time key
  const HOLD = 10;       // seconds of one pause in a room
  const CATCH_UP = 0.65; // share of the others' average purse a late joiner starts with
  const GIFTS = [10, 5]; // gold, DP
  const LEAD_ONLY = ['go', 'call', 'again', 'retry', 'show', 'fast', 'auto', 'begin', 'rush', 'dare'];

  // What can be set for a run. lives: 10 or 20. pace: 1 for quicker enemies. cap: more or fewer units each.
  // The last three are the Party Mutators. They go over the network in this order: add new ones at the end.
  const RULES = { map: 0, lives: 20, pace: 0, cap: 0, relics: 1, early: 1, flare: 1, catchup: 1, splits: 0, turbo: 0, ironclad: 0 };
  const RULE_KEYS = Object.keys(RULES);
  const LIMITS = { lives: [10, 20], cap: [-1, 2] };
  function cleanRules(from) {
    const out = {};
    for (const key of RULE_KEYS) {
      const [lo, hi] = key === 'map' ? [0, TD.MAPS.length - 1] : LIMITS[key] || [0, 1], v = from && Math.floor(Number(from[key]));
      out[key] = Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : RULES[key];
    }
    if (out.lives !== 10) out.lives = 20;
    return out;
  }
  const packRules = (rules) => RULE_KEYS.map((key) => rules[key]);
  const readRules = (row) => cleanRules(Object.fromEntries(RULE_KEYS.map((key, i) => [key, row[i]])));
  const same = (a, b) => RULE_KEYS.every((key) => a[key] === b[key]);

  // What a ping says, by number. 0 to 2 and 7 come out of Space, 3 to 6 are emotes, 8 to 11 are the calls
  // on the ping wheel: hold here, Camo, combo, need DP.
  const PING = { build: 0, heal: 1, focus: 2, emote: 3, plain: 7, call: 8, last: 11 };
  const lifeOf = (kind) => (kind >= PING.call ? CALL_LIFE : kind >= PING.emote && kind < PING.plain ? EMOTE_LIFE : PING_LIFE);

  const cleanName = (name) =>
    String(name == null ? '' : name).replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 14) || 'Player';
  const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const isKind = (type) => whole(type, 0, TD.UNITS.length - 1);
  const isTrap = (kind) => whole(kind, 0, TD.TRAPS.length - 1);
  const IN_HAND = 64;    // a trap in somebody's hand is this much more than its number, where a unit's type goes

  class Session {
    constructor(rules) {
      this.players = new Map(); // id -> { id, name, slot, tile, ghost }. ghost: the unit in their hand, as [c, r, type, dir]
      this.lead = 0;            // the id of whoever starts waves and sets the rules
      this.pings = [];
      this.pingSeq = 0;
      // tile -> { tile, type, dir, slot, level, aim, charge, shots, paid, hp, pops, seq, rush }. slot is the
      // owner's, level holds both upgrade paths (see units.js), aim is who it goes for (TD.PRIORITY), charge
      // runs 0 to 1, shots counts up to its next beam, paid is the gold in its upgrades, seq counts
      // deployments, rush is how many seconds it still works faster, fresh off the airship or after a Surge,
      // and surge how many until it can have another one.
      this.units = new Map();
      // tile -> { trap: true, tile, kind, slot, left, pops, charge }: the traps on the lanes (TD.TRAPS). slot is
      // whoever laid it, left how many walkers it still lasts for. charge is only there so that an assist has
      // somewhere to go.
      this.traps = new Map();
      this.seq = 0;
      this.cool = new Map(); // slot * KINDS + type -> seconds until that player can place that kind again
      this.sandbox = false;  // free units, no limit, no waiting
      this.fast = false;     // the battle runs at double speed
      this.auto = false;     // the next wave starts by itself
      this.rest = 0;         // seconds since the last wave, while Auto-start is counting
      this.holdLeft = 0;     // seconds left of somebody's pause in a room, and whose it is
      this.holdBy = 0;
      this.staging = false;  // a room that is still in its lobby: nobody is on the board yet, and nothing moves
      this.lift = 0;         // seconds left of the host's countdown to the next wave, or 0
      this.kept = null;      // everything as it was before this wave, to try it again
      this.rules = cleanRules(rules); // of this run
      this.next = this.rules;         // of the next one
      this.board = TD.createBoard(this.rules.map);
      this.sim = new TD.Sim(this.board, this.rules); // the battle, and everybody's purse
    }

    // Forgets the people, not the units: those stay on the board between rooms.
    clear() {
      this.players.clear(); this.pings = []; this.pingSeq = 0; this.holdLeft = this.lift = 0; this.staging = false;
      for (const bank of this.sim.banks.values()) bank.on = false;
    }
    wipe() { this.units.clear(); this.traps.clear(); this.cool.clear(); }

    // A new run, by these rules. The board and the battle are only built anew for another map.
    begin(rules, keepUnits) {
      const moved = TD.MAPS[rules.map] !== this.board.map;
      if (moved || !keepUnits) this.wipe();
      this.rules = this.next = rules;
      this.kept = null; this.rest = 0; this.holdLeft = this.lift = 0;
      if (moved) {
        this.board = TD.createBoard(rules.map);
        this.pings = [];
        for (const player of this.players.values()) player.tile = player.ghost = null;
        this.sim = new TD.Sim(this.board, rules, this.sim.banks);
      } else {
        this.sim.rules = rules;
        this.sim.reset();
      }
      this.sim.heads = Math.max(1, this.players.size);
    }
    restart() { this.begin(this.next); }
    get untouched() { return this.sim.phase === 'calm' && !this.sim.wave && !this.units.size; }
    // New rules count from the next run on, or at once if nothing has happened yet. Returns whether it was at once.
    setRules(rules) {
      this.next = cleanRules(rules);
      if (same(this.next, this.rules)) { this.next = this.rules; return true; }
      if (!this.untouched) return false;
      this.begin(this.next);
      return true;
    }
    get changing() { return this.next !== this.rules; }

    // After losing the star: a fresh run from an empty board (the sandbox keeps its units). The doors stay
    // shut, and Auto-start with them, until somebody opens wave 1.
    again() {
      if (this.sim.phase !== 'lost') return false;
      this.begin(this.next, this.sandbox);
      return true;
    }
    // ... or the board, the purses and the star as they were just before the wave that was lost.
    keep() {
      const copies = (things) => [...things.values()].map((thing) => Object.assign({}, thing));
      this.kept = { units: copies(this.units), traps: copies(this.traps), cool: [...this.cool], sim: this.sim.save() };
    }
    retry() {
      const { sim, kept } = this;
      if (sim.phase !== 'lost' || !kept) return false;
      sim.load(kept.sim);
      this.units = new Map(kept.units.map((unit) => [unit.tile, Object.assign({}, unit, { hp: sim.stats(unit).hp, seq: ++this.seq })]));
      this.traps = new Map((kept.traps || []).map((trap) => [trap.tile, Object.assign({}, trap)]));
      this.cool = new Map(kept.cool);
      this.rest = 0;
      return true;
    }

    unitAt(tile) { return (tile && this.units.get(tile)) || null; }
    trapAt(tile) { return (tile && this.traps.get(tile)) || null; }
    // Why this player cannot lay that trap there: '' for nothing, 'spot' for the tile, 'cost' for the DP.
    // Somebody else's trap stays where it is for as long as they are here, and a fresh one of the same sort
    // is not laid again.
    trapSnag(slot, kind, tile) {
      const sort = TD.TRAPS[kind], old = this.trapAt(tile);
      if (!sort || !TD.trapFits(tile) || this.unitAt(tile)) return 'spot';
      if (old && ((old.slot !== slot && this.sim.bankOf(old.slot).on) || (old.kind === kind && old.left >= sort.uses))) return 'spot';
      return this.sandbox || this.sim.bankOf(slot).dp >= sort.cost ? '' : 'cost';
    }
    countOf(slot) { let n = 0; for (const unit of this.units.values()) if (unit.slot === slot) n++; return n; }
    // Units a player may have at once: everybody's share of the board, and the places they have bought.
    get share() {
      const many = this.players.size;
      return Math.max(1, (many < CAPS.length ? CAPS[many] : 2) + this.rules.cap);
    }
    capOf(slot) { return this.sandbox ? Infinity : this.share + this.sim.bankOf(slot).places; }
    // How many more places this player may still buy.
    placesLeft(slot) {
      const many = this.players.size;
      return this.sandbox ? 0 : Math.max(0, (many < ROOM.length ? ROOM[many] : 2) - this.sim.bankOf(slot).places);
    }
    // Places are never bought on their own: placing a unit that has none pays for it. lacking: how many are
    // missing for one more unit, which is more than one only when friends came in and everybody's share shrank.
    lacking(slot) { return Math.max(0, this.countOf(slot) + 1 - this.capOf(slot)); }
    // The gold one more unit takes on top of its DP: 0 while there is a free place, Infinity when there is no more room to be had.
    roomCost(slot) {
      const missing = this.lacking(slot), { places } = this.sim.bankOf(slot);
      if (missing > this.placesLeft(slot)) return Infinity;
      let cost = 0;
      for (let i = 0; i < missing; i++) cost += placeCost(places + i);
      return cost;
    }
    waitFor(slot, type) { return this.sandbox ? 0 : this.cool.get(slot * KINDS + type) || 0; }
    goldBack(unit) { return Math.floor(unit.paid * REFUND); }
    dpBack(unit) { return this.sandbox ? 0 : Math.floor(TD.UNITS[unit.type].cost * DP_BACK); }
    hueOf(slot) { return this.sim.bankOf(slot).hue; }
    // A unit belongs to whoever placed it. When they are gone, anyone may look after it.
    mayTouch(slot, unit) { return unit.slot === slot || !this.sim.bankOf(unit.slot).on; }

    // Why this player cannot place one right now: '', 'full', 'gold' (for the place), 'wait' or 'cost' (the DP).
    snag(slot, type) {
      if (this.sandbox) return '';
      const room = this.roomCost(slot), bank = this.sim.bankOf(slot);
      if (room === Infinity) return 'full';
      if (bank.gold < room) return 'gold';
      if (this.waitFor(slot, type) > 0) return 'wait';
      return bank.dp < TD.costOf(type, bank) ? 'cost' : '';
    }
    affords(slot, cost) { return this.sandbox || this.sim.bankOf(slot).gold >= cost; }

    // Whether Auto-start is about to open the doors. It waits for a person at the start of a run and after
    // the last wave, so nobody misses winning.
    get counting() {
      const sim = this.sim;
      return this.auto && sim.phase === 'calm' && sim.wave > 0 && sim.wave !== TD.Sim.FINAL && !sim.show;
    }
    get countdown() { return Math.max(0, REST - this.rest); }

    open(what) {
      this.rest = this.lift = 0;
      if (this.sim.phase === 'wave') return false;
      this.sim.heads = Math.max(1, this.players.size);
      if (what === 'go') this.keep();
      return this.sim.start(what);
    }

    // row is [what, column, row, value, type]. what is place (value: facing), turn (facing), take,
    // up (value: path * 4 + the tier to buy), aim (who to go for), drive (let its charge go), surge, or
    // lay (value: which trap).
    // Without a tile: ['go'] for the next wave, ['call'] for the one after this while it is not quite over,
    // ['again'] and ['retry'] after a loss, ['show'] for the parade, ['clock'] for the Sky Clock, ['fast', 0 or 1],
    // ['auto', 0 or 1], ['dare', 0 or 1] for the next wave, ['ready', 0 or 1], ['gift', to, 0 gold or 1 DP], ['relic', which of the three], ['reroll'],
    // ['hold'] for a pause in a room, ['fund', k], ['sluice', k] and ['bell']. ['begin'] takes a room out of
    // its lobby, and ['rush', 0 or 1] is the host's countdown for whoever is not ready.
    // Returns true when it changed something.
    order(id, row) {
      const player = this.players.get(id);
      if (!player || !Array.isArray(row)) return false;
      const [what, c, r, value, type] = row, { sim } = this, { slot } = player, bank = sim.bankOf(slot);
      if (LEAD_ONLY.includes(what) && id !== this.lead) return false;
      if (what === 'begin') return this.leaveLobby();
      if (this.staging && what !== 'ready') return false;
      if (what === 'rush') {
        if (sim.phase !== 'calm') return false;
        this.lift = c ? LIFT : 0;
        return true;
      }
      if (what === 'again' || (what === 'go' && sim.phase === 'lost')) return this.again();
      if (what === 'retry') return this.retry();
      if (what === 'show') {
        if (sim.phase === 'lost' && !this.sandbox) this.wipe(); // a new run starts from an empty board
        return this.open(what);
      }
      if (what === 'go') return this.open(what);
      if (what === 'call') {
        if (!sim.call(Math.max(1, this.players.size))) return false;
        this.keepCalled();
        return true;
      }
      if (what === 'dare') return sim.setDare(!!c);
      if (what === 'clock') return sim.freeze(slot, this.sandbox);
      if (what === 'fast') { this.fast = !!c; return true; }
      if (what === 'auto') { this.auto = !!c; this.rest = 0; return true; }
      if (what === 'ready') { bank.ready = !!c && !bank.draft; return true; }
      if (what === 'relic') return whole(c, 0, 2) && sim.takeRelic(bank, c);
      if (what === 'reroll') return sim.reroll(bank, this.sandbox);
      if (what === 'fund') return whole(c, 0, 9) && sim.fund(slot, c, this.sandbox);
      if (what === 'sluice') return whole(c, 0, 9) && sim.throwSluice(slot, c, this.sandbox);
      if (what === 'bell') return sim.ring(slot);
      if (what === 'hold') return this.holdOn(player);
      if (what === 'gift') {
        const key = r ? 'dp' : 'gold', much = GIFTS[r ? 1 : 0];
        if (!whole(c, 0, MAX_PLAYERS - 1) || c === slot || !sim.bankOf(c).on || bank[key] < much) return false;
        const other = sim.bankOf(c);
        bank[key] -= much; bank.gave += much;
        other[key] = r ? Math.min(TD.Sim.DP_MOST, other.dp + much) : other.gold + much;
        sim.fire('G', 0, slot * 64 + c * 2 + (r ? 1 : 0));
        return true;
      }

      const tile = this.validTile([c, r]), unit = this.unitAt(tile);
      if (what === 'lay') {
        if (!tile || !whole(value, 0, TD.TRAPS.length - 1) || this.trapSnag(slot, value, tile)) return false;
        if (!this.sandbox) bank.dp -= TD.TRAPS[value].cost;
        this.traps.set(tile, { trap: true, tile, kind: value, slot, left: TD.TRAPS[value].uses, pops: 0, charge: 0 });
        return true;
      }
      if (what === 'place') {
        if (!tile || unit || !whole(value, 0, 3) || !isKind(type) || !TD.fits(type, tile) || this.snag(slot, type)) return false;
        if (!this.sandbox) {
          bank.dp -= TD.costOf(type, bank);
          const missing = this.lacking(slot); // room for it, if there was none left, for the rest of the run
          bank.gold -= this.roomCost(slot);
          bank.places += missing;
        }
        const fresh = { tile, type, dir: value, slot, level: 0, aim: 0, charge: TD.chargeOf(bank), shots: 0, paid: 0, hp: 0, pops: 0, seq: ++this.seq, rush: TD.rushOf(bank), surge: 0 };
        fresh.hp = sim.stats(fresh).hp;
        this.units.set(tile, fresh);
        this.traps.delete(tile); // a unit stands where it likes
        sim.landed(fresh);
        return true;
      }
      if (!unit || !this.mayTouch(slot, unit)) return false;
      if (what === 'take') {
        this.units.delete(tile);
        bank.gold += this.goldBack(unit);
        bank.dp = Math.max(bank.dp, Math.min(TD.Sim.DP_MOST, bank.dp + this.dpBack(unit)));
        this.sendHome(unit, slot);
      } else if (what === 'turn' && whole(value, 0, 3)) unit.dir = value;
      else if (what === 'aim' && whole(value, 0, TD.PRIORITY.length - 1)) unit.aim = value;
      else if (what === 'up' && whole(value, 1, 7)) {
        const path = value >> 2, tier = value & 3;
        if (!tier || TD.nextTier(unit.level, path) !== tier) return false;
        const { cost } = TD.UNITS[unit.type].paths[path].up[tier - 1];
        if (!this.affords(slot, cost)) return false;
        if (!this.sandbox) { bank.gold -= cost; unit.paid += cost; }
        const before = sim.stats(unit).hp;
        unit.level = TD.raise(unit.level, path);
        unit.hp += sim.stats(unit).hp - before;
        unit.shots = 0;
      } else if (what === 'drive') return sim.drive(unit);
      else if (what === 'surge') return sim.surge(unit, slot, this.sandbox);
      else return false;
      return true;
    }

    // Everybody onto the board. Being ready in the lobby does not count as being ready for a wave.
    leaveLobby() {
      if (!this.staging) return false;
      this.staging = false;
      this.sim.heads = Math.max(1, this.players.size);
      for (const bank of this.sim.banks.values()) bank.ready = false;
      return true;
    }

    // Between waves in a room, in real seconds: the doors open once everyone is ready, or when the host's
    // countdown is over. Never while somebody is still picking a relic (that has its own limit, see hurry).
    muster(seconds, deciding) {
      const { sim } = this, { here } = sim;
      if (this.staging || sim.phase !== 'calm' || here.length < 2) { this.lift = 0; return; }
      if (this.lift) this.lift = Math.max(0.01, this.lift - seconds);
      if (!deciding || sim.picking) return;
      if (this.lift === 0.01 || here.every((bank) => bank.ready)) this.open('go');
    }

    // The wave that was called early can be tried again too, without the stragglers of the one before.
    keepCalled() { this.keep(); this.kept.sim.wave--; }

    // One pause for each player in every wave. Whoever took it may end it sooner.
    holdOn(player) {
      const bank = this.sim.bankOf(player.slot);
      if (this.holdLeft > 0) {
        if (this.holdBy !== player.slot) return false;
        this.holdLeft = 0;
        return true;
      }
      if (this.sim.phase !== 'wave' || bank.paused) return false;
      bank.paused = true;
      this.holdLeft = HOLD; this.holdBy = player.slot;
      this.sim.fire('P', 0, player.slot);
      return true;
    }

    // That kind needs a while before it can be placed again.
    sendHome(unit, slot) { if (!this.sandbox) this.cool.set(slot * KINDS + unit.type, TD.restOf(unit.type, this.sim.bankOf(slot))); }

    // Real seconds in a room, whatever the battle does: pauses run out, and so does the time to pick a relic.
    tick(seconds, deciding) {
      this.holdLeft = this.sim.phase === 'wave' ? Math.max(0, this.holdLeft - seconds) : 0;
      if (deciding) this.sim.hurry(seconds);
      else for (const bank of this.sim.banks.values()) if (bank.draft) bank.left = Math.max(0, bank.left - seconds);
      this.muster(seconds, deciding);
    }

    // Time passing, on the battle's own clock. coasting: someone else decides, so only guess ahead.
    advance(seconds, coasting) {
      const sim = this.sim;
      for (const [key, left] of this.cool) {
        if (left > seconds) this.cool.set(key, left - seconds); else this.cool.delete(key);
      }
      sim.drip(seconds);
      this.rest = this.counting ? this.rest + seconds : 0;
      if (coasting) { sim.coast(seconds); return; }
      if (sim.phase !== 'wave') sim.heads = Math.max(1, this.players.size);
      if (this.counting && this.rest >= REST && !sim.picking) this.open('go');
      sim.advance(seconds, this.units, this.traps);
      // Beaten off the board: the upgrades pay back as usual, the DP is gone.
      for (const unit of sim.fallen.splice(0)) {
        sim.bankOf(unit.slot).gold += this.goldBack(unit);
        this.sendHome(unit, unit.slot);
      }
    }

    // prefer: the slot they had before, if they had one. Somebody who comes back gets their purse back, and
    // somebody new in the middle of a run a share of what the others have.
    add(id, name, prefer) {
      name = cleanName(name);
      const old = this.players.get(id), { sim } = this;
      if (old) { old.name = name; return old; }
      const taken = new Set([...this.players.values()].map((p) => p.slot));
      const free = Array.from({ length: MAX_PLAYERS }, (v, i) => i).filter((i) => !taken.has(i));
      const known = prefer !== undefined && free.includes(prefer) ? prefer : free.find((i) => sim.banks.has(i) && sim.banks.get(i).name === name);
      let slot = known;
      if (slot === undefined) slot = free.find((i) => !sim.banks.has(i));
      if (slot === undefined) slot = free.find((i) => !this.countOf(i));
      if (slot === undefined) slot = free.length ? free[0] : MAX_PLAYERS - 1;
      const bank = sim.bankOf(slot);
      if (known === undefined) {
        sim.emptyBank(slot);
        bank.doctrine = -1;
        const others = sim.here.filter((other) => other !== bank);
        if (this.rules.catchup && others.length && (sim.wave || sim.phase === 'wave')) {
          for (const key of ['gold', 'dp']) bank[key] = Math.max(bank[key], Math.floor(others.reduce((sum, other) => sum + other[key], 0) / others.length * CATCH_UP));
        }
        TD.signBank(bank);
      }
      bank.on = true; bank.name = name; bank.ready = false;
      bank.hue = this.freeHue(slot, bank.hue);
      const player = { id, name, slot, tile: null, ghost: null };
      this.players.set(id, player);
      return player;
    }

    remove(id) {
      const player = this.players.get(id);
      if (player) this.sim.bankOf(player.slot).on = false;
      this.players.delete(id);
    }

    rename(id, name) {
      const player = this.players.get(id);
      if (player) player.name = this.sim.bankOf(player.slot).name = cleanName(name);
    }

    // The colour they want, or the next one nobody else here has.
    freeHue(slot, hue) {
      const worn = new Set(this.sim.here.filter((bank) => bank.slot !== slot).map((bank) => bank.hue));
      for (let i = 0; i < 16; i++) if (!worn.has((hue + i) % 16)) return (hue + i) % 16;
      return hue;
    }
    // look: [colour, crest, doctrine]. A doctrine is for a whole run: it can only change before the first wave.
    dress(id, look) {
      const player = this.players.get(id);
      if (!player || !Array.isArray(look)) return;
      const bank = this.sim.bankOf(player.slot), [hue, crest, doctrine] = look;
      if (whole(hue, 0, 15)) bank.hue = this.freeHue(player.slot, hue);
      if (whole(crest, 0, 5)) bank.crest = crest;
      if (whole(doctrine, -1, TD.DOCTRINES.length - 1) && doctrine !== bank.doctrine && (!this.sim.wave || bank.doctrine < 0)) { bank.doctrine = doctrine; TD.signBank(bank); }
    }
    // Alone again after a room: everything on the board is yours now.
    adopt(slot) { for (const unit of this.units.values()) unit.slot = slot; for (const trap of this.traps.values()) trap.slot = slot; }

    validTile(spot) {
      if (!Array.isArray(spot) || !Number.isInteger(spot[0]) || !Number.isInteger(spot[1])) return null;
      return this.board.at(spot[0], spot[1]);
    }
    validGhost(ghost) {
      return Array.isArray(ghost) && this.validTile(ghost) && (isKind(ghost[2]) || isTrap(ghost[2] - IN_HAND)) && whole(ghost[3], 0, 3) ? ghost.slice(0, 4) : null;
    }

    look(id, spot, ghost) {
      const player = this.players.get(id);
      if (!player) return;
      player.tile = this.validTile(spot);
      player.ghost = this.validGhost(ghost);
    }

    // kind: an emote or a call, or nothing to let the place decide what is meant.
    ping(id, spot, now, kind) {
      const tile = this.validTile(spot);
      if (!tile || !this.players.has(id) || this.pings.length >= 24) return false;
      if (whole(kind, PING.call, PING.last)) {
        if (this.pings.filter((ping) => ping.id === id && ping.kind >= PING.call).length >= CALLS) return false;
      } else if (!whole(kind, PING.emote, PING.emote + 3)) kind = this.meant(tile);
      this.pings.push({ seq: ++this.pingSeq, id, tile, kind, at: now });
      return true;
    }
    meant(tile) {
      const unit = this.unitAt(tile), { boss } = this.sim;
      if (tile.kind === 'gate' || (boss && Math.hypot(boss.e.x - tile.c - 0.5, boss.e.z - tile.r - 0.5) < 1.6)) return PING.focus;
      if (unit) return unit.hp < this.sim.stats(unit).hp * 0.6 ? PING.heal : PING.plain;
      return TD.fitting(tile).length ? PING.build : PING.plain;
    }

    expire(now) { this.pings = this.pings.filter((ping) => now - ping.at < lifeOf(ping.kind)); }

    snapshot() {
      return {
        k: 'state',
        s: this.pingSeq, // so a later host keeps counting from here
        q: this.seq,
        r: [packRules(this.rules), packRules(this.next)],
        h: [Math.ceil(this.holdLeft), this.holdBy, Math.ceil(this.lift), this.staging ? 1 : 0],
        p: [...this.players.values()].map((p) => [p.id, p.name, p.slot, p.tile ? p.tile.c : -1, p.tile ? p.tile.r : -1, p.ghost || 0]),
        g: this.pings.map((g) => [g.seq, g.id, g.tile.c, g.tile.r, g.kind]),
        u: [...this.units.values()].map((u) => [u.tile.c, u.tile.r, u.dir, u.slot, u.type, u.level, u.aim, Math.floor(u.charge * 100), u.shots, u.paid,
          Math.ceil(u.hp), u.pops, u.seq, Math.ceil(u.rush), Math.ceil(u.surge)]),
        c: [...this.cool].map(([key, left]) => [key, Math.ceil(left)]),
        o: [this.sandbox ? 1 : 0, this.fast ? 1 : 0, this.auto ? 1 : 0],
        b: this.sim.snapshot(),
        x: [...this.traps.values()].map((t) => [t.tile.c, t.tile.r, t.kind, t.slot, t.left, t.pops]),
      };
    }

    // me: the id of the player here. keepTile: their newest choice has not reached the host yet.
    // keepUnits: the same for units this player has just changed.
    // Returns how many pings were new.
    restore(snap, now, me, keepTile, keepUnits) {
      if (!snap || !Array.isArray(snap.p) || !Array.isArray(snap.g)) return 0;
      if (Array.isArray(snap.r) && Array.isArray(snap.r[0]) && Array.isArray(snap.r[1])) {
        const rules = readRules(snap.r[0]), next = readRules(snap.r[1]);
        if (TD.MAPS[rules.map] !== this.board.map) { this.begin(rules); keepTile = keepUnits = false; }
        this.rules = this.sim.rules = rules;
        this.sim.mostLives = rules.lives;
        this.next = same(rules, next) ? rules : next;
      }
      const players = new Map();
      for (const row of snap.p.slice(0, MAX_PLAYERS)) {
        if (!Array.isArray(row) || !Number.isInteger(row[0])) continue;
        const [id, name, slot, c, r, ghost] = row;
        const kept = keepTile && id === me ? this.players.get(id) : null;
        players.set(id, {
          id,
          name: kept ? kept.name : cleanName(name),
          slot: whole(slot, 0, MAX_PLAYERS - 1) ? slot : 0,
          tile: kept ? kept.tile : this.validTile([c, r]),
          ghost: this.validGhost(ghost),
        });
      }
      this.players = players;
      if (Number.isInteger(snap.q)) this.seq = Math.max(this.seq, snap.q);
      if (Array.isArray(snap.h) && Number.isFinite(snap.h[0])) { this.holdLeft = Math.max(0, Math.min(HOLD, snap.h[0])); this.holdBy = whole(snap.h[1], 0, 15) ? snap.h[1] : 0; }
      const lift = Array.isArray(snap.h) && whole(snap.h[2], 0, LIFT) ? snap.h[2] : 0;
      if (!lift || !this.lift || Math.abs(lift - this.lift) > 1) this.lift = lift; // it runs smoothly here in between
      this.staging = Array.isArray(snap.h) && !!snap.h[3];
      if (Array.isArray(snap.o)) { this.sandbox = !!snap.o[0]; this.fast = !!snap.o[1]; this.auto = !!snap.o[2]; }

      const sim = this.sim, mine = players.get(me), purse = mine && sim.banks.get(mine.slot), { gold, dp, places } = purse || {}; // as they were before the snapshot
      const was = sim.phase, wave = sim.wave;
      // Whoever becomes the host in the middle of this wave must be able to offer it again.
      if (was !== 'wave' && snap.b && Array.isArray(snap.b.s) && snap.b.s[0] === 1) this.keep();
      sim.restore(snap.b);
      if (was === 'wave' && sim.phase === 'wave' && sim.wave === wave + 1) this.keepCalled();
      if (sim.phase === 'calm' && !sim.wave) this.kept = null;
      if (keepUnits) { // what was just spent is not back yet
        const bank = mine && sim.banks.get(mine.slot);
        if (bank && purse) { bank.gold = Math.min(gold, bank.gold); bank.dp = Math.min(dp, bank.dp); bank.places = Math.max(places, bank.places); }
      } else {
        if (Array.isArray(snap.u)) {
          const units = new Map();
          for (const row of snap.u.slice(0, this.board.tiles.length)) {
            if (!Array.isArray(row)) continue;
            const [c, r, dir, slot, type, level, aim, charge, shots, paid, hp, pops, seq, rush, surge] = row, tile = this.validTile([c, r]);
            if (!tile || !whole(dir, 0, 3) || !isKind(type) || !TD.fits(type, tile)) continue;
            const unit = {
              tile, type, dir, slot: whole(slot, 0, MAX_PLAYERS - 1) ? slot : 0,
              level: TD.legalLevel(level) ? level : 0, aim: whole(aim, 0, TD.PRIORITY.length - 1) ? aim : 0,
              charge: whole(charge, 0, 100) ? charge / 100 : 0, shots: whole(shots, 0, 9) ? shots : 0, paid: whole(paid, 0, 9999) ? paid : 0,
              hp: 0, pops: whole(pops, 0, 1e7) ? pops : 0, seq: whole(seq, 0, 1e9) ? seq : 0, rush: whole(rush, 0, 99) ? rush : 0, surge: whole(surge, 0, 99) ? surge : 0,
            };
            const most = sim.stats(unit).hp;
            unit.hp = whole(hp, 0, 9999) ? Math.min(most, hp) : most;
            units.set(tile, unit);
          }
          this.units = units;
        }
        if (Array.isArray(snap.x)) {
          const traps = new Map();
          for (const row of snap.x.slice(0, this.board.tiles.length)) {
            if (!Array.isArray(row)) continue;
            const [c, r, kind, slot, left, pops] = row, tile = this.validTile([c, r]);
            if (!TD.trapFits(tile) || !isTrap(kind) || !whole(left, 1, 63) || this.units.has(tile)) continue;
            traps.set(tile, { trap: true, tile, kind, slot: whole(slot, 0, MAX_PLAYERS - 1) ? slot : 0, left, pops: whole(pops, 0, 1e7) ? pops : 0, charge: 0 });
          }
          this.traps = traps;
        } else if (this.traps.size) this.traps = new Map(); // a host from before there were traps
        if (Array.isArray(snap.c)) {
          this.cool = new Map(snap.c.slice(0, 128).filter((row) => Array.isArray(row) && whole(row[0], 0, MAX_PLAYERS * KINDS - 1) && whole(row[1], 0, 60)));
        }
      }
      let fresh = 0;
      for (const row of snap.g.slice(0, 24)) {
        if (!Array.isArray(row) || !Number.isInteger(row[0]) || row[0] <= this.pingSeq) continue;
        const tile = this.validTile([row[2], row[3]]);
        this.pingSeq = row[0];
        if (tile) { this.pings.push({ seq: row[0], id: row[1], tile, kind: whole(row[4], 0, PING.last) ? row[4] : PING.plain, at: now }); fresh++; }
      }
      if (Number.isInteger(snap.s)) this.pingSeq = Math.max(this.pingSeq, snap.s);
      return fresh;
    }
  }

  Object.assign(Session, { lifeOf, PING, GIFTS, HOLD, LIFT, IN_HAND, cleanName, cleanRules });
  TD.Session = Session;
})(window);
