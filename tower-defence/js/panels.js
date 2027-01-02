// The parts of the page that are lists of things: a player's banner, the map picker, the Match Settings,
// the Team Strip, relics, and the end-of-run summary. They only draw and report clicks; main.js decides.
(function (root) {
  const TD = root.TD = root.TD || {};
  const PROFILE_KEY = 'tower-defence.profile', RULES_KEY = 'tower-defence.rules';
  const $ = (id) => document.getElementById(id);
  const make = (tag, name, text) => {
    const el = document.createElement(tag);
    if (name) el.className = name;
    if (text !== undefined) el.textContent = text;
    if (tag === 'button') el.type = 'button';
    return el;
  };
  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const picture = (path, size) => '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" aria-hidden="true"><path d="' + path + '" fill="currentColor" fill-rule="evenodd"/></svg>';

  // A player's colours by number: css for the page, linear light for the board.
  const COLOURS = ['#ffb13d', '#4fd0ff', '#ff6f9f', '#8be35a', '#b58cff', '#ff7a45', '#3fe0b0', '#ffe45c',
    '#6f9bff', '#ff9bd8', '#c3f25e', '#ff5757', '#5ff0ee', '#e0b48a', '#d678ff', '#e8f0f6'].map((css) => ({
    css, light: [1, 3, 5].map((i) => Math.pow(parseInt(css.slice(i, i + 2), 16) / 255, 2.2)),
  }));
  const COLOUR_NAMES = ['Amber', 'Sky', 'Rose', 'Lime', 'Lilac', 'Orange', 'Mint', 'Lemon', 'Blue', 'Pink', 'Spring', 'Red', 'Aqua', 'Sand', 'Orchid', 'Silver'];

  const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; } };
  const keep = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private browsing */ } };

  // ---- a player's banner -----------------------------------------------------
  const kept = read(PROFILE_KEY), whole = (v, most, other) => (Number.isInteger(v) && v >= 0 && v <= most ? v : other);
  const profile = {
    hue: whole(kept.hue, 15, 0), crest: whole(kept.crest, TD.CRESTS.length - 1, 0), doctrine: whole(kept.doctrine, TD.DOCTRINES.length - 1, 3),
    get look() { return [this.hue, this.crest, this.doctrine]; },
  };
  function profilePanel(changed) {
    const show = [];
    const choice = (box, count, key, fill) => {
      for (let i = 0; i < count; i++) {
        const button = make('button', 'pick');
        fill(button, i);
        button.addEventListener('click', () => {
          profile[key] = i;
          keep(PROFILE_KEY, { hue: profile.hue, crest: profile.crest, doctrine: profile.doctrine });
          show.forEach((draw) => draw());
          changed();
        });
        show.push(() => button.setAttribute('aria-pressed', String(profile[key] === i)));
        $(box).append(button);
      }
    };
    choice('hues', COLOURS.length, 'hue', (button, i) => { button.style.setProperty('--who', COLOURS[i].css); button.setAttribute('aria-label', COLOUR_NAMES[i]); button.title = COLOUR_NAMES[i]; });
    choice('crests', TD.CRESTS.length, 'crest', (button, i) => { button.innerHTML = picture(TD.CRESTS[i].path, 26); button.setAttribute('aria-label', TD.CRESTS[i].name); button.title = TD.CRESTS[i].name; });
    choice('doctrines', TD.DOCTRINES.length, 'doctrine', (button, i) => {
      const { name, sort, say } = TD.DOCTRINES[i];
      button.innerHTML = '<i class="medal">' + TD.iconOf(sort, 20) + '</i>';
      button.append(make('b', '', name), make('small', '', say));
      button.style.setProperty('--who', TD.SORTS[sort].css);
    });
    show.push(() => { $('banner1').style.color = COLOURS[profile.hue].css; $('banner1').innerHTML = picture(TD.CRESTS[profile.crest].path, 44); });
    show.forEach((draw) => draw());
  }

  // ---- maps ------------------------------------------------------------------
  const FLOOR = { H: '#46586a', C: '#5d7288', G: '#2c3a47', S: '#ff4a3a', B: '#4aa8ff', X: '#8a7350', T: '#d9a441', P: '#05070a', R: '#ffcf5a' };
  const ROAD = { wind: '#7fd0a0', mist: '#a694c9' }; // the long ways round, where the enemies pick their own road
  function smallMap(map, i) {
    const wide = map.rows[0].length, tall = map.rows.length, board = TD.createBoard(i);
    let out = '';
    for (const tile of board.tiles) {
      out += '<rect x="' + tile.c + '" y="' + tile.r + '" width=".92" height=".92" fill="' + (tile.sluice >= 0 ? '#39c6e8' : tile.fork >= 0 ? '#fff1d0' : ROAD[tile.road] || FLOOR[map.rows[tile.r][tile.c]] || '#a8713a') + '"/>';
    }
    return '<svg viewBox="0 0 ' + wide + ' ' + tall + '" aria-hidden="true">' + out + '</svg>';
  }
  // Cards in `box`, one for each map. Returns show(chosen, locked, best): best is the one to recommend, or -1.
  function mapPicker(box, pick) {
    const cards = TD.MAPS.map((map, i) => {
      const card = make('button', 'map cut'), words = make('span', 'words');
      card.innerHTML = smallMap(map, i);
      const tag = make('em', '', 'Best for your crew');
      tag.hidden = true;
      words.append(make('b', '', map.name), make('small', '', map.size + ' · ' + map.crew), tag);
      card.append(words);
      card.title = map.say;
      card.addEventListener('click', () => pick(i));
      box.append(card);
      return { card, tag };
    });
    return (chosen, locked, best) => cards.forEach(({ card, tag }, i) => {
      card.setAttribute('aria-pressed', String(i === chosen));
      card.disabled = !!locked;
      tag.hidden = i !== best;
    });
  }

  // ---- Match Settings ----------------------------------------------------------
  const YES = [[1, 'On'], [0, 'Off']];
  const SETTINGS = [
    ['lives', 'Lives', [[20, '20'], [10, '10']]],
    ['pace', 'Enemy speed', [[0, '1×'], [1, '1.25×']]],
    ['cap', 'Units each', [[-1, '−1'], [0, 'Normal'], [1, '+1'], [2, '+2']]],
    ['relics', 'Roguelite relics', YES],
    ['early', 'Call Wave Early', YES],
    ['flare', 'Star Flare save', YES],
    ['catchup', 'Late-join catch-up', YES],
    ['', 'Party Mutators'],
    ['splits', 'Double splits, double gold', YES],
    ['turbo', 'Turbo DP', YES],
    ['ironclad', 'All ironclad', YES],
  ];
  // What is not as usual, in a few words.
  const ODD = {
    lives: () => '10 lives', pace: () => '1.25× speed', cap: (v) => (v > 0 ? '+' + v : '−' + -v) + (Math.abs(v) === 1 ? ' unit' : ' units'), relics: () => 'No relics', early: () => 'No early calls',
    flare: () => 'No Star Flare', catchup: () => 'No catch-up', splits: () => 'Double splits', turbo: () => 'Turbo DP', ironclad: () => 'All ironclad',
  };
  const rulesBrief = (rules) => {
    const usual = TD.Session.cleanRules(null);
    return Object.keys(ODD).filter((key) => rules[key] !== usual[key]).map((key) => ODD[key](rules[key])).join(' · ') || 'Standard';
  };
  // Returns show(rules, locked).
  function matchPanel(box, change) {
    const rows = [];
    for (const [key, label, options] of SETTINGS) {
      if (!key) { box.append(make('h3', '', label)); continue; }
      const row = make('div', 'setting'), group = make('div', 'seg');
      group.setAttribute('role', 'group'); group.setAttribute('aria-label', label);
      for (const [value, text] of options) {
        const button = make('button', '', text);
        button.addEventListener('click', () => change(key, value));
        group.append(button);
        rows.push((rules, locked) => { button.setAttribute('aria-pressed', String(rules[key] === value)); button.disabled = locked; });
      }
      row.append(make('span', '', label), group);
      box.append(row);
    }
    return (rules, locked) => rows.forEach((draw) => draw(rules, locked));
  }

  // ---- relics --------------------------------------------------------------------
  const initials = (name) => name.replace(/['’]s/g, '').split(' ').map((word) => word[0]).join('').slice(0, 2);
  // A relic as a small square in the colour of its sort, with what it does behind it.
  // `hintOn` makes it a button that opens a small card (see main.js). bare: its sort is already said beside it.
  function relicChip(i, hintOn, bare) {
    const relic = TD.RELICS[i], sort = TD.SORTS[relic.sort], chip = make(hintOn ? 'button' : 'span', 'relic');
    if (!bare) chip.innerHTML = picture(sort.icon, 13);
    chip.append(initials(relic.name));
    chip.style.setProperty('--who', sort.css);
    chip.setAttribute('aria-label', relic.name + ', ' + sort.name + ': ' + relic.say);
    if (hintOn) hintOn(chip, () => ({ title: relic.name, tags: [[sort.name, sort.css, sort.icon]], text: relic.say + '.' })); else chip.title = relic.name + ': ' + relic.say;
    return chip;
  }
  // Three pips that say how far a sort resonates: two light it up, three turn it gold. next: one more than
  // that is on offer, and shows where it would go.
  function pipsOf(many, next) {
    const box = make('span', 'pips');
    for (let i = 0; i < 3; i++) box.append(make('i', i < many ? 'on' : next && i === many ? 'next' : ''));
    return box;
  }
  const level = (many) => (many >= 3 ? ' full' : many === 2 ? ' lit' : '');
  // What a player has, sort by sort: the sign of the sort with its pips, which also count the doctrine, and
  // then the relics of it.
  // was: how many of each there were, so that only what just rose shows off.
  function relicStrip(bank, hintOn, was) {
    return TD.SORTS.map((sort, k) => {
      const many = bank.sets[k], own = bank.relics.filter((i) => TD.RELICS[i].sort === k), what = TD.RESONANCE[k];
      if (!many) return null;
      const set = make('span', 'set' + (what ? level(many) + (was.length && many > was[k] && level(many) !== level(was[k]) ? ' rises' : '') : ''));
      set.style.setProperty('--who', sort.css);
      if (what) {
        const meter = make('button', 'relic meter');
        meter.innerHTML = TD.iconOf(k, 13);
        meter.append(pipsOf(many));
        meter.setAttribute('aria-label', sort.name + ' Resonance, ' + Math.min(3, many) + ' of 3');
        hintOn(meter, () => ({ title: sort.name + ' Resonance', tags: [[Math.min(3, many) + '/3', sort.css, sort.icon]], text: 'At 2: ' + what + '. At 3: 50% stronger.' }));
        set.append(meter);
      }
      set.append(...own.map((i) => relicChip(i, hintOn, !!what)));
      return set;
    }).filter(Boolean);
  }
  // The cards of one pick, side by side. bank: whose pick it is. mine: their units on the board.
  // From the top down a card says what it is, what it does, for whom and by how much, and what it does for the
  // Resonance. The one that helps most of what stands there wears a small flag.
  function relicCards(draft, pick, bank, mine) {
    const gains = draft.map((i) => TD.boosts(i, mine, bank));
    const worth = draft.map((i, n) => {
      const { sort } = TD.RELICS[i], many = TD.RESONANCE[sort] ? bank.sets[sort] : 0;
      return mine.filter((unit) => gains[n].includes(unit.type)).length + (many === 1 ? 1.5 : many === 2 ? 1 : 0);
    });
    const most = Math.max(...worth), best = most >= 2 && worth.filter((v) => v === most).length === 1 ? worth.indexOf(most) : -1;
    return draft.map((i, n) => relicCard(i, n, pick, bank, gains[n], mine, n === best));
  }
  function relicCard(i, n, pick, bank, boosts, mine, best) {
    const relic = TD.RELICS[i], sort = TD.SORTS[relic.sort], many = bank.sets[relic.sort], what = TD.RESONANCE[relic.sort];
    const card = make('button', 'card cut' + (best ? ' best' : ''));
    card.style.setProperty('--who', sort.css);
    card.style.setProperty('--n', n);
    const head = make('span', 'brow'), medal = make('i', 'medal'), names = make('span', 'names'), kind = make('span', 'sort', sort.name);
    medal.innerHTML = TD.iconOf(relic.sort, 26);
    if (best) kind.append(make('em', 'fit', 'Best fit'));
    names.append(make('b', '', relic.name), kind);
    head.append(medal, names);
    card.append(head, make('span', 'say', relic.say));

    // Whom it helps: their face, and the numbers that change.
    const help = make('span', 'help');
    for (const type of boosts.slice(0, 2)) {
      const row = make('span', 'one'), unit = mine.find((u) => u.type === type), words = TD.relicGains(i, unit, bank).slice(0, 2);
      row.innerHTML = TD.art.portrait(type, 22);
      if (!words.length) words.push(TD.UNITS[type].name);
      row.append(...words.map((text) => make('u', '', text)));
      row.title = TD.UNITS[type].name;
      help.append(row);
    }
    if (boosts.length > 2) help.append(make('span', 'note', 'and ' + (boosts.length - 2) + ' more of your unit types'));
    if (!boosts.length) help.append(make('span', 'note', TD.relicWaits(i, bank)));
    card.append(help);

    if (what) {
      const chord = make('span', 'chord' + (many === 1 ? ' lights' : many === 2 ? ' full' : '')), line = make('span');
      chord.append(pipsOf(many, true));
      line.textContent = many === 0 ? 'One more ' + sort.name + ' after this lights its Resonance' : many === 1 ? 'Resonance! ' + what : many === 2 ? 'Resonance turns gold: 50% stronger' : 'Resonance is at its best already';
      chord.append(line);
      card.append(chord);
    } else card.append(make('span', 'chord risk', 'A deal: read the small print'));

    const take = make('span', 'take', 'Take');
    take.prepend(make('kbd', '', String(n + 1)));
    card.append(take);
    card.addEventListener('click', () => pick(n));
    return card;
  }

  // ---- the Team Strip ------------------------------------------------------------
  // One line for each player, or only a crest and a count (in style.css). A press on one unfolds the rest: what
  // they have, and the gifts. Rows stay where they are and only their words change, so a button never goes
  // away under a finger.
  class TeamStrip {
    constructor(list, give) { this.list = list; this.give = give; this.rows = new Map(); this.order = ''; }
    row(slot) {
      const li = make('li'), line = make('button', 'line'), crest = make('i'), name = make('b'), count = make('span', 'count'), points = make('span', 'points'), state = make('span', 'state');
      const more = make('div', 'more'), pops = make('span', 'hits'), purse = make('span', 'money'), gold = make('button', 'give'), dp = make('button', 'give'), relics = make('span', 'bits');
      line.type = gold.type = dp.type = 'button';
      gold.innerHTML = '+' + TD.Session.GIFTS[0] + TD.art.coin('gold', 13); dp.innerHTML = '+' + TD.Session.GIFTS[1] + TD.art.coin('dp', 13);
      gold.addEventListener('click', () => this.give(slot, 0));
      dp.addEventListener('click', () => this.give(slot, 1));
      pops.title = 'Layers popped';
      more.hidden = true;
      line.setAttribute('aria-expanded', 'false');
      line.addEventListener('click', () => {
        for (const row of this.rows.values()) { // one at a time
          const open = row.li === li && row.more.hidden;
          row.more.hidden = !open;
          row.li.classList.toggle('open', open);
          row.line.setAttribute('aria-expanded', String(open));
        }
      });
      line.append(crest, name, count, points, state);
      more.append(purse, pops, gold, dp, relics);
      li.append(line, more);
      return { li, line, more, crest, name, count, points, state, pops, purse, gold, dp, relics, look: '', have: '', said: '' };
    }
    // banks: everybody's purse, mine first. calm: between waves, when being ready matters. units: how many
    // each has on the board, by slot, and cap: how many each may have, by slot ('' for no limit).
    show(banks, me, purse, calm, units, cap) {
      for (const bank of banks) {
        let row = this.rows.get(bank.slot);
        if (!row) this.rows.set(bank.slot, row = this.row(bank.slot));
        const mine = bank.slot === me, look = [bank.hue, bank.crest, bank.name, mine].join();
        if (look !== row.look) {
          row.look = look;
          row.li.style.setProperty('--who', COLOURS[bank.hue].css);
          row.crest.innerHTML = picture(TD.CRESTS[bank.crest].path, 15);
          row.name.textContent = bank.name;
          row.li.classList.toggle('me', mine);
          row.gold.hidden = row.dp.hidden = mine;
          row.gold.setAttribute('aria-label', 'Give ' + bank.name + ' 10 gold');
          row.dp.setAttribute('aria-label', 'Give ' + bank.name + ' 5 DP');
        }
        const most = cap(bank.slot), many = units(bank.slot) + (most ? '/' + most : ''), picks = !!bank.draft, ready = calm && bank.ready && !picks, points = Math.floor(bank.dp), gold = Math.floor(bank.gold), said = [many, picks, ready, points, gold, Math.round(bank.pops)].join();
        if (said !== row.said) {
          row.said = said;
          setText(row.count, many);
          row.points.innerHTML = picks ? 'Picking relic…' : TD.art.coin('dp', 11) + points;
          row.li.classList.toggle('picks', picks);
          row.li.classList.toggle('ready', ready);
          row.purse.innerHTML = TD.art.coin('gold', 13) + gold;
          setText(row.pops, Math.round(bank.pops) + ' pops');
          row.line.setAttribute('aria-label', bank.name + (mine ? ' (you)' : '') + ', ' + many.replace('/', ' of ') + ' units, ' + points + ' DP' + (picks ? ', picking a relic' : ready ? ', ready' : ''));
          row.line.title = picks ? bank.name + ' is picking a relic' : bank.name;
        }
        if (!mine) { row.gold.disabled = purse.gold < 10; row.dp.disabled = purse.dp < 5; }
        const have = bank.relics.join();
        if (have !== row.have) { row.have = have; row.relics.replaceChildren(...bank.relics.map((i) => relicChip(i))); }
      }
      const order = banks.map((bank) => bank.slot).join();
      if (order === this.order) return;
      this.order = order;
      for (const slot of [...this.rows.keys()]) if (!banks.some((bank) => bank.slot === slot)) this.rows.delete(slot);
      this.list.replaceChildren(...banks.map((bank) => this.rows.get(bank.slot).li));
    }
  }

  // ---- the end of a run --------------------------------------------------------------
  const many = (n) => Math.round(n).toLocaleString('en');
  const AWARDS = [['🏆', 'Most Pops', 'pops'], ['🛡️', 'Damage Tanked', 'tank'], ['💚', 'Clutch Saves', 'saved'], ['🤝', 'Assists', 'assists']]; // the last: which count in the purse
  // A doctrine and the relics, in full, for reading at leisure.
  function badges(bank) {
    const row = make('div', 'badges'), doctrine = TD.DOCTRINES[bank.doctrine];
    if (doctrine) {
      const sort = TD.SORTS[doctrine.sort], chip = make('span', 'relic doctrine');
      chip.style.setProperty('--who', sort.css);
      chip.innerHTML = TD.iconOf(doctrine.sort, 13);
      chip.append(doctrine.name);
      chip.title = doctrine.say;
      row.append(chip);
    }
    for (const i of bank.relics) { const chip = relicChip(i); chip.lastChild.textContent = TD.RELICS[i].name; row.append(chip); }
    return row;
  }
  // wave, of: how far they came (of: 0 in freeplay). crew: everybody's purse, mine first. mvp: the unit that
  // popped the most in the whole run, and the purse of its owner.
  function summary(box, { wave, of, place, crew, together, mvp }) {
    const out = [], reach = make('p', 'reach');
    reach.append(make('b', '', 'Wave ' + wave), make('span', '', of ? '/' + of : ''), make('small', '', place));
    out.push(reach);
    if (mvp) {
      const { unit, owner } = mvp, row = make('div', 'mvp'), face = make('i'), words = make('span');
      row.style.setProperty('--c', TD.art.colourOf(unit.type));
      row.style.setProperty('--who', COLOURS[owner.hue].css);
      face.innerHTML = TD.art.portrait(unit.type, 52);
      words.append(make('small', '', 'MVP · ' + TD.pathsOf(unit.level).join('-') + (together ? ' · ' : '')), make('b', '', TD.UNITS[unit.type].name));
      if (together) words.firstChild.append(make('em', '', owner.name));
      row.append(face, words, make('strong', '', many(unit.pops)), make('small', '', 'pops'));
      out.push(row);
    }
    if (together) {
      const prizes = make('ul', 'awards');
      for (const [sign, name, count] of AWARDS) {
        const best = crew.reduce((a, b) => (b[count] > a[count] ? b : a));
        if (!(Math.round(best[count]) > 0)) continue;
        const li = make('li'), words = make('span');
        words.append(make('small', '', name), make('b', '', best.name));
        li.style.setProperty('--who', COLOURS[best.hue].css);
        li.append(make('i', '', sign), words, make('strong', '', many(best[count])));
        prizes.append(li);
      }
      if (prizes.children.length) out.push(prizes);
    }
    for (const bank of crew) {
      const row = badges(bank);
      if (!together) { if (row.children.length) out.push(row); continue; }
      const name = make('b', 'whose');
      name.innerHTML = picture(TD.CRESTS[bank.crest].path, 15);
      name.append(bank.name);
      name.style.setProperty('--who', COLOURS[bank.hue].css);
      row.prepend(name);
      out.push(row);
    }
    box.replaceChildren(...out);
  }

  Object.assign(TD, { COLOURS, profile, profilePanel, mapPicker, matchPanel, rulesBrief, relicChip, relicCards, TeamStrip, summary, picture, relicStrip });
  TD.keptRules = () => read(RULES_KEY);
  TD.keepRules = (rules) => keep(RULES_KEY, rules);
})(window);
