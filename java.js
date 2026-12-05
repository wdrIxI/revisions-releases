// Éditeur Java (cours Patrons) : le programme complet de chaque corrigé, modifiable, compilé et exécuté.
// PC et Mac : avec le JDK de l'ordinateur. Téléphone, iPad, ou ordinateur sans JDK : en ligne, par Compiler Explorer
// (godbolt.org, service public et gratuit ; seul le code de l'éditeur est envoyé).
const JavaEd = {
  ok: () => !!course.java,
  ver: undefined, // undefined : pas encore vérifié ; null : pas de JDK (compilation en ligne) ; texte : version de javac
  online() { return !window.api.javaRun || this.ver === null; },
  out: null,
  busy: false,
  progs() {
    const l = [];
    for (const e of course.td.exercices || []) for (const j of e.java || []) if (!l.some((x) => x.t === j.t)) l.push({ key: j.t, t: j.t, titre: j.titre, n: e.n, code: j.code });
    return l;
  },
  vide: 'public class Main\n{\npublic static void main(String[] args)\n{\nSystem.out.println("Bonjour");\n}\n}\n',
  saved() { try { return JSON.parse(localStorage.getItem('revJava') || '{}'); } catch (e) { return {}; } },
  get(key) { const s = this.saved(); if (s[key] != null) return s[key]; const p = this.progs().find((x) => x.key === key); return p ? p.code : this.vide; },
  put(key, code) { const s = this.saved(); s[key] = code; try { localStorage.setItem('revJava', JSON.stringify(s)); } catch (e) { /* plein */ } },
  reset(key) { const s = this.saved(); delete s[key]; localStorage.setItem('revJava', JSON.stringify(s)); },
  edited(key) { return this.saved()[key] != null; },
  async check() {
    if (this.ver !== undefined || this.checking) return;
    this.checking = true;
    this.ver = window.api.javaCheck ? await window.api.javaCheck() : null;
    // Ne redessine que la ligne du JDK et le bouton : l'éditeur garde le curseur
    const j = document.querySelector('.jv-jdk'), b = document.querySelector('[data-act="javaRun"]');
    if (j) { j.innerHTML = this.jdkHtml(); hydrateIcons(j); }
    if (b) b.disabled = false;
  },
  jdkHtml() {
    return this.ver === undefined ? '<span class="muted">Recherche de Java sur l’ordinateur…</span>'
      : this.ver ? `<span class="muted">${esc(this.ver)}</span>`
      : `<span class="muted">Compilé et exécuté en ligne par Compiler Explorer (Java 25) : il faut Internet, compte 3 secondes.</span>${window.api.javaInstall ? ' <button class="btn sm ghost" data-act="javaInstall"><span class="ico" data-i="external"></span>Installer Java pour travailler hors ligne</button>' : ''}`;
  }
};

