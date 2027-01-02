// The story of Tidewick: four districts, and nine loose pages lying around the board.
// A page is found by choosing the tile it floats over. Found pages are remembered on this
// device only; they are never sent to a room.
(function (root) {
  const TD = root.TD = root.TD || {};
  const KEY = 'tower-defence.story';

  // Numbered as in board.js. One line for each sort of tile.
  const DISTRICTS = [null, {
    name: 'The Kilns', css: '#f08a5d',
    high: 'Bricks from the first year. They are still warm.',
    ground: 'Mind the coals. The potters never put them out.',
    lane: 'Soot has settled in the old tram plates.',
    perk: 'Mortar shells from here burst 15% wider. Other Ember units hit 15% harder.',
  }, {
    name: 'The Glass Orchard', css: '#5fd3ae',
    high: 'Every roof here was glazed to match the trees.',
    ground: 'The moss flowers all year. It has no idea what month it is.',
    lane: 'Moss is winning against the steel.',
    perk: 'Units on high ground here reach 1 more tile.',
  }, {
    name: 'The Salt Market', css: '#f29aa6',
    high: 'Each stall painted its own floor, and they all copied each other.',
    ground: 'This was the harbour. Someone still rakes it into waves.',
    lane: 'The last tide left its salt on the plates.',
    perk: 'The lanes here are still wet with brine. Enemies that have just split walk 20% slower.',
  }, {
    name: "Stargazers' Row", css: '#a99bff',
    high: 'The moons in the floor are how people here remember nights.',
    ground: 'The paving is chips of glass that came down with the star.',
    lane: 'Star glass keeps turning up between the plates.',
    perk: 'Units here charge their Overdrive 25% faster.',
  }];

  // In reading order. at: column and row of the tile it floats over.
  const PAGES = [
    { id: 'kiln', at: [0, 0], title: 'The First Kiln',
      text: 'The star fell on Tidewick at suppertime. The sun was halfway down and stopped to look. That was nine years ago, and it is still looking.' },
    { id: 'north', at: [0, 1], title: 'The North Door',
      text: 'Nobody built the doors. We came back out after supper and there they were, red and warm, both facing the star.' },
    { id: 'ear', at: [2, 3], title: 'The Ear',
      text: 'Mirri built this horn to hear behind the doors. She heard marching. Then, very faintly, someone counting stars and ending up one short.' },
    { id: 'south', at: [0, 5], title: 'The South Door',
      text: 'The first visitors came through here and asked for the star back, very politely. The second lot did not ask.' },
    { id: 'lamp', at: [0, 6], title: "The Lamplighter's Post",
      text: 'It is always evening, so the lamplighter never gets to go home. Children bring her soup. She says the doors breathe in before they open.' },
    { id: 'tree', at: [5, 2], title: 'The Glass Pear Tree',
      text: 'With no night to sleep through, the orchard fruited until it turned to glass. The pears ring when something heavy walks the lane.' },
    { id: 'boat', at: [11, 6], title: 'The Salt Boat',
      text: 'In the fourth year the sea went off to look for the night. This boat stayed behind, in case they come home together.' },
    { id: 'clock', at: [11, 0], title: 'The Sky Clock',
      text: 'Old Bosko gave every star in the sky a brass arm. One arm has nothing on it. It never turns, and it points at our star.' },
    { id: 'star', at: [11, 4], title: 'The Star',
      text: 'At last somebody asked the star if it wanted to go home. It said it had not fallen. It had jumped. So we built walls, and you are just in time.' },
  ];

  const found = new Map(); // page id -> when it was found, or -100 for earlier visits
  try {
    const kept = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(kept)) for (const page of PAGES) if (kept.includes(page.id)) found.set(page.id, -100);
  } catch (e) { /* private browsing, or nothing kept */ }

  // The pages lie in Tidewick itself; other maps have none (see `story` in maps.js).
  const pageAt = (tile) => (tile && tile.story && PAGES.find((page) => page.at[0] === tile.c && page.at[1] === tile.r)) || null;

  TD.story = {
    total: PAGES.length,
    get count() { return found.size; },
    get done() { return found.size === PAGES.length; },
    district: (tile) => DISTRICTS[tile.zone],
    pageAt,

    // Picks up the page on this tile. Returns true when it is a new one.
    find(tile, now) {
      const page = pageAt(tile);
      if (!page || found.has(page.id)) return false;
      found.set(page.id, now);
      try { localStorage.setItem(KEY, JSON.stringify([...found.keys()])); } catch (e) { /* private browsing */ }
      return true;
    },

    // What to draw: pages still lying about (age -1), and ones just picked up (seconds ago).
    loose(board, now) {
      const out = [];
      if (!board.map.story) return out;
      for (const page of PAGES) {
        const age = found.has(page.id) ? now - found.get(page.id) : -1;
        if (age < 1) out.push({ tile: board.at(page.at[0], page.at[1]), age });
      }
      return out;
    },

    // Fills the story book: the pages, then what people say about each district.
    fill(list, note, talk) {
      talk.replaceChildren(...DISTRICTS.slice(1).map((place) => {
        const li = document.createElement('li'), name = document.createElement('h3'), text = document.createElement('p');
        li.style.setProperty('--place', place.css);
        name.textContent = place.name;
        text.textContent = [place.high, place.ground, place.lane, place.perk].join(' ');
        li.append(name, text);
        return li;
      }));
      note.textContent = found.size === PAGES.length
        ? "That is all nine. The sky clock's empty arm isn't empty any more, and in a wave you can ask it to stop everyone for 2 seconds."
        : found.size + ' of ' + PAGES.length + ' pages found. The rest float over the board in Tidewick, glowing. Choose one to read it. All nine wake the sky clock.';
      list.replaceChildren(...PAGES.map((page, i) => {
        const li = document.createElement('li'), title = document.createElement('h3'), text = document.createElement('p');
        const place = DISTRICTS[TD.zoneAt(TD.MAPS[0], page.at[0], page.at[1])], got = found.has(page.id);
        li.style.setProperty('--place', place.css);
        li.classList.toggle('missing', !got);
        title.textContent = (i + 1) + '. ' + (got ? page.title : 'Not found yet');
        text.textContent = got ? page.text : 'Somewhere in ' + place.name.replace(/^The /, 'the ') + '.';
        li.append(title, text);
        return li;
      }));
    },
  };
})(window);
