// What makes one run, and one player, different from the next: relics, starting doctrines, and the
// numbers of a unit with its owner's relics in them. Only data and sums, no drawing.
// Relics and doctrines go over the network as their place in these lists: add new ones at the end.
(function (root) {
  const TD = root.TD = root.TD || {};
  const T = TD.TYPE, EL = TD.EL;
  const HELI = 4, RISK = 5; // two more sorts, after the four elements
  // One small picture for each sort, 24 by 24: a flame, a cut gem, a drop, a star, a parachute and a paper.
  const ICONS = [
    'M12 1c1 4 7 7 7 13.500C19 20 16 23 12 23s-7-3-7-8.500c0-3 1.500-5 3-6.500 0 2 .5 3 1.500 3.500C9 8 10 4 12 1z',
    'M7 3h10l5 6-10 13L2 9zM8 9.500l4 7.500 4-7.500z',
    'M12 1c4 6 7.500 9.500 7.500 14a7.500 7.500 0 0 1-15 0C4.500 10.500 8 7 12 1z',
    'M12 0l3 9 9 3-9 3-3 9-3-9-9-3 9-3z',
    'M1 10a11 9 0 0 1 22 0l-8.500 7h-5zM9 18.500h6V23H9z',
    'M4 1h12l4 4v18H4zM7 8v2.200h10V8zM7 12v2.200h10V12zM7 16v2.200h6V16z',
  ];
  const SORTS = [...TD.ELEMENTS, { name: 'Helidrop', css: '#ffd34d' }, { name: 'Contract', css: '#ff6f7f' }].map((sort, i) => Object.assign({ icon: ICONS[i] }, sort));

  // tune(s, type) changes the numbers of every unit its owner has; s is a fresh copy. What cannot be said
  // that way is looked up by id in sim.js and session.js.
  const RELICS = [
    { id: 'coals', sort: EL.ember, name: 'Banked Coals', say: 'Mortar shells burst 20% wider', tune(s, type) { if (type === T.mortar) s.blast *= 1.2; } },
    { id: 'steam', sort: EL.ember, name: 'Cinder Heart', say: 'Steam Bursts reach further and hit for 2 more' },
    { id: 'hearth', sort: EL.ember, name: 'Hearthstone', say: 'Mortar shells leave coals burning where they land', tune(s, type) { if (type === T.mortar) s.embers = Math.max(s.embers || 0, 2); } },
    { id: 'wick', sort: EL.ember, name: 'Everburning Wick', say: 'Lamplighters burn through iron and hit for 1 more', tune(s, type) { if (type === T.lamplighter) { s.sharp = false; s.hit++; s.element = EL.ember; } } },
    { id: 'lens', sort: EL.glass, name: 'Facet Lens', say: 'Lookout beams hit for 3 more', tune(s, type) { if (type === T.lookout) s.beam += 3; } },
    { id: 'edge', sort: EL.glass, name: 'Glass Edge', say: 'Shatters hit twice as hard' },
    { id: 'glazing', sort: EL.glass, name: 'Double Glazing', say: 'Lookouts shoot 15% faster', tune(s, type) { if (type === T.lookout) s.wait *= 0.87; } },
    { id: 'orchard', sort: EL.glass, name: 'Long Orchard', say: 'Lookouts reach 1 tile further', tune(s, type) { if (type === T.lookout) { s.deep++; s.beamReach++; } } },
    { id: 'salt', sort: EL.brine, name: 'Salt Line', say: 'Lane units have 30% more health', tune(s) { if (s.block) s.hp *= 1.3; } },
    { id: 'undertow', sort: EL.brine, name: 'Undertow', say: 'Tide Pushers shove half a tile further', tune(s, type) { if (type === T.tide) s.push += 0.5; } },
    { id: 'anchor', sort: EL.brine, name: 'Deep Anchor', say: 'Bulwarks hold 1 more enemy', tune(s, type) { if (type === T.bulwark) s.block++; } },
    { id: 'snap', sort: EL.brine, name: 'Cold Snap', say: 'Deep Freezes last 0.8 seconds longer' },
    { id: 'reader', sort: EL.star, name: 'Night Reader', say: 'Overdrives charge 25% faster', tune(s) { s.gain *= 1.25; } },
    { id: 'pears', sort: EL.star, name: 'Spare Pears', say: 'Stargazers heal 5 more each time', tune(s, type) { if (type === T.stargazer) s.heal += 5; } },
    { id: 'eyes', sort: EL.star, name: 'Borrowed Night', say: 'All your units see Camo', tune(s) { s.camo = true; } },
    { id: 'falling', sort: EL.star, name: 'Falling Star', say: 'Your DP comes in 25% faster' },
    { id: 'helidrop', sort: HELI, name: 'Helidrop', say: 'Units work 60% faster for 4 seconds after they land' },
    { id: 'landing', sort: HELI, name: 'Soft Landing', say: 'Units that leave are ready to return 35% sooner' },
    { id: 'glassdeal', sort: RISK, name: 'Glass Contract', say: 'Your units hit 40% harder but have 30% less health. Bring a medic', tune(s) { s.power *= 1.4; s.hp *= 0.7; } },
    { id: 'toll', sort: RISK, name: "Landlord's Toll", say: 'Pops pay 50% more gold, but every unit costs 2 more DP' },
    { id: 'bunch', sort: EL.ember, name: 'Ripe Bunch', say: 'Banana Throwers throw 1 more banana each time', tune(s, type) { if (type === T.banana) s.bunch++; } },
    { id: 'whetstone', sort: EL.brine, name: 'Salt Whetstone', say: 'Harpoons hit for 5 more', tune(s, type) { if (type === T.harpooner) s.hit += 5; } },
    { id: 'hall', sort: EL.glass, name: 'Singing Hall', say: 'Glass Harmonicas reach 1 tile further all round', tune(s, type) { if (type === T.harmonica) { s.near--; s.deep++; s.wide++; } } },
  ];

  const DOCTRINES = [
    { name: 'Ember', sort: EL.ember, say: 'Mortar shells burst 10% wider and leave coals burning', tune(s, type) { if (type === T.mortar) { s.blast *= 1.1; s.embers = Math.max(s.embers || 0, 1); } } },
    { name: 'Glass', sort: EL.glass, say: 'Lookouts shoot 12% faster, and every 4th shot is a beam', tune(s, type) { if (type === T.lookout) { s.wait *= 0.88; s.every = Math.min(s.every, 4); } } },
    { name: 'Brine', sort: EL.brine, say: 'Lane units have 20% more health, and soak whoever they hold in Brine', tune(s) { if (s.block) s.hp *= 1.2; } },
    { name: 'Starlight', sort: EL.star, say: 'Overdrives charge 25% faster, and start each wave at 20%', tune(s) { s.gain *= 1.25; } },
    { name: 'Helidrop Tactician', sort: HELI, say: 'Units land with 30% charge and work 60% faster for 3 seconds' },
  ];
  // Resonance: 2 of one sort, relics and the doctrine together, add this. 3 make it half as strong again.
  // Contracts have none. The numbers are at the top of sim.js.
  const RESONANCE = [
    'Steam Bursts and Solar Flares leave burning coals', 'Shatters splash onto one more enemy', 'Held and frozen enemies take 25% more damage',
    'Two Overdrives in a row link up', 'Units land with a shockwave that slows',
  ];

  // Crests a player can wear on their units and beside their name, each 24 by 24. New ones at the end.
  const CRESTS = [
    { name: 'Star', path: 'M12 1l3.2 7.400 8 .7-6.100 5.300 1.900 7.900L12 18l-7 4.300 1.900-7.900L.8 9.100l8-.7z' },
    { name: 'Pear', path: 'M13 1h3l-1.500 4.500c2.500 1 2.500 4 3 6 2.500 1.500 3.500 3.500 3.500 5.500 0 4-4 6-9 6s-9-2-9-6c0-2 1-4 3.500-5.500.5-2 .5-5 4-6z' },
    { name: 'Anchor', path: 'M12 1a3.500 3.500 0 0 1 1.500 6.600V10H18v3h-4.500v6.500c3-.5 5-2.500 5.500-5l-2 .5 3-5 3 5-1.500-.2C21 20 16.500 23 12 23S3 20 2.500 14.800L1 15l3-5 3 5-2-.5c.5 2.500 2.500 4.500 5.500 5V13H6v-3h4.500V7.600A3.500 3.500 0 0 1 12 1z' },
    { name: 'Flame', path: 'M12 1c1 4 7 7 7 13.500C19 20 16 23 12 23s-7-3-7-8.500c0-3 1.500-5 3-6.500 0 2 .5 3 1.500 3.500C9 8 10 4 12 1z' },
    { name: 'Key', path: 'M12 1a6 6 0 0 1 1.800 11.700V15H17v3h-3.200v2H17v3h-6.800V12.700A6 6 0 0 1 12 1zM12 4.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5z' },
    { name: 'Moon', path: 'M15 1.500A11 11 0 1 0 22.500 15 9 9 0 0 1 15 1.500z' },
  ];

  const placeOf = new Map(RELICS.map((relic, i) => [relic.id, i]));
  const has = (bank, id) => bank.relics.includes(placeOf.get(id));

  // A unit's numbers as its owner has them. bank: that player's purse, which holds the relics (see sim.js);
  // its `sig` says in a few letters which ones, and must be renewed with TD.signBank when they change.
  const known = new WeakMap();
  TD.signBank = (bank) => {
    bank.sig = bank.doctrine + ':' + bank.relics.join();
    // How many of each sort they have.
    bank.sets = SORTS.map((sort, k) => bank.relics.filter((i) => RELICS[i].sort === k).length + (DOCTRINES[bank.doctrine] && DOCTRINES[bank.doctrine].sort === k ? 1 : 0));
  };
  // How strong a sort resonates: 0, 1 with two of it, 1.5 with three.
  TD.resonance = (bank, sort) => (!RESONANCE[sort] || bank.sets[sort] < 2 ? 0 : bank.sets[sort] < 3 ? 1 : 1.5);
  TD.tuned = (type, level, tile, bank) => {
    const base = TD.statsOf(type, level, tile);
    if (!bank) return base;
    let all = known.get(base);
    if (!all) known.set(base, all = new Map());
    let s = all.get(bank.sig);
    if (s) return s;
    s = Object.assign({}, base, { power: 1 });
    const doctrine = DOCTRINES[bank.doctrine];
    if (doctrine && doctrine.tune) doctrine.tune(s, type);
    for (const i of bank.relics) if (RELICS[i].tune) RELICS[i].tune(s, type);
    if (tile && tile.zone === 1 && s.element === EL.ember && !s.blast) s.power *= 1.15; // The Kilns, for an Ember unit without shells
    s.hp = Math.round(s.hp);
    s.reach = s.deep + 0.45;
    all.set(bank.sig, s);
    return s;
  };

  // Three different relics this player does not have yet, the first from their own doctrine if there is one.
  // but: none of these, when they had it dealt again.
  TD.dealRelics = (bank, but) => {
    const left = RELICS.map((relic, i) => i).filter((i) => !bank.relics.includes(i) && !(but && but.includes(i))), out = [];
    const draw = (from) => { const i = from[Math.floor(Math.random() * from.length)]; left.splice(left.indexOf(i), 1); out.push(i); };
    const own = DOCTRINES[bank.doctrine], mine = own ? left.filter((i) => RELICS[i].sort === own.sort) : [];
    if (mine.length) draw(mine);
    while (out.length < 3 && left.length) draw(left);
    return out;
  };

  // Which kinds of unit among `units` this relic does something for, for the words on its card. One that is
  // about a reaction only counts when both of its elements are on the board.
  const PAIRS = { steam: [EL.brine, EL.ember], edge: [EL.star, EL.glass], snap: [EL.brine, EL.star] };
  TD.boosts = (i, units, bank) => {
    const { id, tune } = RELICS[i], pair = PAIRS[id], out = new Set();
    const now = units.map((unit) => TD.tuned(unit.type, unit.level, unit.tile, bank)), elements = new Set(now.map((s) => s.element));
    if (pair && !pair.every((element) => elements.has(element))) return [];
    units.forEach((unit, n) => {
      if (pair) { if (pair.includes(now[n].element)) out.add(unit.type); return; }
      if (!tune) return;
      const then = Object.assign({}, now[n]);
      tune(then, unit.type);
      if (Object.keys(then).some((key) => then[key] !== now[n][key])) out.add(unit.type);
    });
    return [...out].sort((a, b) => a - b);
  };

  // Why a relic helps nobody on the board right now, in a few words: who it is waiting for.
  TD.relicWaits = (i, bank) => {
    const { id, tune } = RELICS[i], pair = PAIRS[id];
    if (pair) return 'Needs ' + pair.map((element) => TD.ELEMENTS[element].name).join(' and ') + ' units together';
    if (!tune) return 'Helps you, whatever you place';
    const types = TD.UNITS.map((unit, type) => type).filter((type) => {
      const now = TD.tuned(type, 0, null, bank), then = Object.assign({}, now);
      tune(then, type);
      return Object.keys(then).some((key) => then[key] !== now[key]);
    });
    return types.length === 1 ? 'Waits for a ' + TD.UNITS[types[0]].name : 'Helps the units you place next';
  };

  // What this relic changes about one unit that is on the board, as short tokens with the numbers before and
  // after, for the words on its card.
  TD.relicGains = (i, unit, bank) => {
    const { tune } = RELICS[i];
    if (!tune) return [];
    const now = TD.tuned(unit.type, unit.level, unit.tile, bank), then = Object.assign({}, now);
    tune(then, unit.type);
    then.hp = Math.round(then.hp);
    const out = TD.gainsOf(unit.type, now, then);
    if (then.power !== now.power) out.unshift('Hits +' + Math.round((then.power / now.power - 1) * 100) + '%');
    if (then.gain !== now.gain) out.push('Charges +' + Math.round((then.gain / now.gain - 1) * 100) + '%');
    return out.map((text) => text.replace('+-', '−'));
  };

  TD.iconOf = (sort, size) => '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" aria-hidden="true"><path d="' + ICONS[sort] + '" fill="currentColor"/></svg>';
  TD.RELICS = RELICS;
  TD.DOCTRINES = DOCTRINES;
  TD.SORTS = SORTS;
  TD.CRESTS = CRESTS;
  TD.hasRelic = has;
  TD.RESONANCE = RESONANCE;
  TD.HELI = HELI;
  // The two doctrines that do more than change numbers: whether whoever they hold is soaked in Brine, and
  // whether their units are warm when the doors open.
  TD.soaks = (bank) => bank.doctrine === 2;
  TD.warmOf = (bank) => bank.doctrine === 3;
  // Seconds a fresh unit works 60% faster, the charge it lands with, and what one more costs or how soon it
  // is back, for its owner.
  TD.rushOf = (bank) => (has(bank, 'helidrop') ? 4 : 0) + (bank.doctrine === 4 ? 3 : 0);
  TD.chargeOf = (bank) => (bank.doctrine === 4 ? 0.3 : 0);
  TD.costOf = (type, bank) => TD.UNITS[type].cost + (bank && has(bank, 'toll') ? 2 : 0);
  TD.restOf = (type, bank) => TD.UNITS[type].redeploy * (bank && has(bank, 'landing') ? 0.65 : 1);
})(window);
