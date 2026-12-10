// « Par où commencer » : un plan pas à pas pour un examen proche (course.guide).
// Chaque étape ouvre le bon écran ; elle se coche seule quand c'est fait (fiche lue, TD réussi, atelier réussi, CC blanc rendu),
// et on peut aussi la cocher à la main.
const Guide = {
  ok: () => !!course.guide && (!course.guide.fin || Store.today() <= course.guide.fin), // disparaît après l'examen
  manual() { try { return JSON.parse(localStorage.getItem('revGuide')) || {}; } catch (e) { return {}; } },
  key: (it) => `${course.id}:${it.id}`,
  secs(it) { const ch = chapters.find((c) => c.id === it.ch); return ch ? (it.secs ? it.secs.map((t) => ch.fiche.findIndex((f) => f.titre === t)).filter((i) => i >= 0) : ch.fiche.map((_, i) => i)).map((i) => ({ ch, i })) : []; },
  auto(it) {
    if (it.k === 'fiche') { const l = this.secs(it); return l.length > 0 && l.every(({ ch, i }) => Store.data.read[rk(ch, i)]); }
    if (it.k === 'td') return Td.st({ n: it.n }) === 'ok';
    if (it.k === 'atl') return !!atlDone(it.atl);
    if (it.k === 'calc') return Niv.get(it.calc) >= (it.lv || 3);
    if (it.k === 'annale') { const s = Annale.st(it.annale); return !!(s && s.end); }
    return false;
  },
  done(it) { return this.auto(it) || !!this.manual()[this.key(it)]; },
  all() { return course.guide.etapes.flatMap((e) => e.items); },
  next() { return this.all().find((it) => !this.done(it)); }
};
const guideAct = (it) => (it.k === 'fiche' ? `data-act="guideFiche" data-id="${it.id}"`
  : it.k === 'td' ? `data-act="tdOpen" data-n="${it.n}"`
  : it.k === 'atl' ? `data-act="atlGo" data-id="${it.atl}"`
  : it.k === 'qcm' ? `data-act="chapQcm" data-id="${it.ch}"`
  : it.k === 'cartes' ? `data-act="chapFlash" data-id="${it.ch}"`
  : it.k === 'calc' ? `data-act="nivGo" data-id="${it.calc}" data-lv="${Math.min(5, Niv.get(it.calc) + 1)}"`
  : it.k === 'annale' ? `data-act="annaleGo" data-id="${it.annale}"` : '');
const guideIco = { fiche: 'book', td: 'pencil', atl: 'target', qcm: 'quiz', cartes: 'cards', annale: 'timer', calc: 'calc' };

VIEWS.guide = () => {
  if (!Guide.ok()) return '<div class="page"><h1>Par où commencer</h1><div class="empty">Pas de plan pour ce cours.</div></div>';
  const g = course.guide, all = Guide.all(), n = all.filter((it) => Guide.done(it)).length, nx = Guide.next();
  return `<div class="page gd">
    <div class="head-row"><div><div class="h-eyebrow">${esc(course.titre)}</div><h1>${esc(g.titre)}</h1><p class="sub">${esc(g.sous)}</p></div>${ring(pct(n / all.length), 'var(--accent)')}</div>
    ${nx ? `<button class="panel hub-card today-go" ${guideAct(nx)}><span class="hub-i">${icon('play')}</span><span class="td-ct"><span class="t">Continuer : ${Td.txt(nx.t)}</span><span class="d">${esc(nx.d || '')}</span></span><span class="ico td-go" data-i="arrowR"></span></button>` : '<div class="panel gd-fin">Tout le plan est fait. Refais le CC blanc sans regarder le corrigé, puis repose-toi.</div>'}
    ${g.etapes.map((e, ei) => { const m = e.items.filter((it) => Guide.done(it)).length; return `<div class="gd-et">
      <div class="gd-h"><span class="gd-num">${ei + 1}</span><div><h2>${esc(e.t)}</h2><div class="muted">${esc(e.d || '')}</div></div><span class="chip ${m === e.items.length ? 'good' : ''}">${m} / ${e.items.length}</span></div>
      <div class="gd-l">${e.items.map((it) => { const ok = Guide.done(it); return `<div class="gd-it ${ok ? 'ok' : ''} ${it === nx ? 'now' : ''}">
        <button class="gd-ck" data-act="guideTick" data-id="${it.id}" ${Guide.auto(it) ? 'disabled' : ''} aria-label="${ok ? 'Fait' : 'Marquer comme fait'}">${ok ? icon('check') : ''}</button>
        <button class="gd-go" ${guideAct(it)}><span class="ico" data-i="${guideIco[it.k] || 'arrowR'}"></span><span class="td-ct"><span class="t">${Td.txt(it.t)}</span>${it.d ? `<span class="d">${esc(it.d)}</span>` : ''}</span>${it.min ? `<span class="muted gd-min">${it.min} min</span>` : ''}<span class="ico td-go" data-i="arrowR"></span></button>
      </div>`; }).join('')}</div></div>`; }).join('')}
    ${g.conseil ? `<div class="panel gd-tip"><span class="ico" data-i="bulb"></span><div>${g.conseil.map((x) => `<p>${Td.txt(x)}</p>`).join('')}</div></div>` : ''}
  </div>`;
};

Object.assign(ACTIONS, {
  guideTick: (el) => {
    const it = Guide.all().find((x) => x.id === el.dataset.id), m = Guide.manual(), k = Guide.key(it);
    if (m[k]) delete m[k]; else m[k] = 1;
    try { localStorage.setItem('revGuide', JSON.stringify(m)); } catch (e) { /* stockage indisponible */ }
    keepScroll();
  },
  guideFiche: (el) => {
    const it = Guide.all().find((x) => x.id === el.dataset.id), l = Guide.secs(it), first = l.find(({ ch, i }) => !Store.data.read[rk(ch, i)]) || l[0];
    go('chapter', { id: it.ch, tab: 'fiche' });
    if (first && first.i) setTimeout(() => { const s = $(`#sec-${first.i}`); if (s) s.scrollIntoView({ block: 'start' }); }, 60);
  }
});
