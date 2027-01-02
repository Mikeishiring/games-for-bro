// Every map, as plain text. Nothing but data: board.js turns an entry into tiles, lanes and routes.
// The rules every map keeps are in GAME.md under "Creating New Maps".
//
// rows: one letter per tile
//   H high ground      C citadel: high ground, a step higher      G low ground
//   . lane that finds its own way to the star      > < ^ v lane that always leads that way
//   S red door         B the star                  P pit: a Tide Pusher can shove enemies into it
//   X landmark         T landmark on the citadel
//   R turntable: four of them in a 2 by 2, high ground that turns with whoever stands on it
// districts: K Kilns, O Glass Orchard, M Salt Market, S Stargazers' Row
// landmarks: what stands on each X or T, by 'column,row'
// sluices: junctions that can be switched, at most 2: { at, ways: [open way at first, the other way] }
// forks: junctions where the enemies pick their own way, at most 2: { at, name, ways: [the town road, the long
//   road], road: what the long one is like: 'wind' (they run) or 'mist' (they are hard to see) }
// works: landmarks the whole team pays for: { at, what, cost }
// air: the way Kites fly, per door from the top down, as [x, z]. Left out: worked out by itself.
// story: whether the nine pages lie on it
(function (root) {
  const TD = root.TD = root.TD || {};

  TD.MAPS = [
    {
      id: 'tidewick', name: 'Tidewick', size: '12 × 8', crew: 'Classic, 1–4 players', story: true,
      say: 'Two red doors, and nine pages to find.',
      rows: [
        'XHHGGHHHGGHX',
        'S...HGG....H',
        'HHG.HXH.HH.G',
        'GGX.....HG.G',
        'HGHGHGGHHG.B',
        'S....HGHH..G',
        'XHGH......GX',
        'HHHGGGGGGHHH',
      ],
      districts: [
        'KKKOOOOOSSSS',
        'KKKOOOOOSSSS',
        'KKKOOOOOSSSS',
        'KKKOOOOOSSSS',
        'KKKMMMMSSSSS',
        'KKKMMMMMSSSS',
        'KKKMMMMMMMMM',
        'KKKMMMMMMMMM',
      ],
      landmarks: { '0,0': 'kiln', '2,3': 'ear', '5,2': 'tree', '11,0': 'clock', '0,6': 'lamp', '11,6': 'boat' },
      air: [
        [[0.35, 1.5], [2.6, 1.2], [4.6, 3.2], [7.2, 3.9], [9.3, 2.2], [10.6, 3.2], [11.5, 4.5]],
        [[0.35, 5.5], [2.5, 5.9], [4.6, 5.2], [6.6, 6.4], [8.8, 5.6], [10.4, 5.4], [11.5, 4.5]],
      ],
    },
    {
      id: 'harbour', name: 'The Dry Harbour', size: '16 × 10', crew: 'Co-op, 2–8 players', story: false,
      say: 'Three red doors, two sluices, and a citadel in the middle.',
      rows: [
        'HHHHXHHGHHGHHXHH',
        'S>>vHHGHHHHGHHGH',
        'GHP>>>>>>>>>>vHG',
        'HGHG^CCCCCCvHvHH',
        'HHGH^CTCCTCvPvHX',
        'S>>>^CGCCGCvG>>B',
        'GHHGvCCCCCCvH^HG',
        'HHG>>>>>>>>>>^GH',
        'S>>^HHGHHGHHPHHX',
        'HXHHHGHHHHGHHHGH',
      ],
      districts: [
        'KKKKOOOOOOOSSSSS',
        'KKKKOOOOOOOSSSSS',
        'KKKKOOOOOOOSSSSS',
        'KKKKOOOOOOOSSSSS',
        'KKKKOOOOOOOSSSSS',
        'KKKKMMMMMMMSSSSS',
        'KKKKMMMMMMMSSSSS',
        'KKKKMMMMMMMMSSSS',
        'KKKKMMMMMMMMMMSS',
        'KKKKMMMMMMMMMMSS',
      ],
      landmarks: { '4,0': 'lamp', '13,0': 'clock', '6,4': 'lighthouse', '9,4': 'bell', '15,4': 'ear', '15,8': 'boat', '1,9': 'kiln' },
      sluices: [
        { at: [4, 5], name: 'West Sluice', ways: [[0, -1], [0, 1]] },   // the middle lane: round the north or the south
        { at: [11, 2], name: 'East Sluice', ways: [[1, 0], [0, 1]] },   // the north lane: straight on, or down to the south
      ],
      works: [
        { at: [6, 4], what: 'lighthouse', name: 'Harbour Lighthouse', cost: 60 },
        { at: [9, 4], what: 'bell', name: 'Harbour Flood Bell', cost: 80 },
      ],
    },
    {
      id: 'junction', name: 'Clockwork Junction', size: '20 × 16', crew: 'Huge, 1–8 players', story: false,
      say: 'A turntable in the middle, and enemies who pick their own road.',
      rows: [
        'XHHHGHHHHGHHHHGHHHHX',
        'HHGHHHHGHHPHGHHH>>vH',
        'S>>>>>v>>>>>>vHG^HvG',
        'HHHGHHvGHGHHHvHH^GvH',
        'GHHHGH>>vHGHH>>>^HvP',
        'HGHHHGHHvHHHGHHGHHvH',
        'HHGHHHGH>>>vHXHGHHvH',
        'HHHHGHHH^RRvHHHHGHvG',
        'S>>>>>>>^RR>>>>>>>>B',
        'HGHHHHGH>>>^HHPHH^HH',
        'HHHGXHHH^HGHHHHGH^GH',
        'HGHHHH>>^HHG>>>vH^HH',
        'HHHGHH^GHHGH^HHvH^GH',
        'S>>>>>^>>>>>^HGvG^HH',
        'HHGHHGHHGPHHHGH>>^GH',
        'HGHHHHGHHHHGHHHHGHHX',
      ],
      districts: [
        'KKKKKOOOOOOOOOSSSSSS',
        'KKKKKOOOOOOOOOSSSSSS',
        'KKKKKOOOOOOOOOSSSSSS',
        'KKKKKOOOOOOOOOSSSSSS',
        'KKKKKOOOOOOOOOSSSSSS',
        'KKKKKOOOOOOOOOSSSSSS',
        'KKKKKOOOOOOOOOSSSSSS',
        'KKKKKOOOOOOOOOSSSSSS',
        'KKKKKOOOOOOOOOSSSSSS',
        'KKKKKMMMMMMMMMMSSSSS',
        'KKKKKMMMMMMMMMMSSSSS',
        'KKKKKMMMMMMMMMMSSSSS',
        'KKKKKMMMMMMMMMMSSSSS',
        'KKKKKMMMMMMMMMMSSSSS',
        'KKKKKMMMMMMMMMMSSSSS',
        'KKKKKMMMMMMMMMMSSSSS',
      ],
      landmarks: { '0,0': 'kiln', '19,0': 'clock', '13,6': 'lighthouse', '4,10': 'bell', '19,15': 'boat' },
      sluices: [
        { at: [8, 8], name: 'Junction Sluice', ways: [[0, -1], [0, 1]] }, // the middle lane: round the turntable by the north or the south
      ],
      forks: [
        { at: [6, 2], name: 'Windy Fork', ways: [[0, 1], [1, 0]], road: 'wind' },  // down to the turntable, or the long way along the north
        { at: [6, 13], name: 'Misty Fork', ways: [[0, -1], [1, 0]], road: 'mist' }, // up to the turntable, or the long way along the south
      ],
      works: [
        { at: [13, 6], what: 'lighthouse', name: 'Junction Lighthouse', cost: 80 },
        { at: [4, 10], what: 'bell', name: 'Junction Flood Bell', cost: 80 },
      ],
    },
  ];
})(window);
