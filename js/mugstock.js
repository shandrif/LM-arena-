/* Mug names: maps the many spellings of a mug in the sales exports ("SAIL BLUE MUG 40oz", "Red mug" = "Cherry Mug", "Haram Myg -BIEGE"…)
   to one name and family. Stock in stores (the old SOH tracker) is no longer read; mug stock is the warehouse's, in the Warehouse tab. */
(function () {
  const LM = window.LM; const { h } = LM;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const COLOURS = { orange: 'orange', blue: 'blue', beige: 'beige', biege: 'beige', yellow: 'yellow', green: 'green', greene: 'green', black: 'black', red: 'red', purple: 'purple', pink: 'pink', white: 'white', grey: 'grey', gray: 'grey' };
  const FAMILY_ORDER = ['Alsail', 'Hot & Cold Mug', 'Summer', 'Coffee Mug', 'Al-Haram', 'National (Fazaa)', 'Other mugs'];

  /** the mug a row label stands for, with the same names the Sales report uses; null = not a mug (cups, beans, cards...) */
  function mugOf(label) {
    const s = String(label || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); if (!s) return null;
    const words = s.split(' '); const colour = (words.map((w) => COLOURS[w]).find(Boolean)) || null; const C = colour ? cap(colour) : '';
    const hc = /\bhot\b/.test(s) ? 'Hot' : /\bcold+\b/.test(s) ? 'Cold' : null; const size = (/\b(20|40)\s*oz\b/.exec(s) || [])[1];
    const out = (name, family) => ({ name: name.replace(/\s+/g, ' ').trim(), family });
    if (/\b(al ?)?sail\b|alsail/.test(s)) return colour && size ? out(`Alsail Mug ${C} ${size}oz`, 'Alsail') : { unknown: true };
    { const raw = String(label || '').toLowerCase(); // the sales report spells the Hot & Cold (stable) mugs without the word “stable”, sometimes with typos: “Hot&ColdBeige Mug”, “Hot&clod Black Mug”, “HM Green Mug”
      if (/\bhm\s*green\s*mug/.test(raw)) return out('Stable Mug – Light Green', 'Hot & Cold Mug');
      if (/hot\s*(?:&|and)?\s*c(?:old|lod)/.test(raw) && /\bmug/.test(raw)) { const cm = /(beige|biege|black|green)/.exec(raw); return cm ? out(`Stable Mug – ${cm[1] === 'green' ? 'Light Green' : cm[1] === 'black' ? 'Black' : 'Beige'}`, 'Hot & Cold Mug') : { unknown: true }; } }
    if (/\bstable\b/.test(s)) { const lg = /\bl[iy]?gth\b|\blight\b/.test(s) ? 'Light ' : ''; return colour ? out(`Stable Mug – ${lg}${C}`, 'Hot & Cold Mug') : { unknown: true }; } // “Hot&Cold Mug … ( STABLE )” is its own mug, not the Hot / Cold mug of the same colour
    if (/\bsummer\b/.test(s)) return colour && hc ? out(`Summer ${hc} ${C} Mug`, 'Summer') : { unknown: true };
    if (/\bharam\b/.test(s)) return colour ? out(`Al-Haram ${C} Mug`, 'Al-Haram') : { unknown: true };
    if (/\bfaz+a+\b/.test(s)) return hc ? out(`Fazaa ${hc} Mug`, 'National (Fazaa)') : { unknown: true };
    if (/\bcherry\b/.test(s) || /^red mugs?$/.test(s)) return out('Coffee Mug – Cherry', 'Coffee Mug');
    if (/\bespresso\b/.test(s) && /\bmugs?\b/.test(s)) return out('Coffee Mug – Espresso', 'Coffee Mug');
    if (/^(hot|cold)\b/.test(s) && !/\bcups?\b/.test(s)) return colour ? out(`${hc} Mug – ${C}`, 'Hot & Cold Mug') : { unknown: true };
    if (/\bm[uy]gs?\b|\bsail\b|summer|haram|faz|cherry/.test(s)) return { unknown: true }; // says “mug” but is none of the known mugs: reported in the review, not guessed
    return null;
  }
  /** a cell: number, or null when empty (no figure), 0 for “-” (Excel shows zero as a dash), { text } for anything else */
  let skip = []; const setSkip = (list) => { skip = list || []; }; void skip; // kept so saved settings still load
  LM.mugstock = { mugOf, FAMILY_ORDER, setSkip };
})();