// Compilation en ligne. Le fichier ne doit pas avoir de type public de premier niveau (comme sur l'ordinateur).
// Le service passe ses propres arguments au programme (-cp /app) : on renomme main en main0 et on l'appelle
// avec { "." }, comme le dossier de travail donné sur l'ordinateur. Tout reste sur la même ligne : les numéros
// de ligne des erreurs ne bougent pas. La sortie est forcée en UTF-8 pour les accents.
// Le service ne sait pas écrire un fichier .class dont le nom a un accent (OpérateurNaire) : hors des chaînes,
// des caractères et des commentaires, les lettres accentuées des identifiants perdent leur accent.
JavaEd.ascii = (src) => {
  const plain = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/æ/g, 'ae');
  let out = '', i = 0;
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    let end;
    if (c === '/' && d === '/') { end = src.indexOf('\n', i); if (end < 0) end = src.length; out += src.slice(i, end); }
    else if (c === '/' && d === '*') { end = src.indexOf('*/', i + 2); end = end < 0 ? src.length : end + 2; out += src.slice(i, end); }
    else if (src.startsWith('"""', i)) { end = src.indexOf('"""', i + 3); end = end < 0 ? src.length : end + 3; out += src.slice(i, end); }
    else if (c === '"' || c === "'") { end = i + 1; while (end < src.length && src[end] !== c && src[end] !== '\n') end += src[end] === '\\' ? 2 : 1; end++; out += src.slice(i, end); }
    else { end = i + 1; while (end < src.length && !'/"\''.includes(src[end])) end++; out += plain(src.slice(i, end)); }
    i = end;
  }
  return out;
};
JavaEd.remote = async (code) => {
  let src = String(code || '').slice(0, 200000).replace(/^public\s+(?=(?:(?:abstract|final|sealed|strictfp)\s+)*(?:class|interface|enum|record)\b)/gm, '');
  src = JavaEd.ascii(src);
  const U = (f) => `System.set${f}(new java.io.PrintStream(new java.io.FileOutputStream(java.io.FileDescriptor.${f.toLowerCase()}), true, "UTF-8"));`;
  src = src.replace(/static\s+void\s+main\s*\(/, `static void main(String[] jvArgs) throws Exception { ${U('Out')} ${U('Err')} main0(new String[] { "." }); } static void main0(`);
  const t0 = Date.now();
  let j;
  for (let essai = 0; essai < 2 && !j; essai++) try {
    if (essai) await new Promise((ok) => setTimeout(ok, 1500)); // le service refuse parfois un appel : on réessaie une fois
    const r = await fetch('https://godbolt.org/api/compiler/java2502/compile', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ source: src, lang: 'java', allowStoreCodeDebug: false, options: { userArguments: '-encoding UTF-8 -nowarn -Xlint:none', executeParameters: { args: [], stdin: '' }, compilerOptions: { executorRequest: true, skipAsm: true }, filters: { execute: true }, tools: [], libraries: [] } })
    });
    if (!r.ok) throw new Error(r.status);
    j = await r.json();
  } catch (e) { /* réseau ou service indisponible */ }
  if (!j) return { phase: 'net', online: true };
  const txt = (l) => (l || []).map((x) => x.text).join('\n').replace(/<source>/g, 'Main.java').replace(/example\.java/g, 'Main.java').replace(/main0\(/g, 'main(');
  const b = j.buildResult || {};
  if (!j.didExecute && (b.code || j.code)) return { phase: 'compile', out: txt(b.stderr && b.stderr.length ? b.stderr : j.stderr), online: true };
  if (/pthread_create failed|unable to create native thread/.test(txt(j.stderr))) return { phase: 'threads', online: true };
  const err = txt(j.stderr).replace(/\n?Killed - processing time exceeded\n?Program terminated with signal: SIGKILL/, '').trim();
  return { phase: 'run', out: [txt(j.stdout), err].filter(Boolean).join('\n'), code: j.timedOut ? 0 : j.code, killed: !!j.timedOut, ms: Date.now() - t0, online: true };
};

