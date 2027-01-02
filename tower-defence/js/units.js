// The nine units: what they cost, where they stand, what they do and how they grow. Only numbers
// and words, no drawing. A unit's level is one number for both of its upgrade paths: tiers bought on
// path A times 4, plus tiers bought on path B. Each path has 3 tiers, and only one may be finished
// while the other stops at 2.
(function (root) {
  const TD = root.TD = root.TD || {};
  const TYPE = { lamplighter: 0, bulwark: 1, lookout: 2, mortar: 3, stargazer: 4, tide: 5, banana: 6, harpooner: 7, harmonica: 8 }; // they go over the network as numbers: new ones at the end
  // The four elements. Two different ones on the same enemy can react (see touch() in sim.js).
  const EL = { ember: 0, glass: 1, brine: 2, star: 3 };
  const ELEMENTS = [{ name: 'Ember', css: '#ff8a3c' }, { name: 'Glass', css: '#62e0bd' }, { name: 'Brine', css: '#62baff' }, { name: 'Starlight', css: '#bd9dff' }];
  const OF_TYPE = [EL.star, EL.brine, EL.glass, EL.ember, EL.star, EL.brine, EL.ember, EL.brine, EL.glass]; // a Lamplighter with Open Flame is Ember instead

  // Who they are: a name, a pitch for their voice, and what they say when deployed and on Overdrive.
  const PEOPLE = [
    { who: 'Vesper', pitch: 560, deploy: ['Lamps up!', 'Evening. Again.'], drive: ['Everybody look up!', 'Let there be supper!'] },
    { who: 'Bram', pitch: 210, deploy: ['Nobody gets by.', 'Feet planted.'], drive: ['Back to your door!', 'Mind the wall!'] },
    { who: 'Mirri', pitch: 740, deploy: ['I can hear them.', 'Eyes on the lane!'], drive: ['One line, all of you!', 'Hold still, please!'] },
    { who: 'Cinder', pitch: 330, deploy: ['Kiln is hot!', 'Who ordered pots?'], drive: ['Everything in the oven!', 'Fire sale!'] },
    { who: 'Lina', pitch: 880, deploy: ['Pears for everyone.', 'Tell me where it hurts.'], drive: ['Shh. Good night.', 'Sleep, little ones.'] },
    { who: 'Gale', pitch: 450, deploy: ['Tide is coming in!', 'Brought my own wind.'], drive: ['Out with the tide!', 'Whoosh!'] },
    { who: 'Pip', pitch: 640, deploy: ['Fresh bunch, coming up!', 'Mind your step.'], drive: ['Bananas for everybody!', 'Slip and slide!'] },
    { who: 'Marrow', pitch: 240, deploy: ['Big ones only, please.', 'One throw. One coat.'], drive: ['Reel them in!', 'The great catch!'] },
    { who: 'Celeste', pitch: 820, deploy: ['Shall we begin?', 'Is everyone in tune?'], drive: ['Once more, all together!', 'Encore!'] },
  ];

  // cost: DP to place it. redeploy: seconds until that kind is ready again after leaving the board.
  // near, deep, wide: rows it covers ahead, and tiles to each side. climb: highest tile it reaches.
  // wait: seconds between shots. aim: how long an idle unit draws back before its first one.
  // full: hits that fill its charge ring. air: whether it reaches Kites. hp: health.
  // sharp: bounces off iron. camo: sees Camo. picks: whether it can be told who to go for.
  // home: the district (as in board.js) whose perk suits it, for the hint over the dock.
  // first: who it goes for when it is new, as a place in PRIORITY; 0 if left out.
  // An upgrade's `set` replaces numbers, `plus` adds to them and `times` multiplies them.
  const UNITS = [
    {
      id: 'lamplighter', name: 'Lamplighter', role: 'Vanguard', cost: 8, redeploy: 8, stands: ['lane'], badge: 'Lane', home: 4,
      needs: 'a lane tile',
      say: 'Stands in the lane and holds 2 enemies. Earns you DP all through a wave, so place this one first.',
      drive: 'Pays DP at once and lights up every Camo enemy',
      base: { near: 1, deep: 1, wide: 0, climb: 0.3, wait: 0.8, aim: 0.12, air: false, full: 18, hp: 45, hit: 1, hits: 2, block: 2, sharp: true, dp: 2, dpWait: 6, flare: 12 },
      paths: [
        { name: 'Lamp oil', up: [
          { name: 'Full Oil Can', cost: 25, say: 'Pays 3 DP each time instead of 2', set: { dp: 3 } },
          { name: 'Penny Wick', cost: 70, say: 'Pays every 4 seconds instead of 6, with 2 gold on top', set: { dpWait: 4, coin: 2 } },
          { name: 'Lantern Night', cost: 120, say: 'Pays 5 DP each time, and the Flare pays 25', set: { dp: 5, flare: 25 } },
        ] },
        { name: 'Lamp pole', up: [
          { name: 'Weighted Pole', cost: 25, say: 'Hits for 1 more', plus: { hit: 1 } },
          { name: 'Stout Boots', cost: 50, say: 'Holds 3 enemies and has 35 more health', plus: { block: 1, hits: 1, hp: 35 } },
          { name: 'Open Flame', cost: 130, say: 'Burns everyone up to 2 tiles ahead, iron and Camo too', set: { deep: 2, hits: 99, sharp: false, camo: true }, plus: { hit: 1 } },
        ] },
      ],
    },
    {
      id: 'bulwark', name: 'Bulwark', role: 'Defender', cost: 16, redeploy: 18, stands: ['lane'], badge: 'Lane', home: 3,
      needs: 'a lane tile',
      say: 'A wall in the lane. Holds 3 enemies, takes the blows, and slams everyone nearby.',
      drive: 'Hits everyone ahead and throws them back',
      base: { near: 1, deep: 1, wide: 1, climb: 0.3, wait: 1.3, aim: 0.17, air: false, full: 26, hp: 120, hit: 1, block: 3, numb: 0, mend: 0 },
      paths: [
        { name: 'Wall', up: [
          { name: 'Thick Plate', cost: 30, say: '60 more health', plus: { hp: 60 } },
          { name: 'Bastion', cost: 65, say: 'Holds 5 enemies', plus: { block: 2 } },
          { name: 'Living Wall', cost: 160, say: '100 more health, and heals itself for 5 a second', set: { mend: 5 }, plus: { hp: 100 } },
        ] },
        { name: 'Slam', up: [
          { name: 'Heavy Slam', cost: 35, say: 'Slams for 1 more', plus: { hit: 1 } },
          { name: 'Quake Slam', cost: 70, say: 'Slams reach 2 tiles ahead and slow whoever they hit', set: { deep: 2, numb: 1.1 } },
          { name: 'Hammerfall', cost: 170, say: 'Slams for 5, almost twice as often', set: { hit: 5 }, times: { wait: 0.55 } },
        ] },
      ],
    },
    {
      id: 'lookout', name: 'Lookout', role: 'Sniper', cost: 12, redeploy: 14, stands: ['high'], badge: 'High', home: 2, picks: true,
      needs: 'high ground, with the metal frame',
      say: 'Shoots fast and hits Kites. Every 5th shot is a beam that goes through everyone in line, iron and all.',
      drive: 'Fires one huge beam straight ahead',
      base: { near: 1, deep: 3, wide: 1, climb: 9, wait: 0.5, aim: 0.1, air: true, full: 34, hp: 30, hit: 1, sharp: true, bolts: 1, every: 5, beam: 3, beamReach: 3.6, beamWide: 0.27 },
      paths: [
        { name: 'Spyglass', up: [
          { name: 'Quick Hands', cost: 30, say: 'Shoots a third faster', times: { wait: 0.72 } },
          { name: 'Night Eyes', cost: 60, say: 'Sees Camo, and sees 1 tile further', set: { camo: true }, plus: { deep: 1, beamReach: 1 } },
          { name: 'Scatter Volley', cost: 160, say: 'Shoots 3 enemies at once', set: { bolts: 3 } },
        ] },
        { name: 'Rail', up: [
          { name: 'Long Barrel', cost: 30, say: 'Beams hit for 2 more', plus: { beam: 2 } },
          { name: 'Rail Piercer', cost: 70, say: 'Every 3rd shot is a longer, wider beam', set: { every: 3, beamWide: 0.34 }, plus: { beamReach: 1.6 } },
          { name: 'Star Lance', cost: 180, say: 'Beams hit for 10. Bolts go through iron and doors', set: { sharp: false, beam: 10 }, plus: { hit: 1 } },
        ] },
      ],
    },
    {
      id: 'mortar', name: 'Kiln Mortar', role: 'Artillery', cost: 18, redeploy: 18, stands: ['high'], badge: 'High', home: 1, picks: true,
      needs: 'high ground, with the metal frame',
      say: 'Lobs slow shells that burst over a crowd and break iron. Cannot hit Kites or the tile next to it.',
      drive: 'Throws six shells in a row',
      base: { near: 2, deep: 4, wide: 1, climb: 9, wait: 2.1, aim: 0.25, air: false, full: 30, hp: 30, hit: 1, blast: 0.75 },
      paths: [
        { name: 'Clay', up: [
          { name: 'Hot Clay', cost: 35, say: 'Shells hit for 1 more', plus: { hit: 1 } },
          { name: 'Big Pots', cost: 65, say: 'Bursts 30% wider', times: { blast: 1.3 } },
          { name: 'Ember Pool', cost: 160, say: 'Shells hit for 2 more and leave coals burning', set: { embers: 3 }, plus: { hit: 2 } },
        ] },
        { name: 'Fuse', up: [
          { name: 'Quick Fuse', cost: 35, say: 'Throws a third more often', times: { wait: 0.75 } },
          { name: 'Cluster Pots', cost: 80, say: 'Each shell breaks into 3 smaller ones', set: { split: 3 } },
          { name: 'Clay Storm', cost: 180, say: 'Each shell breaks into 6 and hits for 1 more', set: { split: 6 }, plus: { hit: 1 } },
        ] },
      ],
    },
    {
      id: 'stargazer', name: 'Stargazer', role: 'Medic', cost: 14, redeploy: 14, stands: ['high', 'ground'], badge: 'High/Low', home: 2,
      needs: 'high or low ground',
      say: 'Shines a cone of cold light. It heals your lane units, slows enemies, and shows Camo.',
      drive: 'Freezes every enemy in the cone and heals your units there',
      base: { near: 1, deep: 2, wide: 1, climb: 9, wait: 1.4, aim: 0.2, air: true, full: 30, hp: 30, slow: 0.25, strip: 4, heal: 6, healAll: false, camo: true },
      paths: [
        { name: 'Pear light', up: [
          { name: 'Ripe Pears', cost: 30, say: 'Heals 4 more each time', plus: { heal: 4 } },
          { name: 'Orchard Bloom', cost: 65, say: 'Heals everyone in the cone, not just the worst hurt', set: { healAll: true } },
          { name: 'Night Harvest', cost: 150, say: 'Heals 10 more each time, and reaches 1 tile further', plus: { heal: 10, deep: 1 } },
        ] },
        { name: 'Cold light', up: [
          { name: 'Colder Light', cost: 30, say: 'Enemies in the cone walk 40% slower', set: { slow: 0.4 } },
          { name: 'Glass Breaker', cost: 75, say: 'Slowed enemies take 1 more from every hit', set: { brittle: 1 } },
          { name: 'Long Night', cost: 160, say: 'Slows by 60%, reaches 1 tile further, and strips doors twice as fast', set: { slow: 0.6, strip: 8 }, plus: { deep: 1 } },
        ] },
      ],
    },
    {
      id: 'tide', name: 'Tide Pusher', role: 'Specialist', cost: 12, redeploy: 14, stands: ['lane', 'high'], badge: 'Lane/High', home: 3,
      needs: 'a lane tile or high ground',
      say: 'Shoves enemies back the way they came, or into a pit if one is behind them. Holds 1 on the lane.',
      drive: 'Washes back everyone in a stretch three tiles wide',
      // push: tiles they go back. heavy: moves doors and heavy coats too. stun: seconds they stand still after it.
      base: { near: 1, deep: 2, wide: 0, climb: 9, wait: 2.7, aim: 0.22, air: false, full: 20, hp: 60, hit: 1, block: 1, push: 0.8, heavy: false, stun: 0, numb: 0 },
      paths: [
        { name: 'Surge', up: [
          { name: 'Spring Tide', cost: 30, say: 'Shoves half a tile further', plus: { push: 0.5 } },
          { name: 'Long Swell', cost: 65, say: 'Reaches 1 tile further and hits for 1 more', plus: { deep: 1, hit: 1 } },
          { name: 'Heavy Surge', cost: 160, say: 'Shoves Doormen and Bailiffs too, and stuns for a moment', set: { heavy: true, stun: 0.6 } },
        ] },
        { name: 'Gust', up: [
          { name: 'Quick Fins', cost: 30, say: 'Shoves a third more often', times: { wait: 0.75 } },
          { name: 'Cold Spray', cost: 70, say: 'Whoever is shoved walks slower for 1.5 seconds', set: { numb: 1.5 } },
          { name: 'Quick Gust', cost: 160, say: 'Shoves even more often, and slows for 2.5 seconds', set: { numb: 2.5 }, times: { wait: 0.7 } },
        ] },
      ],
    },
    {
      id: 'banana', name: 'Banana Thrower', role: 'Trapper', cost: 13, redeploy: 14, stands: ['high'], badge: 'High', home: 1, picks: true,
      needs: 'high ground, with the metal frame',
      say: 'Lobs roasted bananas into the lane. The peels stay there, and whoever steps on one falls flat, door and all.',
      drive: 'Covers every lane tile in its reach with peels',
      // bunch: bananas in one throw. slips: walkers a peel lasts for. down: seconds they lie there. slide: tiles
      // they slide back. fry: the peels burn iron off.
      base: { near: 1, deep: 3, wide: 1, climb: 9, wait: 2.5, aim: 0.2, air: false, full: 26, hp: 30, hit: 1, bunch: 1, slips: 3, down: 0.9, slide: 0, fry: false },
      paths: [
        { name: 'Bunch', up: [
          { name: 'Double Bunch', cost: 30, say: 'Throws 2 bananas at a time', set: { bunch: 2 } },
          { name: 'Long Lob', cost: 65, say: 'Reaches 1 tile further and throws a third more often', plus: { deep: 1 }, times: { wait: 0.75 } },
          { name: 'Banana Rain', cost: 160, say: 'Throws 4 at a time, and they hit for 2 more', set: { bunch: 4 }, plus: { hit: 2 } },
        ] },
        { name: 'Peel', up: [
          { name: 'Slick Peels', cost: 30, say: 'Each peel trips 3 more', plus: { slips: 3 } },
          { name: 'Long Slide', cost: 70, say: 'They slide back a tile, and lie there longer', set: { slide: 0.9, down: 1.3 } },
          { name: 'Flambé', cost: 160, say: 'Burning peels: they melt iron and hit for 3 more', set: { fry: true }, plus: { hit: 3 } },
        ] },
      ],
    },
    {
      id: 'harpooner', name: 'Harpooner', role: 'Hunter', cost: 18, redeploy: 18, stands: ['high', 'ground'], badge: 'High/Low', home: 2, picks: true, first: 1,
      needs: 'high or low ground',
      say: 'One slow, huge harpoon for the toughest enemy in reach. Goes through doors and iron, hits Kites, and hooks whoever it hits. Poor against crowds.',
      drive: 'Three giant harpoons for the three toughest',
      // pin: seconds whoever it hits is slowed and takes 1 more from every hit. hook: seconds it cannot move at
      // all. rope: how many more behind it the harpoon goes on to.
      base: { near: 1, deep: 4, wide: 1, climb: 9, wait: 3, aim: 0.35, air: true, full: 12, hp: 35, hit: 8, pin: 2, hook: 0, rope: 0 },
      paths: [
        { name: 'Barb', up: [
          { name: 'Heavy Barb', cost: 40, say: 'Hits for 6 more', plus: { hit: 6 } },
          { name: 'Deep Hook', cost: 80, say: 'Whoever it hits stops for a second and stays hooked twice as long', set: { hook: 1, pin: 4 } },
          { name: 'Leviathan', cost: 190, say: 'Hits for 42', set: { hit: 42 } },
        ] },
        { name: 'Line', up: [
          { name: 'Quick Winch', cost: 35, say: 'Throws a third more often', times: { wait: 0.74 } },
          { name: 'Long Line', cost: 70, say: 'Reaches 1 tile further, and goes on into 1 more behind', set: { rope: 1 }, plus: { deep: 1 } },
          { name: 'Whole Catch', cost: 180, say: 'Goes on into 4 more, and hits for 6 more', set: { rope: 4 }, plus: { hit: 6 } },
        ] },
      ],
    },
    {
      id: 'harmonica', name: 'Glass Harmonica', role: 'Support', cost: 14, redeploy: 16, stands: ['high', 'ground'], badge: 'High/Low', home: 2,
      needs: 'high or low ground',
      say: 'Plays for everyone round it. Each different kind of unit near it makes them all work faster, and every chime charges their Overdrives.',
      drive: 'Charges every other unit round it and makes them rush',
      // tune: how much faster everyone near it works for each different kind among them, choir: how many kinds count.
      // ring: the charge one chime gives each of them. loud: how much harder they hit.
      base: { near: -2, deep: 2, wide: 2, climb: 9, wait: 2.4, aim: 0.2, air: true, full: 24, hp: 30, hit: 1, hits: 3, tune: 0.06, choir: 4, ring: 0.03, loud: 0 },
      paths: [
        { name: 'Chord', up: [
          { name: 'Tuned Glasses', cost: 30, say: '9% faster for each kind near it instead of 6%', set: { tune: 0.09 } },
          { name: 'Full Choir', cost: 70, say: 'Counts 6 different kinds instead of 4', set: { choir: 6 } },
          { name: 'Grand Chord', cost: 170, say: 'Everyone near it also hits 25% harder', set: { loud: 0.25 } },
        ] },
        { name: 'Echo', up: [
          { name: 'Ringing Rim', cost: 30, say: 'Chimes give twice as much charge', set: { ring: 0.06 } },
          { name: 'Wide Hall', cost: 65, say: 'Reaches 1 tile further all round, and chimes hit 6 at once', set: { hits: 6 }, plus: { near: -1, deep: 1, wide: 1 } },
          { name: 'Crystal Note', cost: 160, say: 'Chimes hit everyone in reach, for 3', set: { hit: 3, hits: 99 } },
        ] },
      ],
    },
  ];
  UNITS.forEach((unit, type) => {
    const { who, pitch, deploy, drive } = PEOPLE[type];
    Object.assign(unit, { who, pitch, greets: deploy, shouts: drive });
  });
  const PRIORITY = ['First', 'Strong', 'Close', 'Last'];
  // Where each may stand, and the one thing to know about it, for the line over the dock.
  const IN_SHORT = [
    ['Lane', 'Holds 2 · Earns DP'], ['Lane', 'Holds 3 · Hits all near'], ['High Ground', 'Range 3 · Hits Kites'],
    ['High Ground', 'Range 2–4 · Hits crowds'], ['High/Low Ground', 'Heals · Shows Camo'], ['Lane/High Ground', 'Shoves them back'],
    ['High Ground', 'Peels trip walkers'], ['High/Low Ground', 'Breaks doors, hits Kites'], ['High/Low Ground', 'Speeds up mixed crews'],
  ];
  UNITS.forEach((unit, type) => { [unit.place, unit.trait] = IN_SHORT[type]; });

  // ---- the two paths ---------------------------------------------------------
  const pathsOf = (level) => [level >> 2, level & 3];
  const legalLevel = (level) => Number.isInteger(level) && level >= 0 && level < 15; // 15 would be 3 and 3
  // The next tier of a path (0 or 1): 1 to 3, or 0 when there is none, or the other path got to 3 first.
  function nextTier(level, path) {
    const tiers = pathsOf(level), mine = tiers[path];
    return mine >= 3 || (mine === 2 && tiers[1 - path] === 3) ? 0 : mine + 1;
  }
  const raise = (level, path) => level + (path ? 1 : 4);

  // The numbers of one unit where it stands, with its upgrades and its district's perk in them.
  const known = new Map();
  function statsOf(type, level, tile) {
    const zone = tile ? tile.zone : 0, high = !!tile && tile.kind === 'high', key = type * 1000 + level * 10 + zone + (high ? 100000 : 0);
    let s = known.get(key);
    if (s) return s;
    const { base, paths } = UNITS[type];
    s = Object.assign({ gain: 1 }, base);
    pathsOf(level).forEach((tier, path) => {
      for (const { set, plus, times } of paths[path].up.slice(0, tier)) {
        Object.assign(s, set);
        for (const name in plus) s[name] = (s[name] || 0) + plus[name];
        for (const name in times) s[name] *= times[name];
      }
    });
    if (zone === 1 && s.blast) s.blast *= 1.15;       // The Kilns
    if (zone === 2 && high) { s.deep++; if (s.beamReach) s.beamReach++; } // The Glass Orchard
    if (zone === 4) s.gain = 1.25;                    // Stargazers' Row
    if (high && s.block) s.block = 0;                 // nobody walks over a roof, so there is nobody to hold
    s.element = type === TYPE.lamplighter && !s.sharp ? EL.ember : OF_TYPE[type];
    s.reach = s.deep + 0.45;                          // how far the cone on the ground is drawn
    known.set(key, s);
    return s;
  }

  const round = (v) => String(Number(v.toFixed(1)));
  const nth = (v) => v + (v === 3 ? 'rd' : 'th');
  // The badges on a unit's card: [label, value, what it means], and one short note.
  function badgesOf(type, s) {
    const every = ['Every', round(s.wait) + ' s', 'Seconds between two of them'];
    const range = ['Range', s.near > 1 ? s.near + ' to ' + s.deep : String(s.deep), 'Tiles it reaches ahead'];
    const holds = ['Holds', String(s.block), 'Enemies it stops on its tile'];
    if (type === TYPE.lamplighter) {
      return {
        stats: [holds, ['Hits', String(s.hit), 'Taken off each enemy it hits'], ['Makes', s.dp + ' DP' + (s.coin ? ' + ' + s.coin + ' gold' : '') + ' every ' + s.dpWait + ' s', 'During a wave, while it stands']],
        note: s.sharp ? 'Bounces off iron' : 'Burns iron and Camo',
      };
    }
    if (type === TYPE.bulwark) {
      return {
        stats: [holds, ['Slam', String(s.hit), 'Taken off everyone it reaches'], every, ...(s.mend ? [['Mends', s.mend + '/s', 'Health it gets back by itself']] : [])],
        note: 'Kites fly over',
      };
    }
    if (type === TYPE.lookout) {
      return {
        stats: [['Shots', round(1 / s.wait) + '/s', 'Shots a second'], ...(s.bolts > 1 ? [['Bolts', String(s.bolts), 'Enemies hit by each shot']] : []),
          ['Beam', s.beam + ' every ' + nth(s.every), 'This shot is a beam through everyone in line'], range],
        note: s.camo ? 'Sees Camo' : 'Cannot see Camo',
      };
    }
    if (type === TYPE.mortar) {
      return {
        stats: [['Burst', String(s.hit), 'Taken off everyone in the burst'], ['Wide', round(s.blast * 2), 'Tiles across'], every, range],
        note: 'Breaks iron, misses Kites',
      };
    }
    if (type === TYPE.tide) {
      return {
        stats: [['Shoves', round(s.push) + ' tiles', 'How far back they go'], every, range, ...(s.block ? [holds] : [])],
        note: s.heavy ? 'Moves heavy ones too' : 'Doors and Bailiffs barely move',
      };
    }
    if (type === TYPE.banana) {
      return {
        stats: [['Throws', String(s.bunch), 'Bananas at a time'], ['Trips', String(s.slips), 'Walkers one peel lasts for'], ['Down', round(s.down) + ' s', 'How long they lie there'], every, range],
        note: s.fry ? 'Melts iron, misses Kites' : 'No harm to iron, misses Kites',
      };
    }
    if (type === TYPE.harpooner) {
      return {
        stats: [['Hits', String(s.hit), 'Taken off the one it hits'], ['Hooks', round(s.pin) + ' s', 'They walk slower and take 1 more from every hit'], ...(s.rope ? [['Goes on to', String(s.rope), 'More enemies behind the first']] : []), every, range],
        note: s.camo ? 'Sees Camo' : 'Cannot see Camo',
      };
    }
    if (type === TYPE.harmonica) {
      return {
        stats: [['Speeds up', Math.round(s.tune * 100) + '% a kind', 'For each different kind of unit near it'], ['Counts', String(s.choir) + ' kinds', 'The most that help'], ['Charge', '+' + Math.round(s.ring * 100) + '%', 'For everyone near it, every ' + round(s.wait) + ' seconds'], ['Reach', String(s.deep), 'Tiles on every side']],
        note: s.loud ? 'They hit 25% harder too' : 'Two of these do not add up',
      };
    }
    return {
      stats: [['Heals', s.heal + (s.healAll ? ' each' : ''), 'Health it gives back every ' + s.wait + ' seconds'], ['Slows', Math.round(s.slow * 100) + '%', 'Everyone in its cone'], range],
      note: 'Shows Camo',
    };
  }

  // What changes between two sets of numbers of one unit, as short tokens: '2/s → 2.8/s', '+1 range',
  // 'Sees Camo'. For the upgrade buttons, which show what a tier does before it is bought.
  function gainsOf(type, now, then) {
    const out = [], changed = (key) => (then[key] || 0) !== (now[key] || 0);
    const step = (key, label, unit, show) => {
      const say = show || round;
      if (changed(key)) out.push((label ? label + ' ' : '') + say(now[key] || 0) + ' → ' + say(then[key]) + (unit || ''));
    };
    const plus = (key, label, show) => { if (changed(key)) out.push('+' + (show || round)(then[key] - (now[key] || 0)) + ' ' + label); };
    const turns = (on, words) => { if (on) out.push(words); };
    if (type === TYPE.lookout) { if (changed('wait')) out.push(round(1 / now.wait) + '/s → ' + round(1 / then.wait) + '/s'); }
    step('dp', '', ' DP');
    step('dpWait', 'Every', ' s');
    plus('coin', 'gold each time');
    step('flare', 'Flare', ' DP');
    step('bolts', 'Bolts');
    step('beam', 'Beam');
    step('every', 'Beam every', '', nth);
    step('hit', type === TYPE.bulwark ? 'Slam' : type === TYPE.mortar ? 'Burst' : 'Hits');
    turns(changed('hits') && then.hits > 50, 'Hits all');
    if (type === TYPE.harmonica && changed('hits') && then.hits <= 50) out.push('Hits ' + now.hits + ' → ' + then.hits + ' at once');
    step('bunch', 'Bananas');
    step('slips', 'Trips');
    step('down', 'Down', ' s');
    turns(changed('slide'), 'Slide back ' + round(then.slide || 0));
    turns(then.fry && !now.fry, 'Melts iron');
    turns(changed('hook'), 'Stops ' + then.hook + ' s');
    step('pin', 'Hooked', ' s');
    step('rope', 'Goes on to');
    step('tune', 'Faster', '% a kind', (v) => String(Math.round(v * 100)));
    step('choir', 'Kinds');
    step('ring', 'Charge', '%', (v) => String(Math.round(v * 100)));
    turns(changed('loud'), 'All hit +' + Math.round((then.loud || 0) * 100) + '%');
    step('block', 'Holds');
    plus('hp', 'health');
    plus('deep', 'range');
    turns(changed('beamReach') && !changed('deep'), 'Longer beam');
    if (changed('blast')) out.push('Splash +' + Math.round((then.blast / now.blast - 1) * 100) + '%');
    if (changed('split')) out.push(now.split ? 'Splits ' + now.split + ' → ' + then.split : 'Splits into ' + then.split);
    turns(changed('embers'), 'Burning coals');
    turns(changed('mend'), 'Mends ' + then.mend + '/s');
    step('heal', 'Heals');
    turns(then.healAll && !now.healAll, 'Heals everyone');
    step('slow', 'Slows', '%', (v) => String(Math.round(v * 100)));
    turns(changed('brittle'), 'Slowed take +' + then.brittle);
    step('strip', 'Strips');
    step('push', 'Shoves');
    turns(then.heavy && !now.heavy, 'Moves heavy ones');
    turns(changed('stun'), 'Stuns ' + then.stun + ' s');
    if (type !== TYPE.lookout) step('wait', 'Every', ' s');
    if (changed('numb')) out.push(now.numb ? 'Slows ' + round(now.numb) + ' → ' + round(then.numb) + ' s' : 'Slows ' + round(then.numb) + ' s');
    turns(now.sharp && !then.sharp, 'Breaks iron');
    turns(then.camo && !now.camo, 'Sees Camo');
    return out;
  }

  // What the district of this tile does for a unit standing on it, in a few words. helps: whether this
  // kind gets anything out of it. stats: its numbers as its owner has them, for what its element is; without
  // them a new one is meant. Must match statsOf above, TD.tuned in relics.js, and the brine in sim.js.
  function perkOf(type, tile, stats) {
    if (tile.zone === 1) {
      return UNITS[type].base.blast ? { text: '+15% burst size', helps: true }
        : (stats || statsOf(type, 0, null)).element === EL.ember ? { text: '+15% damage', helps: true } : { text: 'Only helps Ember units', helps: false };
    }
    if (tile.zone === 2) return tile.kind === 'high' ? { text: '+1 range', helps: true } : { text: 'Only helps on high ground', helps: false };
    if (tile.zone === 3) return { text: 'Split enemies 20% slower', helps: true };
    return { text: '+25% Overdrive charge', helps: true };
  }

  TD.TYPE = TYPE;
  TD.LOW_HP = 0.35; // below this share of its health a unit is in trouble: red bar, red ring, a soft ping
  TD.UNITS = UNITS;
  TD.PRIORITY = PRIORITY;
  TD.pathsOf = pathsOf;
  TD.legalLevel = legalLevel;
  TD.nextTier = nextTier;
  TD.raise = raise;
  TD.statsOf = statsOf;
  TD.badgesOf = badgesOf;
  TD.gainsOf = gainsOf;
  TD.perkOf = perkOf;
  TD.EL = EL;
  TD.ELEMENTS = ELEMENTS;
  TD.fits = (type, tile) => !!tile && tile.sluice < 0 && UNITS[type].stands.includes(tile.kind); // a sluice needs its tile
  TD.fitting = (tile) => UNITS.filter((unit, type) => TD.fits(type, tile));

  // ---- traps -------------------------------------------------------------------
  // Cheap things laid on a lane tile for DP. A trap takes no unit place and holds nobody: whoever walks over
  // it on the ground gets its element put on them, which a unit of another element can set off. It is used
  // up by the walkers it touches, and it never takes anybody's last layer: that is a unit's job.
  // uses: walkers it lasts for. hit: what it takes off each. slow and time: how much slower, for how long.
  // heavy: only for those who are no Scamps, who run over it without touching it.
  // They go over the network as numbers: add new ones at the end.
  const TRAPS = [
    { name: 'Coal Bed', short: 'Coals', element: EL.ember, cost: 5, uses: 8, hit: 1, does: 'Burns 1 off' },
    { name: 'Brine Slick', short: 'Slick', element: EL.brine, cost: 4, uses: 12, hit: 0, slow: 0.4, time: 2.5, does: 'Slows by 40%' },
    { name: 'Glass Caltrops', short: 'Caltrops', element: EL.glass, cost: 6, uses: 5, hit: 6, heavy: true, does: 'Cuts 6 off, misses Scamps' },
  ];
  TD.TRAPS = TRAPS;
  // A trap needs a lane tile of its own: no sluice in it, and nothing else to step on but the road.
  TD.trapFits = (tile) => !!tile && tile.kind === 'lane' && tile.sluice < 0;
})(window);
