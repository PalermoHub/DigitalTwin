// Grafo tridimensionale dei flussi: layout a forze, proiezione in prospettiva, disegno su canvas.
// Funzioni pure (layout, proiezione) separate dal renderer, così si provano senza browser.

/** Distribuisce i nodi su una sfera (spirale aurea) e li spinge verso la loro categoria. */
export function posizioniIniziali(nodi) {
  const n = Math.max(1, nodi.length);
  const oro = Math.PI * (3 - Math.sqrt(5));
  return nodi.map((nodo, i) => {
    const y = 1 - (i / Math.max(1, n - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const t = oro * i;
    const spinta = nodo.categoria === 'fonti' ? -1.1 : nodo.categoria === 'temi' ? 1.1 : 0;
    return { x: Math.cos(t) * r + spinta, y, z: Math.sin(t) * r };
  });
}

/**
 * Layout a forze in tre dimensioni.
 * @param {Array<{id:string, categoria?:string}>} nodi
 * @param {Array<{da:string, a:string, peso:number}>} archi
 * @returns {Map<string,{x:number,y:number,z:number}>}
 */
export function disponi3D(nodi, archi, { iterazioni = 420, fissi = new Map() } = {}) {
  if (!nodi.length) return new Map();
  const pos = posizioniIniziali(nodi);
  const indice = new Map(nodi.map((n, i) => [n.id, i]));
  // Nodi già disposti: restano dove sono (l'espansione di un ramo non fa saltare il resto).
  // Le schede di un ramo nuovo si dispongono senza simulazione su un piccolo anello attorno al loro tab,
  // in un piano perpendicolare alla direzione dal centro, così restano vicine e leggibili.
  const bloccato = nodi.map((n) => fissi.has(n.id));
  const haFissi = bloccato.some(Boolean);
  if (haFissi) {
    bloccato.forEach((b, i) => { if (b) pos[i] = { ...fissi.get(nodi[i].id) }; });
    const figli = new Map();
    for (const a of archi) {
      const i = indice.get(a.da); const j = indice.get(a.a);
      if (i == null || j == null || bloccato[i] === bloccato[j]) continue;
      const [nuovo, padre] = bloccato[i] ? [j, i] : [i, j];
      if (!figli.has(padre)) figli.set(padre, []);
      figli.get(padre).push(nuovo);
    }
    for (const [padre, elenco] of figli) {
      const c = pos[padre];
      const lung = Math.hypot(c.x, c.y, c.z) || 1;
      const u = lung > 0.01 ? { x: c.x / lung, y: c.y / lung, z: c.z / lung } : { x: 1, y: 0, z: 0 };
      const prova = Math.abs(u.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
      const cross = (p, q) => ({ x: p.y * q.z - p.z * q.y, y: p.z * q.x - p.x * q.z, z: p.x * q.y - p.y * q.x });
      let v = cross(u, prova); const lv = Math.hypot(v.x, v.y, v.z) || 1; v = { x: v.x / lv, y: v.y / lv, z: v.z / lv };
      const w = cross(u, v);
      const r = Math.min(0.55, 0.22 + 0.035 * elenco.length);
      elenco.forEach((k, n) => {
        const t = (2 * Math.PI * n) / elenco.length;
        pos[k] = {
          x: c.x + r * (Math.cos(t) * v.x + Math.sin(t) * w.x) + 0.15 * u.x,
          y: c.y + r * (Math.cos(t) * v.y + Math.sin(t) * w.y) + 0.15 * u.y,
          z: c.z + r * (Math.cos(t) * v.z + Math.sin(t) * w.z) + 0.15 * u.z,
        };
        bloccato[k] = true;
      });
    }
  }
  const collegamenti = archi
    .map((a) => ({ i: indice.get(a.da), j: indice.get(a.a), peso: Math.log2(1 + Math.max(0, a.peso ?? a.n ?? 1)) }))
    .filter((a) => a.i != null && a.j != null && a.i !== a.j);

  const categoria = nodi.map((n) => n.categoria ?? 'altro');
  const spintaCategoria = { fonti: -1.1, temi: 1.1, centro: 0 };
  const forza = new Array(nodi.length);

  for (let it = 0; it < iterazioni; it += 1) {
    for (let i = 0; i < forza.length; i += 1) forza[i] = { x: 0, y: 0, z: 0 };

    // repulsione: evita che i nodi si sovrappongano
    for (let i = 0; i < pos.length; i += 1) {
      for (let j = i + 1; j < pos.length; j += 1) {
        let dx = pos[i].x - pos[j].x;
        let dy = pos[i].y - pos[j].y;
        let dz = pos[i].z - pos[j].z;
        const d2 = dx * dx + dy * dy + dz * dz + 0.02;
        const f = 0.03 / d2;
        const d = Math.sqrt(d2);
        dx /= d; dy /= d; dz /= d;
        forza[i].x += dx * f; forza[i].y += dy * f; forza[i].z += dz * f;
        forza[j].x -= dx * f; forza[j].y -= dy * f; forza[j].z -= dz * f;
      }
    }

    // molle: i collegamenti avvicinano i nodi, con una lunghezza che cresce col peso
    for (const l of collegamenti) {
      let dx = pos[l.j].x - pos[l.i].x;
      let dy = pos[l.j].y - pos[l.i].y;
      let dz = pos[l.j].z - pos[l.i].z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.001;
      dx /= d; dy /= d; dz /= d;
      const riposo = 0.85 + 0.12 * l.peso;
      const f = (d - riposo) * 0.012;
      forza[l.i].x += dx * f; forza[l.i].y += dy * f; forza[l.i].z += dz * f;
      forza[l.j].x -= dx * f; forza[l.j].y -= dy * f; forza[l.j].z -= dz * f;
    }

    // centratura e separazione delle categorie: fonti a sinistra, temi a destra, centro in mezzo
    for (let i = 0; i < pos.length; i += 1) {
      const spinta = spintaCategoria[categoria[i]] ?? 0;
      forza[i].x += (spinta - pos[i].x) * 0.006;
      forza[i].y += (0 - pos[i].y) * 0.002;
      forza[i].z += (0 - pos[i].z) * 0.002;
    }

    const passo = 0.9 * (1 - it / iterazioni) + 0.1;
    for (let i = 0; i < pos.length; i += 1) {
      if (bloccato[i]) continue;
      pos[i].x += Math.max(-0.2, Math.min(0.2, forza[i].x)) * passo;
      pos[i].y += Math.max(-0.2, Math.min(0.2, forza[i].y)) * passo;
      pos[i].z += Math.max(-0.2, Math.min(0.2, forza[i].z)) * passo;
    }
  }

  // normalizza: il grafo sta in una sfera di raggio 1.15, qualunque sia il numero di nodi
  let massimo = 0.001;
  for (const p of pos) massimo = Math.max(massimo, Math.hypot(p.x, p.y, p.z));
  const scala = haFissi ? 1 : 1.15 / massimo; // con nodi fissi la scala non cambia
  const fuori = new Map();
  nodi.forEach((n, i) => fuori.set(n.id, {
    x: pos[i].x * scala, y: pos[i].y * scala, z: pos[i].z * scala,
  }));
  return fuori;
}

/** Proiezione in prospettiva: coordonate schermo + profondità + fattore di scala. */
export function proietta(punto, camera, larghezza, altezza) {
  const m = camera.mira; // punto guardato: se c'è, la vista si centra lì (un ramo aperto)
  const p = m ? { x: punto.x - m.x, y: punto.y - m.y, z: punto.z - m.z } : punto;
  const cy = Math.cos(camera.yaw); const sy = Math.sin(camera.yaw);
  const cp = Math.cos(camera.pitch); const sp = Math.sin(camera.pitch);
  const x1 = p.x * cy - p.z * sy;
  const z1 = p.x * sy + p.z * cy;
  const y1 = p.y * cp - z1 * sp;
  const z2 = p.y * sp + z1 * cp;
  const distanza = camera.distanza ?? 3.1;
  const f = distanza / Math.max(0.25, distanza + z2);
  const scala = Math.min(larghezza, altezza) * 0.40 * (camera.zoom ?? 1);
  return {
    x: larghezza / 2 + x1 * f * scala,
    y: altezza / 2 + y1 * f * scala,
    z: z2,
    f,
  };
}

/** Restituisce l'id del nodo la cui etichetta contiene il punto, o null. */
export function colpisce(etichette, x, y) {
  for (const e of etichette) {
    if (x >= e.x && x <= e.x + e.w && y >= e.y && y <= e.y + e.h) return e.id;
  }
  return null;
}

/** Colore del collegamento: quello della fonte; il tratteggio è l'affidabilità. */
const TRATTEGGIO = { certa: [], probabile: [7, 3], stima: [2, 3], zona: [11, 4], assente: [3, 5] };

/**
 * Renderer del grafo 3D su canvas.
 * @returns {{aggiorna:Function, ridisegna:Function, scelte:Function, distruggi:Function}}
 */
export function creaGrafo3D(canvas, opzioni) {
  const contesto = canvas.getContext('2d');
  const FONT = opzioni.font ?? null;
  const stato = {
    nodi: opzioni.nodi ?? [],
    archi: opzioni.archi ?? [],
    accese: opzioni.accese ?? new Set(['fonti', 'temi', 'centro']),
    selezione: opzioni.selezione ?? null,
    hover: null,
    etichette: [],
    movimento: opzioni.movimento ?? true,
    onScelta: opzioni.onScelta ?? (() => {}),
    camera: { yaw: -0.45, pitch: 0.24, zoom: 1, distanza: 3.1 },
    pos: new Map(),
    firma: '',
    trascinando: false,
    mosso: false,
    ultimo: null,
    raf: 0,
    schermo: [],
  };

  const larghezzaCSS = () => Math.max(1, canvas.clientWidth);
  const altezzaCSS = () => Math.max(1, canvas.clientHeight);

  function adattaCanvas() {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const w = larghezzaCSS(); const h = altezzaCSS();
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    contesto.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function firmaDati() {
    return `${stato.nodi.map((n) => n.id).join(',')}|${stato.archi.map((a) => `${a.da}>${a.a}`).join(',')}`;
  }

  function ricalcola() {
    stato.pos = disponi3D(stato.nodi, stato.archi, { fissi: stato.pos });
    // ramo aperto: la vista si centra sul suo tab e si ingrandisce; chiuso, torna l'insieme
    const figlio = stato.nodi.find((n) => String(n.id).startsWith('sez:'));
    const arco = figlio && stato.archi.find((x) => x.a === figlio.id);
    const padre = arco && stato.pos.get(arco.da);
    stato.camera.mira = padre ? { ...padre } : null;
    stato.camera.zoom = padre ? 1.7 : 1;
    stato.firma = firmaDati();
  }

  function visibile(nodo) {
    return stato.accese.has(nodo.categoria ?? 'altro');
  }

  function disegna() {
    if (!canvas.clientWidth || !canvas.clientHeight) { stato.raf = 0; return; } // nascosto: niente lavoro
    adattaCanvas();
    const w = larghezzaCSS(); const h = altezzaCSS();
    const notte = document.documentElement.dataset.tema === 'scuro';
    contesto.clearRect(0, 0, w, h);
    const alone = contesto.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.min(w, h) * 0.62);
    alone.addColorStop(0, notte ? 'rgba(74, 110, 170, .20)' : 'rgba(47, 111, 214, .10)');
    alone.addColorStop(1, 'rgba(0, 0, 0, 0)');
    contesto.fillStyle = alone;
    contesto.fillRect(0, 0, w, h);
    contesto.strokeStyle = notte ? 'rgba(140, 170, 220, .07)' : 'rgba(47, 111, 214, .10)';
    contesto.lineWidth = 1;
    for (const raggioAnello of [0.2, 0.34, 0.48]) {
      contesto.beginPath();
      contesto.arc(w / 2, h / 2, Math.min(w, h) * raggioAnello, 0, Math.PI * 2);
      contesto.stroke();
    }

    const nodiVisibili = stato.nodi.filter(visibile);
    const idVisibili = new Set(nodiVisibili.map((n) => n.id));
    const proiettati = new Map();
    for (const n of nodiVisibili) {
      const p = stato.pos.get(n.id);
      if (p) proiettati.set(n.id, proietta(p, stato.camera, w, h));
    }

    const scelto = stato.selezione || null;
    const connessi = new Set();
    if (scelto) {
      connessi.add(scelto);
      for (const a of stato.archi) if (stato.accese.has('centro') || (a.da !== 'e' && a.a !== 'e')) {
        if (a.da === scelto) connessi.add(a.a);
        if (a.a === scelto) connessi.add(a.da);
      }
    }

    // collegamenti, dal più lontano al più vicino
    const archi = stato.archi
      .filter((a) => idVisibili.has(a.da) && idVisibili.has(a.a))
      .map((a) => ({ a, p: proiettati.get(a.da), q: proiettati.get(a.a) }))
      .filter((a) => a.p && a.q)
      .sort((x, y) => (y.p.z + y.q.z) - (x.p.z + x.q.z));

    contesto.lineCap = 'round';
    for (const { a, p, q } of archi) {
      const spento = scelto && !(connessi.has(a.da) && connessi.has(a.a));
      const n = a.n ?? a.peso ?? 1;
      const colore = a.colore ?? '#8a93a3';
      contesto.beginPath();
      contesto.setLineDash(TRATTEGGIO[a.affid] ?? []);
      contesto.strokeStyle = colore;
      contesto.globalAlpha = spento ? 0.04 : (notte ? 0.18 : 0.24) + Math.min(notte ? 0.36 : 0.32, 0.05 * Math.log2(1 + n));
      contesto.lineWidth = 0.8 + Math.min(3.4, 0.55 * Math.log2(1 + n));
      contesto.shadowColor = colore;
      contesto.shadowBlur = spento ? 0 : (notte ? 5 : 4);
      contesto.moveTo(p.x, p.y);
      contesto.lineTo(q.x, q.y);
      contesto.stroke();
    }
    contesto.setLineDash([]);
    contesto.shadowBlur = 0;
    contesto.globalAlpha = 1;

    // nodi, dal più lontano al più vicino
    const ordinati = [...proiettati.entries()].sort((a, b) => b[1].z - a[1].z);
    stato.schermo = ordinati.map(([id, p]) => {
      const nodo = stato.nodi.find((n) => n.id === id);
      const base = id === 'e' ? 9 : 4 + Math.min(8, 1.5 * Math.log2(1 + (nodo?.valore ?? 0)));
      const raggio = Math.max(2.4, base * p.f);
      return { id, nodo, p, raggio };
    });

    for (const { id, nodo, p, raggio } of stato.schermo) {
      const spento = scelto && !connessi.has(id);
      const colore = id === 'e' ? (notte ? '#e8edf5' : '#1f2430') : (nodo.colore ?? '#9aa3ad');
      contesto.globalAlpha = spento ? 0.05 : (id === 'e' ? (notte ? 0.22 : 0.18) : (notte ? 0.14 : 0.12));
      contesto.beginPath();
      contesto.arc(p.x, p.y, raggio * (id === 'e' ? 2.8 : 2.1), 0, Math.PI * 2);
      contesto.fillStyle = colore;
      contesto.fill();
      contesto.globalAlpha = spento ? 0.18 : 1;
      contesto.save();
      contesto.shadowColor = colore;
      contesto.shadowBlur = id === 'e' ? 28 : 14;
      contesto.beginPath();
      contesto.arc(p.x, p.y, raggio, 0, Math.PI * 2);
      contesto.fillStyle = colore;
      contesto.fill();
      contesto.restore();
      if (id === scelto) {
        contesto.beginPath();
        contesto.arc(p.x, p.y, raggio + 3, 0, Math.PI * 2);
        contesto.strokeStyle = notte ? '#ffffff' : '#1f2430';
        contesto.lineWidth = 2;
        contesto.stroke();
      }
    }

    // etichette: prima il centro, poi le altre; se due si sovrappongono vince la prima
    const fontPx = Math.max(9, Math.min(12, Math.round(Math.min(w, h) / 28)));
    contesto.textBaseline = 'middle';
    const centro = stato.schermo.find((s) => s.id === 'e');
    // precedenza: centro, tab, nodo scelto e collegati, poi i più vicini alla camera (le altre etichette cedono il posto)
    const peso = (x) => (x.id === 'e' ? 0 : String(x.id).startsWith('tab:') ? 1 : (scelto && connessi.has(x.id) ? 2 : 3));
    const ordine = [...stato.schermo].sort((a, b) => peso(a) - peso(b) || (b.p.f ?? 0) - (a.p.f ?? 0));
    const occupati = [];
    stato.etichette = [];
    const sovrapposto = (r) => occupati.some((o) => !(r.x + r.w + 8 < o.x || r.x > o.x + o.w + 8 || r.y + r.h + 3 < o.y || r.y > o.y + o.h + 3)); // con un po' d'aria tra le etichette
    for (const { nodo, p, raggio } of ordine) {
      if (!nodo?.etichetta) continue;
      const eCentro = nodo.id === 'e';
      const spento = scelto && !connessi.has(nodo.id);
      contesto.font = eCentro
        ? `700 ${Math.min(14, fontPx + 2)}px Montserrat, system-ui, sans-serif`
        : (FONT ?? `600 ${fontPx}px Montserrat, system-ui, sans-serif`);
      contesto.globalAlpha = spento ? 0.18 : 1;
      const aDestra = p.x < w / 2;
      contesto.textAlign = aDestra ? 'left' : 'right';
      // testo accorciato (il nome intero compare al passaggio del mouse) e sempre dentro il riquadro
      const massimo = Math.max(60, w * 0.42);
      let testo = nodo.etichetta;
      if (contesto.measureText(testo).width > massimo) {
        while (testo.length > 4 && contesto.measureText(`${testo}…`).width > massimo) testo = testo.slice(0, -1);
        testo = `${testo.trimEnd()}…`;
      }
      const larghezza = contesto.measureText(testo).width;
      let x = p.x + (aDestra ? raggio + 6 : -raggio - 6);
      x = aDestra ? Math.max(6, Math.min(x, w - larghezza - 6)) : Math.min(w - 6, Math.max(x, larghezza + 6));
      const r = { x: aDestra ? x : x - larghezza, y: p.y - 8, w: larghezza, h: 16 };
      if (sovrapposto(r)) continue;
      occupati.push(r);
      stato.etichette.push({ id: nodo.id, x: r.x - 5, y: r.y - 1, w: r.w + 10, h: r.h + 2 });
      contesto.fillStyle = eCentro ? 'rgba(245, 166, 35, .96)' : (notte ? 'rgba(9, 13, 20, .74)' : 'rgba(255, 255, 255, .92)');
      contesto.beginPath();
      if (contesto.roundRect) contesto.roundRect(r.x - 5, r.y - 1, r.w + 10, r.h + 2, 8);
      else contesto.rect(r.x - 5, r.y - 1, r.w + 10, r.h + 2);
      contesto.fill();
      if (!eCentro && !notte) {
        contesto.strokeStyle = 'rgba(27, 31, 36, .12)';
        contesto.lineWidth = 1;
        contesto.stroke();
      }
      contesto.fillStyle = eCentro ? '#1a1206' : (notte ? (nodo.id === stato.selezione ? '#ffffff' : '#e6edf7') : '#1b1f24');
      contesto.fillText(testo, x, p.y + 1);
    }
    contesto.globalAlpha = 1;

    // nome del nodo sotto il puntatore: compare anche se l'etichetta fissa è stata nascosta
    if (stato.hover) {
      const s = stato.schermo.find((x) => x.id === stato.hover);
      if (s?.nodo?.etichetta) {
        const testo = s.nodo.etichetta;
        const larghezza = contesto.measureText(testo).width;
        const x = Math.min(w - larghezza - 8, Math.max(8, s.p.x + s.raggio + 6));
        const y = Math.max(16, Math.min(h - 10, s.p.y - 16));
        contesto.fillStyle = notte ? 'rgba(11, 15, 22, .96)' : 'rgba(255, 255, 255, .98)';
        contesto.strokeStyle = notte ? '#f5a623' : '#b45309';
        contesto.lineWidth = 1;
        contesto.beginPath();
        if (contesto.roundRect) contesto.roundRect(x - 6, y - 10, larghezza + 12, 20, 8);
        else contesto.rect(x - 6, y - 10, larghezza + 12, 20);
        contesto.fill();
        contesto.stroke();
        contesto.fillStyle = notte ? '#ffffff' : '#1b1f24';
        contesto.textAlign = 'left';
        contesto.fillText(testo, x, y);
        stato.etichette.push({ id: s.id, x: x - 6, y: y - 10, w: larghezza + 12, h: 20 });
      }
    }

    if (stato.movimento && !stato.trascinando) {
      stato.camera.yaw += 0.0022;
      stato.raf = requestAnimationFrame(disegna);
    } else {
      stato.raf = 0;
    }
  }

  function avvia() {
    if (!stato.raf) stato.raf = requestAnimationFrame(disegna);
  }

  function trovaNodo(x, y) {
    const daEtichetta = colpisce(stato.etichette, x, y);
    if (daEtichetta) return daEtichetta;
    let migliore = null;
    for (const s of stato.schermo) {
      const d = Math.hypot(s.p.x - x, s.p.y - y);
      if (d <= s.raggio + 8 && (!migliore || d < migliore.d)) migliore = { id: s.id, d };
    }
    return migliore?.id ?? null;
  }

  const suPointerDown = (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    stato.trascinando = true;
    stato.mosso = false;
    stato.ultimo = { x: e.clientX, y: e.clientY };
    canvas.style.cursor = 'grabbing';
  };
  const suPointerMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left; const y = e.clientY - rect.top;
    if (!stato.trascinando) {
      const id = trovaNodo(x, y);
      canvas.style.cursor = id ? 'pointer' : 'grab';
      if (id !== stato.hover) {
        stato.hover = id;
        if (!stato.raf) disegna();
      }
      return;
    }
    const dx = e.clientX - stato.ultimo.x; const dy = e.clientY - stato.ultimo.y;
    if (Math.hypot(dx, dy) > 3) stato.mosso = true;
    stato.camera.yaw += dx * 0.006;
    stato.camera.pitch = Math.max(-1.35, Math.min(1.35, stato.camera.pitch + dy * 0.004));
    stato.ultimo = { x: e.clientX, y: e.clientY };
    if (!stato.raf) disegna();
  };
  const suPointerUp = (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left; const y = e.clientY - rect.top;
    stato.trascinando = false;
    canvas.style.cursor = 'grab';
    if (!stato.mosso) {
      const id = trovaNodo(x, y);
      if (id) stato.onScelta(id);
    }
  };
  const suPointerLeave = () => {
    if (stato.hover) { stato.hover = null; if (!stato.raf) disegna(); }
    if (!stato.trascinando) canvas.style.cursor = 'grab';
  };
  const suWheel = (e) => {
    e.preventDefault();
    stato.camera.zoom = Math.max(0.55, Math.min(2.4, stato.camera.zoom * (e.deltaY > 0 ? 0.92 : 1.08)));
    if (!stato.raf) disegna();
  };
  const suTastiera = (e) => {
    if (e.key === 'ArrowLeft') stato.camera.yaw -= 0.08;
    else if (e.key === 'ArrowRight') stato.camera.yaw += 0.08;
    else if (e.key === 'ArrowUp') stato.camera.pitch = Math.max(-1.35, stato.camera.pitch - 0.06);
    else if (e.key === 'ArrowDown') stato.camera.pitch = Math.min(1.35, stato.camera.pitch + 0.06);
    else if (e.key === '+' || e.key === '=') stato.camera.zoom = Math.min(2.4, stato.camera.zoom * 1.08);
    else if (e.key === '-') stato.camera.zoom = Math.max(0.55, stato.camera.zoom * 0.92);
    else return;
    e.preventDefault();
    if (!stato.raf) disegna();
  };

  canvas.addEventListener('pointerdown', suPointerDown);
  canvas.addEventListener('pointermove', suPointerMove);
  canvas.addEventListener('pointerup', suPointerUp);
  canvas.addEventListener('pointercancel', suPointerUp);
  canvas.addEventListener('pointerleave', suPointerLeave);
  canvas.addEventListener('wheel', suWheel, { passive: false });
  canvas.addEventListener('keydown', suTastiera);
  const osservatore = new ResizeObserver(() => { if (!stato.raf) disegna(); });
  osservatore.observe(canvas);
  const osservatoreTema = new MutationObserver(() => { if (!stato.raf) disegna(); });
  osservatoreTema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });

  ricalcola();
  avvia();

  return {
    aggiorna(nuovi = {}) {
      if (nuovi.nodi) stato.nodi = nuovi.nodi;
      if (nuovi.archi) stato.archi = nuovi.archi;
      if (nuovi.accese) stato.accese = nuovi.accese;
      if ('selezione' in nuovi) stato.selezione = nuovi.selezione;
      if ('movimento' in nuovi) stato.movimento = nuovi.movimento;
      if (nuovi.onScelta) stato.onScelta = nuovi.onScelta;
      if (firmaDati() !== stato.firma) ricalcola();
      if (stato.movimento && !stato.trascinando) avvia(); else disegna();
    },
    ridisegna() { disegna(); },
    distruggi() {
      cancelAnimationFrame(stato.raf);
      osservatore.disconnect();
      osservatoreTema.disconnect();
      canvas.removeEventListener('pointerdown', suPointerDown);
      canvas.removeEventListener('pointermove', suPointerMove);
      canvas.removeEventListener('pointerup', suPointerUp);
      canvas.removeEventListener('pointercancel', suPointerUp);
      canvas.removeEventListener('pointerleave', suPointerLeave);
      canvas.removeEventListener('wheel', suWheel);
      canvas.removeEventListener('keydown', suTastiera);
    },
    scelte() { return stato.schermo.map(({ id, p }) => ({ id, x: p.x, y: p.y })); },
    ricentra() { stato.camera.yaw = -0.45; stato.camera.pitch = 0.24; stato.camera.zoom = stato.camera.mira ? 1.7 : 1; if (!stato.raf) disegna(); },
    debug() { return { camera: { ...stato.camera }, nodi: stato.nodi.length, archi: stato.archi.length, pos: [...stato.pos.entries()].slice(0, 4), schermo: stato.schermo.slice(0, 4), w: canvas.clientWidth, h: canvas.clientHeight }; },
  };
}
