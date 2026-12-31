// The four units: what they cost, where they stand, what they do and how they grow. Only numbers
// and words, no drawing. A unit's level is 0 as placed, 1 after its first upgrade, then 2 or 3 for
// one of its two branches.
(function (root) {
  const TD = root.TD = root.TD || {};

  // near, deep, wide: rows it covers ahead, and tiles to each side. climb: highest tile it reaches.
  // wait: seconds between shots. aim: how long an idle unit draws back before its first one.
  // full: hits that fill its charge ring. air: whether it reaches Kites. home: the district (as
  // numbered in board.js) whose perk suits it, for the hint over the dock.
  const UNITS = [
    {
      id: 'lookout', name: 'Lookout', cost: 12, stands: ['high'], badge: 'High', home: 2,
      say: 'Fast bolts, Kites too. Every 5th shot is a beam through everyone in line.',
      drive: 'one huge beam straight ahead',
      base: { near: 1, deep: 3, wide: 1, climb: 9, wait: 0.5, aim: 0.1, air: true, full: 34, hit: 1, bolts: 1, every: 5, beam: 3, beamReach: 3.6, beamWide: 0.27 },
      up: [
        { name: 'Quick Hands', cost: 10, say: 'Shoots a third faster', add: { wait: 0.36 } },
        { name: 'Rail Piercer', cost: 24, say: 'Every 3rd shot is a longer beam for 5', add: { every: 3, beam: 5, beamReach: 5.2, beamWide: 0.34 } },
        { name: 'Scatter Volley', cost: 24, say: 'Shoots 3 enemies at once', add: { bolts: 3 } },
      ],
    },
    {
      id: 'bulwark', name: 'Bulwark', cost: 10, stands: ['ground'], badge: 'Low', home: 3,
      say: 'Stops 3 enemies on the lane tile in front, and slams everyone there. Kites fly over.',
      drive: 'a wave that throws everyone back',
      base: { near: 1, deep: 1, wide: 1, climb: 0.3, wait: 1.2, aim: 0.17, air: false, full: 26, hit: 1, block: 3, firm: 1, numb: 0 },
      up: [
        { name: 'Heavy Slam', cost: 10, say: 'Slams for 2', add: { hit: 2 } },
        { name: 'Bastion', cost: 20, say: 'Stops 5, for much longer', add: { block: 5, firm: 1.7 } },
        { name: 'Quake Slam', cost: 22, say: 'Slams for 3, two tiles deep, and slows', add: { hit: 3, deep: 2, numb: 1.1 } },
      ],
    },
    {
      id: 'mortar', name: 'Kiln Mortar', cost: 18, stands: ['high'], badge: 'High', home: 1,
      say: 'Slow shells that burst over a crowd, doors and all. Cannot hit Kites or the tile next to it.',
      drive: 'six shells in a row',
      base: { near: 2, deep: 4, wide: 1, climb: 9, wait: 2.1, aim: 0.25, air: false, full: 30, hit: 1, blast: 0.75 },
      up: [
        { name: 'Hot Clay', cost: 14, say: 'Shells hit for 2', add: { hit: 2 } },
        { name: 'Cluster Pots', cost: 28, say: 'Each shell breaks into 3 more', add: { split: 3 } },
        { name: 'Ember Pool', cost: 26, say: 'Leaves coals that burn for 3 seconds', add: { embers: 3 } },
      ],
    },
    {
      id: 'stargazer', name: 'Stargazer', cost: 14, stands: ['high', 'ground'], badge: 'High/Low', home: 4,
      say: 'Slows everyone in its cone, Kites too, and strips doors and heavy coats.',
      drive: 'freezes its cone solid',
      base: { near: 1, deep: 2, wide: 1, climb: 9, wait: 1.4, aim: 0.2, air: true, full: 30, slow: 0.35, strip: 4 },
      up: [
        { name: 'Colder Light', cost: 12, say: 'Slows by half', add: { slow: 0.5 } },
        { name: 'Long Night', cost: 22, say: 'Slows by 60%, a tile further', add: { slow: 0.6, deep: 3 } },
        { name: 'Glass Breaker', cost: 24, say: 'Slowed enemies take 1 more from every hit', add: { brittle: 1 } },
      ],
    },
  ];
  const PRIORITY = ['First', 'Strong', 'Close'];

  // The numbers of one unit where it stands, with its upgrades and its district's perk in them.
  const known = new Map();
  function statsOf(type, level, tile) {
    const zone = tile ? tile.zone : 0, high = !!tile && tile.kind === 'high', key = type * 100 + level * 10 + zone + (high ? 1000 : 0);
    let s = known.get(key);
    if (s) return s;
    const { base, up } = UNITS[type];
    s = Object.assign({ gain: 1 }, base, level > 0 ? up[0].add : null, level > 1 ? up[level - 1].add : null);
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
    const every = ['Every', s.wait + ' s', 'Seconds between two of them'];
    const range = ['Range', s.near > 1 ? s.near + ' to ' + s.deep : String(s.deep), 'Tiles it reaches ahead'];
    if (type === 0) {
      return {
        stats: [['Shots', round(1 / s.wait) + '/s', 'Shots a second'], ...(s.bolts > 1 ? [['Bolts', String(s.bolts), 'Enemies hit by each shot']] : []),
          ['Beam', s.beam + ' every ' + (s.every === 3 ? '3rd' : '5th'), 'This shot is a beam through everyone in line'], range],
        note: 'Doormen block frontal bolts',
      };
    }
    if (type === 1) {
      return {
        stats: [['Holds', String(s.block), 'Enemies it stops on the lane tile in front'], ['Slam', String(s.hit), 'Taken off everyone in front of it'], every, ...(s.deep > 1 ? [range] : [])],
        note: 'Kites fly over',
      };
    }
    if (type === 2) {
      return {
        stats: [['Burst', String(s.hit), 'Taken off everyone in the burst'], ['Wide', round(s.blast * 2), 'Tiles across'], every, range],
        note: 'Cannot hit Kites',
      };
    }
    return {
      stats: [['Slows', Math.round(s.slow * 100) + '%', 'Everyone in its cone'], ['Strips', String(s.strip), 'Taken off doors and heavy coats every ' + s.wait + ' seconds'],
        ...(s.brittle ? [['Hits', '+1', 'Slowed enemies take 1 more from every hit']] : []), range],
      note: 'Strips doors and heavy coats',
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

  TD.UNITS = UNITS;
  TD.PRIORITY = PRIORITY;
  TD.statsOf = statsOf;
  TD.badgesOf = badgesOf;
  TD.perkOf = perkOf;
  TD.fits = (type, tile) => !!tile && UNITS[type].stands.includes(tile.kind);
  TD.fitting = (tile) => UNITS.filter((unit, type) => TD.fits(type, tile));
})(window);