VIEWS.java = () => {
  if (!JavaEd.ok()) return `<div class="page"><h1>Java</h1><div class="empty">L’éditeur Java sert au cours Patrons de conception.</div></div>`;
  const progs = JavaEd.progs(), key = view.key || (progs[0] ? progs[0].key : 'vide'), p = progs.find((x) => x.key === key);
  view.key = key;
  JavaEd.check();
  const jdk = JavaEd.jdkHtml();
  const o = JavaEd.out && JavaEd.out.key === key ? JavaEd.out : null;
  return `<div class="page wide jv">
    <div class="head-row"><div><div class="h-eyebrow">${esc(course.titre)}</div><h1>Java</h1><p class="sub">Le programme complet de chaque corrigé : lis-le, modifie-le, lance-le. Ctrl + Entrée pour exécuter.</p></div></div>
    <div class="jv-bar">
      <select class="jv-sel" data-jvsel>${progs.map((x) => `<option value="${esc(x.key)}" ${x.key === key ? 'selected' : ''}>Exercice ${x.n} · ${esc(x.titre)}${JavaEd.edited(x.key) ? ' (modifié)' : ''}</option>`).join('')}<option value="vide" ${key === 'vide' ? 'selected' : ''}>Programme libre</option></select>
      <button class="btn primary" data-act="javaRun" ${JavaEd.ver === undefined ? 'disabled' : ''}><span class="ico" data-i="play"></span>Exécuter</button>
      ${JavaEd.edited(key) ? `<button class="btn ghost" data-act="javaReset"><span class="ico" data-i="rotate"></span>${p ? 'Revenir au corrigé' : 'Effacer'}</button>` : ''}
      ${p ? `<button class="btn ghost" data-act="tdOpen" data-n="${p.n}"><span class="ico" data-i="pencil"></span>Exercice ${p.n}</button>` : ''}
    </div>
    <div class="jv-jdk">${jdk}</div>
    <div class="jv-cols">
      <div class="jv-ed"><pre class="jv-num" aria-hidden="true"></pre><textarea class="jv-code" data-jvcode spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" wrap="off">${esc(JavaEd.get(key))}</textarea></div>
      <div class="panel jv-out"><div class="jv-st" id="jvSt">${o ? JavaEd.status(o) : 'Sortie du programme'}</div><pre id="jvOut">${o ? JavaEd.fmt(o) : ''}</pre></div>
    </div>
  </div>`;
};
VIEWS_AFTER.java = () => {
  const t = document.querySelector('[data-jvcode]');
  if (t) JavaEd.nums(t);
};
JavaEd.nums = (t) => {
  const n = t.value.split('\n').length, g = t.parentNode.querySelector('.jv-num');
  if (g.dataset.n !== String(n)) { g.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); g.dataset.n = n; }
  g.scrollTop = t.scrollTop;
};
JavaEd.status = (o) => (o.busy ? 'Compilation et exécution…'
  : o.phase === 'absent' ? 'Java est introuvable sur cet ordinateur.'
  : o.phase === 'threads' ? 'Le service en ligne interdit les threads : ce programme ne se lance que sur un ordinateur avec Java installé.'
  : o.phase === 'net' ? 'Compilation en ligne impossible : vérifie la connexion Internet, puis réessaie.'
  : o.phase === 'compile' ? (o.killed ? 'Compilation trop longue, arrêtée.' : 'Erreur de compilation : le numéro après le nom du fichier est la ligne.')
  : o.killed ? `Arrêté au bout de ${o.online ? '20' : '15'} secondes (boucle sans fin ou attente bloquée ?).`
  : o.code ? `Le programme s’est arrêté sur une erreur (code ${o.code}).` : `Terminé en ${(o.ms / 1000).toFixed(1).replace('.', ',')} s.`);
JavaEd.fmt = (o) => esc(o.out || (o.phase === 'run' ? '(aucun affichage)' : ''));
JavaEd.show = (o) => {
  const st = document.getElementById('jvSt'), out = document.getElementById('jvOut');
  if (!st) return;
  st.textContent = JavaEd.status(o);
  st.className = 'jv-st ' + (o.busy ? '' : o.phase === 'compile' || o.phase === 'net' || o.phase === 'threads' || o.killed || o.code ? 'bad' : 'good');
  out.innerHTML = o.busy ? '' : JavaEd.fmt(o);
};

Object.assign(ACTIONS, {
  javaOpen: (el) => go('java', { key: el.dataset.key }),
  javaInstall: () => window.api.javaInstall(),
  javaReset: () => { JavaEd.reset(view.key); JavaEd.out = null; render(); },
  javaRun: async () => {
    const t = document.querySelector('[data-jvcode]');
    if (!t || JavaEd.busy) return;
    const key = view.key;
    JavaEd.busy = true;
    JavaEd.show({ busy: true });
    let o;
    try { o = JavaEd.online() ? await JavaEd.remote(t.value) : await window.api.javaRun(t.value); } catch (e) { o = { phase: 'run', out: String(e.message || e), code: 1 }; }
    JavaEd.busy = false;
    JavaEd.out = { ...o, key };
    if (view.name === 'java' && view.key === key) JavaEd.show(o);
  }
});

document.addEventListener('input', (e) => {
  if (!e.target.dataset || e.target.dataset.jvcode === undefined) return;
  JavaEd.put(view.key, e.target.value);
  JavaEd.nums(e.target);
});
document.addEventListener('scroll', (e) => { if (e.target.dataset && e.target.dataset.jvcode !== undefined) JavaEd.nums(e.target); }, true);
document.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.jvsel !== undefined) go('java', { key: e.target.value }); });
document.addEventListener('keydown', (e) => {
  const t = e.target;
  if (!t.dataset || t.dataset.jvcode === undefined) return;
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); ACTIONS.javaRun(); return; }
  if (e.key === 'Tab' && !e.shiftKey) {
    e.preventDefault(); e.stopPropagation();
    const a = t.selectionStart;
    t.setRangeText('    ', a, t.selectionEnd, 'end');
    t.dispatchEvent(new Event('input', { bubbles: true }));
  }
  e.stopPropagation(); // aucun raccourci de l'app pendant la frappe
}, true);
