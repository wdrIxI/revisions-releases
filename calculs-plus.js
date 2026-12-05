// Seize calculs ajoutés : générateur, résolution pas à pas, idée et méthode au même endroit
(() => {
  const S = (s, o = {}) => ({ s: typeof s === 'function' ? s : () => s, ...o, v: o.v === undefined ? undefined : String(o.v), bad: (o.bad || []).map(String).filter((x, i, l) => x !== String(o.v) && l.indexOf(x) === i) });
  const T = (h, r) => ({ t: 'tab', h: h.map(String), r: r.map((l) => l.map(String)) });
  const P = (...l) => ({ t: 'pl', l });
  const f = (x, d = 3) => String(Number(x.toFixed(d))).replace('.', ',').replace('-', '−');
  const nb = (v) => [v + 1, v > 1 ? v - 1 : v + 2, v + 3];
  const others = (v, l) => l.filter((x) => x !== v);
  const box = (l) => `<div class="pl-box mono">${l.join('<br>')}</div>`;
  const mini = (r) => `<div class="mini-table">${r.map(([a, b]) => `<div><span class="mono">${a}</span><span>${b}</span></div>`).join('')}</div>`;
  const tabl = (st) => T(['Base', ...st.names, 't'], [...st.T.map((r, i) => [st.names[st.base[i]], ...r.map(qs), qs(st.t[i])]), ['(d, −z)', ...st.d.map(qs), qs(qneg(st.z))]]);
  const qn = (v) => Q(Math.round(v * 720720), 720720);
  // Ajoute un calcul : définition, cours, chapitre, thème de TD, idée, but, méthode, piège, pas à pas
  const add = (t, ch, td, idee, but, met, piege, pas) => {
    TRAINERS.push(t); PAS[t.id] = pas; IDEES[t.id] = idee; TUTOS[t.id] = { but, met, piege }; TR_CH[t.id] = ch; if (td) TR_TD[t.id] = td;
  };

  /* ---------- Réseaux ---------- */
  add({
    id: 'vlsm', titre: 'Découpage VLSM', theme: 'Couche réseau', icon: 'layers', desc: 'Découper un /24 en sous-réseaux de tailles différentes, du plus grand au plus petit.',
    gen(d) {
      const R = { 25: [63, 126], 26: [31, 62], 27: [15, 30], 28: [7, 14], 29: [3, 6] };
      const ps = pick(d === 0 ? [[25, 26], [26, 27]] : d === 2 ? [[26, 26, 27, 28], [25, 27, 27, 28], [26, 27, 28, 29]] : [[25, 26, 27], [25, 27, 28], [26, 26, 27]]), x = rnd(0, 255);
      const needs = ps.map((p) => ({ p, h: Math.random() < 0.3 ? R[p][1] : rnd(...R[p]) })).sort((a, b) => b.h - a.h);
      let at = 0;
      needs.forEach((n, i) => { n.net = at; at += 2 ** (32 - n.p); n.name = 'ABCD'[i]; });
      const shown = [...needs].sort(() => Math.random() - 0.5);
      return {
        raw: { needs, x },
        prompt: `Réseau <span class="mono hl">192.168.${x}.0/24</span> à découper, en plaçant le plus grand d’abord, sans trou.${mini(shown.map((n) => [`Réseau ${n.name}`, `${n.h} hôtes, passerelle comprise`]))}`,
        fields: needs.map((n) => ({ k: n.name, label: `Réseau ${n.name} (adresse/préfixe)`, ph: 'a.b.c.d/p' })),
        expected: Object.fromEntries(needs.map((n) => [n.name, `192.168.${x}.${n.net}/${n.p}`]))
      };
    }
  }, 'reseau', 'IPv4', 'Chaque réseau prend le plus petit bloc qui le contient. En commençant par le plus grand, les blocs tombent toujours au bon endroit et ne se chevauchent pas.',
  'Donner à chaque réseau un bloc juste assez grand.', ['Trie les besoins du plus grand au plus petit.', 'Pour h hôtes : le plus petit k tel que 2^k − 2 ≥ h. Préfixe = 32 − k.', 'Place le bloc à la suite du précédent : prochain début = début + 2^k.'], 'N’oublie pas les deux adresses réservées : 31 hôtes ne rentrent pas dans un /27.',
  ({ needs, x }) => [S(`Ordre décroissant : ${needs.map((n) => `${n.name} (${n.h})`).join(', ')}.`, { why: 'Un grand bloc doit commencer sur un multiple de sa taille : c’est automatique si on place les grands d’abord.' }),
    ...needs.flatMap((n) => {
      const k = 32 - n.p;
      return [
        S((v) => `${n.name} : ${n.h} hôtes + 2 adresses réservées = ${n.h + 2}. Le plus petit k avec 2^k ≥ ${n.h + 2} est ${v} (2^{${k}} = ${2 ** k}).`, { v: k, bad: [k + 1, k - 1], ask: `Bits d’hôte pour ${n.h} hôtes`, why: 'On retire toujours l’adresse réseau et le broadcast.' }),
        S((v) => `Préfixe : 32 − ${k}, donc ${v}.`, { v: `/${n.p}`, bad: [`/${n.p + 1}`, `/${n.p - 1}`], opt: [n.p - 1, n.p, n.p + 1].map((p) => '/' + p), ask: `Préfixe de ${n.name}`, why: 'Le préfixe compte les bits restants.' }),
        S((v) => `Il commence où le précédent finit : ${v}. Le suivant commencera à .${n.net + 2 ** k}.`, { v: `192.168.${x}.${n.net}/${n.p}`, k: n.name, bad: [`192.168.${x}.${n.net + 2 ** k}/${n.p}`, `192.168.${x}.${n.net}/${n.p + 1}`], ask: `Réseau ${n.name} (adresse/préfixe)`, why: `Le bloc fait ${2 ** k} adresses.` })
      ];
    })]);

  add({
    id: 'agreg', titre: 'Agrégation de routes', theme: 'Couche réseau', icon: 'layers', desc: 'Remplacer plusieurs réseaux contigus par une seule route.',
    gen(d) {
      const k = d === 0 ? 1 : d === 1 ? 2 : pick([1, 2, 3]), n = 2 ** k, p = d === 2 ? pick([24, 23]) : 24, stp = p === 24 ? 1 : 2, start = rnd(0, 256 / (n * stp) - 1) * n * stp, a = pick([10, 172, 81]), b = rnd(0, 255);
      const nets = Array.from({ length: n }, (_, i) => `${a}.${b}.${start + i * stp}.0/${p}`);
      return {
        raw: { nets, k, n, p, start, stp, a, b },
        prompt: `Réseaux à agréger :${mini([...nets].sort(() => Math.random() - 0.5).map((x) => [x, '']))}`,
        fields: [{ k: 'net', label: 'Adresse de l’agrégat', ph: 'a.b.c.d' }, { k: 'p', label: 'Préfixe (sans /)', ph: 'ex. 22' }],
        expected: { net: `${a}.${b}.${start}.0`, p: String(p - k) }
      };
    }
  }, 'reseau', 'IPv4', 'Si plusieurs réseaux se suivent et ont le même début en binaire, une seule route plus courte les couvre tous.',
  'Trouver le préfixe qui couvre exactement ces réseaux.', ['Compte les réseaux : il en faut 2^k de même taille, contigus.', 'Enlève k bits au préfixe.', 'L’adresse est celle du premier réseau, qui doit être un multiple de la taille totale.'], 'Deux réseaux contigus ne s’agrègent pas toujours : 10.1.5.0 et 10.1.6.0 ne forment pas un /23.',
  ({ nets, k, n, p, start, stp, a, b }) => [
    S((v) => `Il y a ${n} réseaux = 2^k avec k = ${v}.`, { v: k, bad: nb(k), ask: 'Valeur de k', why: 'Chaque bit retiré au préfixe double la taille.' }),
    S((v) => `Taille totale dans le 3e octet : ${n} × ${stp} = ${v}.`, { v: n * stp, bad: [n * stp * 2, n * stp + 1], ask: 'Taille totale (3e octet)', why: p === 24 ? 'Un /24 occupe une valeur du 3e octet.' : 'Un /23 occupe deux valeurs du 3e octet.', b: T(['3e octet', 'en binaire'], nets.map((x) => { const o = Number(x.split('.')[2]); return [o, o.toString(2).padStart(8, '0')]; })) }),
    S((v) => `Le plus petit 3e octet est ${start}, multiple de ${n * stp} : l’agrégat commence à ${v}.`, { v: `${a}.${b}.${start}.0`, k: 'net', bad: [`${a}.${b}.${(start + stp) % 256}.0`, `${a}.${b}.0.${start + 1}`], ask: 'Adresse de l’agrégat', why: 'Un bloc commence toujours sur un multiple de sa taille.' }),
    S((v) => `Préfixe : ${p} − ${k} = ${v}.`, { v: p - k, k: 'p', bad: [p + k, p - k + 1, p - k - 1], ask: 'Préfixe', why: 'Les k derniers bits du réseau changent : ils passent dans la partie hôte.' })
  ]);

  add({
    id: 'gbn', titre: 'Perte : GBN ou SR', theme: 'Couche liaison', icon: 'rotate', desc: 'Trames renvoyées par Go-Back-N et par Selective Repeat après une perte.',
    gen() {
      const n = rnd(4, 8), l = rnd(0, n - 2);
      return {
        raw: { n, l },
        prompt: `Fenêtre envoyée : trames <span class="mono hl">0 à ${n - 1}</span>. La trame <span class="hl">${l}</span> est perdue, les autres arrivent. Aucune autre perte.`,
        fields: [{ k: 'g', label: 'Trames renvoyées en Go-Back-N', ph: 'ex. 2,3,4' }, { k: 'j', label: 'Trames jetées par le récepteur GBN (nombre)', ph: 'nombre' }, { k: 's', label: 'Trames renvoyées en Selective Repeat', ph: 'ex. 2' }],
        expected: { g: Array.from({ length: n - l }, (_, i) => l + i).join(','), j: String(n - l - 1), s: String(l) }
      };
    }
  }, 'liaison', null, 'Le récepteur Go-Back-N est exigeant : il ne prend que la trame attendue. Celui de Selective Repeat range les suivantes en attendant la manquante.',
  'Savoir ce qui est renvoyé après une perte.', ['Avant la perte : tout est accepté.', 'Go-Back-N : les trames après la perte sont jetées, on renvoie la perdue et toutes les suivantes.', 'Selective Repeat : les suivantes sont gardées, on renvoie seulement la perdue.'], 'En Go-Back-N, les trames suivantes sont bien arrivées, mais elles sont quand même renvoyées.',
  ({ n, l }) => {
    const g = Array.from({ length: n - l }, (_, i) => l + i);
    return [
      S((v) => `Avant la perte, ${v} trame${l > 1 ? 's sont acceptées' : ' est acceptée'}${l ? ` (0 à ${l - 1})` : ''}.`, { v: l, bad: nb(l), ask: 'Trames acceptées avant la perte', why: 'Elles arrivent dans l’ordre.' }),
      S((v) => `Le récepteur attend ${l} : il jette les trames ${l + 1} à ${n - 1}, soit ${v}.`, { v: n - l - 1, k: 'j', bad: nb(n - l - 1), ask: 'Trames jetées en GBN', why: 'GBN n’accepte que la trame attendue.' }),
      S((v) => `Go-Back-N renvoie la perdue et toutes les suivantes : ${v}.`, { v: g.join(','), k: 'g', bad: [String(l), Array.from({ length: n }, (_, i) => i).join(',')], ask: 'Renvoi en Go-Back-N', why: 'Les suivantes ont été jetées, il faut les renvoyer.' }),
      S((v) => `Selective Repeat renvoie seulement la perdue : ${v}.`, { v: l, k: 's', bad: [g.join(',') === String(l) ? l + 1 : g.join(','), l + 1], ask: 'Renvoi en Selective Repeat', why: 'Les suivantes ont été gardées.' })
    ];
  });

  add({
    id: 'fen', titre: 'Fenêtre et ACK TCP', theme: 'Couche transport', icon: 'chart', desc: 'Slow start, données en vol et acquittement cumulatif.',
    gen() {
      const c0 = pick([1, 2, 4, 10]), k = rnd(2, 4), r = pick([8, 12, 20, 32, 64]), cw = c0 * 2 ** k, seq = rnd(1, 9) * 1000, len = pick([500, 1000, 1460]), n = rnd(3, 5), lost = rnd(1, n - 2);
      return {
        raw: { c0, k, r, cw, seq, len, n, lost },
        prompt: `cwnd = <span class="hl">${c0} MSS</span> au départ, slow start sans perte pendant <span class="hl">${k} RTT</span>, rwnd = <span class="hl">${r} MSS</span>.<br>Ensuite, ${n} segments de ${len} octets partent à partir de Seq = <span class="mono hl">${seq}</span>. Le segment n° <span class="hl">${lost + 1}</span> est perdu, les autres arrivent (sans SACK).`,
        fields: [{ k: 'cw', label: `cwnd après ${k} RTT (MSS)`, ph: 'nombre' }, { k: 'v', label: 'En vol au maximum (MSS)', ph: 'nombre' }, { k: 'ack', label: 'ACK renvoyé après le dernier segment', ph: 'numéro' }],
        expected: { cw: String(cw), v: String(Math.min(cw, r)), ack: String(seq + lost * len) }
      };
    }
  }, 'transport', null, 'L’émetteur accélère vite au début (il double à chaque aller-retour), mais il ne dépasse jamais ce que le récepteur peut recevoir. Et l’ACK dit toujours : « voilà le premier octet qui me manque ».',
  'Calculer ce qui part et ce qui est acquitté.', ['Slow start : cwnd double à chaque RTT.', 'En vol au maximum : min(cwnd, rwnd).', 'ACK = premier octet manquant, même si la suite est arrivée.'], 'L’ACK est cumulatif : il n’avance pas au-delà d’un trou.',
  ({ c0, k, r, cw, seq, len, n, lost }) => [
    ...Array.from({ length: k }, (_, i) => S((v) => `RTT ${i + 1} : ${c0 * 2 ** i} × 2 = ${v} MSS.`, { v: c0 * 2 ** (i + 1), ...(i === k - 1 ? { k: 'cw' } : {}), bad: [c0 * 2 ** i + 1, c0 * 2 ** (i + 1) + 2], ask: `cwnd après ${i + 1} RTT`, why: 'Chaque ACK reçu augmente cwnd d’un MSS : elle double en un RTT.' })),
    S((v) => `min(${cw}, ${r}) = ${v} MSS en vol au maximum.`, { v: Math.min(cw, r), k: 'v', bad: [Math.max(cw, r), cw + r], ask: 'Données en vol (MSS)', why: 'Le réseau (cwnd) et le récepteur (rwnd) imposent chacun une limite.' }),
    S((v) => `Le segment perdu commence à ${seq} + ${lost} × ${len} = ${v}.`, { v: seq + lost * len, bad: [seq + (lost + 1) * len, seq + lost * len - 1], ask: 'Premier octet du segment perdu', why: 'Seq numérote les octets.', b: T(['Segment', 'Octets', 'Reçu'], Array.from({ length: n }, (_, i) => [i + 1, `${seq + i * len} à ${seq + (i + 1) * len - 1}`, i === lost ? 'non' : 'oui'])) }),
    S((v) => `L’ACK reste au premier octet manquant : ${v}.`, { v: seq + lost * len, k: 'ack', bad: [seq + n * len, seq + (lost + 1) * len], ask: 'ACK renvoyé', why: 'Sans SACK, l’ACK ne dit rien des segments arrivés après le trou.' })
  ]);

  const LIG = {
    AMI: ['AMI (le premier 1 vaut +)', (bits) => { let s = -1; return bits.map((b) => (b ? (s = -s, s > 0 ? '+' : '-') : '0')); }, ['+', '0', '-'], (b) => (b ? 'Un 1 prend la polarité opposée au 1 précédent.' : 'Un 0 est un niveau nul.')],
    MLT: ['MLT-3 (niveau initial 0, cycle 0, +, 0, -)', (bits) => { let i = 0; const c = ['0', '+', '0', '-']; return bits.map((b) => { if (b) i = (i + 1) % 4; return c[i]; }); }, ['+', '0', '-'], (b) => (b ? 'Un 1 avance d’un cran dans le cycle 0, +, 0, -.' : 'Un 0 garde le niveau précédent.')],
    NRZI: ['NRZI (niveau initial L)', (bits) => { let h = false; return bits.map((b) => { if (b) h = !h; return h ? 'H' : 'L'; }); }, ['H', 'L'], (b) => (b ? 'Un 1 change l’état.' : 'Un 0 conserve l’état.')],
    MC: ['Manchester, convention du cours (0 = LH, 1 = HL)', (bits) => bits.map((b) => (b ? 'HL' : 'LH')), ['HL', 'LH'], (b) => (b ? '1 : de haut en bas.' : '0 : de bas en haut.')],
    MI: ['Manchester IEEE 802.3 (0 = HL, 1 = LH)', (bits) => bits.map((b) => (b ? 'LH' : 'HL')), ['HL', 'LH'], (b) => (b ? '1 : de bas en haut.' : '0 : de haut en bas.')]
  };
  add({
    id: 'ligne', titre: 'Codages en ligne', theme: 'Couche physique', icon: 'chart', desc: 'Coder une suite de bits en AMI, MLT-3, NRZI ou Manchester.',
    gen(d) {
      const c = pick(d === 0 ? ['MC', 'MI', 'NRZI'] : d === 1 ? ['AMI', 'NRZI'] : d === 2 ? ['MLT'] : Object.keys(LIG)), n = d === 0 ? 6 : 8, bits = Array.from({ length: n }, (_, i) => (i === 1 ? 1 : rnd(0, 1))), out = LIG[c][1](bits);
      return {
        raw: { c, bits, out },
        prompt: `Bits : <span class="mono hl">${bits.join('')}</span>. Codage : <span class="hl">${LIG[c][0]}</span>.`,
        fields: [{ k: 'o', label: 'Suite codée, sans espace', ph: { AMI: 'ex. 0+-0', MLT: 'ex. 0+0-', NRZI: 'ex. LHHL' }[c] || 'ex. HLLH' }],
        expected: { o: out.join('') }
      };
    }
  }, 'physique', 'Codage', 'Le récepteur doit retrouver les bits et l’horloge. Chaque codage est une règle simple appliquée bit par bit, parfois en se souvenant du niveau précédent.',
  'Traduire les bits en niveaux.', ['Relis la convention donnée : elle change d’un livre à l’autre.', 'Avance bit par bit en notant le niveau de fin.', 'AMI : les 1 alternent. MLT-3 et NRZI : seul un 1 fait changer. Manchester : une transition au milieu de chaque bit.'], 'En AMI on alterne à chaque 1 même s’il y a des 0 entre deux.',
  ({ c, bits, out }) => [...bits.map((b, i) => S((v) => `Bit ${i + 1} = ${b}${i ? ` (avant : ${out[i - 1]})` : ''} : ${v}.`, { v: out[i], opt: LIG[c][2], bad: others(out[i], LIG[c][2]), ask: `Niveau du bit ${i + 1} (valeur ${b})`, why: LIG[c][3](b) })),
    S((v) => `Suite complète : ${v}.`, { v: out.join(''), k: 'o', bad: [out.map((x) => ({ '+': '-', '-': '+', H: 'L', L: 'H', HL: 'LH', LH: 'HL' }[x] || x)).join('')], ask: 'Suite codée', why: 'On colle les niveaux dans l’ordre.' })]);

  /* ---------- Opti ---------- */
  add({
    id: 'dualsimp', titre: 'Simplexe dual : une itération', theme: 'Simplexe', icon: 'rotate', desc: 'Base optimale mais non réalisable : variable sortante, entrante et nouvelle valeur.',
    gen() {
      for (;;) {
        const n = rnd(2, 3), m = 2, c = Array.from({ length: n }, () => rnd(1, 8)), A = Array.from({ length: m }, () => Array.from({ length: n }, () => rnd(0, 5))), b = Array.from({ length: m }, () => rnd(3, 18));
        if (A.some((r) => r.every((v) => !v)) || b[0] === b[1]) continue;
        const st = simplexStart(c.map((v) => -v), A.map((r) => r.map((v) => -v)), b.map((v) => -v));
        st.d = st.d.map((v) => Q(v.n || 0, v.d)); st.T = st.T.map((r) => r.map((v) => Q(v.n || 0, v.d)));
        const r = qv(st.t[0]) < qv(st.t[1]) ? 0 : 1, cand = st.names.map((_, j) => j).filter((j) => qv(st.T[r][j]) < 0).map((j) => ({ j, q: qdiv(st.d[j], st.T[r][j]) })).sort((x, y) => qv(x.q) - qv(y.q));
        if (cand.length < 2 || qv(cand[0].q) === qv(cand[1].q)) continue;
        const s = cand[0].j, nx = simplexPivot(st, r, s), nm = c.map((_, j) => 'x' + (j + 1));
        return {
          raw: { st, r, s, nx, cand },
          prompt: `${box([`min ${linExpr(c, nm)}`, ...A.map((row, i) => `${i ? '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;' : 's.c. '}${linExpr(row, nm)} ≥ ${b[i]}`), `&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${nm.join(', ')} ≥ 0`])}<div style="margin-top:0.625rem">Forme standard en max, contraintes multipliées par −1, base des variables d’écart :</div>${tableauHtml(st)}<div class="muted" style="margin-top:0.375rem">Sort la variable de base la plus négative ; entre celle du plus petit rapport d / T sur les T strictement négatifs de la ligne.</div>`,
          fields: [{ k: 'out', label: 'Variable sortante', type: 'choice', options: ['e1', 'e2'] }, { k: 'in', label: 'Variable entrante', type: 'choice', options: nm }, { k: 'z', label: 'Valeur de z (max) après le pivot', ph: 'ex. −12 ou −7/2', num: true, tol: 0.001, disp: qs(nx.z) }],
          expected: { out: st.names[st.base[r]], in: st.names[s], z: qv(nx.z) }
        };
      }
    }
  }, 'simplexe', 'Simplexe', 'Le primal reste dans le domaine et cherche l’optimum. Le dual est déjà « trop bon » : tous les coûts sont favorables, mais le point est hors du domaine. On revient vers le domaine en perdant le moins possible.',
  'Faire une itération de l’algorithme dual.', ['Vérifie que tous les d sont ≤ 0 (base optimale).', 'Sort : la variable de base de plus petit t négatif.', 'Entre : sur cette ligne, parmi les T < 0, le plus petit rapport d / T.', 'Pivot comme d’habitude. z diminue.'], 'Ici on choisit d’abord qui sort. Et on ne garde que les coefficients négatifs de la ligne.',
  ({ st, r, s, nx, cand }) => [
    S((v) => `Tous les d sont ≤ 0 : la base est-elle optimale ? ${v}. Mais t a des valeurs négatives : elle n’est pas réalisable.`, { v: 'oui', bad: ['non'], opt: ['oui', 'non'], ask: 'La base est-elle optimale (au sens d ≤ 0) ?', why: 'C’est exactement la situation de départ du simplexe dual.', b: tabl(st) }),
    S((v) => `t = (${st.t.map(qs).join(', ')}) : la plus négative est ${v}, elle sort.`, { v: st.names[st.base[r]], k: 'out', bad: [st.names[st.base[1 - r]]], opt: ['e1', 'e2'], ask: 'Variable sortante', why: 'On corrige d’abord la plus grande violation.' }),
    S((v) => `Rapports d / T sur les T < 0 de cette ligne : ${cand.map((x) => `${st.names[x.j]} : ${qs(st.d[x.j])} / ${qs(st.T[r][x.j])} = ${qs(x.q)}`).join(' ; ')}. Le plus petit : ${v} entre.`, { v: st.names[s], k: 'in', bad: cand.slice(1).map((x) => st.names[x.j]), opt: cand.map((x) => st.names[x.j]).sort(), ask: 'Variable entrante', why: 'Le plus petit rapport garde tous les d ≤ 0.' }),
    S((v) => `z = 0 + d × t / T = ${qs(st.d[s])} × (${qs(st.t[r])} / ${qs(st.T[r][s])}) = ${v}.`, { v: qs(nx.z), k: 'z', bad: [qs(qneg(nx.z)), qs(qadd(nx.z, Q(1)))], ask: 'z après le pivot', num: true, why: 'La valeur diminue : on paie pour revenir vers le domaine.', b: tabl(nx) })
  ]);

  add({
    id: 'artif', titre: 'Variables artificielles', theme: 'Variables artificielles', icon: 'layers', desc: 'Compter écarts, surplus et artificielles, puis démarrer la phase 1.',
    gen() {
      for (;;) {
        const m = 3, n = 3, rel = Array.from({ length: m }, () => pick(['≤', '≥', '='])), A = Array.from({ length: m }, () => Array.from({ length: n }, () => rnd(0, 4))), b = Array.from({ length: m }, () => rnd(2, 12));
        const art = rel.map((r, i) => (r === '≤' ? -1 : i)).filter((i) => i >= 0);
        if (!art.length || A.some((r) => r.every((v) => !v))) continue;
        const beta = Array.from({ length: n }, (_, j) => art.reduce((a, i) => a + A[i][j], 0)), mx = Math.max(...beta);
        if (mx <= 0 || beta.filter((v) => v === mx).length > 1) continue;
        const nm = ['x1', 'x2', 'x3'];
        return {
          raw: { A, b, rel, art, beta, mx, nm },
          prompt: `Seconds membres positifs. On résout par les deux phases (phase 1 : minimiser la somme des artificielles).${box(A.map((r, i) => `${linExpr(r, nm)} ${rel[i]} ${b[i]}`).concat('x1, x2, x3 ≥ 0'))}`,
          fields: [{ k: 'e', label: 'Variables d’écart et de surplus (nombre)', ph: 'nombre' }, { k: 'a', label: 'Variables artificielles (nombre)', ph: 'nombre' }, { k: 'w', label: 'Somme des artificielles au départ', ph: 'nombre' }, { k: 'in', label: 'Première variable entrante (plus grand β)', type: 'choice', options: nm }],
          expected: { e: String(rel.filter((r) => r !== '=').length), a: String(art.length), w: String(art.reduce((s, i) => s + b[i], 0)), in: nm[beta.indexOf(mx)] }
        };
      }
    }
  }, 'artif', null, 'Le simplexe a besoin d’un point de départ. Là où aucune variable d’écart ne peut servir, on ajoute une fausse variable, puis on cherche à l’annuler.',
  'Préparer la phase 1.', ['≤ : une variable d’écart, qui sert de base.', '≥ : une variable de surplus, plus une artificielle.', '= : une artificielle seulement.', 'Au départ, chaque artificielle vaut son second membre.', 'β_j = somme de la colonne j sur les lignes artificielles ; entre le plus grand.'], 'Un surplus a le coefficient −1 : il ne peut pas servir de base de départ.',
  ({ A, b, rel, art, beta, mx, nm }) => {
    const e = rel.filter((r) => r !== '=').length, w = art.reduce((s, i) => s + b[i], 0);
    return [
      ...rel.map((r, i) => S((v) => `Ligne ${i + 1} (${r}) : ${v}.`, { v: r === '≤' ? 'écart' : r === '≥' ? 'surplus et artificielle' : 'artificielle', bad: others(r === '≤' ? 'écart' : r === '≥' ? 'surplus et artificielle' : 'artificielle', ['écart', 'surplus et artificielle', 'artificielle']), opt: ['écart', 'surplus et artificielle', 'artificielle'], ask: `Que faut-il ajouter à la ligne ${i + 1} (${r}) ?`, why: r === '≤' ? 'L’écart forme une colonne de la base.' : r === '≥' ? 'Le surplus est retranché : il faut une artificielle pour la base.' : 'Aucun écart : il faut une artificielle.' })),
      S((v) => `Écarts et surplus : une par inégalité, soit ${v}.`, { v: e, k: 'e', bad: nb(e), ask: 'Nombre d’écarts et de surplus', why: 'Une égalité n’en a pas.' }),
      S((v) => `Artificielles : une par ≥ et par =, soit ${v}.`, { v: art.length, k: 'a', bad: nb(art.length), ask: 'Nombre d’artificielles', why: 'Les lignes ≤ ont déjà leur écart.' }),
      S((v) => `Somme de départ : ${art.map((i) => b[i]).join(' + ')} = ${v}.`, { v: w, k: 'w', bad: [w + 1, b.reduce((s, x) => s + x, 0) === w ? w + 2 : b.reduce((s, x) => s + x, 0)], ask: 'Somme des artificielles', why: 'Les autres variables valent 0 : chaque artificielle vaut son second membre.' }),
      S((v) => `β : ${nm.map((x, j) => `${x} : ${art.map((i) => A[i][j]).join(' + ')} = ${beta[j]}`).join(' ; ')}. Entre ${v}.`, { v: nm[beta.indexOf(mx)], k: 'in', bad: others(nm[beta.indexOf(mx)], nm), opt: nm, ask: 'Première variable entrante', why: 'Augmenter cette variable fait baisser le plus vite la somme des artificielles.' })
    ];
  });

  add({
    id: 'ecarts', titre: 'Écarts complémentaires', theme: 'Dualité', icon: 'shuffle', desc: 'Retrouver la solution primale à partir de la solution duale.',
    gen() {
      for (;;) {
        const A = Array.from({ length: 2 }, () => Array.from({ length: 3 }, () => rnd(0, 4))), u = [rnd(1, 4), rnd(1, 4)], z = rnd(0, 2), B = [0, 1, 2].filter((j) => j !== z);
        const det = A[0][B[0]] * A[1][B[1]] - A[0][B[1]] * A[1][B[0]];
        if (!det || A.some((r) => r.filter((v) => v).length < 2)) continue;
        const lhs = [0, 1, 2].map((j) => A[0][j] * u[0] + A[1][j] * u[1]), sl = rnd(1, 4), c = lhs.map((v, j) => (j === z ? v - sl : v));
        if (c.some((v) => v <= 0)) continue;
        const x = [0, 0, 0]; B.forEach((j) => { x[j] = rnd(1, 6); });
        const b = A.map((r) => r.reduce((s, v, j) => s + v * x[j], 0)), nm = ['x1', 'x2', 'x3'];
        return {
          raw: { A, u, z, B, lhs, c, x, b, nm },
          prompt: `${box([`max ${linExpr(c, nm)}`, ...A.map((r, i) => `${i ? '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;' : 's.c. '}${linExpr(r, nm)} ≤ ${b[i]}`), '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;x1, x2, x3 ≥ 0'])}Solution optimale du dual : <span class="mono hl">u = (${u.join(', ')})</span>. Retrouver x.`,
          fields: [{ k: 'n', label: 'Variable nulle par les écarts', type: 'choice', options: nm }, ...nm.map((y, j) => ({ k: y, label: y, ph: 'nombre', num: true, tol: 0.001 })), { k: 'v', label: 'Valeur optimale', ph: 'nombre', num: true, tol: 0.001 }],
          expected: { n: nm[z], x1: x[0], x2: x[1], x3: x[2], v: b[0] * u[0] + b[1] * u[1] }
        };
      }
    }
  }, 'dual', 'Dualité', 'À l’optimum, rien n’est gaspillé : une ressource qui a un prix est entièrement utilisée, et une activité qui rapporte moins que ce qu’elle consomme n’est pas lancée.',
  'Passer de la solution duale à la solution primale.', ['Pour chaque variable x_j, calcule le membre de gauche de sa contrainte duale avec u.', 'S’il dépasse strictement c_j : x_j = 0.', 'Pour chaque u_i > 0 : la contrainte i du primal est une égalité.', 'Résous le système restant. Valeur : bᵗu.'], 'Contrainte duale saturée ne veut pas dire x_j > 0 : seulement que x_j peut être non nul.',
  ({ A, u, z, B, lhs, c, x, b, nm }) => [
    ...nm.map((y, j) => S((v) => `Contrainte duale de ${y} : ${A[0][j]} × ${u[0]} + ${A[1][j]} × ${u[1]} = ${lhs[j]}, à comparer à ${c[j]}. Saturée ? ${v}.`, { v: j === z ? 'non' : 'oui', bad: [j === z ? 'oui' : 'non'], opt: ['oui', 'non'], ask: `${A[0][j]} × ${u[0]} + ${A[1][j]} × ${u[1]} comparé à ${c[j]} : saturée ?`, why: 'On lit la colonne de la variable dans le primal.' })),
    S((v) => `La contrainte non saturée impose ${v} = 0.`, { v: nm[z], k: 'n', bad: others(nm[z], nm), opt: nm, ask: 'Quelle variable est nulle ?', why: '(Aᵗu − c) x = 0 : si le premier facteur n’est pas nul, x l’est.' }),
    S((v) => `${nm[z]} = ${v}.`, { v: 0, k: nm[z], bad: [1, 2], ask: `Valeur de ${nm[z]}`, num: true, why: 'C’est ce qu’on vient de trouver.' }),
    S(`u_1 et u_2 sont > 0 : les deux contraintes du primal sont des égalités.`, { why: '(Ax − b) u = 0 : si u n’est pas nul, la contrainte est saturée.', b: P(...A.map((r, i) => `${linExpr(B.map((j) => r[j]), B.map((j) => 'x_' + (j + 1)))} = ${b[i]}`)) }),
    ...B.map((j) => S((v) => `En résolvant ce système : ${nm[j]} = ${v}.`, { v: x[j], k: nm[j], bad: nb(x[j]), ask: `Valeur de ${nm[j]}`, num: true, tol: 0.001, why: 'Deux équations, deux inconnues : par combinaison.' })),
    S((v) => `Valeur : ${b[0]} × ${u[0]} + ${b[1]} × ${u[1]} = ${v}.`, { v: b[0] * u[0] + b[1] * u[1], k: 'v', bad: nb(b[0] * u[0] + b[1] * u[1]), ask: 'Valeur optimale', num: true, tol: 0.001, why: 'Dualité forte : bᵗu = cᵗx.' })
  ]);

  add({
    id: 'sensc', titre: 'Sensibilité d’un coût', theme: 'Post-optimisation', icon: 'flag', desc: 'Créneau de variation d’un coefficient de l’objectif, variable hors base ou en base.',
    gen() {
      const TV = [Q(-2), Q(-1), Q(-1, 2), Q(1, 2), Q(1), Q(2), Q(3, 2), Q(2, 5)], dv = () => pick([Q(-1), Q(-2), Q(-3), Q(-1, 2), Q(-4, 5), Q(-5)]);
      for (;;) {
        const nm = ['x1', 'x3', 'x5'], d = nm.map(dv), tr = nm.map(() => pick(TV));
        const pos = nm.map((_, i) => i).filter((i) => qv(tr[i]) > 0), neg = nm.map((_, i) => i).filter((i) => qv(tr[i]) < 0);
        if (!pos.length || !neg.length) continue;
        const q = tr.map((v, i) => qdiv(d[i], v)), lo = pos.map((i) => q[i]).sort((a, b) => qv(b) - qv(a))[0], hi = neg.map((i) => q[i]).sort((a, b) => qv(a) - qv(b))[0], hb = rnd(0, 2);
        return {
          raw: { nm, d, tr, q, pos, neg, lo, hi, hb },
          prompt: `Tableau optimal (max), colonnes hors base :<div class="tab-wrap"><table class="tab-simplex"><tr><th>Base</th>${nm.map((x) => `<th>${x}</th>`).join('')}</tr><tr><td>x2</td>${tr.map((v) => `<td>${qs(v)}</td>`).join('')}</tr><tr class="tab-d"><td>d</td>${d.map((v) => `<td>${qs(v)}</td>`).join('')}</tr></table></div>On fait varier un coût : c + λ.`,
          fields: [{ k: 'h', label: `Hors base : λ maximal pour ${nm[hb]}`, ph: 'nombre', num: true, tol: 0.001, disp: qs(qneg(d[hb])) }, { k: 'lo', label: 'En base : λ minimal pour x2', ph: 'nombre', num: true, tol: 0.001, disp: qs(lo) }, { k: 'hi', label: 'En base : λ maximal pour x2', ph: 'nombre', num: true, tol: 0.001, disp: qs(hi) }],
          expected: { h: qv(qneg(d[hb])), lo: qv(lo), hi: qv(hi) }
        };
      }
    }
  }, 'postopt', 'Post-optimisation', 'Changer un prix ne déplace pas le point, il change seulement l’envie de bouger. On cherche jusqu’où le point actuel reste le meilleur.',
  'Trouver de combien un coût peut varier.', ['Hors base : seul d_k change, il faut d_k + λ ≤ 0, donc λ ≤ −d_k.', 'En base : d_j(λ) = d_j − λ T_{kj} ≤ 0 pour chaque j hors base.', 'T_{kj} > 0 donne λ ≥ d_j / T_{kj} ; T_{kj} < 0 donne λ ≤ d_j / T_{kj}.', 'Garde la plus grande borne basse et la plus petite borne haute.'], 'Les d sont négatifs : une borne basse est négative, une borne haute positive.',
  ({ nm, d, tr, q, pos, neg, lo, hi, hb }) => [
    S((v) => `${nm[hb]} est hors base : ${qs(d[hb])} + λ ≤ 0 donne λ ≤ ${v}.`, { v: qs(qneg(d[hb])), k: 'h', bad: [qs(d[hb]), qs(qadd(qneg(d[hb]), Q(1)))], ask: `λ maximal pour ${nm[hb]} (hors base)`, num: true, why: 'Au-delà, son coût réduit devient positif et elle entrerait.' }),
    ...nm.map((x, j) => S((v) => `${x} : ${qs(d[j])} − λ × (${qs(tr[j])}) ≤ 0 donne λ ${qv(tr[j]) > 0 ? '≥' : '≤'} ${v}.`, { v: qs(q[j]), bad: [qs(qneg(q[j])), qs(qadd(q[j], Q(1)))], ask: `${x} : λ ${qv(tr[j]) > 0 ? '≥' : '≤'} ?`, num: true, why: qv(tr[j]) > 0 ? 'On divise par −T, négatif : le sens s’inverse, borne basse.' : 'On divise par −T, positif : borne haute.' })),
    S((v) => `Plus grande borne basse${pos.length > 1 ? ` parmi ${pos.map((i) => qs(q[i])).join(' et ')}` : ''} : ${v}.`, { v: qs(lo), k: 'lo', bad: [qs(qneg(lo)), qs(qsub(lo, Q(1)))], ask: 'λ minimal pour x2', num: true, why: 'Toutes les conditions à la fois.' }),
    S((v) => `Plus petite borne haute${neg.length > 1 ? ` parmi ${neg.map((i) => qs(q[i])).join(' et ')}` : ''} : ${v}.`, { v: qs(hi), k: 'hi', bad: [qs(qneg(hi)), qs(qadd(hi, Q(1)))], ask: 'λ maximal pour x2', num: true, why: 'Toutes les conditions à la fois.' })
  ]);

  const BBO = ['abandonner', 'nouveau minorant', 'séparer'];
  add({
    id: 'bbn', titre: 'Branch and bound : les nœuds', theme: 'Branch and bound', icon: 'shuffle', desc: 'Pour chaque nœud : l’abandonner, mettre à jour le minorant ou le séparer.',
    gen() {
      const m0 = rnd(30, 50); let m = m0;
      const nodes = Array.from({ length: 5 }, () => {
        const k = rnd(0, 4), from = m;
        if (k === 0) return { vide: true, a: 'abandonner', from, to: m };
        const frac = k === 1 || k === 2, e = k === 4, v = k === 1 ? m - rnd(0, 6) : m + rnd(e ? 1 : 1, 6), a = v <= m ? 'abandonner' : e ? 'nouveau minorant' : 'séparer';
        const shown = e || !frac ? v : v + pick([0.2, 0.5, 0.75]);
        if (a === 'nouveau minorant') m = v;
        return { v, shown: e ? v : shown === v ? v + 0.4 : shown, e, a, from, to: m };
      });
      return {
        raw: { m0, nodes, m },
        prompt: `Maximisation, coûts entiers. Meilleur minorant connu : <span class="hl">${m0}</span>. Nœuds traités dans l’ordre (le minorant évolue) :${mini(nodes.map((n, i) => [`Nœud ${i + 1}`, n.vide ? 'domaine vide' : `relaxation ${f(n.shown, 2)}, solution ${n.e ? 'entière' : 'fractionnaire'}`]))}`,
        fields: [...nodes.map((n, i) => ({ k: 'n' + i, label: `Nœud ${i + 1}`, type: 'choice', options: BBO })), { k: 'm', label: 'Minorant final', ph: 'nombre' }],
        expected: { ...Object.fromEntries(nodes.map((n, i) => ['n' + i, n.a])), m: String(m) }
      };
    }
  }, 'bb', null, 'Chaque nœud promet au mieux sa relaxation. S’il ne peut pas battre ce qu’on a déjà, on le coupe sans le regarder.',
  'Décider du sort de chaque nœud.', ['Domaine vide : abandonner.', 'Majorant = partie entière de la relaxation (coûts entiers).', 'Majorant ≤ minorant : abandonner.', 'Sinon, solution entière : nouveau minorant, nœud terminé.', 'Sinon : séparer.'], 'Le minorant change en cours de route : un nœud gardé plus tôt peut devenir inutile.',
  ({ nodes, m }) => [...nodes.map((n, i) => S((v) => `Nœud ${i + 1} (minorant ${n.from}) : ${n.vide ? 'domaine vide' : `majorant ⌊${f(n.shown, 2)}⌋ = ${n.v}, ${n.v <= n.from ? `≤ ${n.from}` : `> ${n.from} et solution ${n.e ? 'entière' : 'fractionnaire'}`}`}. Décision : ${v}.`, { v: n.a, k: 'n' + i, bad: others(n.a, BBO), opt: BBO, ask: `Nœud ${i + 1} : ${n.vide ? 'domaine vide' : `${f(n.shown, 2)}, ${n.e ? 'entière' : 'fractionnaire'}`}, minorant ${n.from}`, why: n.vide ? 'Aucune solution dans ce nœud.' : n.a === 'abandonner' ? 'Il ne peut pas faire strictement mieux.' : n.a === 'séparer' ? 'Il peut encore contenir mieux, mais on ne sait pas.' : `Meilleure solution réalisable : le minorant devient ${n.to}.` })),
    S((v) => `Minorant final : ${v}.`, { v: m, k: 'm', bad: nb(m), ask: 'Minorant final', why: 'La meilleure solution entière trouvée.' })]);

  add({
    id: 'graph2', titre: 'Résolution graphique', theme: 'PL à deux variables', icon: 'chart', desc: 'Trouver les sommets et l’optimum d’un PL à deux variables.',
    gen() {
      for (;;) {
        const p = rnd(1, 5), q = rnd(1, 5), a1 = rnd(1, 4), b1 = rnd(1, 4), a2 = rnd(1, 4), b2 = rnd(1, 4);
        if (a1 * b2 <= a2 * b1) continue;
        const c1 = a1 * p + b1 * q, c2 = a2 * p + b2 * q, o = [rnd(1, 7), rnd(1, 7)];
        const V = [[Q(0), Q(0)], [Q(c1, a1), Q(0)], [Q(p), Q(q)], [Q(0), Q(c2, b2)]], z = V.map(([x, y]) => qadd(qmul(Q(o[0]), x), qmul(Q(o[1]), y))), m = Math.max(...z.map(qv));
        if (z.filter((v) => Math.abs(qv(v) - m) < 1e-9).length > 1) continue;
        const i = z.findIndex((v) => Math.abs(qv(v) - m) < 1e-9);
        return {
          raw: { V, z, i, o, a1, b1, c1, a2, b2, c2, p, q },
          prompt: box([`max ${linExpr(o, ['x1', 'x2'])}`, `s.c. ${linExpr([a1, b1], ['x1', 'x2'])} ≤ ${c1}`, `&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${linExpr([a2, b2], ['x1', 'x2'])} ≤ ${c2}`, '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;x1, x2 ≥ 0']),
          fields: [{ k: 'x', label: 'x1 à l’optimum', ph: 'nombre', num: true, tol: 0.001, disp: qs(V[i][0]) }, { k: 'y', label: 'x2 à l’optimum', ph: 'nombre', num: true, tol: 0.001, disp: qs(V[i][1]) }, { k: 'z', label: 'Valeur optimale', ph: 'nombre', num: true, tol: 0.001, disp: qs(z[i]) }],
          expected: { x: qv(V[i][0]), y: qv(V[i][1]), z: qv(z[i]) }
        };
      }
    }
  }, 'bases', 'Résolution graphique', 'Le domaine est un polygone. L’objectif est une règle qu’on fait glisser : le dernier point touché est un sommet.',
  'Résoudre un PL à deux variables à la main.', ['Trace chaque contrainte en égalité et garde le bon côté.', 'Liste les sommets : origine, intersections avec les axes, intersection des deux droites.', 'Calcule l’objectif en chaque sommet.', 'Garde le plus grand.'], 'Sur chaque axe, c’est la contrainte la plus serrée qui donne le sommet.',
  ({ V, z, i, o, a1, b1, c1, a2, b2, c2, p, q }) => {
    const W = Math.max(c2 / a2, c1 / a1) * 1.08, H = Math.max(c1 / b1, c2 / b2) * 1.08, X = (v) => 36 + (v / W) * 380, Y = (v) => 290 - (v / H) * 260;
    const fig = { t: 'fig', s: `<svg viewBox="0 0 440 320" role="img"><polygon class="pg" points="${V.map(([x, y]) => `${X(qv(x))},${Y(qv(y))}`).join(' ')}"/><line class="ax" x1="36" y1="290" x2="430" y2="290"/><line class="ax" x1="36" y1="290" x2="36" y2="14"/><line class="dr" x1="${X(c1 / a1)}" y1="${Y(0)}" x2="${X(0)}" y2="${Y(c1 / b1)}"/><line class="dr" x1="${X(c2 / a2)}" y1="${Y(0)}" x2="${X(0)}" y2="${Y(c2 / b2)}"/>${V.map(([x, y]) => `<circle class="pt" cx="${X(qv(x))}" cy="${Y(qv(y))}" r="5"/><text class="lg" x="${X(qv(x)) + 8}" y="${Y(qv(y)) - 8}">(${qs(x)} ; ${qs(y)})</text>`).join('')}</svg>` };
    return [
      S((v) => `Sur l’axe x_1 (x_2 = 0) : ${c1}/${a1} et ${c2}/${a2}. Le plus petit : ${v}.`, { v: qs(V[1][0]), bad: [qs(Q(c2, a2)), qs(qadd(V[1][0], Q(1)))], ask: 'Sommet sur l’axe x1 (valeur de x1)', num: true, why: 'Il faut respecter les deux contraintes.' }),
      S((v) => `Sur l’axe x_2 (x_1 = 0) : ${c1}/${b1} et ${c2}/${b2}. Le plus petit : ${v}.`, { v: qs(V[3][1]), bad: [qs(Q(c1, b1)), qs(qadd(V[3][1], Q(1)))], ask: 'Sommet sur l’axe x2 (valeur de x2)', num: true, why: 'Il faut respecter les deux contraintes : on garde la plus petite limite.' }),
      S((v) => `Intersection des deux droites : x_1 = ${v}, x_2 = ${q}.`, { v: p, bad: nb(p), ask: 'x1 à l’intersection des deux droites', num: true, tol: 0.001, why: 'On résout le système des deux égalités.', b: fig }),
      S(`Objectif en chaque sommet : ${V.map(([x, y], k) => `(${qs(x)} ; ${qs(y)}) donne ${qs(z[k])}`).join(', ')}.`, { why: 'L’optimum d’un PL borné est atteint en un sommet.' }),
      S((v) => `Le plus grand est ${v}.`, { v: qs(z[i]), k: 'z', bad: z.map(qs), ask: 'Valeur optimale', num: true, why: `On compare ${o[0]}x_1 + ${o[1]}x_2.` }),
      S((v) => `x_1 = ${v}.`, { v: qs(V[i][0]), k: 'x', bad: [qs(qadd(V[i][0], Q(1)))], ask: 'x1 à l’optimum', num: true, why: 'Coordonnée du meilleur sommet.' }),
      S((v) => `x_2 = ${v}.`, { v: qs(V[i][1]), k: 'y', bad: [qs(qadd(V[i][1], Q(1)))], ask: 'x2 à l’optimum', num: true, why: 'Coordonnée du meilleur sommet.' })
    ];
  });

  add({
    id: 'cplexs', titre: 'Lire une sortie CPLEX', theme: 'TP CPLEX', icon: 'chart', desc: 'Répondre à des questions avec display sensitivity obj et rhs.',
    gen() {
      const p = rnd(20, 60) * 10, up = p + rnd(2, 12) * 10, dn = p - rnd(2, 10) * 10, p2 = rnd(20, 90) * 10, rc = rnd(3, 25) * 10, R = rnd(10, 40) * 50, y = rnd(4, 60) * 0.5, rup = R + rnd(4, 12) * 50, rdn = R - rnd(2, 6) * 50, k = rnd(1, (rup - R) / 50) * 50, z = rnd(40, 400) * 100, less = Math.random() < 0.4, dv = less ? -rnd(1, (R - rdn) / 50) * 50 : k;
      const tb = (h, r) => `<div class="tab-wrap"><table class="tab-simplex"><tr>${h.map((x) => `<th>${x}</th>`).join('')}</tr>${r.map((l) => `<tr>${l.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</table></div>`;
      return {
        raw: { p, up, dn, p2, rc, R, y, rup, rdn, dv, z },
        prompt: `Maximisation, valeur optimale <span class="hl">${z}</span>.<div style="margin-top:0.5rem">display sensitivity obj</div>${tb(['Variable', 'Reduced Cost', 'Down', 'Current', 'Up'], [['x1', 'zero', dn, p, up], ['x2', '−' + rc, '−infinity', p2, p2 + rc]])}<div style="margin-top:0.5rem">display sensitivity rhs</div>${tb(['Constraint', 'Dual Price', 'Down', 'Current', 'Up'], [['c1', f(y), rdn, R, rup]])}`,
        fields: [{ k: 'lo', label: 'Prix minimal de x1 sans changer de plan', ph: 'nombre', num: true, tol: 0.001 }, { k: 'x2', label: 'Prix à partir duquel x2 devient intéressant', ph: 'nombre', num: true, tol: 0.001 }, { k: 'z', label: `Nouvelle valeur si c1 passe de ${R} à ${R + dv}`, ph: 'nombre', num: true, tol: 0.0005 }, { k: 'q', label: 'Quantité maximale à acheter en plus (c1)', ph: 'nombre', num: true, tol: 0.001 }, { k: 'pm', label: 'Prix maximal à payer par unité de c1', ph: 'nombre', num: true, tol: 0.001 }],
        expected: { lo: dn, x2: p2 + rc, z: z + y * dv, q: rup - R, pm: y }
      };
    }
  }, 'postopt', 'TP CPLEX', 'CPLEX donne tout dans deux tableaux. Le premier parle des prix de vente, le second des ressources. Il suffit de regarder la bonne ligne et la bonne colonne.',
  'Répondre aux questions économiques d’un TP.', ['Prix d’un produit fabriqué : intervalle Down à Up de sensitivity obj.', 'Produit non fabriqué : prix actuel + |coût réduit| (c’est son Up).', 'Ressource : variation de z = duale × variation, si on reste entre Down et Up de sensitivity rhs.', 'Prix maximal d’une unité de ressource : sa duale. Quantité : Up − Current.'], 'Pour une variable en base, le coût réduit est nul : il ne dit rien, il faut regarder la contrainte.',
  ({ p, up, dn, p2, rc, R, y, rup, dv, z }) => [
    S((v) => `x1 est en base (coût réduit nul). Son plan reste optimal de ${v} à ${up}.`, { v: dn, k: 'lo', bad: [up, p], ask: 'Prix minimal de x1', num: true, why: 'Colonne Down de sensitivity obj.' }),
    S((v) => `x2 est hors base, coût réduit −${rc} : il faut un prix de ${p2} + ${rc} = ${v}.`, { v: p2 + rc, k: 'x2', bad: [p2 - rc, rc], ask: 'Prix à partir duquel x2 est intéressant', num: true, why: 'Il faut compenser le coût réduit. C’est aussi la colonne Up.' }),
    S((v) => `c1 varie de ${f(dv)}, et on reste entre Down et Up : z varie de ${f(y)} × (${f(dv)}) = ${v}.`, { v: f(y * dv), bad: [f(-y * dv), f(dv)], ask: 'Variation de z', num: true, why: 'La duale est le gain par unité de ressource.' }),
    S((v) => `Nouvelle valeur : ${z} + (${f(y * dv)}) = ${v}.`, { v: f(z + y * dv), k: 'z', bad: [f(z - y * dv), f((z + y * dv) * 1.1)], ask: 'Nouvelle valeur de z', num: true, tol: 0.0005, why: 'Valable tant que la base ne change pas.' }),
    S((v) => `On peut acheter jusqu’à Up : ${rup} − ${R} = ${v} unités.`, { v: rup - R, k: 'q', bad: [rup, rup - R + 50], ask: 'Quantité maximale à acheter', num: true, why: 'Au-delà, la base change et la duale aussi.' }),
    S((v) => `Une unité rapporte ${f(y)} : on peut payer jusqu’à ${v}.`, { v: f(y), k: 'pm', bad: [f(y * 2), f(y + 10)], ask: 'Prix maximal par unité', num: true, why: 'Au-dessus de la duale, on perdrait de l’argent.' })
  ]);

  /* ---------- Algo ---------- */
  add({
    id: 'pdsc', titre: 'Primal-dual pour Set Cover', theme: 'Dualité', icon: 'target', desc: 'Faire monter les variables duales et acheter les ensembles serrés (avec poids).',
    gen() {
      for (;;) {
        const E = ['a', 'b', 'c', 'd', 'e'], sets = Array.from({ length: 4 }, () => shuffle5(E).slice(0, rnd(2, 3)).sort());
        if (new Set(sets.flat()).size < 5 || new Set(sets.map((s) => s.join(''))).size < 4) continue;
        const w = sets.map(() => rnd(2, 9)), y = Object.fromEntries(E.map((e) => [e, 0])), C = [], log = [];
        const rest = (i) => w[i] - sets[i].reduce((a, e) => a + y[e], 0);
        E.forEach((e) => {
          if (C.some((i) => sets[i].includes(e))) { log.push({ e, skip: true }); return; }
          const cand = sets.map((_, i) => i).filter((i) => sets[i].includes(e)), rs = cand.map((i) => [i, rest(i)]), up = Math.min(...rs.map((r) => r[1]));
          y[e] = up;
          const tight = cand.filter((i) => rest(i) === 0 && !C.includes(i));
          C.push(...tight); log.push({ e, up, rs, tight });
        });
        if (log.some((l) => l.up === 0)) continue;
        const cost = C.reduce((a, i) => a + w[i], 0), sy = E.reduce((a, e) => a + y[e], 0), seq = [...C].sort((a, b) => a - b).map((i) => 'S' + (i + 1)).join(',');
        return {
          raw: { E, sets, w, y, C, log, cost, sy, seq },
          prompt: `Éléments a à e, traités dans l’ordre. Un ensemble est serré quand la somme des y de ses éléments atteint son poids.${mini(sets.map((s, i) => [`S${i + 1} = { ${s.join(', ')} }`, `poids ${w[i]}`]))}`,
          fields: [{ k: 'c', label: 'Ensembles choisis (ordre des indices)', ph: 'ex. S1,S3' }, { k: 'w', label: 'Poids total', ph: 'nombre' }, { k: 'y', label: 'Somme des y', ph: 'nombre' }],
          expected: { c: seq, w: String(cost), y: String(sy) }
        };
      }
    }
  }, 'dual', 'Primal-dual', 'Chaque élément non couvert met de l’argent dans une cagnotte, jusqu’à pouvoir payer un ensemble qui le contient. La somme payée est une borne inférieure de l’optimum.',
  'Dérouler l’algorithme primal-dual.', ['Prends le premier élément e non couvert.', 'Augmente y_e jusqu’à ce qu’un ensemble contenant e soit serré.', 'Ajoute tous les ensembles qui viennent de devenir serrés.', 'Recommence. Coût ≤ f × Σ y.'], 'Le reste d’un ensemble tient compte des y déjà payés par ses autres éléments.',
  ({ E, sets, w, C, log, cost, sy, seq }) => [...log.flatMap((l) => (l.skip ? [S(`${l.e} est déjà couvert : y_${l.e} = 0.`, { why: 'On n’augmente que les éléments non couverts.' })] : [
    S((v) => `${l.e} : restes ${l.rs.map(([i, r]) => `S${i + 1} : ${r}`).join(', ')}. On monte y_${l.e} à ${v}.`, { v: l.up, bad: [l.up + 1, l.up + 2], ask: `Valeur de y_${l.e}`, why: 'On s’arrête au premier ensemble serré, pour que y reste réalisable.' }),
    S((v) => `Ensembles serrés ajoutés : ${v}.`, { v: l.tight.map((i) => 'S' + (i + 1)).join(','), bad: sets.map((_, i) => 'S' + (i + 1)), ask: `Ensembles serrés grâce à ${l.e}`, why: 'Tous ceux dont le reste est tombé à 0.' })
  ])),
  S((v) => `Ensembles choisis : ${v}.`, { v: seq, k: 'c', bad: ['S1,S2,S3,S4', 'S1,S4'], ask: 'Ensembles choisis', why: 'On s’arrête quand tout est couvert.' }),
  S((v) => `Poids : ${C.map((i) => w[i]).join(' + ')} = ${v}.`, { v: cost, k: 'w', bad: nb(cost), ask: 'Poids total', why: 'Somme des poids choisis.' }),
  S((v) => `Σ y = ${v}.`, { v: sy, k: 'y', bad: nb(sy), ask: 'Somme des y', why: 'C’est une borne inférieure de OPT, par dualité faible.' })]);
  function shuffle5(a) { return [...a].sort(() => Math.random() - 0.5); }

  add({
    id: 'seuil', titre: 'Arrondi par seuil', theme: 'Arrondi LP', icon: 'check', desc: 'Calculer f, garder les ensembles au-dessus du seuil, borner le coût.',
    gen() {
      const XV = [Q(0), Q(1, 4), Q(1, 3), Q(1, 2), Q(2, 3), Q(1)];
      for (;;) {
        const sets = Array.from({ length: 5 }, () => shuffle5([1, 2, 3, 4, 5, 6]).slice(0, rnd(2, 4)).sort()), fr = [1, 2, 3, 4, 5, 6].map((e) => sets.filter((s) => s.includes(e)).length), F = Math.max(...fr);
        if (Math.min(...fr) < 1 || F < 2 || F > 3) continue;
        const x = sets.map(() => pick(XV));
        if ([1, 2, 3, 4, 5, 6].some((e) => sets.reduce((a, s, i) => a + (s.includes(e) ? qv(x[i]) : 0), 0) < 1 - 1e-9)) continue;
        const keep = x.map((v, i) => (qv(v) >= 1 / F - 1e-9 ? i : -1)).filter((i) => i >= 0), lp = x.reduce((a, v) => qadd(a, v), Q(0));
        if (keep.length === 5) continue;
        return {
          raw: { sets, fr, F, x, keep, lp },
          prompt: `Set Cover, U = {1..6}, solution optimale x* du LP :${mini(sets.map((s, i) => [`S${i + 1} = { ${s.join(', ')} }`, `x* = ${qs(x[i])}`]))}`,
          fields: [{ k: 'f', label: 'Fréquence f', ph: 'nombre' }, { k: 'c', label: 'Ensembles gardés', ph: 'ex. S1,S3' }, { k: 'n', label: 'Coût de la solution', ph: 'nombre' }, { k: 'b', label: 'Borne f × OPT_LP', ph: 'nombre', num: true, tol: 0.005, disp: qs(qmul(Q(F), lp)) }],
          expected: { f: String(F), c: keep.map((i) => 'S' + (i + 1)).join(','), n: String(keep.length), b: F * qv(lp) }
        };
      }
    }
  }, 'lp', 'Arrondi LP', 'Le LP prend des morceaux d’ensembles. On garde les gros morceaux : chaque élément en a forcément un, puisque ses f morceaux au plus font au moins 1.',
  'Arrondir une solution fractionnaire.', ['f = le plus grand nombre d’ensembles contenant un même élément.', 'Garde S si x_S* ≥ 1/f.', 'Coût = nombre d’ensembles gardés.', 'Garantie : coût ≤ f × Σ x*.'], 'Le seuil est 1/f, pas 1/2 : il dépend de l’instance.',
  ({ sets, fr, F, x, keep, lp }) => [
    S((v) => `Fréquences des éléments 1 à 6 : ${fr.join(', ')}. Le maximum : f = ${v}.`, { v: F, k: 'f', bad: nb(F), ask: 'f', why: 'On compte dans combien d’ensembles est chaque élément.' }),
    ...sets.map((_, i) => S((v) => `S${i + 1} : ${qs(x[i])} ${qv(x[i]) >= 1 / F - 1e-9 ? '≥' : '<'} 1/${F}. Gardé ? ${v}.`, { v: keep.includes(i) ? 'oui' : 'non', bad: [keep.includes(i) ? 'non' : 'oui'], opt: ['oui', 'non'], ask: `S${i + 1} (x* = ${qs(x[i])}) est-il gardé, avec f = ${F} ?`, why: 'On compare au seuil 1/f.' })),
    S((v) => `Solution : ${v}.`, { v: keep.map((i) => 'S' + (i + 1)).join(','), k: 'c', bad: ['S1,S2,S3,S4,S5', 'S2'], ask: 'Ensembles gardés', why: 'Elle couvre tout : chaque élément a un ensemble d’au moins 1/f.' }),
    S((v) => `Coût : ${v} ensembles.`, { v: keep.length, k: 'n', bad: nb(keep.length), ask: 'Coût', why: 'Chaque ensemble coûte 1.' }),
    S((v) => `OPT_{LP} = ${qs(lp)}, donc la borne vaut ${F} × ${qs(lp)} = ${v}.`, { v: qs(qmul(Q(F), lp)), k: 'b', bad: [qs(qadd(qmul(Q(F), lp), Q(1))), qs(qadd(lp, Q(F + 4)))], ask: 'f × OPT_LP', num: true, why: 'Pour S gardé : 1 ≤ f x_S*.' })
  ]);

  add({
    id: 'etats', titre: 'Sac à dos : méthode des états', theme: 'Programmation dynamique', icon: 'layers', desc: 'Dérouler les états [utilité, volume] en gardant le meilleur par volume.',
    gen() {
      const its = Array.from({ length: 3 }, () => ({ w: rnd(3, 12), v: rnd(2, 6) })), V = rnd(7, 11);
      const E = [[[0, 0]]], info = [];
      its.forEach((o) => {
        const m = new Map(); let cr = 0, dom = 0;
        const put = ([u, v]) => { if (m.has(v)) { dom++; if (m.get(v) >= u) return; } m.set(v, u); };
        E[E.length - 1].forEach(([u, v]) => { put([u, v]); cr++; if (v + o.v <= V) { put([u + o.w, v + o.v]); cr++; } });
        info.push({ cr, dom }); E.push([...m].map(([v, u]) => [u, v]).sort((a, b) => a[1] - b[1]));
      });
      const last = E[3], opt = Math.max(...last.map((s) => s[0]));
      return {
        raw: { its, V, E, info, opt },
        prompt: `Vmax = <span class="hl">${V}</span>. État [utilité, volume], E0 = {[0, 0]}. On garde un seul état par volume, le plus utile.${mini(its.map((o, i) => [`Objet ${i + 1}`, `utilité ${o.w}, volume ${o.v}`]))}`,
        fields: [{ k: 'n2', label: 'Nombre d’états dans E2', ph: 'nombre' }, { k: 'n3', label: 'Nombre d’états dans E3', ph: 'nombre' }, { k: 'o', label: 'Valeur optimale', ph: 'nombre' }],
        expected: { n2: String(E[2].length), n3: String(last.length), o: String(opt) }
      };
    }
  }, 'progdyn', null, 'Au lieu de remplir tout le tableau, on garde seulement les situations atteignables. Deux situations de même volume : la moins utile est oubliée.',
  'Dérouler la méthode des états.', ['Chaque état donne deux états : sans l’objet, et avec l’objet si le volume tient.', 'Pour un même volume, garde la plus grande utilité.', 'Réponse : la plus grande utilité du dernier ensemble.'], 'La dominance compare des états de même volume.',
  ({ its, V, E, info, opt }) => [...its.flatMap((o, i) => [
    S((v) => `Objet ${i + 1} (utilité ${o.w}, volume ${o.v}) : on crée ${v} états avant dominance.`, { v: info[i].cr, bad: nb(info[i].cr), ask: `États créés avec l’objet ${i + 1}, avant dominance`, why: `Chaque état, plus chaque état où le volume + ${o.v} ne dépasse pas ${V}.` }),
    S((v) => `Après dominance, E${i + 1} a ${v} états : ${E[i + 1].map(([u, w]) => `[${u}, ${w}]`).join(', ')}.`, { v: E[i + 1].length, ...(i ? { k: 'n' + (i + 1) } : {}), bad: nb(E[i + 1].length), ask: `Nombre d’états dans E${i + 1}`, why: info[i].dom ? 'On garde un seul état par volume.' : 'Aucun volume en double ici.' })
  ]), S((v) => `Plus grande utilité de E3 : ${v}.`, { v: opt, k: 'o', bad: nb(opt), ask: 'Valeur optimale', why: 'Tous les états respectent Vmax.' })]);

  add({
    id: 'elag', titre: 'Élagage d’états', theme: 'Schémas', icon: 'calc', desc: 'Pas δ, nombre de zones et zone d’un état pour P2 || Cmax.',
    gen() {
      const n = pick([4, 5, 6, 8]), eps = pick([0.5, 1, 0.25]), dl = pick([1, 2, 3]), L = (2 * n * dl) / eps;
      const pt = () => [rnd(0, Math.floor(L / dl / 4)) * dl + 0.5 * dl, rnd(0, Math.floor(L / dl / 4)) * dl + 0.5 * dl], a = pt(), same = Math.random() < 0.5, b = same ? a.map((v) => v + 0.3 * dl) : [a[0] + dl * rnd(1, 2), a[1]];
      return {
        raw: { n, eps, dl, L, a, b, same },
        prompt: `P2 || Cmax avec <span class="hl">n = ${n}</span> tâches, <span class="hl">L = ${L}</span>, <span class="hl">ε = ${f(eps)}</span>. Zones carrées de côté δ. États [${a.map((v) => f(v)).join(' ; ')}] et [${b.map((v) => f(v)).join(' ; ')}].`,
        fields: [{ k: 'd', label: 'δ', ph: 'nombre', num: true, tol: 0.005 }, { k: 'z', label: 'Zones par axe (L / δ)', ph: 'nombre', num: true, tol: 0.005 }, { k: 'm', label: 'Même zone ?', type: 'choice', options: ['oui', 'non'] }, { k: 'e', label: 'Erreur cumulée au plus (nδ)', ph: 'nombre', num: true, tol: 0.005 }],
        expected: { d: dl, z: L / dl, m: same ? 'oui' : 'non', e: n * dl }
      };
    }
  }, 'schemas', 'Schémas', 'Deux situations presque identiques mènent à des résultats presque identiques : on n’en garde qu’une par petite zone. Chaque étape fait perdre au plus δ.',
  'Régler la taille des zones.', ['δ = εL / (2n).', 'Zones par axe : L / δ = 2n / ε.', 'Deux états sont dans la même zone si leurs deux charges tombent dans les mêmes intervalles de longueur δ.', 'Erreur totale : nδ = εL/2 ≤ ε OPT.'], 'Il faut la même zone sur les deux machines, pas sur une seule.',
  ({ n, eps, dl, L, a, b, same }) => [
    S((v) => `δ = εL / (2n) = ${f(eps)} × ${L} / ${2 * n} = ${v}.`, { v: f(dl), k: 'd', bad: [f(dl * 2), f(dl * n)], ask: 'δ', num: true, why: 'n étapes de perte δ doivent faire au plus εL/2.' }),
    S((v) => `Zones par axe : ${L} / ${f(dl)} = ${v}.`, { v: f(L / dl), k: 'z', bad: [f(L / dl / 2), f((L / dl) * 2)], ask: 'Zones par axe', num: true, why: 'C’est 2n/ε : polynomial en n et 1/ε.' }),
    S((v) => `Premier état : zone (${v} ; ${Math.floor(a[1] / dl)}).`, { v: Math.floor(a[0] / dl), bad: nb(Math.floor(a[0] / dl)), ask: `Numéro de zone de ${f(a[0])} (partie entière de ${f(a[0])} / ${f(dl)})`, why: 'On divise par δ et on prend la partie entière.' }),
    S((v) => `Second état : zone (${Math.floor(b[0] / dl)} ; ${Math.floor(b[1] / dl)}). Même zone ? ${v}.`, { v: same ? 'oui' : 'non', k: 'm', bad: [same ? 'non' : 'oui'], opt: ['oui', 'non'], ask: 'Même zone ?', why: same ? 'On garde seulement celui de plus petit ℓ_1.' : 'Ils sont gardés tous les deux.' }),
    S((v) => `Erreur cumulée : n × δ = ${n} × ${f(dl)} = ${v}.`, { v: f(n * dl), k: 'e', bad: [f(dl), f(n * dl * 2)], ask: 'nδ', num: true, why: 'Au plus δ par tâche placée. Et nδ = εL/2 ≤ ε OPT.' })
  ]);

  add({
    id: 'treedec', titre: 'Décomposition jolie', theme: 'Baker', icon: 'layers', desc: 'Calculer c[t, S] pour un nœud d’introduction, d’oubli et de jointure.',
    gen() {
      const a = rnd(0, 5), adj = Math.random() < 0.4, p = rnd(1, 6), q = rnd(1, 6), r = rnd(2, 6), t = rnd(2, 6), s = rnd(0, 2);
      return {
        raw: { a, adj, p, q, r, t, s },
        prompt: `Stable maximum, programmation dynamique sur une décomposition jolie.${mini([['Introduction de v', `v ∈ S, c[t′, S sans v] = ${a}, ${adj ? 'S contient un voisin de v' : 'S ne contient aucun voisin de v'}`], ['Oubli de v', `c[t′, S] = ${p}, c[t′, S avec v] = ${q}`], ['Jointure', `c[t1, S] = ${r}, c[t2, S] = ${t}, |S| = ${s}`]])}`,
        fields: [{ k: 'i', label: 'Introduction : c[t, S]', type: 'choice', options: [String(a), String(a + 1), '−∞'] }, { k: 'o', label: 'Oubli : c[t, S]', ph: 'nombre' }, { k: 'j', label: 'Jointure : c[t, S]', ph: 'nombre' }],
        expected: { i: adj ? '−∞' : String(a + 1), o: String(Math.max(p, q)), j: String(r + t - s) }
      };
    }
  }, 'baker', null, 'On parcourt l’arbre des sacs en ajoutant, oubliant ou fusionnant. Dans chaque cas une petite règle dit comment mettre à jour le meilleur stable.',
  'Appliquer les règles de la décomposition jolie.', ['Feuille : c[t, ∅] = 0.', 'Introduction de v : v ∉ S recopie ; v ∈ S avec un voisin dans S donne −∞ ; sinon c[t′, S sans v] + 1.', 'Oubli de v : le maximum des deux cas, avec et sans v.', 'Jointure : somme moins |S|.'], 'À la jointure, les sommets de S sont dans les deux branches : on les retire une fois.',
  ({ a, adj, p, q, r, t, s }) => [
    S((v) => `Introduction : ${adj ? 'un voisin de v est déjà dans S, ce n’est pas un stable' : `v s’ajoute, ${a} + 1`}. c = ${v}.`, { v: adj ? '−∞' : a + 1, k: 'i', bad: others(adj ? '−∞' : String(a + 1), [String(a), String(a + 1), '−∞']), opt: [String(a), String(a + 1), '−∞'], ask: 'Introduction de v, v dans S', why: 'On vérifie d’abord que S reste un stable.' }),
    S((v) => `Oubli : max(${p}, ${q}) = ${v}.`, { v: Math.max(p, q), k: 'o', bad: [p + q, Math.max(p, q) + 1], ask: 'Oubli de v', why: 'v quitte le sac : on garde le meilleur des deux choix.' }),
    S((v) => `Jointure : ${r} + ${t} − ${s} = ${v}.`, { v: r + t - s, k: 'j', bad: [r + t - s + 1, Math.max(r, t) === r + t - s ? r + t + 2 : Math.max(r, t)], ask: 'Jointure', why: 'S est compté dans chaque branche.' })
  ]);

  /* ---------- Réseaux : les TD qui n'avaient pas de calcul ---------- */
  const bits7 = (c) => c.charCodeAt(0).toString(2).padStart(7, '0');
  const ones = (s) => [...s].filter((x) => x === '1').length;
  const par = (n, mode) => (mode === 'pair' ? n % 2 : 1 - (n % 2));
  add({
    id: 'parite', titre: 'Parité VRC et LRC', theme: 'Couche liaison', icon: 'check', desc: 'Bit de parité par caractère (VRC) et par colonne (LRC), en pair ou impair.',
    gen(d) {
      const n = d === 0 ? 3 : d === 2 ? 5 : 4, L = 'BCDEFGHIJKLMNOPRSTUVabcdefghijklmnoprstuvwxyz';
      const w = Array.from({ length: n }, () => pick([...L])), t = rnd(0, n - 1), vp = pick(['pair', 'impair']), lp = d === 0 ? vp : pick(['pair', 'impair']);
      const b = w.map(bits7), cols = Array.from({ length: 7 }, (_, j) => b.filter((x) => x[j] === '1').length);
      return {
        raw: { w, t, vp, lp, b, cols },
        prompt: `On transmet <span class="hl">« ${w.join('')} »</span> en ASCII sur 7 bits.${mini(w.map((c, i) => [c, `${c.charCodeAt(0).toString(16).toUpperCase()}h = ${b[i]}`]))}Bit VRC <span class="hl">${vp}</span> ajouté à droite de chaque caractère. LRC <span class="hl">${lp}</span> calculé sur les 7 colonnes de données.`,
        fields: [{ k: 'v', label: `Mot transmis pour « ${w[t]} » (8 bits)`, ph: '8 bits' }, { k: 'l', label: `LRC ${lp} (7 bits)`, ph: '7 bits' }],
        expected: { v: b[t] + par(ones(b[t]), vp), l: cols.map((c) => par(c, lp)).join('') }
      };
    }
  }, 'liaison', 'Détection', 'Un bit de parité complète un groupe de bits pour que le nombre total de 1 soit pair (ou impair). Le VRC le fait pour chaque caractère, le LRC pour chaque colonne.',
  'Ajouter le bon bit de parité par ligne et par colonne.', ['VRC : compte les 1 du caractère. En parité paire, ajoute 1 si ce nombre est impair, sinon 0. En impaire, c’est l’inverse.', 'LRC : écris les caractères les uns sous les autres et compte les 1 de chaque colonne.', 'Applique la même règle à chaque colonne : un bit par colonne.'], 'Le bit de parité paire n’est pas « 1 si pair » : il rend le total pair, donc il vaut 1 quand le compte est impair.',
  ({ w, t, vp, lp, b, cols }) => {
    const o = ones(b[t]), v = par(o, vp), l = cols.map((c) => par(c, lp)).join('');
    const why = (mode) => (mode === 'pair' ? 'Parité paire : le total de 1, bit compris, doit être pair.' : 'Parité impaire : le total de 1, bit compris, doit être impair.');
    return [
      S((x) => `« ${w[t]} » = ${b[t]} contient ${x} bit(s) à 1.`, { v: o, bad: nb(o), ask: `Nombre de 1 dans « ${w[t]} »`, why: 'Compte les 1 un par un.', d: [`On lit ${b[t]} chiffre par chiffre et on compte les 1 : ${[...b[t]].map((c, i) => (c === '1' ? `position ${i + 1}` : '')).filter(Boolean).join(', ') || 'aucun'}. Total : ${o}.`] }),
      S((x) => `VRC ${vp} : ${o} est ${o % 2 ? 'impair' : 'pair'}, le bit vaut ${x}.`, { v, bad: [1 - v], ask: `Bit VRC de « ${w[t]} »`, why: why(vp), d: [`${o} + bit doit être ${vp}. Avec 0 : ${o}, ${o % 2 ? 'impair' : 'pair'}. Avec 1 : ${o + 1}, ${(o + 1) % 2 ? 'impair' : 'pair'}. On garde celui qui donne un total ${vp}, donc ${v}.`] }),
      S((x) => `Mot transmis : les 7 bits suivis du VRC, ${x}.`, { v: b[t] + v, k: 'v', bad: [b[t] + (1 - v), v + b[t]], ask: 'Mot transmis', why: 'Le bit VRC est ajouté à droite.' }),
      S((x) => `Nombre de 1 par colonne : ${cols.join(', ')}. LRC ${lp} : ${x}.`, { v: l, k: 'l', bad: [cols.map((c) => 1 - par(c, lp)).join(''), cols.map((c) => (c % 2 ? 0 : 1)).join('') === l ? cols.map((c) => c % 2).join('') : cols.map((c) => (c % 2 ? 0 : 1)).join('')], ask: 'LRC', why: why(lp),
        b: T(['Colonne', '1', '2', '3', '4', '5', '6', '7'], [...w.map((c, i) => [c, ...b[i]]), ['Nombre de 1', ...cols], ['LRC', ...l]]),
        d: [`On écrit les caractères les uns sous les autres, puis chaque colonne est traitée comme un mot : on compte ses 1 et on ajoute le bit qui rend le total ${lp}.`, `Exemple, colonne 1 : ${cols[0]} bit(s) à 1, ${cols[0] % 2 ? 'impair' : 'pair'}, donc le bit LRC vaut ${l[0]}.`] })
    ];
  });

  add({
    id: 'token', titre: 'Token Ring', theme: 'Couche liaison', icon: 'rotate', desc: 'Temps d’attente maximal du jeton et débit utile par station.',
    gen() {
      const N = pick([10, 20, 25, 40, 50]), dm = pick([20, 50, 100]), D = pick([4, 16]), T0 = pick([1, 2, 5, 10]);
      const tour = (N * dm) / 200, hold = T0 + tour / 1000, wait = (N - 1) * hold + tour / 1000, cyc = N * hold + tour / 1000, bits = D * 1000 * T0, st = bits / cyc;
      return {
        raw: { N, dm, D, T0, tour, hold, wait, cyc, bits, st },
        prompt: `Anneau Token Ring à <span class="hl">${D} Mbit/s</span>, <span class="hl">${N} stations</span> espacées de <span class="hl">${dm} m</span>, propagation 200 m/µs. Une station garde le jeton <span class="hl">${T0} ms</span> pour émettre, puis attend le retour de sa trame avant de le libérer (libération retardée). Jeton et traitements négligeables.`,
        fields: [{ k: 'tour', label: 'Temps d’un tour d’anneau (µs)', ph: 'µs', num: true }, { k: 'wait', label: 'Attente maximale du jeton (ms)', ph: 'ms', num: true }, { k: 'st', label: 'Débit utile d’une station (kbit/s)', ph: 'kbit/s', num: true }],
        expected: { tour, wait, st }
      };
    }
  }, 'liaison', 'Performance', 'Le jeton fait le tour : chaque station le garde le temps d’émettre, plus le temps que sa trame revienne. Dans le pire cas, toutes les autres passent avant toi.',
  'Calculer l’attente du jeton et le débit de chacun.', ['Tour d’anneau : longueur totale / vitesse.', 'Une station garde le jeton : temps d’émission + un tour (libération retardée).', 'Attente maximale : (N − 1) stations × ce temps, plus un tour pour que le jeton arrive.', 'Débit d’une station : bits émis pendant un cycle / durée du cycle (N stations + un tour).'], 'Avec la libération retardée, chaque station ajoute un tour d’anneau à son temps de possession.',
  ({ N, dm, D, T0, tour, hold, wait, cyc, bits, st }) => [
    S((v) => `Longueur : ${N} × ${dm} = ${N * dm} m. Tour : ${N * dm} / 200 = ${v} µs.`, { v: f(tour), k: 'tour', num: true, bad: [f(tour * 2), f(N * dm / 2000)], ask: 'Tour d’anneau (µs)', why: 'Temps = distance / vitesse, avec 200 m par µs.' }),
    S((v) => `Possession du jeton : ${T0} ms + ${f(tour / 1000, 4)} ms = ${v} ms.`, { v: f(hold, 4), num: true, bad: [T0, f(T0 + 2 * tour / 1000, 4)], ask: 'Temps de possession (ms)', why: 'Libération retardée : on attend que la trame ait fait le tour.', d: ['La station émet pendant le temps permis, puis attend que le dernier bit revienne après un tour complet. Le tour est en µs : on divise par 1000 pour l’avoir en ms.'] }),
    S((v) => `Pire cas : les ${N - 1} autres passent avant, puis le jeton fait un tour. ${N - 1} × ${f(hold, 4)} + ${f(tour / 1000, 4)} = ${v} ms.`, { v: f(wait, 3), k: 'wait', num: true, bad: [f(N * hold, 3), f((N - 1) * T0, 3) === f(wait, 3) ? f(N * T0, 3) : f((N - 1) * T0, 3)], ask: 'Attente maximale (ms)', why: 'Toutes les autres stations émettent avant toi.', d: [`Tu viens de rendre le jeton : il doit passer par les ${N - 1} autres stations, qui le gardent chacune ${f(hold, 4)} ms, et parcourir l’anneau pour revenir.`] }),
    S((v) => `Cycle complet : ${N} × ${f(hold, 4)} + ${f(tour / 1000, 4)} = ${v} ms.`, { v: f(cyc, 3), num: true, bad: [f(wait, 3), f(N * T0, 3) === f(cyc, 3) ? f(cyc + T0, 3) : f(N * T0, 3)], ask: 'Durée d’un cycle (ms)', why: 'Chaque station a la parole une fois par cycle.' }),
    S((v) => `Par cycle, une station envoie ${D} Mbit/s × ${T0} ms = ${bits} bits. Débit : ${bits} bits / ${f(cyc, 3)} ms = ${v} kbit/s (des bits par ms sont des kbit/s).`, { v: f(st, 2), k: 'st', num: true, bad: [f(D * 1000 / N * 2, 2), f(D * 1000, 2)], ask: 'Débit utile d’une station (kbit/s)', why: 'Ce qu’elle envoie divisé par le temps entre deux prises du jeton.', d: [`Un débit, c’est des bits par seconde. La station n’émet que ${T0} ms par cycle, et un cycle dure ${f(cyc, 3)} ms. On divise donc les bits envoyés pendant un cycle par la durée du cycle, en secondes.`, `Contrôle : ${N} stations × ${f(st, 1)} kbit/s ≈ ${f(N * st / 1000, 3)} Mbit/s, un peu moins que ${D} Mbit/s car le jeton perd un peu de temps à tourner.`] })
  ]);

  add({
    id: 'half', titre: 'Half-duplex en alternance', theme: 'Couche physique', icon: 'timer', desc: 'Deux nœuds parlent chacun leur tour : cycle et débit utile.',
    gen() {
      const dist = pick([10, 50, 100, 200, 500]), rate = pick([10, 100, 1000]), bloc = pick([1000, 10000, 50000]);
      const tt = bloc / rate, tp = dist * 5, cyc = 2 * (tt + tp), du = bloc / cyc;
      return {
        raw: { dist, rate, bloc, tt, tp, cyc, du },
        prompt: `Canal half-duplex de <span class="hl">${dist} km</span> à <span class="hl">${rate} Mbit/s</span>, propagation 200 000 km/s. A envoie un bloc de <span class="hl">${bloc} bits</span> ; B n’envoie le sien qu’après avoir tout reçu, puis A recommence, et ainsi de suite.`,
        fields: [{ k: 'tt', label: 'Émission d’un bloc (µs)', ph: 'µs', num: true }, { k: 'tp', label: 'Propagation (µs)', ph: 'µs', num: true }, { k: 'cyc', label: 'Durée d’un cycle (µs)', ph: 'µs', num: true }, { k: 'du', label: 'Débit utile de A (Mbit/s)', ph: 'Mbit/s', num: true }],
        expected: { tt, tp, cyc, du }
      };
    }
  }, 'physique', 'Performance', 'Chacun attend que le bloc de l’autre soit arrivé en entier : un cycle contient deux émissions et deux propagations.',
  'Trouver le débit réel quand on parle chacun son tour.', ['Émission : taille / débit.', 'Propagation : distance / vitesse.', 'Cycle : émission de A + propagation + émission de B + propagation.', 'Débit utile : un bloc par cycle, donc taille / cycle.'], 'Ne compte pas une seule propagation : le bloc de B doit aussi traverser le canal avant que A reparte.',
  ({ dist, rate, bloc, tt, tp, cyc, du }) => [
    S((v) => `Émission : ${bloc} / ${rate} × 10^6 = ${v} µs.`, { v: f(tt), k: 'tt', num: true, bad: [f(tt * 8), f(tt / 1000)], ask: 'Émission (µs)', why: 'Des bits divisés par des Mbit/s donnent des µs.', d: [`${rate} Mbit/s, c’est ${rate} bits par µs. ${bloc} bits prennent donc ${bloc} / ${rate} = ${f(tt)} µs.`] }),
    S((v) => `Propagation : ${dist} / 200 000 s = ${v} µs.`, { v: f(tp), k: 'tp', num: true, bad: [f(tp / 1000), f(tp * 2)], ask: 'Propagation (µs)', why: '200 000 km/s = 0,2 km par µs.', d: [`En 1 µs, le signal parcourt 0,2 km. Pour ${dist} km : ${dist} / 0,2 = ${f(tp)} µs.`] }),
    S((v) => `Cycle : ${f(tt)} + ${f(tp)} + ${f(tt)} + ${f(tp)} = ${v} µs.`, { v: f(cyc), k: 'cyc', num: true, bad: [f(tt + tp), f(2 * tt + tp)], ask: 'Cycle (µs)', why: 'A émet, son bloc se propage, B émet, son bloc se propage.' }),
    S((v) => `A envoie ${bloc} bits par cycle : ${bloc} / ${f(cyc)} = ${v} Mbit/s.`, { v: f(du, 3), k: 'du', num: true, bad: [rate, f(bloc / (tt + tp), 3)], ask: 'Débit utile (Mbit/s)', why: 'Des bits par µs, ce sont des Mbit/s.', d: [`Sur ${rate} Mbit/s disponibles, A n’en utilise que ${f(du, 3)} : ${f(du / rate * 100, 1)} %. Le reste du temps, le canal attend la propagation ou sert à B.`] })
  ]);

  add({
    id: 'fifo', titre: 'Store-and-forward et file FIFO', theme: 'Couche réseau', icon: 'layers', desc: 'Trois paquets passent par un routeur : quand arrivent leur premier et leur dernier bit ?',
    gen() {
      let p;
      do {
        p = ['A', 'B', 'C'].map((n) => { const s = pick([10000, 20000, 50000, 100000]), r = pick([1, 2, 5, 10, 50]); return { n, s, r, a: s / r / 1000 }; });
      } while (new Set(p.map((x) => x.a)).size < 3);
      const R = pick([5, 10, 20]);
      const o = [...p].sort((x, y) => x.a - y.a);
      let end = 0;
      o.forEach((x) => { x.st = Math.max(x.a, end); x.dur = x.s / R / 1000; x.end = x.st + x.dur; x.wt = x.st - x.a; end = x.end; });
      return {
        raw: { p, R, o },
        prompt: `À t = 0, trois hôtes envoient chacun un paquet vers E à travers le routeur D (store-and-forward, file de sortie FIFO, propagation et traitement nuls).${mini(p.map((x) => [`${x.n} → D`, `${x.s} bits à ${x.r} Mbit/s`]))}Lien de sortie D → E : <span class="hl">${R} Mbit/s</span>.`,
        fields: p.flatMap((x) => [{ k: x.n + '1', label: `${x.n} : premier bit en E (ms)`, ph: 'ms', num: true }, { k: x.n + '2', label: `${x.n} : dernier bit en E (ms)`, ph: 'ms', num: true }]),
        expected: Object.fromEntries(p.flatMap((x) => [[x.n + '1', x.st], [x.n + '2', x.end]]))
      };
    }
  }, 'reseau', 'Performance', 'Le routeur attend d’avoir tout le paquet avant de le renvoyer, et il les renvoie un par un, dans l’ordre d’arrivée.',
  'Construire la chronologie du lien de sortie.', ['Arrivée complète en D : taille / débit du lien d’entrée.', 'Classe les paquets par arrivée : c’est l’ordre FIFO.', 'Chaque paquet part quand il est arrivé et que le lien est libre : départ = max(arrivée, fin du précédent).', 'Dernier bit : départ + taille / débit de sortie. Propagation nulle : un bit arrive en E quand D l’émet.'], 'Un paquet arrivé peut attendre : le lien est peut-être encore occupé par le précédent.',
  ({ R, o }) => [
    ...o.map((x) => S((v) => `${x.n} est reçu en entier par D à ${x.s} / ${x.r} Mbit/s = ${v} ms.`, { v: f(x.a), num: true, bad: [f(x.a * 8), f(x.s / R / 1000)], ask: `Arrivée complète de ${x.n} en D (ms)`, why: 'Store-and-forward : il faut tout le paquet.' })),
    S((v) => `Ordre FIFO : ${v}.`, { v: o.map((x) => x.n).join(','), bad: [[...o].reverse().map((x) => x.n).join(','), 'A,B,C' === o.map((x) => x.n).join(',') ? 'C,A,B' : 'A,B,C'], ask: 'Ordre de passage', why: 'Premier arrivé, premier servi.' }),
    ...o.flatMap((x, i) => [
      S((v) => `${x.n} : arrivé à ${f(x.a)} ms, ${i && x.wt ? `le lien est occupé jusqu’à ${f(x.st)} ms (attente ${f(x.wt)} ms)` : 'le lien est libre'}. Premier bit en E : ${v} ms.`, { v: f(x.st), k: x.n + '1', num: true, bad: [f(x.a) === f(x.st) ? f(x.st + x.dur) : f(x.a), f(x.st + 1)], ask: `${x.n} : premier bit en E`, why: 'Départ = le plus tard entre son arrivée et la fin du paquet précédent.' }),
      S((v) => `${x.n} : ${x.s} / ${R} Mbit/s = ${f(x.dur)} ms d’émission, dernier bit à ${f(x.st)} + ${f(x.dur)} = ${v} ms.`, { v: f(x.end), k: x.n + '2', num: true, bad: [f(x.a + x.dur) === f(x.end) ? f(x.end + x.a) : f(x.a + x.dur), f(x.st + x.s / x.r / 1000)], ask: `${x.n} : dernier bit en E`, why: 'On émet au débit du lien de sortie.' })
    ])
  ]);

  add({
    id: 'nat', titre: 'NAT/PAT', theme: 'Couche réseau', icon: 'arrowR', desc: 'Table de traduction : port externe de chaque connexion, réponse entrante, redirection de port.',
    gen(d) {
      const pub = `203.0.113.${rnd(2, 250)}`, base = pick([40000, 50000, 61000]), n = d === 0 ? 2 : 3, sp = pick([53000, 50123, 49152]);
      const h = Array.from({ length: n }, (_, i) => ({ n: 'ABC'[i], ip: `10.0.0.${10 + i * rnd(1, 9)}`, port: Math.random() < 0.6 ? sp : rnd(49152, 65000) }));
      const ord = [...h].sort(() => Math.random() - 0.5);
      ord.forEach((x, i) => { x.ext = base + i; });
      const q = pick(h), r = pick(h), fp = pick([8080, 8443, 2222]), srv = `10.0.0.${rnd(50, 99)}`, sport = fp === 2222 ? 22 : fp === 8080 ? 80 : 443;
      return {
        raw: { pub, base, h, ord, q, r, fp, srv, sport },
        prompt: `Routeur NAT d’adresse publique <span class="mono hl">${pub}</span>, ports externes attribués à partir de <span class="hl">${base}</span>, dans l’ordre des connexions. Ces hôtes ouvrent une connexion TCP vers 198.51.100.20:443, dans cet ordre :${mini(ord.map((x) => [`${x.n} = ${x.ip}:${x.port}`, '']))}Redirection configurée : <span class="mono">${pub}:${fp} → ${srv}:${sport}</span>.`,
        fields: [{ k: 'p', label: `Port externe de ${q.n}`, ph: 'port' }, { k: 'r', label: `Une réponse arrive sur ${pub}:${r.ext}. Remise à (ip:port)`, ph: 'ip:port' }, { k: 'f', label: `Paquet entrant vers ${pub}:${fp}. Nouvelle destination (ip:port)`, ph: 'ip:port' }],
        expected: { p: String(q.ext), r: `${r.ip}:${r.port}`, f: `${srv}:${sport}` }
      };
    }
  }, 'reseau', 'IPv4', 'Plusieurs machines privées partagent une seule adresse publique : le routeur les distingue par le port externe qu’il leur donne.',
  'Remplir et lire la table PAT.', ['Chaque connexion sortante reçoit le port externe suivant : base, base + 1, …, dans l’ordre des connexions.', 'Une réponse entrante est remise selon son port externe : on cherche la ligne de la table.', 'La redirection de port remplace la destination par l’hôte interne configuré ; la source ne change pas.'], 'Deux hôtes peuvent avoir le même port interne : c’est justement le port externe qui les sépare.',
  ({ pub, base, ord, q, r, fp, srv, sport }) => [
    S('Table PAT construite dans l’ordre des connexions :', { why: 'Une ligne par connexion sortante.', b: T(['Hôte', 'Interne', 'Externe'], ord.map((x) => [x.n, `${x.ip}:${x.port}`, `${pub}:${x.ext}`])) }),
    S((v) => `${q.n} est la connexion n° ${ord.indexOf(q) + 1} : port ${base} + ${ord.indexOf(q)} = ${v}.`, { v: q.ext, k: 'p', bad: [q.port, q.ext === base ? base + 1 : base], ask: `Port externe de ${q.n}`, why: 'Les ports sont donnés dans l’ordre des connexions.', d: ['Le routeur ne garde pas le port interne, sinon deux hôtes avec le même port seraient confondus. Il prend le prochain port libre de sa plage.'] }),
    S((v) => `Port ${r.ext} → ligne de ${r.n} : ${v}.`, { v: `${r.ip}:${r.port}`, k: 'r', bad: [`${r.ip}:${r.ext}`, ...ord.filter((x) => x !== r).map((x) => `${x.ip}:${x.port}`)], ask: 'Destinataire de la réponse', why: 'On cherche le port externe dans la table.', d: ['Le routeur réécrit l’adresse et le port de destination avec ceux de la ligne trouvée.'] }),
    S((v) => `Redirection : la destination devient ${v}, la source reste le client extérieur.`, { v: `${srv}:${sport}`, k: 'f', bad: [`${srv}:${fp}`, `${pub}:${sport}`], ask: 'Destination après redirection', why: 'C’est la règle configurée à la main.' })
  ]);

  const hx = (n) => n.toString(16).toUpperCase().padStart(2, '0');
  add({
    id: 'arp', titre: 'ARP : quelles adresses dans la trame ?', theme: 'Couche réseau', icon: 'arrowR', desc: 'Destination locale ou distante : qui résoudre par ARP, quelle MAC, quelle IP.',
    gen(d) {
      const p = d === 2 ? pick([25, 26, 27]) : 24, x = rnd(1, 250), size = 2 ** (32 - p), net = rnd(0, 256 / size - 1) * size;
      const a = net + rnd(2, size - 3), gw = net + 1, mac = () => [0x3e, rnd(0, 255), rnd(0, 255), rnd(0, 255), rnd(0, 255), rnd(0, 255)].map(hx).join(':');
      const local = Math.random() < 0.5;
      let b;
      if (local) { do { b = net + rnd(2, size - 2); } while (b === a); } else b = d === 2 ? (net + size + rnd(1, 20)) % 256 : rnd(1, 254);
      const ipB = local || d === 2 ? `192.168.${x}.${b}` : `10.${rnd(0, 255)}.${rnd(0, 255)}.${b}`;
      const A = { ip: `192.168.${x}.${a}`, mac: mac() }, B = { ip: ipB, mac: mac() }, G = { ip: `192.168.${x}.${gw}`, mac: mac() };
      return {
        raw: { p, A, B, G, local },
        prompt: `A = <span class="mono">${A.ip}/${p}</span>, MAC ${A.mac}. Passerelle : <span class="mono">${G.ip}</span>, MAC ${G.mac}. A envoie un paquet IP à B = <span class="mono hl">${B.ip}</span> (MAC ${B.mac}). Caches ARP vides.`,
        fields: [{ k: 'arp', label: 'Adresse IP demandée dans la requête ARP', ph: 'a.b.c.d' }, { k: 'mac', label: 'MAC destination de la trame', ph: 'xx:xx:…' }, { k: 'ip', label: 'IP destination du paquet', ph: 'a.b.c.d' }],
        expected: { arp: local ? B.ip : G.ip, mac: local ? B.mac : G.mac, ip: B.ip }
      };
    }
  }, 'reseau', 'IPv4', 'L’adresse IP dit à qui va le paquet au bout du chemin. L’adresse MAC dit à qui va la trame sur le réseau local. Si B est loin, la trame va à la passerelle.',
  'Savoir quelles adresses mettre dans la trame et dans le paquet.', ['Applique le masque à A et à B : même réseau ou pas ?', 'Même réseau : A demande par ARP la MAC de B et lui envoie la trame directement.', 'Réseau différent : A demande la MAC de la passerelle et lui envoie la trame.', 'Dans tous les cas, l’IP destination du paquet reste celle de B.'], 'On ne fait jamais d’ARP sur une machine distante : la requête ARP ne sort pas du réseau local.',
  ({ p, A, B, G, local }) => [
    S((v) => `Avec le masque /${p}, A et B sont ${v}.`, { v: local ? 'dans le même réseau' : 'dans des réseaux différents', bad: [local ? 'dans des réseaux différents' : 'dans le même réseau'], opt: ['dans le même réseau', 'dans des réseaux différents'], ask: 'A et B', why: 'Compare les adresses réseau de A et de B.', d: [`On applique le masque /${p} aux deux adresses et on compare les résultats. ${p === 24 ? 'Avec /24, il suffit de comparer les trois premiers octets.' : `Avec /${p}, les blocs du dernier octet font ${2 ** (32 - p)} adresses : A et B doivent tomber dans le même bloc.`}`] }),
    S((v) => `${local ? 'B est sur le lien : A demande sa MAC.' : 'B est loin : A passe par la passerelle et demande la MAC de celle-ci.'} Requête ARP pour ${v}.`, { v: local ? B.ip : G.ip, k: 'arp', bad: [local ? G.ip : B.ip, A.ip], ask: 'IP demandée par ARP', why: 'ARP ne marche que sur le réseau local.' }),
    S((v) => `La trame part vers ${v}.`, { v: local ? B.mac : G.mac, k: 'mac', bad: [local ? G.mac : B.mac, 'FF:FF:FF:FF:FF:FF'], ask: 'MAC destination', why: 'La MAC désigne le prochain saut, pas la destination finale.' }),
    S((v) => `Le paquet IP garde la destination finale : ${v}.`, { v: B.ip, k: 'ip', bad: [G.ip], ask: 'IP destination', why: 'Sans NAT, les adresses IP ne changent pas en route ; les MAC changent à chaque saut.' })
  ]);

  add({
    id: 'ndp', titre: 'IPv6 : sous-réseaux et NDP', theme: 'Couche réseau', icon: 'layers', desc: 'Découper un /56 en /64, et savoir quelle adresse résoudre par Neighbor Discovery.',
    gen() {
      const g = pick(['acad', 'cafe', 'beef', 'f00d']), hh = rnd(16, 254), k = rnd(0, 15), m = rnd(0, 15), same = Math.random() < 0.5, dv = same ? m : (m + rnd(1, 10)) % 16;
      const pre = (v) => `2001:db8:${g}:${(hh * 256 + v).toString(16)}`, hid = rnd(16, 250).toString(16), did = rnd(16, 250).toString(16);
      return {
        raw: { g, hh, k, m, dv, same, pre, hid, did },
        prompt: `Le site reçoit <span class="mono hl">${pre(0)}::/56</span> et numérote ses VLAN 0, 1, 2… avec des /64 consécutifs. Le poste H du VLAN ${m} a l’adresse <span class="mono">${pre(m)}::${hid}/64</span>. Son routeur par défaut annonce <span class="mono">fe80::1</span>.`,
        fields: [{ k: 'pre', label: `Préfixe du VLAN ${k}`, ph: '…::/64' }, { k: 'res', label: `H veut joindre ${pre(dv)}::${did}. Adresse à résoudre par NDP`, ph: 'adresse IPv6' }],
        expected: { pre: `${pre(k)}::/64`, res: same ? `${pre(dv)}::${did}` : 'fe80::1' }
      };
    }
  }, 'reseau', 'IPv6', 'Un /56 laisse 8 bits pour numéroter 256 réseaux /64. Comme en IPv4, on résout l’adresse du voisin si la destination est sur le lien, celle du routeur sinon.',
  'Découper un préfixe IPv6 et choisir la cible de NDP.', ['Entre /56 et /64, il y a 8 bits : les deux derniers chiffres hexadécimaux du 4e groupe.', 'Le VLAN k reçoit ces deux chiffres = k en hexadécimal.', 'Même /64 que H : NDP résout la destination elle-même. Sinon : l’adresse link-local du routeur.'], 'Pense en hexadécimal : le VLAN 10 a le numéro 0a, pas 10.',
  ({ hh, k, m, dv, same, pre, did }) => [
    S((v) => `VLAN ${k} : ${k} en hexadécimal sur deux chiffres = ${v}.`, { v: k.toString(16).padStart(2, '0'), bad: [String(k).padStart(2, '0') === k.toString(16).padStart(2, '0') ? (k + 1).toString(16).padStart(2, '0') : String(k).padStart(2, '0')], ask: `Numéro du VLAN ${k} en hexadécimal`, why: 'Un groupe IPv6 s’écrit en hexadécimal.', d: ['En hexadécimal, après 9 viennent a, b, c, d, e, f (10 à 15). On écrit le numéro sur deux chiffres, ce sont les 8 bits libres entre /56 et /64.'] }),
    S((v) => `Préfixe du VLAN ${k} : ${v}.`, { v: `${pre(k)}::/64`, k: 'pre', bad: [`${pre(k)}::/56`, `${pre(0)}::/64`], ask: `Préfixe du VLAN ${k}`, why: 'On remplace les deux derniers chiffres du 4e groupe.' }),
    S((v) => `La destination est dans ${pre(dv)}::/64, H dans ${pre(m)}::/64 : ${v}.`, { v: same ? 'même lien' : 'hors lien', bad: [same ? 'hors lien' : 'même lien'], opt: ['même lien', 'hors lien'], ask: 'Destination', why: 'Compare les 64 premiers bits.' }),
    S((v) => `${same ? 'Sur le lien : H résout la destination elle-même' : 'Hors lien : H envoie au routeur et résout son adresse link-local'}, ${v}. Par un Neighbor Solicitation en multicast, pas d’ARP ni de broadcast.`, { v: same ? `${pre(dv)}::${did}` : 'fe80::1', k: 'res', bad: [same ? 'fe80::1' : `${pre(dv)}::${did}`, 'ff02::1'], ask: 'Adresse à résoudre', why: 'Même règle qu’ARP en IPv4.' })
  ]);

  add({
    id: 'bgp', titre: 'Choix de route BGP', theme: 'Couche réseau', icon: 'route', desc: 'Appliquer les règles dans l’ordre : RPKI, LOCAL_PREF, AS_PATH, MED.',
    gen() {
      let rs, w, rule;
      do {
        rs = ['P1', 'P2', 'P3', 'P4'].map((n) => { const nb = pick([64501, 64502, 64503]); return { n, rpki: Math.random() < 0.25 ? 'Invalid' : 'Valid', path: [nb, ...Array.from({ length: rnd(0, 2) }, () => rnd(64504, 64520)), 64496], lp: pick([100, 150, 200, 300]), med: pick([0, 10, 20, 50]) }; });
        let c = rs.filter((r) => r.rpki === 'Valid'); rule = 1;
        if (c.length > 1) { const m = Math.max(...c.map((r) => r.lp)); c = c.filter((r) => r.lp === m); rule = 2; }
        if (c.length > 1) { const m = Math.min(...c.map((r) => r.path.length)); c = c.filter((r) => r.path.length === m); rule = 3; }
        if (c.length > 1 && new Set(c.map((r) => r.path[0])).size === 1) { const m = Math.min(...c.map((r) => r.med)); c = c.filter((r) => r.med === m); rule = 4; }
        w = c.length === 1 ? c[0] : null;
      } while (!w);
      return {
        raw: { rs, w, rule },
        prompt: `Routes reçues pour 203.0.113.0/24. Règles dans l’ordre : 1) rejeter RPKI Invalid ; 2) LOCAL_PREF le plus élevé ; 3) AS_PATH le plus court ; 4) entre routes du même AS voisin, MED le plus faible. Colonnes : RPKI, AS_PATH, LOCAL_PREF, MED.${mini(rs.map((r) => [r.n, `${r.rpki} · ${r.path.join(' ')} · ${r.lp} · ${r.med}`]))}`,
        fields: [{ k: 'w', label: 'Route retenue', ph: 'P1 à P4' }, { k: 'r', label: 'Numéro de la règle qui départage', ph: '1 à 4' }],
        expected: { w: w.n, r: String(rule) }
      };
    }
  }, 'reseau', 'Routage', 'BGP ne cherche pas le chemin le plus rapide : il applique une politique, règle après règle, et s’arrête dès qu’il ne reste qu’une route.',
  'Trouver la route retenue et la règle décisive.', ['Règle 1 : élimine les routes RPKI Invalid.', 'Règle 2 : garde le `LOCAL_PREF` le plus élevé.', 'Règle 3 : garde l’`AS_PATH` le plus court (nombre d’AS).', 'Règle 4 : seulement entre routes du même AS voisin (premier AS du chemin), garde le MED le plus faible.'], 'L’ordre compte : un `LOCAL_PREF` de 300 ne sauve pas une route Invalid, et un petit MED ne sert à rien si `LOCAL_PREF` a déjà tranché.',
  ({ rs, w, rule }) => {
    const out = [], alt = (v) => ['P1,P2,P3,P4', 'P1,P2', 'P3,P4', 'P1', 'P2', 'P3', 'P4'].filter((x) => x !== v).slice(0, 2);
    let c = rs.filter((r) => r.rpki === 'Valid');
    out.push(S((v) => `Règle 1 : il reste ${v}.`, { v: c.map((r) => r.n).join(','), bad: alt(c.map((r) => r.n).join(',')), ask: 'Routes après la règle 1', why: 'Les routes Invalid sont rejetées avant tout le reste.' }));
    if (rule >= 2) { const m = Math.max(...c.map((r) => r.lp)); c = c.filter((r) => r.lp === m); out.push(S((v) => `Règle 2 : \`LOCAL_PREF\` max = ${m}, il reste ${v}.`, { v: c.map((r) => r.n).join(','), bad: alt(c.map((r) => r.n).join(',')), ask: 'Routes après la règle 2', why: 'Plus haut = préféré.' })); }
    if (rule >= 3) { const m = Math.min(...c.map((r) => r.path.length)); c = c.filter((r) => r.path.length === m); out.push(S((v) => `Règle 3 : chemin le plus court = ${m} AS, il reste ${v}.`, { v: c.map((r) => r.n).join(','), bad: alt(c.map((r) => r.n).join(',')), ask: 'Routes après la règle 3', why: 'On compte les numéros d’AS du chemin.' })); }
    out.push(S((v) => `${rule === 4 ? `Règle 4 : même AS voisin ${w.path[0]}, MED le plus faible = ${w.med}. ` : ''}Route retenue : ${v}.`, { v: w.n, k: 'w', bad: rs.filter((r) => r !== w).map((r) => r.n), ask: 'Route retenue', why: 'C’est la seule qui reste.' }));
    out.push(S((v) => `Elle a été départagée par la règle ${v}.`, { v: rule, k: 'r', bad: [1, 2, 3, 4].filter((x) => x !== rule), ask: 'Règle décisive', why: 'La première règle après laquelle il ne reste qu’une route.' }));
    return out;
  });

  /* ---------- Hamming (7,4) : coder, puis trouver et corriger l'erreur ---------- */
  // Mot écrit des positions 7 à 1 : M3 M2 M1 P2 M0 P1 P0 (diapos 36 à 38 du cours)
  const hxor = (...b) => b.reduce((a, x) => a ^ x, 0);
  const hEnc = (m) => { const [m3, m2, m1, m0] = [...m].map(Number); return `${m3}${m2}${m1}${hxor(m3, m2, m1)}${m0}${hxor(m3, m2, m0)}${hxor(m3, m1, m0)}`; };
  const hBit = (w, p) => Number(w[7 - p]);
  const xorTxt = (l) => `${l.join(' ⊕ ')} : ${l.filter((x) => x === 1).length} bit(s) à 1, ${l.filter((x) => x === 1).length % 2 ? 'impair, donc 1' : 'pair, donc 0'}`;
  add({
    id: 'ham74', titre: 'Hamming (7,4) : coder et corriger', theme: 'Couche liaison', icon: 'target', desc: 'Calculer les bits de contrôle, puis retrouver la position d’une erreur avec le syndrome.',
    gen(d) {
      const r4 = () => Array.from({ length: 4 }, () => rnd(0, 1)).join('');
      const m = r4(), m2 = r4(), e = d === 0 ? rnd(1, 7) : Math.random() < (d === 2 ? 0.25 : 0.12) ? 0 : rnd(1, 7);
      const sent = hEnc(m2), recv = e ? sent.slice(0, 7 - e) + (sent[7 - e] === '1' ? '0' : '1') + sent.slice(8 - e) : sent;
      return {
        raw: { m, m2, e, sent, recv },
        prompt: `Hamming (7,4) du cours, positions de 7 à 1 : <span class="mono">M3 M2 M1 P2 M0 P1 P0</span>.<br>1) Coder le message <span class="mono hl">${m}</span> (M3 M2 M1 M0).<br>2) On reçoit <span class="mono hl">${recv}</span> (positions 7 à 1). Y a-t-il une erreur ?`,
        fields: [{ k: 'c', label: `Mot de code de ${m} (7 bits)`, ph: '7 bits' }, { k: 's', label: 'Syndrome P̄2 P̄1 P̄0', ph: '3 bits' }, { k: 'p', label: 'Position de l’erreur (0 si aucune)', ph: '0 à 7' }, { k: 'w', label: 'Mot corrigé', ph: '7 bits' }],
        expected: { c: hEnc(m), s: e.toString(2).padStart(3, '0'), p: String(e), w: sent }
      };
    }
  }, 'liaison', 'Correction', 'On ajoute 3 bits de parité placés aux positions 1, 2 et 4. Chacun surveille un groupe de positions. Si un bit change en route, les contrôles qui le surveillent sautent, et leur combinaison écrit la position de l’erreur en binaire.',
  'Coder un message et corriger une erreur avec le syndrome.', ['Place le message : M3 en 7, M2 en 6, M1 en 5, M0 en 3. Les positions 4, 2, 1 (puissances de 2) sont P2, P1, P0.', 'P2 = M3 ⊕ M2 ⊕ M1, P1 = M3 ⊕ M2 ⊕ M0, P0 = M3 ⊕ M1 ⊕ M0 (⊕ : nombre de 1 pair donne 0, impair donne 1).', 'À la réception : P̄2 = b7 ⊕ b6 ⊕ b5 ⊕ b4, P̄1 = b7 ⊕ b6 ⊕ b3 ⊕ b2, P̄0 = b7 ⊕ b5 ⊕ b3 ⊕ b1.', 'Le syndrome P̄2 P̄1 P̄0, lu en binaire, donne la position fausse (000 : pas d’erreur). On inverse ce bit.'], 'Les positions se comptent de 7 (à gauche) à 1 (à droite) : la position 6 est le 2e bit en partant de la gauche.',
  ({ m, e, sent, recv }) => {
    const [m3, m2, m1, m0] = [...m].map(Number), p2 = hxor(m3, m2, m1), p1 = hxor(m3, m2, m0), p0 = hxor(m3, m1, m0), c = hEnc(m);
    const b = (p) => hBit(recv, p), s2 = hxor(b(7), b(6), b(5), b(4)), s1 = hxor(b(7), b(6), b(3), b(2)), s0 = hxor(b(7), b(5), b(3), b(1)), syn = `${s2}${s1}${s0}`;
    const pos = [7, 6, 5, 4, 3, 2, 1], tab = (w, names) => T(['Position', ...pos], [['Rôle', ...names], ['Bit', ...[...w]]]);
    const roles = ['M3', 'M2', 'M1', 'P2', 'M0', 'P1', 'P0'];
    const fl = (w, p) => w.slice(0, 7 - p) + (w[7 - p] === '1' ? '0' : '1') + w.slice(8 - p);
    return [
      S(`Message ${m} : M3 = ${m3}, M2 = ${m2}, M1 = ${m1}, M0 = ${m0}. Ils vont en positions 7, 6, 5 et 3.`, { why: 'Les positions 4, 2, 1 (puissances de 2) sont réservées aux contrôles.', b: tab(`${m3}${m2}${m1}?${m0}??`, roles) }),
      S((v) => `P2 = M3 ⊕ M2 ⊕ M1 = ${v}.`, { v: p2, bad: [1 - p2], opt: ['0', '1'], ask: 'P2', why: 'P2 (position 4) surveille les positions dont la décomposition contient 4 : 7, 6, 5.', d: [`${xorTxt([m3, m2, m1])}.`, 'M3 est en 7 = 4 + 2 + 1, M2 en 6 = 4 + 2, M1 en 5 = 4 + 1 : les trois contiennent 4.'] }),
      S((v) => `P1 = M3 ⊕ M2 ⊕ M0 = ${v}.`, { v: p1, bad: [1 - p1], opt: ['0', '1'], ask: 'P1', why: 'P1 (position 2) surveille 7, 6 et 3, qui contiennent 2.', d: [`${xorTxt([m3, m2, m0])}.`, '7 = 4 + 2 + 1, 6 = 4 + 2, 3 = 2 + 1 : les trois contiennent 2.'] }),
      S((v) => `P0 = M3 ⊕ M1 ⊕ M0 = ${v}.`, { v: p0, bad: [1 - p0], opt: ['0', '1'], ask: 'P0', why: 'P0 (position 1) surveille 7, 5 et 3, qui contiennent 1.', d: [`${xorTxt([m3, m1, m0])}.`, '7 = 4 + 2 + 1, 5 = 4 + 1, 3 = 2 + 1 : les trois contiennent 1.'] }),
      S((v) => `Mot de code, positions 7 à 1 (M3 M2 M1 P2 M0 P1 P0) : ${v}.`, { v: c, k: 'c', bad: [`${m}${p2}${p1}${p0}`, fl(c, 4)], ask: 'Mot de code', why: 'Les contrôles s’intercalent : ils ne vont pas à la fin.', b: tab(c, roles) }),
      S(`Réception de ${recv} : on lit chaque bit avec sa position.`, { why: 'Le 1er bit à gauche est la position 7, le dernier à droite la position 1.', b: tab(recv, roles) }),
      S((v) => `P̄2 = b7 ⊕ b6 ⊕ b5 ⊕ b4 = ${v}.`, { v: s2, bad: [1 - s2], opt: ['0', '1'], ask: 'P̄2', why: 'On refait le contrôle de P2 en y ajoutant le P2 reçu (position 4).', d: [`${xorTxt([b(7), b(6), b(5), b(4)])}.`, '0 : ce groupe est cohérent. 1 : un bit des positions 7, 6, 5 ou 4 a changé.'] }),
      S((v) => `P̄1 = b7 ⊕ b6 ⊕ b3 ⊕ b2 = ${v}.`, { v: s1, bad: [1 - s1], opt: ['0', '1'], ask: 'P̄1', why: 'Contrôle de P1, avec le P1 reçu (position 2).', d: [`${xorTxt([b(7), b(6), b(3), b(2)])}.`] }),
      S((v) => `P̄0 = b7 ⊕ b5 ⊕ b3 ⊕ b1 = ${v}.`, { v: s0, bad: [1 - s0], opt: ['0', '1'], ask: 'P̄0', why: 'Contrôle de P0, avec le P0 reçu (position 1).', d: [`${xorTxt([b(7), b(5), b(3), b(1)])}.`] }),
      S((v) => `Syndrome P̄2 P̄1 P̄0 = ${v}.`, { v: syn, k: 's', bad: [[...syn].reverse().join('') === syn ? (syn === '000' ? '001' : '000') : [...syn].reverse().join(''), syn === '000' ? '111' : '000'], ask: 'Syndrome', why: 'On écrit les trois résultats dans l’ordre P̄2, P̄1, P̄0.' }),
      S((v) => (e ? `${syn} en binaire = ${e} : l’erreur est en position ${v} (le bit ${roles[7 - e]}).` : `Syndrome 000 : aucune erreur détectée, position ${v}.`), { v: e, k: 'p', bad: e ? [8 - e, parseInt([...syn].reverse().join(''), 2) === e ? (e % 7) + 1 : parseInt([...syn].reverse().join(''), 2)] : [1, 7], ask: 'Position de l’erreur', why: 'Le syndrome est la position écrite en binaire (4, 2, 1).', d: e ? [`${syn} = ${s2} × 4 + ${s1} × 2 + ${s0} × 1 = ${e}.`, 'Variante de l’exercice 11 : on fait le XOR des positions (en binaire) de tous les bits à 1 du mot reçu. On obtient le même syndrome.'] : ['Tous les contrôles sont cohérents. Attention : ce n’est pas une preuve, 3 erreurs peuvent donner un autre mot du code (d_min = 3).'] }),
      S((v) => (e ? `On inverse le bit de la position ${e} : mot corrigé ${v}.` : `Pas d’erreur : le mot est gardé tel quel, ${v}.`), { v: sent, k: 'w', bad: e ? [recv, fl(recv, 8 - e)] : [fl(recv, 1), fl(recv, 7)], ask: 'Mot corrigé', why: 'Corriger = remplacer 0 par 1 ou 1 par 0, à cette seule position.', d: e ? [`On peut vérifier : avec ${sent}, les trois contrôles donnent 000.`] : [] })
    ];
  });

  /* ---------- Agrégation de réseaux de tailles différentes (exercice 21) ---------- */
  const b8 = (v) => v.toString(2).padStart(8, '0');
  add({
    id: 'agreg2', titre: 'Agrégation : tailles différentes', theme: 'Couche réseau', icon: 'layers', desc: 'Trouver la route unique qui couvre des réseaux VLSM de tailles différentes, par le préfixe commun en binaire.',
    gen(d) {
      const k = d === 0 ? 1 : d === 2 ? 3 : pick([1, 2, 2, 3]), n = 2 ** k, a = pick([10, 172, 192]), b = a === 192 ? 168 : rnd(0, 255), x = rnd(0, 256 / n - 1) * n;
      // On remplit le bloc de n /24 du plus grand au plus petit : moitié, quart, …, puis on découpe le dernier /24
      const nets = [];
      let at = x * 256;
      for (let p = 24 - k + 1; p <= 24; p++) { nets.push({ s: at, p }); at += 2 ** (32 - p); }
      const tail = d === 0 ? [25] : pick([[25], [25, 26], [25, 26, 27], [25, 27]]);
      tail.forEach((q) => { nets.push({ s: at, p: q }); at += 2 ** (32 - q); });
      const ip = (v) => `${a}.${b}.${Math.floor(v / 256)}.${v % 256}`;
      const list = nets.map((z) => `${ip(z.s)}/${z.p}`), last = at - 1;
      return {
        raw: { a, b, x, k, n, list, first: ip(nets[0].s), lastIp: ip(last), o1: x, o2: Math.floor(last / 256) },
        prompt: `Réseaux à annoncer avec une seule route :${mini([...list].sort(() => Math.random() - 0.5).map((z) => [z, '']))}`,
        fields: [{ k: 'net', label: 'Adresse de l’agrégat', ph: 'a.b.c.d' }, { k: 'p', label: 'Préfixe (sans /)', ph: 'ex. 22' }],
        expected: { net: `${a}.${b}.${x}.0`, p: String(24 - k) }
      };
    }
  }, 'reseau', 'IPv4', 'Les réseaux n’ont pas la même taille : on ne peut pas juste les compter. On regarde la plus petite et la plus grande adresse couvertes, et on garde les bits qu’elles ont en commun.',
  'Trouver le plus petit préfixe qui couvre tous les réseaux.', ['Repère la première adresse (début du premier réseau) et la dernière (fin du dernier réseau).', 'Seul un octet change entre les deux : écris-le en binaire pour les deux adresses.', 'Compte les bits communs en partant de la gauche : préfixe = bits des octets identiques + bits communs.', 'L’agrégat = la première adresse avec des 0 après le préfixe. Vérifie qu’il commence bien au début du premier réseau.'], 'Ne compte pas les réseaux : 5 réseaux de tailles différentes ne donnent pas « 2^k réseaux ». C’est la plage d’adresses qui compte.',
  ({ a, b, k, list, first, lastIp, o1, o2 }) => {
    const c1 = b8(o1), c2 = b8(o2);
    let com = 0; while (com < 8 && c1[com] === c2[com]) com++;
    return [
      S(`Réseaux : ${list.join(', ')}.`, { why: 'On les range dans l’ordre des adresses.' }),
      S((v) => `Première adresse couverte : ${v}.`, { v: first, bad: [lastIp, `${a}.${b}.0.0`], ask: 'Première adresse', why: 'C’est le début du premier réseau.' }),
      S((v) => `Dernière adresse couverte : ${v} (le broadcast du dernier réseau).`, { v: lastIp, bad: [first, list[list.length - 1].split('/')[0]], ask: 'Dernière adresse', why: 'La fin du dernier réseau, pas son début.' }),
      S((v) => `Les deux premiers octets (${a}.${b}) sont identiques : 16 bits communs. Le 3e octet change : ${o1} = ${c1} et ${o2} = ${c2}. Bits communs en partant de la gauche : ${v}.`, { v: com, bad: [com + 1, com - 1], ask: 'Bits communs dans le 3e octet', why: 'On compare les deux écritures binaires colonne par colonne, et on s’arrête à la première différence.',
        b: T(['', 'Binaire du 3e octet'], [[String(o1), c1], [String(o2), c2]]), d: [`On aligne ${c1} et ${c2} et on lit de gauche à droite : les ${com} premiers bits sont pareils, le suivant diffère.`, `Méthode rapide (corrigé de l’exercice 21) : le 3e octet va de ${o1} à ${o2}, soit ${o2 - o1 + 1} valeurs = 2^${8 - com}. Il faut donc ${8 - com} bits libres dans cet octet.`] }),
      S((v) => `Préfixe : 16 + ${com} = ${v}.`, { v: 24 - k, k: 'p', bad: [24 - k + 1, 24 - k - 1, 24], ask: 'Préfixe', why: 'Bits des octets identiques plus bits communs du 3e octet.' }),
      S((v) => `Agrégat : on garde les bits communs et on met des 0 après, ${v}/${24 - k}. Il va de ${a}.${b}.${o1}.0 à ${a}.${b}.${o1 + 2 ** k - 1}.255 : il couvre bien tous les réseaux.`, { v: `${a}.${b}.${o1}.0`, k: 'net', bad: [list[list.length - 1].split('/')[0], `${a}.${b}.0.0`], ask: 'Adresse de l’agrégat', why: 'Un bloc commence toujours sur un multiple de sa taille ; ici, le début du premier réseau.' })
    ];
  });
})();
