// The pictures on the page: a portrait for every unit, an icon for every upgrade and one for every
// Overdrive. Only drawings and colours, no rules. Everything is drawn on a 24 by 24 sheet in three
// tones of the unit's own colour: c the colour itself, l its light, d its shade.
// To add a unit: one more row in TONES, PORTRAITS, UPGRADES (two paths of three), CROWNS (the two
// fourth tiers) and DRIVES.
(function () {
  'use strict';
  const TD = window.TD = window.TD || {};

  // Lamplighter amber, Bulwark steel, Lookout jade, Kiln Mortar terracotta, Stargazer violet, Tide Pusher sea,
  // Banana Thrower banana, Harpooner whalebone, Glass Harmonica rose.
  const TONES = [
    { c: '#f2a93f', l: '#ffe7ad', d: '#8f5a14' },
    { c: '#6f9fd8', l: '#d6e6fb', d: '#2f4f80' },
    { c: '#4fd3a0', l: '#cdf8e6', d: '#1b7355' },
    { c: '#ee7448', l: '#ffd6c2', d: '#93361a' },
    { c: '#a68cff', l: '#e6ddff', d: '#523bb0' },
    { c: '#45c4ea', l: '#ccf2ff', d: '#166886' },
    { c: '#ffe03d', l: '#fffad0', d: '#87640f' },
    { c: '#cfc8b4', l: '#ffffff', d: '#6a6352' },
    { c: '#f58fd0', l: '#ffe2f4', d: '#8c2f6d' },
  ];

  // Shapes, shortest first. Every one takes a tone letter (c, l or d) as its fill.
  const p = (d, tone) => '<path d="' + d + '" fill="{' + tone + '}"/>';
  const o = (cx, cy, r, tone) => '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="{' + tone + '}"/>';
  const b = (x, y, w, h, tone, turn) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="{' + tone + '}"' + (turn ? ' transform="rotate(' + turn + ')"' : '') + '/>';
  // A line: round ends, so it can be thin without looking broken.
  const s = (d, tone, width) => '<path d="' + d + '" fill="none" stroke="{' + tone + '}" stroke-width="' + (width || 2.4) + '" stroke-linecap="round" stroke-linejoin="round"/>';
  const FLAME = 'c2 3 3.500 4.500 3.500 7a3.500 3.500 0 0 1-7 0c0-2.500 1.500-4 3.500-7z'; // 7 wide, about 10.500 tall, from its tip
  const STAR = (x, y, r) => 'M' + x + ' ' + (y - r) + 'l' + r * 0.3 + ' ' + r * 0.7 + ' ' + r * 0.7 + ' ' + r * 0.3 + '-' + r * 0.7 + ' ' + r * 0.3 + '-' + r * 0.3 + ' ' + r * 0.7 + '-' + r * 0.3 + '-' + r * 0.7 + '-' + r * 0.7 + '-' + r * 0.3 + ' ' + r * 0.7 + '-' + r * 0.3 + 'z';
  const WAVE = 'M1 15c3-7 8-8 11-4 2 3 5 3 6 1-1 0-2-1-2-2 3-1 6 1 6 4 0 4-4 7-9 7H1z';
  const POT = (x, y, r) => 'M' + (x - r * 0.5) + ' ' + (y - r) + 'h' + r + 'v' + r * 0.35 + 'c' + r * 0.8 + ' ' + r * 0.4 + ' ' + r * 0.8 + ' ' + r * 1.650 + ' 0 ' + r * 1.650 + 'h-' + r + 'c-' + r * 0.8 + ' 0-' + r * 0.8 + '-' + r * 1.250 + ' 0-' + r * 1.650 + 'z';

  // A banana lying on its back, 20 wide, and a peel with its four flaps.
  const BANANA = (x, y) => 'M' + x + ' ' + y + 'c1 9 10 12 17 6l3-3.500-2-2.500c-6 4-11 3-13-3l-1-3-3-.5z';
  const PEEL = 'M10.500 4.500h3l.5 5c5 1 8 5 9 9-3-1-5-3-7.500-4 0 3-1 6-3.500 8.500-2.500-2.500-3.500-5.500-3.500-8.500C6 15.500 4 17.500 1 18.500c1-4 4-8 9-9z';
  const HARPOON = p('M23 1l-1.500 9-2.700-2.200L5 21.500 2.500 19 16.200 5.200 14 2.500z', 'c');

  // ---- the nine units --------------------------------------------------------
  // The two purses, told apart by shape and by colour everywhere: gold is a round coin that buys upgrades,
  // DP a cold blue crystal that places units.
  const COINS = {
    gold: 'M12 1a11 11 0 1 1 0 22a11 11 0 1 1 0-22zM12 4.800a7.200 7.200 0 1 0 0 14.400a7.200 7.200 0 1 0 0-14.400zM10.300 7.500h3.400v9h-3.400z',
    dp: 'M12 0l9.500 12L12 24 2.500 12zM12 6l-4.700 6H12z',
  };
  const coin = (kind, size) => '<svg class="coin ' + kind + '" viewBox="0 0 24 24" width="' + size + '" height="' + size + '" role="img" aria-label="' + (kind === 'dp' ? 'DP' : 'gold') + '"><path d="' + COINS[kind] + '" fill="currentColor" fill-rule="evenodd"/></svg>';
  // Where a unit may stand: a road that lies flat, a flat plot, a block that stands up.
  const GROUNDS = {
    lane: 'M7.500 2h9L23 22H1zM11 4.500h2v4h-2zM10.700 11h2.600v4h-2.600zM10.300 17.500h3.400V22h-3.400z',
    ground: 'M12 5.500L23.500 12 12 18.500.5 12z',
    high: 'M12 .5l10.500 5.800L12 12.200 1.500 6.300zM1 8.300l10 5.600V23.500L1 17.800zM23 8.300v9.500l-10 5.700V13.900z',
  };
  const ground = (kind, size) => '<svg class="ground ' + kind + '" viewBox="0 0 24 24" width="' + size + '" height="' + size + '" aria-hidden="true"><path d="' + GROUNDS[kind] + '" fill="currentColor" fill-rule="evenodd"/></svg>';

  const PORTRAITS = [
    // A street lantern, lit.
    b(10, 1, 4, 2.500, 'l') + p('M7 6.500l3-3h4l3 3v11.500l-2.500 3h-5L7 18z', 'c') + b(9, 8, 6, 9, 'd') + p('M12 8.500' + FLAME, 'l') + b(8, 21, 8, 2, 'c'),
    // A tower shield with a boss.
    p('M12 1.500l9 3v7.500c0 5.500-4 9-9 10.500-5-1.500-9-5-9-10.500V4.500z', 'c') + p('M12 1.500l9 3v7.500c0 5.500-4 9-9 10.500z', 'd') + o(12, 11, 3.400, 'l') + b(11, 4, 2, 3, 'l') + b(11, 15.500, 2, 4, 'l'),
    // A sight, with the bolt already in it.
    o(12, 12, 10.500, 'c') + o(12, 12, 7.500, 'd') + b(11, 0.5, 2, 6, 'c') + b(11, 17.500, 2, 6, 'c') + b(0.5, 11, 6, 2, 'c') + b(17.500, 11, 6, 2, 'c') + p(STAR(12, 12, 4.500), 'l'),
    // A squat kiln gun with a pot in the air.
    p('M6.500 3.500h11l-2 10h-7z', 'd') + b(5.500, 1.500, 13, 2.800, 'l') + p('M4 20a8 8 0 0 1 16 0v1H4z', 'c') + b(3, 20.500, 18, 2.500, 'd') + o(12, 17, 2.200, 'l'),
    // A telescope on its legs, and the star it is looking at.
    p('M3 14l11-7 2.800 4.500-11 7z', 'c') + p('M14 7l2-1.300 2.800 4.500-2 1.300z', 'l') + s('M9 16l-3 6M9 16l4 6', 'c', 2) + p(STAR(19.500, 5, 4), 'l'),
    // A wave about to break.
    p(WAVE, 'c') + s('M3.500 19c3-3 6-3 9 0s5 2 7 0', 'l', 2) + o(19, 7, 1.400, 'l') + o(22, 10.500, 1, 'l'),
    // A bunch of bananas, still on its stalk.
    b(10, 0.5, 4.500, 4, 'd') + p('M11 3.500c-7 2-10 8-9.500 14l2.500 1.500c1-6 4-9 8.500-12z', 'c') + p('M13.500 3.500c7 2 10 8 9.500 14l-2.500 1.500c-1-6-4-9-8.500-12z', 'c') + p('M9.500 4h5c2.500 6 2.500 13-.5 18.500l-3.500.5C7.500 17 7.500 10 9.500 4z', 'l') + b(10.600, 21, 3, 2.500, 'd') + o(2.700, 18.200, 1.300, 'd') + o(21.300, 18.200, 1.300, 'd'),
    // A barbed harpoon with its rope.
    HARPOON + p('M23 1l-1.500 9-4-3.500z', 'l') + s('M4 20c-3-4 1-8 4-5s-1 7 5 7 6-4 9-3', 'd', 2),
    // A glass with a note in it, and it is singing.
    p('M5 2h14c0 8-2 12-5.500 13v4.500H18V23H6v-3.500h4.500V15C7 14 5 10 5 2z', 'c') + p('M7.500 7h9c-.5 4-2 6-4.500 6s-4-2-4.500-6z', 'l') + s('M2 4c-1.500 3-1.500 6 0 9M22 4c1.500 3 1.500 6 0 9', 'l', 1.800),
  ];

  // ---- the seventy-two upgrades: [unit][path][tier] ------------------------------
  // The fourth tiers come from CROWNS, further down.
  const UPGRADES = [
    [ // Lamplighter
      [ // Lamp oil: Full Oil Can, Penny Wick, Lantern Night
        p('M4 10h11v11H4z', 'c') + p('M15 12.500l6-4.500v3.500l-6 5z', 'c') + b(7, 6, 5, 4, 'd') + b(6, 13, 7, 2, 'l') + p('M20.500 14c1 1.500 1.800 2.300 1.800 3.500a1.800 1.800 0 0 1-3.600 0c0-1.200.8-2 1.800-3.500z', 'l'),
        b(5, 11, 4, 12, 'c') + b(5, 11, 4, 2.500, 'd') + p('M7 0' + FLAME, 'l') + o(16.500, 16.500, 5.500, 'l') + o(16.500, 16.500, 3.400, 'c') + b(15.600, 14.300, 1.800, 4.400, 'd'),
        p('M6 9l2.500-2.500h5L16 9v9l-2 2.500H8L6 18z', 'c') + b(8, 10.500, 6, 6, 'd') + p('M11 10.500c1.200 1.800 2 2.600 2 4a2 2 0 0 1-4 0c0-1.400.8-2.200 2-4z', 'l') + p('M19 1a5 5 0 1 0 4 7.500A4.500 4.500 0 0 1 19 1z', 'l'),
      ],
      [ // Lamp pole: Weighted Pole, Stout Boots, Open Flame
        s('M4 21L15 10', 'c', 3) + o(17.500, 6.500, 5, 'l') + o(17.500, 6.500, 2, 'd'),
        p('M7 2h7v10.500l7 3V21H7z', 'c') + b(7, 19, 14, 2.500, 'd') + b(7, 5, 7, 2, 'l'),
        p('M12 1c2.500 4.500 7 7 7 13 0 5-3 8.500-7 8.500s-7-3.500-7-8.500c0-3 1.500-5 3-6.500 0 2 .5 3 1.500 3.500C9 7.500 10 4 12 1z', 'c') + p('M12 11c1.500 2.500 3.500 4 3.500 6.500a3.500 3.500 0 0 1-7 0c0-2.500 2-4 3.500-6.500z', 'l'),
      ],
    ],
    [ // Bulwark
      [ // Wall: Thick Plate, Bastion, Living Wall
        b(3, 4, 18, 16, 'c') + b(3, 4, 18, 3, 'd') + o(6.500, 10.500, 1.400, 'l') + o(17.500, 10.500, 1.400, 'l') + o(6.500, 16.500, 1.400, 'l') + o(17.500, 16.500, 1.400, 'l'),
        p('M3 3h4v3h3.500V3h3v3H17V3h4v19H3z', 'c') + p('M9.500 22v-6a2.500 2.500 0 0 1 5 0v6z', 'd') + b(3, 9.500, 18, 1.600, 'l'),
        p('M12 1.500l9 3v7.500c0 5.500-4 9-9 10.500-5-1.500-9-5-9-10.500V4.500z', 'c') + p('M10.200 6h3.600v4.200H18v3.600h-4.200V18h-3.600v-4.200H6v-3.600h4.200z', 'l'),
      ],
      [ // Slam: Heavy Slam, Quake Slam, Hammerfall
        b(4, 2, 16, 8, 'c') + b(4, 2, 4, 8, 'd') + b(10.500, 10, 3, 12, 'l'),
        p('M1 13h6l2.500-5 3.500 9 2.500-4H23v9H1z', 'c') + s('M5 6.500a9 9 0 0 1 14 0', 'l', 2) + s('M8.500 3a7 7 0 0 1 7 0', 'l', 2),
        s('M20.500 1.500L12 11', 'l', 2.600) + p('M6 6.500l9.500 8.500-4 4.500L2 11z', 'c') + p('M6 6.500l3 2.700-4 4.500-3-2.700z', 'd') + p(STAR(17.500, 19, 4.500), 'l') + s('M2 22h11', 'd', 2),
      ],
    ],
    [ // Lookout
      [ // Spyglass: Quick Hands, Night Eyes, Scatter Volley
        p('M1 6h12V3l7 4.500-7 4.500V9H1z', 'c') + p('M5 15h10v-3l7 4.500-7 4.500v-3H5z', 'l'),
        p('M1 12c4.500-7.500 17.500-7.500 22 0-4.500 7.500-17.500 7.500-22 0z', 'c') + o(12, 12, 4.600, 'd') + p('M13 8.500a3.500 3.500 0 1 0 2.500 5.500A3 3 0 0 1 13 8.500z', 'l'),
        s('M2 12L20 4M2 12h20M2 12l18 8', 'c', 2.200) + p('M17 1.500l6 1.500-3.500 5z', 'l') + p('M18.500 9l5 3-5 3z', 'l') + p('M19.500 16l3.500 5-6 1.500z', 'l'),
      ],
      [ // Rail: Long Barrel, Rail Piercer, Star Lance
        b(2, 10, 20, 4, 'c') + b(1, 8, 6, 8, 'd') + b(19, 8.500, 3.500, 7, 'l') + b(9, 10, 2, 4, 'l'),
        b(0.5, 10.800, 23, 2.400, 'l') + s('M7.500 5a10 10 0 0 0 0 14', 'c', 2.600) + s('M15 6.500a8 8 0 0 0 0 11', 'c', 2.600),
        s('M3 21L14 10', 'c', 3) + p(STAR(16.500, 7.500, 7), 'l'),
      ],
    ],
    [ // Kiln Mortar
      [ // Clay: Hot Clay, Big Pots, Ember Pool
        p(POT(12, 14, 7.500), 'c') + s('M8 5c1-1.500 1-2.500 0-4M12 5c1-1.500 1-2.500 0-4M16 5c1-1.500 1-2.500 0-4', 'l', 1.800),
        p(POT(9.500, 11, 9), 'c') + p(POT(18.500, 18, 4.500), 'l') + b(5, 12, 9, 2, 'd'),
        p('M1 18c0-3 5-5 11-5s11 2 11 5-5 5-11 5S1 21 1 18z', 'c') + p('M7 5' + FLAME, 'l') + p('M16.500 2' + FLAME, 'l') + p('M1 18c0-1.500 5-2.500 11-2.500s11 1 11 2.500', 'd'),
      ],
      [ // Fuse: Quick Fuse, Cluster Pots, Clay Storm
        o(10, 15, 8, 'c') + o(7.500, 12.500, 2, 'l') + s('M15 9l3.500-4', 'd', 2.400) + p(STAR(20, 4, 4), 'l'),
        o(12, 7, 5, 'c') + o(6, 17, 5, 'c') + o(18, 17, 5, 'c') + o(10.500, 5.500, 1.400, 'l') + o(4.500, 15.500, 1.400, 'l') + o(16.500, 15.500, 1.400, 'l'),
        o(5, 5, 3, 'c') + o(13, 3.500, 3, 'l') + o(20, 7, 3, 'c') + o(4, 14, 3, 'l') + o(12, 12, 3, 'c') + o(19.500, 16, 3, 'l') + s('M4 21h16', 'd', 2.400),
      ],
    ],
    [ // Stargazer
      [ // Pear light: Ripe Pears, Orchard Bloom, Night Harvest
        p('M12 5c2.500 0 3 2.500 3.500 5 2.500 1.500 4 3.500 4 6.500 0 4-3 6.500-7.500 6.500S4.500 20.500 4.500 16.500c0-3 1.500-5 4-6.500C9 7.500 9.500 5 12 5z', 'c') + s('M12 5V1.500', 'd', 2) + p('M12.500 3.500c1.500-3 4.500-3 6.500-2-1 3-4 3.500-6.500 2z', 'l') + o(9.500, 15.500, 1.800, 'l'),
        o(12, 5.500, 4.500, 'l') + o(18.200, 10, 4.500, 'l') + o(15.800, 17.500, 4.500, 'l') + o(8.200, 17.500, 4.500, 'l') + o(5.800, 10, 4.500, 'l') + o(12, 12, 3.600, 'c'),
        p('M3 12h18l-2.500 10h-13z', 'c') + b(2, 10, 20, 3, 'd') + o(8.500, 8.500, 3.500, 'l') + o(15.500, 8.500, 3.500, 'l') + p('M17.500 0a4 4 0 1 0 4.500 5A3.500 3.500 0 0 1 17.500 0z', 'l'),
      ],
      [ // Cold light: Colder Light, Glass Breaker, Long Night
        s('M12 1.500v21M3 6.500l18 11M3 17.500l18-11', 'c', 2.400) + s('M9.500 2.500L12 5l2.500-2.500M9.500 21.500L12 19l2.500 2.500', 'l', 1.800) + o(12, 12, 2.600, 'l'),
        p('M12 1l9 11-9 11-9-11z', 'c') + p('M12 1l9 11-9 11z', 'd') + s('M12 2.500l-2.500 6 4.500 3.500-3.500 4 1.500 5', 'l', 1.800),
        p('M15 1.500a10.500 10.500 0 1 0 7.500 15A9 9 0 0 1 15 1.500z', 'c') + p(STAR(18, 7, 3.500), 'l') + p(STAR(21, 13.500, 2.400), 'l'),
      ],
    ],
    [ // Tide Pusher
      [ // Surge: Spring Tide, Long Swell, Heavy Surge
        p('M1 17c3-5 6-5 9-2s6 3 13-3v10H1z', 'c') + p('M12 1l5.500 6h-3.500v5h-4V7H6.500z', 'l'),
        s('M1 8c4-5 7-5 11-1s7 4 11-1', 'l', 3) + s('M1 17c4-5 7-5 11-1s7 4 11-1', 'c', 3.600),
        p('M1 15c3-7 7-8 10-4l1.500 2V22H1z', 'c') + b(13.500, 8, 9.500, 14, 'l') + b(13.500, 8, 9.500, 3, 'd') + o(20.500, 16, 1.200, 'd') + s('M3.500 19c2-2 4-2 6 0', 'l', 1.800),
      ],
      [ // Gust: Quick Fins, Cold Spray, Quick Gust
        p('M2 21C4 10 10 3 22 2c-5 5.500-6 11-4.500 19z', 'c') + s('M6 21c1.500-6 4.500-10.500 9-14', 'd', 1.800) + b(1, 20.500, 22, 2.500, 'l'),
        p('M7 3c2 3 4 5 4 7.500a4 4 0 0 1-8 0C3 8 5 6 7 3z', 'c') + p('M17 1c1.500 2.500 3 4 3 6a3 3 0 0 1-6 0c0-2 1.500-3.500 3-6z', 'c') + s('M15.500 12.500v10M11 15l9 5M11 20l9-5', 'l', 2),
        s('M1 7h12a3.500 3.500 0 1 0-3.500-3.500', 'c', 2.600) + s('M1 12.500h18a3.500 3.500 0 1 1-3.500 3.500', 'l', 2.600) + s('M1 18h8a2.500 2.500 0 1 1-2.500 2.500', 'c', 2.600),
      ],
    ],
    [ // Banana Thrower
      [ // Bunch: Double Bunch, Long Lob, Banana Rain
        p(BANANA(2, 3), 'c') + p(BANANA(2, 11), 'l'),
        s('M2 22C3 9 9 3 17 4', 'd', 2.400) + p('M15 0l8 5-8 5z', 'l') + p(BANANA(3, 14), 'c'),
        p(BANANA(1, 1), 'c') + p(BANANA(3, 8), 'l') + p(BANANA(1, 15), 'c') + s('M14 1v3M20 8v3M21 17v3', 'd', 2),
      ],
      [ // Peel: Slick Peels, Long Slide, Flambé
        p(PEEL, 'c') + b(10.500, 2, 3, 3.500, 'd') + s('M12 10v8', 'l', 1.800),
        '<g transform="translate(9 0) scale(.62)">' + p(PEEL, 'c') + '</g>' + s('M1 7h6M3 12h5M1 17h17', 'l', 2.400) + p('M16 12.500l7 4.500-7 4.500z', 'l'),
        p(PEEL, 'd') + p('M12 0' + FLAME, 'c') + p('M5.500 8' + FLAME, 'l') + p('M18.500 8' + FLAME, 'l'),
      ],
    ],
    [ // Harpooner
      [ // Barb: Heavy Barb, Deep Hook, Leviathan
        p('M12 0l8 12-5-1.500V16l4 2-7 6-7-6 4-2v-5.500L4 12z', 'c') + p('M12 0l8 12-5-1.500V16l4 2-7 6z', 'd') + b(11, 8, 2, 9, 'l'),
        s('M13 2v11a5 5 0 1 1-10 0', 'c', 3.400) + p('M0 14.500L3 9l4.500 4.500z', 'l') + o(13, 2.700, 2.700, 'd') + p(STAR(19, 17, 4), 'l'),
        p('M1 13c2-7 10-10 16-6l5-4c.5 4 0 7-2 9 0 7-6 10-11 9C4 20 1 17 1 13z', 'c') + o(7, 12, 1.700, 'd') + s('M3 16.500c4 2 8 1.500 11-.5', 'l', 2),
      ],
      [ // Line: Quick Winch, Long Line, Whole Catch
        o(12, 12, 9.500, 'd') + o(12, 12, 6.500, 'c') + s('M8 9l8 2M8 13l8 2', 'l', 1.800) + s('M19 5l4-4', 'l', 2.800),
        s('M1 21C7 5 10 21 16 9', 'd', 2.600) + p('M22 1l1 9-3-1.500-5 5-2-2 5-5-4-2z', 'c') + o(5, 14, 2.600, 'l'),
        s('M2 3c6 3 14 3 20 0M2 3c1 10 4 17 10 19M22 3c-1 10-4 17-10 19M4 10c5 2 11 2 16 0M7 16.500c3 1.500 7 1.500 10 0M9 4.500c0 7 1 12 3 17M15 4.500c0 7-1 12-3 17', 'c', 1.700) + o(12, 10.500, 3, 'l'),
      ],
    ],
    [ // Glass Harmonica
      [ // Chord: Tuned Glasses, Full Choir, Grand Chord
        p('M2 8h8c0 5-1 8-3 8.500V20h2.500v2.500h-7V20H5v-3.500C3 16 2 13 2 8z', 'c') + p('M14 3h8c0 7-1 11-3 11.500V20h2.500v2.500h-7V20H17v-5.500c-2-.5-3-4.500-3-11.500z', 'l') + b(3.500, 11, 5, 2, 'l'),
        o(5, 7, 3, 'l') + o(12, 4.500, 3, 'l') + o(19, 7, 3, 'l') + p('M1 21c0-7 1.500-10 4-10s4 3 4 10z', 'c') + p('M15 21c0-7 1.500-10 4-10s4 3 4 10z', 'c') + p('M7.500 22c0-9 1.500-13 4.500-13s4.500 4 4.500 13z', 'd'),
        p('M8 3l14-2.500v15h-3V6.500l-8 1.500v11H8z', 'c') + o(7.500, 19, 4, 'l') + o(18.500, 15.500, 4, 'l'),
      ],
      [ // Echo: Ringing Rim, Wide Hall, Crystal Note
        p('M6 9h12c0 6-1.500 9-4.500 9.500V21H17v2H7v-2h3.500v-2.500C7.500 18 6 15 6 9z', 'c') + '<ellipse cx="12" cy="9" rx="6" ry="1.800" fill="{l}"/>' + s('M4 4.500a12 9 0 0 1 16 0', 'l', 2.200),
        o(12, 12, 3, 'l') + s('M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10', 'c', 2.600) + s('M3.500 3.500a12 12 0 0 0 0 17M20.500 3.500a12 12 0 0 1 0 17', 'd', 2.600),
        p('M12 0l5 8-5 16-5-16z', 'c') + p('M12 0l5 8-5 16z', 'd') + p(STAR(4.500, 5, 3.500), 'l') + p(STAR(19.500, 16.500, 3.500), 'l') + s('M7.500 8h9', 'l', 1.600),
      ],
    ],
  ];

  // ---- the nine Overdrives -------------------------------------------------------
  // name: what the button is called. Their rules are in sim.js, and units.js says in words what they do.
  const DRIVES = [
    { name: 'Flare', art: o(12, 12, 5, 'l') + s('M12 1v3.500M12 19.500V23M1 12h3.500M19.500 12H23M4.200 4.200l2.500 2.500M17.300 17.300l2.500 2.500M4.200 19.800l2.500-2.500M17.300 6.700l2.500-2.500', 'c', 2.600) },
    { name: 'Shockwave', art: o(12, 12, 3.200, 'l') + s('M6.500 6.500a7.800 7.800 0 0 0 0 11M17.500 6.500a7.800 7.800 0 0 1 0 11', 'c', 2.600) + s('M3 3.500a12 12 0 0 0 0 17M21 3.500a12 12 0 0 1 0 17', 'c', 2.200) },
    { name: 'Star Beam', art: p('M1 8.500l13 2v3l-13 2z', 'c') + p(STAR(17, 12, 7), 'l') },
    { name: 'Barrage', art: s('M2 21C4 11 8 6 13 6', 'c', 2) + s('M8 22c1.500-7 4-10.500 8-11', 'c', 2) + s('M14 22c1-4 2.500-6 5.500-6.500', 'c', 2) + o(14.500, 5.500, 3, 'l') + o(17.500, 10.500, 2.600, 'l') + o(20.500, 15.500, 2.200, 'l') },
    { name: 'Deep Freeze', art: s('M12 1.500v21M3 6.500l18 11M3 17.500l18-11', 'l', 2.600) + s('M9 3l3 3 3-3M9 21l3-3 3 3M2.500 10.500l4.200 1-1.200 4M21.500 13.500l-4.200-1 1.200-4', 'c', 2) },
    { name: 'Riptide', art: p(WAVE, 'c') + p('M10 2L3 7l7 5V8.500h9v-3h-9z', 'l') },
    { name: 'Bonanza', art: p(PEEL, 'c') + b(10.500, 1.500, 3, 4, 'd') + p(STAR(4, 5, 3.500), 'l') + p(STAR(20, 5, 3.500), 'l') },
    { name: 'Great Catch', art: '<g transform="translate(0 7) scale(.7)">' + HARPOON + '</g><g transform="translate(7.500 7) scale(.7)">' + HARPOON + '</g><g transform="translate(3 -1) scale(.8)">' + p('M23 1l-1.500 9-2.700-2.200L5 21.500 2.500 19 16.200 5.200 14 2.500z', 'l') + '</g>' },
    { name: 'Encore', art: p('M10 3l11-2v13h-2.500V5L12.500 6v11H10z', 'c') + o(9, 17.500, 3.700, 'l') + o(17.700, 14.500, 3.700, 'l') + s('M4 3a12 12 0 0 0 0 11', 'c', 2.400) },
  ];

  // ---- the three traps -------------------------------------------------------
  // Each in its element's colour, and each a shape of its own: a bed that glows, a puddle, spikes.
  const TRAP_TONES = [
    { c: '#ff8a3c', l: '#ffdcae', d: '#6b3413' },
    { c: '#62baff', l: '#dbf0ff', d: '#215a91' },
    { c: '#62e0bd', l: '#dcfff3', d: '#1f7a5e' },
  ];
  const TRAPS = [
    // A bed of ash with three coals in it, and the heat coming off them.
    p('M1.500 16.500a10.500 5.500 0 1 0 21 0a10.500 5.500 0 1 0-21 0z', 'd') + p('M4.500 15.500l2.500-3.500 3.500.5 1.500 3-2.500 2.500-4-.5z', 'c') + p('M12.500 13.500l3-2.500 3.500 1 .5 3.500-3.500 1.500-3-1z', 'c')
      + p('M9 18l3-1.500 3 1.500-1 2.500h-4z', 'l') + s('M8 8.500c-1.500-2 1.500-3 0-5.500M15.500 7.500c-1.500-2 1.500-3 0-5', 'l', 1.600),
    // A puddle with the light on it, and two drops still falling.
    p('M2 15.500c0-4 4-6 8.500-5.500 2 .2 3-1.500 5.500-1.500 3.500 0 6 2.500 6 5.500 0 4.500-4.500 7-10.500 7S2 19 2 15.500z', 'c') + s('M6.500 16c2-1.500 4.500-1.500 6.500 0', 'l', 1.800) + o(17.500, 13.500, 1.400, 'l')
      + p('M8 1c1.500 2 2.600 3.300 2.600 4.800a2.600 2.600 0 0 1-5.200 0C5.400 4.300 6.500 3 8 1z', 'l') + p('M15.500 3c1 1.300 1.700 2.200 1.700 3.200a1.700 1.700 0 0 1-3.400 0c0-1 .7-1.900 1.700-3.200z', 'c'),
    // A caltrop of glass: however it lands, one spike stands up.
    p('M10 12.500L1 21.500l10-3.500z', 'c') + p('M14 12.500l9 9-10-3.500z', 'c') + p('M9.800 15.500h4.400L12 23.500z', 'd') + p('M12 .5l2.800 13h-5.600z', 'l') + p(STAR(19.500, 5.500, 3), 'l'),
  ];

  // The fourth tier of every path, [unit][path], in a ring of its own so it reads as the last one.
  const CROWNS = [
    [ // Lamplighter: Festival of Lamps, Dragon Lamp
      s('M1 5c6 4.500 16 4.500 22 0', 'd', 1.800) + o(4.500, 11, 3.200, 'l') + o(12, 13.500, 4, 'c') + o(19.500, 11, 3.200, 'l') + o(12, 13.500, 1.700, 'l') + b(3.500, 6.500, 2, 2, 'd') + b(11, 8, 2, 2, 'd') + b(18.500, 6.500, 2, 2, 'd') + s('M4.500 15v3M12 18v4M19.500 15v3', 'c', 1.800),
      p('M2 9l4-6 3 4 9 1 5 4-4 2.500H11L9 21H2z', 'c') + p('M11 15.500h9l-2 4h-8z', 'd') + o(10.500, 10, 1.600, 'l') + p('M20.500 13' + FLAME, 'l'),
    ],
    [ // Bulwark: Harbour Gate, Earthshaker
      b(1, 3, 6, 20, 'c') + b(17, 3, 6, 20, 'c') + b(7, 6, 10, 3.500, 'd') + b(0, 1, 8, 3, 'l') + b(16, 1, 8, 3, 'l') + s('M9 11v11M12 11v11M15 11v11M8 15h8M8 19h8', 'l', 1.600),
      p('M4 3h13l3 3v6l-3 3H4z', 'c') + b(1, 5, 4, 8, 'd') + s('M9 3.500v4M13 3.500v4', 'd', 1.800) + s('M12 17l-3 3 3 1-2 2.500M17 17l3 3.500M6 17l-4 4', 'l', 2.200),
    ],
    [ // Lookout: Hundred Eyes, Comet Rail
      p('M5 12c2.800-5 11.200-5 14 0-2.800 5-11.200 5-14 0z', 'c') + o(12, 12, 2.400, 'l') + [[4, 4], [20, 4], [4, 20], [20, 20], [12, 2.800], [12, 21.200]].map(([x, y]) => o(x, y, 2.300, 'd') + o(x, y, 1, 'l')).join(''),
      b(1, 6, 15, 3, 'c') + b(1, 15, 15, 3, 'c') + s('M1 12h10', 'l', 2.200) + p(STAR(17.500, 12, 6.500), 'l') + b(3, 9, 2, 6, 'd') + b(9, 9, 2, 6, 'd'),
    ],
    [ // Kiln Mortar: Sleeping Volcano, Firework Kiln
      p('M8 9h8l7 14H1z', 'c') + p('M8 9h8l1.500 3-2.500 3-2-2.500-2 5-2-4-2.500 1z', 'l') + o(12, 4, 2.600, 'l') + o(6.500, 5, 1.700, 'd') + o(17.500, 5, 1.700, 'd'),
      p('M8 13h8l2 10H6z', 'd') + s('M12 13V7', 'c', 2) + p(STAR(12, 5, 5), 'l') + p(STAR(3.800, 9, 3.400), 'c') + p(STAR(20.200, 9, 3.400), 'c') + b(6, 13, 12, 2.500, 'c'),
    ],
    [ // Stargazer: Moon Orchard, Frozen Sky
      p('M15 1a11 11 0 1 0 8 16A9.500 9.500 0 0 1 15 1z', 'c') + o(15.500, 9, 2.800, 'l') + o(20.500, 12, 2.400, 'l') + s('M15.500 4v2.500M20.500 7.500V10', 'd', 1.600) + o(7, 13, 1.600, 'd'),
      p('M1 15L4 5l4.500 6L12 1l3.500 10L20 5l3 10v3H1z', 'c') + b(1, 18, 22, 4, 'd') + s('M12 7v8M8.500 9l7 4M8.500 13l7-4', 'l', 1.600),
    ],
    [ // Tide Pusher: Great Wave, Eye of the Gale
      p('M1 23V14C2 5 10 0 17 2c5 1.500 6.500 6 4 9-1-3-4-4-6.500-2.500C12 10 13 15 17 16c2.500.6 4.500 0 6-1v8z', 'c') + o(21, 13, 1.300, 'l') + s('M4 15c1-5 5-9 10-9.500', 'l', 2.200),
      s('M2 4h20M4 9h16M7 14h11M9.500 18.500h6M11.500 22.500h2', 'c', 2.600) + o(12, 9, 3.600, 'l') + o(12, 9, 1.600, 'd'),
    ],
    [ // Banana Thrower: Monsoon, Banana Split
      p('M6 9a4.500 4.500 0 0 1 1-8.500A6 6 0 0 1 17.500 2 4 4 0 0 1 18 9z', 'd') + '<g transform="translate(0 10) scale(.5)">' + p(BANANA(1, 2), 'c') + p(BANANA(24, 0), 'l') + p(BANANA(12, 14), 'c') + '</g>',
      o(7, 9, 4.200, 'c') + o(17, 9, 4.200, 'd') + o(12, 7, 4.800, 'l') + o(12, 1.700, 1.700, 'd') + p('M0 11c5 3.500 19 3.500 24 0-1 6-6 9-12 9S1 17 0 11z', 'c') + b(8, 20, 8, 3, 'l'),
    ],
    [ // Harpooner: Moon Anchor, Deep Sea Net
      o(12, 3.500, 3, 'l') + o(12, 3.500, 1.300, 'd') + b(10.600, 6, 2.800, 16, 'c') + b(6, 8.500, 12, 2.500, 'd') + s('M2.500 13c1 6 5 9 9.500 9s8.500-3 9.500-9', 'c', 3.200) + p('M0 15l2.500-5 4 4zM24 15l-2.500-5-4 4z', 'l'),
      s('M4 9l8 13 8-13M8 9l4 13 4-13M5.500 13.500h13M8.500 18h7', 'd', 1.800) + s('M12 9V2M12 9L4 3M12 9l8-6', 'c', 2.400) + p('M12 0l2.500 4h-5zM2 1l4.500 1L3.500 6zM22 1l-4.500 1 3 4z', 'l') + b(3, 7.800, 18, 2.600, 'l'),
    ],
    [ // Glass Harmonica: Town Symphony, Endless Echo
      b(1, 10, 3.600, 13, 'c') + b(5.600, 6, 3.600, 17, 'l') + b(10.200, 1, 3.600, 22, 'c') + b(14.800, 6, 3.600, 17, 'l') + b(19.400, 10, 3.600, 13, 'c') + b(0, 20, 24, 3.500, 'd'),
      o(12, 12, 2.600, 'l') + s('M12 6.500a5.500 5.500 0 1 1-5.500 5.500', 'c', 2.200) + s('M3.500 12A8.500 8.500 0 1 1 12 20.500', 'l', 2.200) + s('M12 .8A11.200 11.200 0 1 1 .8 12', 'd', 1.800),
    ],
  ];
  CROWNS.forEach((two, type) => two.forEach((art, path) => UPGRADES[type][path].push(art)));

  const paint = (art, tone) => art.replace(/\{([cld])\}/g, (all, key) => tone[key]);
  const tint = (art, type) => paint(art, TONES[type]);
  const sheet = (art, type, size) => '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" aria-hidden="true">' + tint(art, type) + '</svg>';

  TD.art = {
    TONES,
    colourOf: (type) => TONES[type].c,
    portrait: (type, size) => sheet(PORTRAITS[type], type, size),
    upgrade: (type, path, tier, size) => sheet(UPGRADES[type][path][tier], type, size), // tier: 0 to 3
    drive: (type, size) => sheet(DRIVES[type].art, type, size),
    driveName: (type) => DRIVES[type].name,
    coin, ground,
    trap: (kind, size) => '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" aria-hidden="true">' + paint(TRAPS[kind], TRAP_TONES[kind]) + '</svg>',
  };
}());
