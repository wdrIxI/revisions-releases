// Calculatrice flottante, visible pendant les calculs, les TD et les annales.
// Onglet « Calcul » : expressions avec puissances, racines, logarithmes (analyseur maison, pas d'eval).
// Onglet « Réseau » : décimal / binaire / hexa, XOR bit à bit, préfixe et masque.
const Calc = (() => {
  const VIEWS_ON = ['trainer', 'niv', 'tuto', 'tdEx', 'tdPdf', 'annale', 'annaleCor', 'simu'];
  let open = false, tab = 'calc', hist = [];
  try { hist = JSON.parse(localStorage.getItem('revCalcHist') || '[]'); } catch (e) { hist = []; }

  /* ---------- Analyseur d'expressions ---------- */
  const FN = { sqrt: Math.sqrt, log2: Math.log2, log: Math.log10, ln: Math.log, exp: Math.exp, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round, sin: Math.sin, cos: Math.cos, tan: Math.tan };
  const tokens = (s) => {
    s = s.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/√/g, 'sqrt').replace(/π/g, 'pi').replace(/²/g, '^2').replace(/³/g, '^3').replace(/(\d),(\d)/g, '$1.$2');
    const t = [], re = /\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)|(log2|[a-z]+)|(\*\*|[-+*/^()%!]))/gy;
    let m, i = 0;
    while (i < s.length) {
      re.lastIndex = i; m = re.exec(s);
      if (!m) { if (/\s/.test(s[i])) { i++; continue; } throw new Error(`Caractère inconnu : ${s[i]}`); }
      t.push(m[1] !== undefined ? { n: Number(m[1]) } : m[2] !== undefined ? { id: m[2] } : { op: m[3] === '**' ? '^' : m[3] });
      i = re.lastIndex;
    }
    return t;
  };
  const parse = (s) => {
    const t = tokens(s);
    let p = 0;
    const peek = () => t[p], eat = (op) => { if (t[p] && t[p].op === op) { p++; return true; } return false; };
    const fact = (n) => { if (n < 0 || n > 170 || n % 1) throw new Error('Factorielle d’un entier entre 0 et 170'); let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
    // somme > produit > unaire > puissance (associative à droite) > postfixe > atome ; multiplication implicite : 2pi, 3(4), 2sqrt(9)
    const expr = () => { let v = term(); for (;;) { if (eat('+')) v += term(); else if (eat('-')) v -= term(); else return v; } };
    const starts = () => { const x = peek(); return x && (x.n !== undefined || x.id || x.op === '('); };
    const term = () => {
      let v = unary();
      for (;;) {
        if (eat('*')) v *= unary(); else if (eat('/')) { const d = unary(); if (d === 0) throw new Error('Division par zéro'); v /= d; } else if (eat('%')) v %= unary(); else if (starts()) v *= unary(); else return v;
      }
    };
    const unary = () => (eat('-') ? -unary() : eat('+') ? unary() : power());
    const power = () => { const b = post(); return eat('^') ? b ** unary() : b; };
    const post = () => { let v = atom(); while (eat('!')) v = fact(v); return v; };
    const atom = () => {
      const x = t[p++];
      if (!x) throw new Error('Expression incomplète');
      if (x.n !== undefined) return x.n;
      if (x.op === '(') { const v = expr(); if (!eat(')')) throw new Error('Parenthèse non fermée'); return v; }
      if (x.id) {
        if (x.id === 'pi') return Math.PI;
        if (x.id === 'e') return Math.E;
        const f = FN[x.id];
        if (!f) throw new Error(`Fonction inconnue : ${x.id}`);
        const a = eat('(') ? (() => { const v = expr(); if (!eat(')')) throw new Error('Parenthèse non fermée'); return v; })() : post();
        return f(a);
      }
      throw new Error(`« ${x.op} » mal placé`);
    };
    const v = expr();
    if (p < t.length) throw new Error('Expression mal formée');
    if (!Number.isFinite(v)) throw new Error('Résultat non défini');
    return v;
  };
  const fmt = (v) => (Math.abs(v) >= 1e15 || (v !== 0 && Math.abs(v) < 1e-6) ? v.toExponential(6).replace('.', ',') : String(Number(v.toPrecision(12))).replace('.', ','));

  /* ---------- Conversions réseau ---------- */
  const conv = (src, val) => {
    val = val.trim().replace(/\s+/g, '');
    if (!val) return null;
    const n = src === 'dec' ? (/^\d+$/.test(val) ? parseInt(val, 10) : NaN) : src === 'bin' ? (/^[01]+$/.test(val) ? parseInt(val, 2) : NaN) : (/^(0x)?[0-9a-f]+$/i.test(val) ? parseInt(val.replace(/^0x/i, ''), 16) : NaN);
    return Number.isSafeInteger(n) ? n : NaN;
  };
  const maskOf = (p) => [24, 16, 8, 0].map((s) => (p >= 32 - s ? 255 : p <= 24 - s ? 0 : (256 - 2 ** (32 - s - p)) & 255)).join('.');
  const prefOf = (m) => {
    const o = m.split('.').map(Number);
    if (o.length !== 4 || o.some((x) => !(x >= 0 && x <= 255) || Number.isNaN(x))) return null;
    const b = o.map((x) => x.toString(2).padStart(8, '0')).join('');
    return /^1*0*$/.test(b) ? b.indexOf('0') < 0 ? 32 : b.indexOf('0') : -1;
  };

  /* ---------- Affichage ---------- */
  const KEYS = [['(', ')', '^', '√', 'C'], ['7', '8', '9', '÷', '⌫'], ['4', '5', '6', '×', 'log2'], ['1', '2', '3', '−', 'ln'], ['0', ',', '2^', '+', '=']];
  const html = () => `<div class="calc-p" id="calcP" role="dialog" aria-label="Calculatrice">
    <div class="calc-h"><div class="seg"><button class="${tab === 'calc' ? 'on' : ''}" data-ct="calc">Calcul</button><button class="${tab === 'net' ? 'on' : ''}" data-ct="net">Réseau</button></div><button class="btn ghost sm" data-cx="1" aria-label="Fermer la calculatrice">✕</button></div>
    ${tab === 'calc' ? `
      <input class="nv-in calc-in" id="calcIn" autocomplete="off" spellcheck="false" placeholder="ex. 2^16 − 2, log2(64), 1500*8/100">
      <div class="calc-out" id="calcOut"></div>
      <div class="calc-k">${KEYS.flat().map((k) => `<button class="calc-b ${'=C⌫'.includes(k) ? 'x' : /[0-9,]/.test(k) ? 'd' : ''}" data-ck="${k}">${k}</button>`).join('')}</div>
      <div class="calc-hist">${hist.map((h) => `<button class="calc-hi" data-ch="${esc(h[0])}"><span>${esc(h[0])}</span><span>= ${esc(h[1])}</span></button>`).join('')}</div>
      <p class="muted calc-tip">Puissance : 2^10. Racine : √9 ou sqrt(9). Aussi log (base 10), ln, exp, ! (factorielle), π. Entrée pour calculer.</p>`
    : `
      <div class="calc-g"><label>Décimal</label><input class="nv-in" data-cv="dec" placeholder="ex. 172"><label>Binaire</label><input class="nv-in" data-cv="bin" placeholder="ex. 10101100"><label>Hexa</label><input class="nv-in" data-cv="hex" placeholder="ex. AC"></div>
      <div class="calc-sep">XOR bit à bit</div>
      <div class="calc-g"><label>A</label><input class="nv-in" id="xa" placeholder="ex. 1101"><label>B</label><input class="nv-in" id="xb" placeholder="ex. 1001"><label>A ⊕ B</label><div class="calc-r mono" id="xr"></div></div>
      <div class="calc-sep">Préfixe et masque</div>
      <div class="calc-g"><label>Préfixe /</label><input class="nv-in" id="mp" placeholder="ex. 26"><label>Masque</label><input class="nv-in" id="mm" placeholder="ex. 255.255.255.192"><label>Hôtes</label><div class="calc-r mono" id="mh"></div></div>`}
  </div>`;

  const run = (save) => {
    const i = $('#calcIn'), o = $('#calcOut');
    if (!i || !o) return;
    const s = i.value.trim();
    if (!s) { o.textContent = ''; o.className = 'calc-out'; return; }
    try {
      const v = fmt(parse(s));
      o.textContent = `= ${v}`; o.className = 'calc-out ok';
      if (save) { hist = [[s, v], ...hist.filter((h) => h[0] !== s)].slice(0, 6); try { localStorage.setItem('revCalcHist', JSON.stringify(hist)); } catch (e) { /* stockage indisponible */ } const hb = document.querySelector('#calcW .calc-hist'); if (hb) hb.innerHTML = hist.map((h) => `<button class="calc-hi" data-ch="${esc(h[0])}"><span>${esc(h[0])}</span><span>= ${esc(h[1])}</span></button>`).join(''); i.value = v.replace(',', '.'); keep(i); i.focus(); }
    } catch (e) { o.textContent = e.message; o.className = 'calc-out ko'; }
  };
  const insert = (k) => {
    const i = $('#calcIn');
    if (k === 'C') { i.value = ''; } else if (k === '⌫') { i.value = i.value.slice(0, -1); } else if (k === '=') { run(true); return; } else {
      const ins = { '√': '√(', log2: 'log2(', ln: 'ln(', '2^': '2^' }[k] || k;
      const a = i.selectionStart ?? i.value.length, b = i.selectionEnd ?? i.value.length;
      i.value = i.value.slice(0, a) + ins + i.value.slice(b);
      i.setSelectionRange(a + ins.length, a + ins.length);
    }
    i.focus(); keep(i); run(false);
  };
  const net = (el) => {
    if (el.dataset.cv) {
      const n = conv(el.dataset.cv, el.value);
      document.querySelectorAll('[data-cv]').forEach((x) => { if (x !== el) x.value = n === null || Number.isNaN(n) ? '' : x.dataset.cv === 'dec' ? String(n) : x.dataset.cv === 'bin' ? n.toString(2) : n.toString(16).toUpperCase(); });
      el.classList.toggle('bad', Number.isNaN(n));
    } else if (el.id === 'xa' || el.id === 'xb') {
      const a = $('#xa').value.trim(), b = $('#xb').value.trim(), r = $('#xr');
      if (!a || !b) { r.textContent = ''; return; }
      if (!/^[01]+$/.test(a) || !/^[01]+$/.test(b)) { r.textContent = 'que des 0 et des 1'; return; }
      const L = Math.max(a.length, b.length), A = a.padStart(L, '0'), B = b.padStart(L, '0');
      r.textContent = [...A].map((c, k) => (c === B[k] ? '0' : '1')).join('') + (a.length !== b.length ? ' (complété à gauche par des 0)' : '');
    } else if (el.id === 'mp') {
      const p = Number(el.value.replace('/', ''));
      if (!(p >= 0 && p <= 32 && Number.isInteger(p)) || el.value.trim() === '') { $('#mm').value = ''; $('#mh').textContent = el.value.trim() ? 'préfixe entre 0 et 32' : ''; return; }
      $('#mm').value = maskOf(p);
      $('#mh').textContent = hosts(p);
    } else if (el.id === 'mm') {
      const p = prefOf(el.value.trim());
      $('#mp').value = p === null || p < 0 ? '' : p;
      $('#mh').textContent = p === null ? '' : p < 0 ? 'masque invalide : les 1 doivent être à gauche' : hosts(p);
    }
  };
  const hosts = (p) => (p >= 31 ? (p === 31 ? '2 adresses (/31, lien point à point)' : '1 adresse') : `2^${32 - p} − 2 = ${(2 ** (32 - p) - 2).toLocaleString('fr-FR')} hôtes`);

  // Ce qui est tapé survit aux changements de page et d'étape
  const saved = {};
  const keep = (el) => { if (el && (el.id || el.dataset.cv)) saved[el.id || 'cv-' + el.dataset.cv] = el.value; };
  const restore = () => {
    document.querySelectorAll('#calcW input').forEach((el) => { const v = saved[el.id || 'cv-' + el.dataset.cv]; if (v !== undefined) el.value = v; });
    if ($('#calcIn')) run(false);
    ['xa', 'mp'].forEach((id) => { const el = $('#' + id); if (el && el.value) net(el); });
    const dec = document.querySelector('[data-cv=dec]'); if (dec && dec.value) net(dec);
  };
  // On ne reconstruit que si l'état change (ouverte, fermée, onglet, page avec ou sans calculatrice) :
  // un simple passage à l'étape suivante ne touche ni au contenu ni au curseur
  let last = '';
  const draw = (focus) => {
    let w = $('#calcW');
    if (!w) { w = document.createElement('div'); w.id = 'calcW'; document.body.appendChild(w); bind(w); }
    const on = VIEWS_ON.includes(view && view.name), key = on ? `${open}|${tab}` : 'off';
    if (key === last && w.isConnected) return;
    last = key;
    w.innerHTML = on ? `${open ? html() : ''}<button class="calc-fab ${open ? 'on' : ''}" data-cf="1" aria-label="${open ? 'Fermer' : 'Ouvrir'} la calculatrice" title="Calculatrice">${icon('calc')}<span>Calculatrice</span></button>` : '';
    if (on && open) { restore(); if (focus && tab === 'calc') { const i = $('#calcIn'); if (i) i.focus({ preventScroll: true }); } }
  };
  const bind = (w) => {
    w.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      e.stopPropagation();
      if (b.dataset.cx) { open = false; draw(); } else if (b.dataset.cf) { open = !open; draw(true); } else if (b.dataset.ct) { tab = b.dataset.ct; draw(true); } else if (b.dataset.ck) insert(b.dataset.ck); else if (b.dataset.ch !== undefined) { const i = $('#calcIn'); i.value = b.dataset.ch; keep(i); i.focus(); run(false); }
    });
    w.addEventListener('input', (e) => { keep(e.target); if (e.target.id === 'calcIn') run(false); else { net(e.target); document.querySelectorAll('#calcW input').forEach(keep); } });
    // Les touches tapées ici ne doivent pas piloter l'exercice en dessous
    w.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && e.target.id === 'calcIn') { e.preventDefault(); run(true); } else if (e.key === 'Escape') { open = false; draw(); }
    });
  };
  return { draw, parse };
})();

// Après chaque affichage, on montre ou cache la calculatrice selon la page
if (typeof render === 'function') {
  const renderSansCalc = render;
  render = function () { const r = renderSansCalc.apply(this, arguments); Calc.draw(); return r; };
}
