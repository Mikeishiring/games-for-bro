// The five units: what they cost, where they stand, what they do and how they grow. Only numbers
// and words, no drawing. A unit's level is one number for both of its upgrade paths: tiers bought on
// path A times 4, plus tiers bought on path B. Each path has 3 tiers, and only one may be finished
// while the other stops at 2.
(function (root) {
  const TD = root.TD = root.TD || {};
  const TYPE = { lamplighter: 0, bulwark: 1, lookout: 2, mortar: 3, stargazer: 4 };

  // cost: DP to place it. redeploy: seconds until that kind is ready again after leaving the board.
  // near, deep, wide: rows it covers ahead, and tiles to each side. climb: highest tile it reaches.
  // wait: seconds between shots. aim: how long an idle unit draws back before its first one.
  // full: hits that fill its charge ring. air: whether it reaches Kites. hp: health.
  // sharp: bounces off iron. camo: sees Camo. picks: whether it can be told who to go for.
  // home: the district (as in board.js) whose perk suits it, for the hint over the dock.
  // An upgrade's `set` replaces numbers, `plus` adds to them and `times` multiplies them.
  const UNITS = [
    {
      id: 'lamplighter', name: 'Lamplighter', role: 'Vanguard', cost: 8, redeploy: 8, stands: ['lane'], badge: 'Lane', home: 4,
      needs: 'a lane tile, in their way',
      say: 'Cheap and quick. Stands on the lane, holds 2, and makes DP during a wave.',
      drive: 'a flare: DP at once, and every Camo enemy shows',
      base: { near: 1, deep: 1, wide: 0, climb: 0.3, wait: 0.8, aim: 0.12, air: false, full: 18, hp: 45, hit: 1, hits: 2, block: 2, sharp: true, dp: 2, dpWait: 6, flare: 12 },
      paths: [
        { name: 'Lamp oil', up: [
          { name: 'Full Oil Can', cost: 25, say: 'Makes 3 DP each time', set: { dp: 3 } },
          { name: 'Long Wick', cost: 50, say: 'Makes DP every 4 seconds', set: { dpWait: 4 } },
          { name: 'Lantern Night', cost: 120, say: 'Makes 5 DP each time, and its flare gives 25', set: { dp: 5, flare: 25 } },
        ] },
        { name: 'Lamp pole', up: [
          { name: 'Weighted Pole', cost: 25, say: 'Hits for 1 more', plus: { hit: 1 } },
          { name: 'Stout Boots', cost: 50, say: 'Holds 3, with 35 more health', plus: { block: 1, hits: 1, hp: 35 } },
          { name: 'Open Flame', cost: 130, say: 'Burns everyone 2 tiles ahead, iron and Camo too', set: { deep: 2, hits: 99, sharp: false, camo: true }, plus: { hit: 1 } },
        ] },
      ],
    },
    {
      id: 'bulwark', name: 'Bulwark', role: 'Defender', cost: 16, redeploy: 18, stands: ['lane'], badge: 'Lane', home: 3,
      needs: 'a lane tile, in their way',
      say: 'A wall on the lane. Holds 3, takes a beating, and slams everyone round it.',
      drive: 'a wave that throws everyone back',
      base: { near: 1, deep: 1, wide: 1, climb: 0.3, wait: 1.3, aim: 0.17, air: false, full: 26, hp: 120, hit: 1, block: 3, numb: 0, mend: 0 },
      paths: [
        { name: 'Wall', up: [
          { name: 'Thick Plate', cost: 30, say: '60 more health', plus: { hp: 60 } },
          { name: 'Bastion', cost: 65, say: 'Holds 5', plus: { block: 2 } },
          { name: 'Living Wall', cost: 160, say: '100 more health, and mends 5 a second', set: { mend: 5 }, plus: { hp: 100 } },
        ] },
        { name: 'Slam', up: [
          { name: 'Heavy Slam', cost: 35, say: 'Slams for 1 more', plus: { hit: 1 } },
          { name: 'Quake Slam', cost: 70, say: 'Slams 2 tiles deep, and slows', set: { deep: 2, numb: 1.1 } },
          { name: 'Hammerfall', cost: 170, say: 'Slams for 5, almost twice as often', set: { hit: 5 }, times: { wait: 0.55 } },
        ] },
      ],
    },
    {
      id: 'lookout', name: 'Lookout', role: 'Sniper', cost: 12, redeploy: 14, stands: ['high'], badge: 'High', home: 2, picks: true,
      needs: 'high ground, with the metal frame',
      say: 'Fast bolts, Kites too. Every 5th shot is a beam through everyone in line, iron and all.',
      drive: 'one huge beam straight ahead',
      base: { near: 1, deep: 3, wide: 1, climb: 9, wait: 0.5, aim: 0.1, air: true, full: 34, hp: 30, hit: 1, sharp: true, bolts: 1, every: 5, beam: 3, beamReach: 3.6, beamWide: 0.27 },
      paths: [
        { name: 'Spyglass', up: [
          { name: 'Quick Hands', cost: 30, say: 'Shoots a third faster', times: { wait: 0.72 } },
          { name: 'Night Eyes', cost: 60, say: 'Sees Camo, and a tile further', set: { camo: true }, plus: { deep: 1, beamReach: 1 } },
          { name: 'Scatter Volley', cost: 160, say: 'Shoots 3 enemies at once', set: { bolts: 3 } },
        ] },
        { name: 'Rail', up: [
          { name: 'Long Barrel', cost: 30, say: 'Beams hit for 2 more', plus: { beam: 2 } },
          { name: 'Rail Piercer', cost: 70, say: 'Every 3rd shot is a longer, wider beam', set: { every: 3, beamWide: 0.34 }, plus: { beamReach: 1.6 } },
          { name: 'Star Lance', cost: 180, say: 'Beams hit for 10, and bolts go through iron and doors', set: { sharp: false, beam: 10 }, plus: { hit: 1 } },
        ] },
      ],
    },
    {
      id: 'mortar', name: 'Kiln Mortar', role: 'Artillery', cost: 18, redeploy: 18, stands: ['high'], badge: 'High', home: 1, picks: true,
      needs: 'high ground, with the metal frame',
      say: 'Slow shells that burst over a crowd and break iron. Cannot hit Kites or the tile next to it.',
      drive: 'six shells in a row',
      base: { near: 2, deep: 4, wide: 1, climb: 9, wait: 2.1, aim: 0.25, air: false, full: 30, hp: 30, hit: 1, blast: 0.75 },
      paths: [
        { name: 'Clay', up: [
          { name: 'Hot Clay', cost: 35, say: 'Shells hit for 1 more', plus: { hit: 1 } },
          { name: 'Big Pots', cost: 65, say: 'Bursts 30% wider', times: { blast: 1.3 } },
          { name: 'Ember Pool', cost: 160, say: 'Hits for 2 more and leaves burning coals', set: { embers: 3 }, plus: { hit: 2 } },
        ] },
        { name: 'Fuse', up: [
          { name: 'Quick Fuse', cost: 35, say: 'Throws a quarter faster', times: { wait: 0.75 } },
          { name: 'Cluster Pots', cost: 80, say: 'Each shell breaks into 3 more', set: { split: 3 } },
          { name: 'Clay Storm', cost: 180, say: 'Breaks into 6, and hits for 1 more', set: { split: 6 }, plus: { hit: 1 } },
        ] },
      ],
    },
    {
      id: 'stargazer', name: 'Stargazer', role: 'Medic', cost: 14, redeploy: 14, stands: ['high', 'ground'], badge: 'High/Low', home: 2,
      needs: 'high or low ground',
      say: 'Orchard medic. Heals lane units in its cone, shows Camo there, and slows everyone in it.',
      drive: 'freezes its cone solid and heals everyone in it',
      base: { near: 1, deep: 2, wide: 1, climb: 9, wait: 1.4, aim: 0.2, air: true, full: 30, hp: 30, slow: 0.25, strip: 4, heal: 6, healAll: false, camo: true },
      paths: [
        { name: 'Pear light', up: [
          { name: 'Ripe Pears', cost: 30, say: 'Heals 4 more', plus: { heal: 4 } },
          { name: 'Orchard Bloom', cost: 65, say: 'Heals everyone in its cone at once', set: { healAll: true } },
          { name: 'Night Harvest', cost: 150, say: 'Heals 10 more, a tile further', plus: { heal: 10, deep: 1 } },
        ] },
        { name: 'Cold light', up: [
          { name: 'Colder Light', cost: 30, say: 'Slows by 40%', set: { slow: 0.4 } },
          { name: 'Glass Breaker', cost: 75, say: 'Slowed enemies take 1 more from every hit', set: { brittle: 1 } },
          { name: 'Long Night', cost: 160, say: 'Slows by 60%, a tile further, and strips 8', set: { slow: 0.6, strip: 8 }, plus: { deep: 1 } },
        ] },
      ],
    },
  ];
  const PRIORITY = ['First', 'Strong', 'Close', 'Last'];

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
    s.reach = s.deep + 0.45;                          // how far the cone on the ground is drawn
    known.set(key, s);
    return s;
  }

  const round = (v) => String(Number(v.toFixed(1)));
  // The badges on a unit's card: [label, value, what it means], and one short note.
  function badgesOf(type, s) {
    const every = ['Every', round(s.wait) + ' s', 'Seconds between two of them'];
    const range = ['Range', s.near > 1 ? s.near + ' to ' + s.deep : String(s.deep), 'Tiles it reaches ahead'];
    const holds = ['Holds', String(s.block), 'Enemies it stops on its tile'];
    if (type === TYPE.lamplighter) {
      return {
        stats: [holds, ['Hits', String(s.hit), 'Taken off each enemy it hits'], ['Makes', s.dp + ' DP every ' + s.dpWait + ' s', 'During a wave']],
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
          ['Beam', s.beam + ' every ' + (s.every === 3 ? '3rd' : '5th'), 'This shot is a beam through everyone in line'], range],
        note: s.camo ? 'Sees Camo' : 'Cannot see Camo',
      };
    }
    if (type === TYPE.mortar) {
      return {
        stats: [['Burst', String(s.hit), 'Taken off everyone in the burst'], ['Wide', round(s.blast * 2), 'Tiles across'], every, range],
        note: 'Breaks iron, misses Kites',
      };
    }
    return {
      stats: [['Heals', s.heal + (s.healAll ? ' each' : ''), 'Health it gives back every ' + s.wait + ' seconds'], ['Slows', Math.round(s.slow * 100) + '%', 'Everyone in its cone'], range],
      note: 'Shows Camo',
    };
  }

  // What the district of this tile does for a unit standing on it, in a few words. helps: whether this
  // kind gets anything out of it. Must match statsOf above, and the brine in sim.js.
  function perkOf(type, tile) {
    if (tile.zone === 1) return UNITS[type].base.blast ? { text: '+15% burst size', helps: true } : { text: 'Only helps Kiln Mortars', helps: false };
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
  TD.perkOf = perkOf;
  TD.fits = (type, tile) => !!tile && UNITS[type].stands.includes(tile.kind);
  TD.fitting = (tile) => UNITS.filter((unit, type) => TD.fits(type, tile));
})(window);
