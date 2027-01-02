// The art-direction numbers, and the small panel that changes them live.
// They only affect the screen they are changed on, and are remembered there.
(function (root) {
  const TD = root.TD = root.TD || {};
  const KEY = 'tower-defence.look';
  // name, label, lowest, highest, step, normal value
  const KNOBS = [
    ['threshold', 'Glow threshold', 0.2, 2, 0.01, 0.85],
    ['strength', 'Glow strength', 0, 1.2, 0.01, 0.35],
    ['sun', 'Sun direction', 0, 359, 1, 129],
    ['height', 'Sun height', 25, 80, 1, 44],
    ['fog', 'Fog', 0, 4, 0.05, 1],
    ['exposure', 'Exposure', 0.4, 2.4, 0.02, 1.12],
    ['colour', 'Town colour', 0, 1, 0.01, 0.25], // 0 is bare slate, 1 the full district colours
    ['relief', 'Surface depth', 0, 2, 0.05, 1], // how deep the joints and cracks go; 0 is flat
    ['tilt', 'Miniature blur', 0, 1, 0.01, 0.35], // along the top and bottom of the picture only; 0 is off
  ];
  // name, label, normal value
  const SWITCHES = [
    ['numbers', 'Pop numbers', true],
    ['hitstop', 'Tiny freeze when a Bailiff breaks', true],
    ['meter', 'Speed counter', false], // was called `counter`: under a new name nobody keeps it on by accident
  ];
  // name -> the value of each choice and what it is called, the normal one first. Each has a <select>
  // with that id in index.html.
  const CHOICES = {
    graphics: { balanced: 'Balanced, for a steady 60', fast: 'Fast, for older computers', high: 'High, with the smoothest edges' },
    weather: { auto: 'Changing', dust: 'Dry and dusty', rain: 'Rain' },
  };

  const look = {};
  const reset = () => {
    for (const knob of KNOBS) look[knob[0]] = knob[5];
    for (const [name, , normal] of SWITCHES) look[name] = normal;
    for (const [name, words] of Object.entries(CHOICES)) look[name] = Object.keys(words)[0];
  };
  reset();
  try {
    const kept = JSON.parse(localStorage.getItem(KEY)) || {};
    for (const [name, , low, high] of KNOBS) {
      if (Number.isFinite(kept[name])) look[name] = Math.max(low, Math.min(high, kept[name]));
    }
    for (const [name] of SWITCHES) if (typeof kept[name] === 'boolean') look[name] = kept[name];
    for (const [name, words] of Object.entries(CHOICES)) if (Object.keys(words).includes(kept[name])) look[name] = kept[name];
  } catch (e) { /* private browsing, or nothing kept */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(look)); } catch (e) { /* private browsing */ } };

  // How hard it rains right now, 0 to 1. "Changing" drifts between dust and a drizzle.
  TD.rainAt = (time) => {
    if (look.weather !== 'auto') return look.weather === 'rain' ? 1 : 0;
    const t = Math.max(0, Math.min(1, (Math.sin(time * 0.05 - 1.2) + 0.1) / 0.5));
    return t * t * (3 - 2 * t) * 0.8;
  };

  // Fills the panel. say(text) shows a short message.
  TD.lookPanel = (say) => {
    const $ = (id) => document.getElementById(id);
    const show = [];
    for (const [name, label, low, high, step] of KNOBS) {
      const row = document.createElement('label'), value = document.createElement('output'), input = document.createElement('input');
      const text = document.createElement('span');
      text.textContent = label;
      Object.assign(input, { type: 'range', min: low, max: high, step });
      const draw = () => { input.value = look[name]; value.textContent = String(Number(look[name].toFixed(2))); };
      input.addEventListener('input', () => { look[name] = Number(input.value); draw(); keep(); });
      row.append(text, value, input);
      $('knobs').append(row);
      show.push(draw);
    }
    for (const [name, label] of SWITCHES) {
      const row = document.createElement('label'), input = document.createElement('input');
      input.type = 'checkbox';
      input.addEventListener('change', () => { look[name] = input.checked; keep(); });
      row.append(input, label);
      $('switches').append(row);
      show.push(() => { input.checked = look[name]; });
    }
    for (const [name, words] of Object.entries(CHOICES)) {
      const box = $(name);
      for (const [value, text] of Object.entries(words)) box.append(new Option(text, value));
      box.addEventListener('change', () => { look[name] = box.value; keep(); });
      show.push(() => { box.value = look[name]; });
    }
    const drawAll = () => show.forEach((draw) => draw());
    $('lookReset').addEventListener('click', () => { reset(); keep(); drawAll(); });
    $('lookCopy').addEventListener('click', async () => {
      const text = KNOBS.map(([name, label]) => label + ' ' + Number(look[name].toFixed(2))).join(', ') + ', Weather ' + CHOICES.weather[look.weather];
      try { await navigator.clipboard.writeText(text); say('Copied. Paste it in the channel to make it the look for everyone.'); }
      catch (e) { say(text); }
    });
    drawAll();
  };

  TD.look = look;
})(window);
