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
      button.append(make('b', '', name), make('small', '', say));
      button.style.setProperty('--who', TD.SORTS[sort].css);
    });
    show.push(() => { $('banner1').style.color = COLOURS[profile.hue].css; $('banner1').innerHTML = picture(TD.CRESTS[profile.crest].path, 44); });
    show.forEach((draw) => draw());
  }

  // ---- maps ------------------------------------------------------------------
  const FLOOR = { H: '#46586a', C: '#5d7288', G: '#2c3a47', S: '#ff4a3a', B: '#4aa8ff', X: '#8a7350', T: '#d9a441', P: '#05070a' };
  function smallMap(map) {
    const wide = map.rows[0].length, tall = map.rows.length, seen = (map.sluices || []).map((s) => s.at.join());
    let out = '';
    map.rows.forEach((row, r) => [...row].forEach((letter, c) => {
      out += '<rect x="' + c + '" y="' + r + '" width=".92" height=".92" fill="' + (seen.includes(c + ',' + r) ? '#39c6e8' : FLOOR[letter] || '#a8713a') + '"/>';
    }));
    return '<svg viewBox="0 0 ' + wide + ' ' + tall + '" aria-hidden="true">' + out + '</svg>';
  }
  // Cards in `box`, one for each map. Returns show(chosen, locked, best): best is the one to recommend, or -1.
  function mapPicker(box, pick) {
    const cards = TD.MAPS.map((map, i) => {
      const card = make('button', 'map cut'), words = make('span', 'words');
      card.innerHTML = smallMap(map);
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
    ['lives', 'Starting lives', [[20, '20'], [10, '10']]],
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
  function relicChip(i, say) {
    const relic = TD.RELICS[i], chip = make(say ? 'button' : 'span', 'relic', initials(relic.name));
    chip.style.setProperty('--who', TD.SORTS[relic.sort].css);
    chip.title = relic.name + ': ' + relic.say;
    if (say) { chip.setAttribute('aria-label', chip.title); chip.addEventListener('click', () => say(chip.title)); }
    return chip;
  }
  function relicCard(i, n, pick) {
    const relic = TD.RELICS[i], sort = TD.SORTS[relic.sort], card = make('button', 'card cut');
    card.style.setProperty('--who', sort.css);
    const kind = make('span', 'sort', sort.name), key = make('kbd', '', String(n + 1));
    kind.prepend(key);
    card.append(kind, make('b', '', relic.name), make('small', '', relic.say));
    card.addEventListener('click', () => pick(n));
    return card;
  }

  // ---- the Team Strip ------------------------------------------------------------
  // Rows stay where they are and only their words change, so a button never goes away under a finger.
  class TeamStrip {
    constructor(list, give) { this.list = list; this.give = give; this.rows = new Map(); this.order = ''; }
    row(slot) {
      const li = make('li'), crest = make('i'), name = make('b'), tick = make('span', 'tick', '✓'), pops = make('span', 'hits'), purse = make('span', 'money');
      const gold = make('button', '', '+10💰'), dp = make('button', '', '+5 DP'), relics = make('span', 'bits');
      gold.title = 'Give 10 of your gold'; dp.title = 'Give 5 of your DP';
      gold.addEventListener('click', () => this.give(slot, 0));
      dp.addEventListener('click', () => this.give(slot, 1));
      tick.title = 'Ready'; pops.title = 'Layers popped';
      const first = make('div'), second = make('div');
      first.append(crest, name, tick, pops);
      second.append(purse, gold, dp);
      li.append(first, second, relics);
      return { li, crest, name, tick, pops, purse, gold, dp, relics, second, look: '', have: '' };
    }
    // banks: everybody's purse, mine first. calm: between waves, when being ready matters.
    show(banks, me, purse, calm) {
      for (const bank of banks) {
        let row = this.rows.get(bank.slot);
        if (!row) this.rows.set(bank.slot, row = this.row(bank.slot));
        const mine = bank.slot === me, look = [bank.hue, bank.crest, bank.name, mine].join();
        if (look !== row.look) {
          row.look = look;
          row.li.style.setProperty('--who', COLOURS[bank.hue].css);
          row.crest.innerHTML = picture(TD.CRESTS[bank.crest].path, 15);
          row.name.textContent = bank.name + (mine ? ' (you)' : '');
          row.gold.hidden = row.dp.hidden = mine;
          row.gold.setAttribute('aria-label', 'Give ' + bank.name + ' 10 gold');
          row.dp.setAttribute('aria-label', 'Give ' + bank.name + ' 5 DP');
        }
        setText(row.pops, '💥' + Math.round(bank.pops));
        setText(row.purse, Math.floor(bank.dp) + ' DP · ' + Math.floor(bank.gold) + ' gold');
        row.tick.hidden = !(calm && bank.ready);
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
  const AWARDS = [
    ['🏆', 'MVP Pops', (b) => b.pops, (b) => Math.round(b.pops) + ' layers popped'],
    ['🛡️', 'Iron Wall', (b) => b.tank, (b) => Math.round(b.tank) + ' damage taken for the star'],
    ['💚', 'Lifesaver', (b) => b.mended + b.saved * 60, (b) => Math.round(b.mended) + ' health given back' + (b.saved ? ', ' + b.saved + ' last-second saves' : '')],
    ['💰', 'Patron', (b) => b.gave, (b) => Math.round(b.gave) + ' gold and DP given away'],
    ['🤝', 'Team Player', (b) => b.assists, (b) => Math.round(b.assists) + ' assists'],
  ];
  // crew: [{ bank, units: [[icon path, name, '2-1'], ...] }]
  function summary(box, crew, together) {
    const out = [];
    const prizes = make('ul', 'awards');
    for (const [sign, name, value, say] of AWARDS) {
      const best = crew.map(({ bank }) => bank).reduce((a, b) => (value(b) > value(a) ? b : a));
      if (!(value(best) > 0)) continue;
      const li = make('li'), words = make('span');
      words.append(make('b', '', name), make('small', '', (together ? best.name + ', ' : '') + say(best)));
      li.style.setProperty('--who', COLOURS[best.hue].css);
      li.append(make('i', '', sign), words);
      prizes.append(li);
    }
    if (prizes.children.length) out.push(make('h3', '', together ? 'Co-Op Awards' : 'Your run'), prizes);
    out.push(make('h3', '', together ? 'What everyone built' : 'What you built'));
    for (const { bank, units } of crew) {
      const part = make('div', 'built'), head = make('p'), crest = make('i'), line = make('div', 'crew'), relics = make('div', 'crew');
      crest.innerHTML = picture(TD.CRESTS[bank.crest].path, 16);
      const doctrine = TD.DOCTRINES[bank.doctrine];
      head.append(crest, make('b', '', bank.name), doctrine ? ' · ' + doctrine.name : '');
      part.style.setProperty('--who', COLOURS[bank.hue].css);
      for (const [path, name, tiers] of units) {
        const one = make('span', 'one');
        one.innerHTML = picture(path, 20);
        one.append(tiers);
        one.title = name + ' ' + tiers;
        line.append(one);
      }
      for (const i of bank.relics) { const chip = relicChip(i); chip.textContent = TD.RELICS[i].name; chip.classList.add('full'); relics.append(chip); }
      part.append(head);
      if (units.length) part.append(line);
      if (bank.relics.length) part.append(relics);
      if (!units.length && !bank.relics.length) part.append(make('small', '', 'Nothing left standing'));
      out.push(part);
    }
    box.replaceChildren(...out);
  }

  Object.assign(TD, { COLOURS, profile, profilePanel, mapPicker, matchPanel, relicChip, relicCard, TeamStrip, summary, picture });
  TD.keptRules = () => read(RULES_KEY);
  TD.keepRules = (rules) => keep(RULES_KEY, rules);
})(window);
