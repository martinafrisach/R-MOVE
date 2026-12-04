/* R-MOVE en operación · DEMO
 * Maqueta de cómo funcionaría R-MOVE como centro de decisión para los planes alternativos de transporte, en cuatro
 * pestañas: sala de seguimiento (día D), plan alternativo, evaluación y fichas municipales.
 * Lo ficticio (la incidencia y sus horas, indicadores en tiempo real, flota, reparto de viajeros, reglas para dimensionar
 * las rutas, perfil horario y evaluación) está en demo_data.json. Lo que sale del análisis real se lee de
 * observatorio.json y de la red de Rodalies:
 *   - municipios afectados, su acción y los viajes que se pierden (misma regla que el Planificador: coefMunicipio,
 *     simular y accionGestion de observatorio.js; si cambian allí, hay que cambiarlas aquí),
 *   - el efecto de cada incidencia en cada municipio, su alternativa, su motorización y su posición en el índice,
 *   - el bus del AMB en el corte de Gavà (notebook 06) y el efecto en los barrios con estación (notebook 04).
 */
(function () {
  'use strict';

  const DATA_URL = '../../data/processed/rmove/observatorio/observatorio.json';
  const BASE_URL = '../../data/processed/rmove/observatorio/municipios_mapa.geojson';
  const RAIL_URL = 'railway-network.geojson';
  const DEMO_URL = 'demo_data.json';
  const ALT_NOMBRE = { bus_interurbano: 'bus interurbano', fgc: 'FGC', amb: 'bus AMB' };
  const GRUPO = { dependientes: 'Dependiente de Rodalies', cercanos: 'Cercano sin metro/FGC', metro_fgc: 'Con metro/FGC' };
  const LINEAS = ['R1', 'R2N', 'R2S', 'R3', 'R4', 'R7'];
  /* Tipos del plan: los tres escenarios del Planificador y las obras, que se calculan como una huelga anunciada (con aviso) */
  const TIPOS_PLAN = [
    { id: 'averia', nombre: 'Avería sin aviso', modelo: 'averia', tramo: true },
    { id: 'obras', nombre: 'Obras programadas (con aviso)', modelo: 'anunciada', tramo: true },
    { id: 'huelga', nombre: 'Huelga', modelo: 'huelga', tramo: false },
    { id: 'anunciada', nombre: 'Huelga anunciada', modelo: 'anunciada', tramo: false },
  ];

  let D = null, RAIL = null, BASE = null, X = null, mapa = null, planActual = null;
  const COMARCA = new Map();
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (x, d = 0) => x == null || isNaN(x) ? '—' : Number(x).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' }).replace('-', '−');
  const pct = (x, d = 0) => { if (x == null) return '—'; const r = Number(x.toFixed(d)); return r === 0 ? '≈ 0 %' : (r > 0 ? '+' : '') + nf(r, d) + ' %'; };
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const fecha = (f) => { const [y, m, d] = f.split('-'); return `${d}/${m}/${y}`; };
  const listaY = (xs) => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' y ' + xs[xs.length - 1];
  const cien = (x) => Math.round(x / 100) * 100;
  /* Hora del día a partir de la hora de inicio («06:42») y los minutos transcurridos */
  const hora = (inicio, min) => { const [h, m] = inicio.split(':').map(Number), t = h * 60 + m + min; return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
  const hayBus = () => !!(D && D.hay_bus && D.bus);

  // ------------------------------------------------------------------ red de Rodalies
  const lineaRed = (id) => RAIL && RAIL.features.find((f) => f.geometry.type === 'LineString' && f.properties.id === id);
  const estacion = (id) => RAIL && RAIL.features.find((f) => f.properties.kind === 'station' && f.properties.id === id);
  const nomEst = (id) => estacion(id)?.properties.name || id;
  const paradas = (l) => (lineaRed(l)?.properties.stops || []).filter((id) => estacion(id));
  const colorLinea = (l) => { const f = lineaRed(l); return f ? f.properties.color : css('--ink-2'); };
  const nombreLinea = (l) => ({ R2S: 'R2 Sud', R2N: 'R2 Nord' }[l] || l);
  const chipLinea = (l) => `<span class="chip" style="background:${colorLinea(l)}">${esc(nombreLinea(l))}</span>`;
  /* Estación de llegada en Barcelona: Sants si la línea pasa por ella; si no, la primera de Barcelona */
  const llegadaBcn = (l) => { const ps = paradas(l).filter((id) => /^Barcelona/.test(nomEst(id))); return ps.find((id) => /Sants/.test(nomEst(id))) || ps[0]; };
  function tramoIdx(l, tramo) {
    const ps = paradas(l), [a, b] = tramo.map((id) => ps.indexOf(id)).sort((p, q) => p - q);
    return a < 0 || b < 0 ? null : [a, b];
  }

  // ------------------------------------------------------------------ modelo (igual que el Planificador)
  function coefMunicipio(tipo, linea, m) {
    const C = tipo.coeficientes;
    if (tipo.id === 'averia') {
      if (!m.lineas.includes(linea)) return null;
      if (m.grupo === 'dependientes') return m.lineas.length === 1 ? C.dependiente_linea_cortada : C.dependiente_otra_linea;
      return C[m.grupo];
    }
    if (linea !== 'todas' && !m.lineas.includes(linea)) return null;
    if (m.grupo === 'dependientes') return C.lineas[m.lineas_clave] || C.grupos.dependientes;
    return C.grupos[m.grupo];
  }
  function simular(tipoId, linea) {
    const tipo = D.tipos.find((t) => t.id === tipoId);
    const filas = D.municipios.map((m) => {
      const c = coefMunicipio(tipo, linea, m), v = m.viajes_referencia;
      return c ? { m, c, perdidos: v * c.efecto / 100, lo: v * c.ic_inf / 100, hi: v * c.ic_sup / 100 } : null;
    }).filter(Boolean);
    const dep = filas.filter((f) => f.m.grupo === 'dependientes'), sum = (k) => dep.reduce((s, f) => s + f[k], 0);
    return { tipo, filas, dep, perdidos: sum('perdidos'), lo: sum('lo'), hi: sum('hi'), expuestos: dep.reduce((s, f) => s + f.m.viajes_referencia, 0) };
  }
  function accionGestion(m) {
    const a = m.alternativa || {};
    if (m.grupo === 'metro_fgc') return { nivel: 'baja', txt: 'Solo información', det: 'Tiene metro o FGC: en los días de caos no cae.' };
    if (a.clase === 'sin alternativa' || !a.mejor) return { nivel: 'alta', txt: 'Lanzadera de bus', det: 'No hay transporte público alternativo directo: sin lanzadera, solo queda el coche o no viajar.' };
    if (a.clase === 'débil') return { nivel: 'media', txt: `Reforzar ${ALT_NOMBRE[a.mejor]}`, det: `Hay ${ALT_NOMBRE[a.mejor]} (${nf(a.t_alt)} min, ${nf(a.salidas_h_alt, 1)} salidas/h), pero más lento o con poca frecuencia.` };
    return { nivel: 'baja', txt: `Informar: ${ALT_NOMBRE[a.mejor]}`, det: `${cap(ALT_NOMBRE[a.mejor])} es una buena alternativa (${nf(a.t_alt)} min): basta con avisar.` };
  }
  const ORDEN_NIVEL = { alta: 0, media: 1, baja: 2 };
  /* Municipios afectados, ordenados como en el Planificador: primero los dependientes sin alternativa, luego los que pierden más */
  function prioridades(r) {
    return r.filas.map((f) => ({ ...f, acc: accionGestion(f.m) }))
      .sort((a, b) => (a.m.grupo === 'dependientes' ? 0 : 1) - (b.m.grupo === 'dependientes' ? 0 : 1) || ORDEN_NIVEL[a.acc.nivel] - ORDEN_NIVEL[b.acc.nivel] || a.perdidos - b.perdidos);
  }

  // ------------------------------------------------------------------ bus del AMB (notebook 06)
  const busLineas = () => hayBus() ? D.bus.gava.lineas.filter((l) => l.tipo === 'a Barcelona') : [];
  const busCorredor = () => hayBus() ? D.bus.gava.grupos.find((g) => g.corredor === 'R2S' && g.tipo === 'a Barcelona') : null;
  const enCorredorBus = (m) => hayBus() && busLineas().some((l) => l.municipio === m.nombre);

  // ------------------------------------------------------------------ utilidades de interfaz
  const tip = $('tooltip');
  document.addEventListener('mousemove', (ev) => {
    const t = ev.target.closest && ev.target.closest('[data-tip]');
    if (!t) { tip.hidden = true; return; }
    tip.innerHTML = t.getAttribute('data-tip'); tip.hidden = false;
    const w = tip.offsetWidth, x = ev.clientX + 14;
    tip.style.left = (x + w > innerWidth ? ev.clientX - w - 14 : x) + 'px';
    tip.style.top = (ev.clientY + 14) + 'px';
  });
  let toastT;
  function toast(txt) {
    const t = $('toast'); t.innerHTML = `<b>Demo:</b> ${esc(txt)}. No se ha enviado nada.`; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200);
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-accion]'); if (b) toast(b.dataset.accion); });
  const kpi = (v, t, o = {}) => `<div class="dm-kpi"${o.tip ? ` data-tip="${esc(o.tip)}"` : ''}><small>${t}</small><strong class="${o.cls || ''}">${v}</strong>${o.sub ? `<span>${o.sub}</span>` : ''}</div>`;
  const opciones = (sel, items, val) => { sel.innerHTML = items.map(([v, t]) => `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(t)}</option>`).join(''); };

  // ================================================================== 1 · Sala de seguimiento
  function pintarSala() {
    const I = X.incidencia, L = I.limite_minutos, ahora = I.minutos_transcurridos, act = X.actuaciones;
    const [a, b] = I.tramo.map(nomEst), plan = act.find((x) => /activado/i.test(x.titulo)), bus = act.find((x) => /primer bus/i.test(x.titulo));
    const fin = Math.max(L, ahora) + 10, x = (m) => `${m / fin * 100}%`, aTiempo = bus && bus.minuto <= L;
    $('dd-incidencia').innerHTML = `
      <div class="al-txt">
        <p class="al-top"><span class="al-badge"><i aria-hidden="true"></i>Incidencia activa</span>${esc(I.deteccion)} a las ${esc(I.inicio)}</p>
        <h2>${chipLinea(I.linea)}<span>Corte entre ${esc(a)} y ${esc(b)}</span></h2>
        <p class="al-det">${esc(I.tipo)} · duración prevista: ${esc(I.duracion_prevista)} · ${nf(I.trenes_cancelados)} trenes cancelados hasta ahora</p>
      </div>
      <div class="al-plan">
        <p class="al-plan-t"><b>Plan alternativo</b>${plan ? ` activado a las ${hora(I.inicio, plan.minuto)}` : ''}${bus ? ` · primer bus a las ${hora(I.inicio, bus.minuto)}` : ''}</p>
        <div class="rl-barra" role="img" aria-label="${esc(`Primer bus a los ${bus ? bus.minuto : '—'} minutos; límite de ${L} minutos`)}">
          <span class="rl-hecho ${aTiempo ? 'ok' : 'mal'}" style="width:${x(bus ? bus.minuto : ahora)}"></span>
          <span class="rl-limite" style="left:${x(L)}"></span>
          ${act.map((e) => `<i class="rl-hito" style="left:${x(e.minuto)}" data-tip="${esc(`<b>${hora(I.inicio, e.minuto)} · ${e.titulo}</b><br>${e.detalle}`)}"></i>`).join('')}
          <span class="rl-ahora" style="left:${x(ahora)}" data-tip="${esc(`Ahora: ${hora(I.inicio, ahora)}`)}"></span>
        </div>
        <p class="al-plan-pie"><span class="${aTiempo ? 'ok' : 'mal'}">${bus ? `${nf(bus.minuto)} min hasta el primer bus` : ''}</span><span>Límite del contrato-programa: ${nf(L)} min</span></p>
      </div>`;

    const r = simular(I.tipo_escenario, I.linea), K = X.indicadores_dia_d;
    $('dd-kpis').innerHTML = [
      kpi(`≈ ${nf(cien(r.expuestos))}`, 'Viajes diarios expuestos en el corredor', { sub: `Municipios dependientes de la ${nombreLinea(I.linea)}`, tip: `Del análisis: ${nf(r.expuestos)} viajes a Barcelona un día normal desde ${r.dep.length} municipios dependientes.` }),
      kpi(pct(K.caida_validaciones_tramo), 'Validaciones en las estaciones afectadas', { cls: 'down', sub: 'Respecto a un día normal del mismo tipo' }),
      kpi(`${nf(K.ocupacion_expres)} %`, 'Ocupación media del bus exprés', { cls: 'down', sub: `${nf(K.lineas_saturadas)} líneas por encima del 100 %` }),
      kpi(pct(K.trafico_accesos), 'Tráfico en los accesos', { cls: 'down', sub: esc(K.accesos) }),
    ].join('');

    // Esquema de la línea: estaciones con la variación de validaciones; el tramo cortado, cerrado
    const ps = paradas(I.linea), t = tramoIdx(I.linea, I.tramo), V = X.validaciones_estacion || {};
    $('dd-estaciones').innerHTML = ps.map((id, i) => {
      const corte = t && i >= t[0] && i <= t[1], seg = t && i >= t[0] && i < t[1], v = V[id];
      return `<li class="${corte ? 'corte' : ''}${seg ? ' seg-corte' : ''}" style="--lc:${colorLinea(I.linea)}"><i aria-hidden="true"></i><b>${esc(nomEst(id).replace(/^Barcelona[- ]/, ''))}</b><span class="${corte ? 'mal' : v > 0 ? 'up' : 'down'}">${corte ? 'cerrada' : pct(v)}</span></li>`;
    }).join('');

    // Flota de refuerzo y petición: 2 buses por cada exprés por encima del 100 %
    $('dd-flota').innerHTML = X.flota.map((f) => `<li><div><b>${esc(f.operador)}</b><span>${esc(f.estado)}</span></div><div class="fl-n"><b>${nf(f.buses)} buses</b><span class="${f.nivel}">${esc(f.situacion)}</span></div></li>`).join('');
    const pedir = 2 * X.expres_tiempo_real.filter((e) => e.ocupacion > 100).length;
    $('dd-pedir').textContent = `Pedir ${nf(pedir)} buses más`;

    // Bus exprés en tiempo real; la subida en el corte de Gavà es real (notebook 06)
    const BL = new Map(busLineas().map((l) => [l.linea, l])), conSubida = hayBus();
    $('dd-expres').innerHTML = `<thead><tr><th scope="col">Línea</th>${conSubida ? '<th scope="col" class="num">Subida en el corte de Gavà</th>' : ''}<th scope="col">Ocupación ahora</th><th scope="col" class="num">Frecuencia</th><th scope="col">Estado</th></tr></thead>
      <tbody>${X.expres_tiempo_real.map((e) => {
        const est = e.ocupacion > 110 ? ['alta', 'Saturada'] : e.ocupacion > 100 ? ['media', 'Refuerzo en camino'] : ['baja', 'Normal'], l = BL.get(e.linea);
        return `<tr><th scope="row">${esc(e.linea)}</th>${conSubida ? `<td class="num up">${l ? pct(l.efecto, 1) : '—'}</td>` : ''}
          <td><span class="oc"><span class="oc-b" aria-hidden="true"><i class="${e.ocupacion > 100 ? 'mal' : 'bien'}" style="width:${Math.min(e.ocupacion, 120) / 120 * 100}%"></i></span><b>${nf(e.ocupacion)} %</b></span></td>
          <td class="num">cada ${nf(e.frecuencia_min)} min</td><td><em class="acc ${est[0]}">${est[1]}</em></td></tr>`;
      }).join('')}</tbody>`;
    const G = busCorredor();
    $('dd-expres-nota').innerHTML = conSubida && G ? `La subida es real: validaciones del bus del AMB a Barcelona en el incendio de Gavà (${fecha(D.bus.gava.periodo[0])}); todo el corredor subió un <strong class="up">${pct(G.efecto, 1)}</strong>.` : '';

    $('dd-actuaciones').innerHTML = act.map((e) => `<li class="${e.minuto <= ahora ? 'hecho' : ''}"><time>${hora(I.inicio, e.minuto)}</time><div><b>${esc(e.titulo)}.</b> ${esc(e.detalle)}</div></li>`).join('');

    // Comunicación preparada: mensajes generados con los municipios reales del escenario
    const prio = prioridades(r), afect = prio.filter((f) => f.m.grupo !== 'metro_fgc'), peores = prio.filter((f) => f.perdidos < 0).slice(0, 3).map((f) => f.m.nombre);
    const saturada = X.expres_tiempo_real.slice().sort((p, q) => q.ocupacion - p.ocupacion)[0];
    const sust = X.reglas_plan.sustitucion, tramo = t ? ps.slice(t[0], t[1] + 1).map(nomEst) : [a, b];
    const msgs = [
      ['App y web de Rodalies', `${nombreLinea(I.linea)} cortada entre ${a} y ${b}. Buses de sustitución entre ${listaY(tramo)} cada ${sust.frecuencia_min} min. Bus exprés ${saturada.linea} muy lleno: si puedes, sal más tarde.`, 'Revisar y publicar', 'Mensaje publicado en la app y la web de Rodalies'],
      [`Ayuntamientos afectados (${afect.length})`, 'Plan alternativo activado. Se adjuntan las paradas de refuerzo, los horarios y la ficha del municipio. Previsión: servicio restablecido por la tarde.', 'Enviar a los ayuntamientos', 'Aviso enviado a los ayuntamientos'],
      ['Empresas y patronales', `Trabajadores de ${listaY(peores)}: impacto alto hasta la tarde. Se recomienda teletrabajo u horario flexible hoy.`, 'Enviar a las patronales', 'Aviso enviado a las patronales'],
    ];
    $('dd-comunicacion').innerHTML = msgs.map(([q, txt, btn, acc]) => `<div class="com"><p class="com-q">${esc(q)}</p><p>${esc(txt)}</p><button type="button" class="dm-btn ghost" data-accion="${esc(acc)}">${esc(btn)}</button></div>`).join('');
  }

  /* Mapa: municipios de fondo, la red en gris, la línea afectada en su color y el tramo cortado discontinuo */
  function pintarMapa() {
    if (mapa || !window.L) return;
    const I = X.incidencia, linea = lineaRed(I.linea);
    mapa = L.map('dd-mapa', { zoomControl: true, scrollWheelZoom: false, boxZoom: false, keyboard: false, zoomSnap: 0.1, attributionControl: true });
    mapa.zoomControl.setPosition('bottomright');
    mapa.attributionControl.setPrefix('').addAttribution('Límites: ICGC · Red: GTFS Renfe');
    // La vista se fija antes de añadir capas (Leaflet no puede recortar líneas sin vista)
    if (linea) mapa.fitBounds(L.latLngBounds(linea.geometry.coordinates.map(([x, y]) => [y, x])), { padding: [20, 20] });
    else mapa.setView([41.3, 1.95], 10);
    if (BASE) L.geoJSON(BASE, { interactive: false, style: () => ({ color: css('--land-edge'), weight: 0.6, fillColor: css('--land'), fillOpacity: 1 }) }).addTo(mapa);
    (RAIL ? RAIL.features : []).filter((f) => f.geometry.type === 'LineString' && f.properties.id !== I.linea && f.properties.id !== 'R2')
      .forEach((f) => L.geoJSON(f, { interactive: false, style: { color: css('--neutral'), weight: 2, opacity: 0.7 } }).addTo(mapa));
    if (!linea) return;
    const coords = linea.geometry.coordinates;
    L.geoJSON(linea, { interactive: false, style: { color: css('--land-edge'), weight: 7, opacity: 0.9 } }).addTo(mapa);
    L.geoJSON(linea, { interactive: false, style: { color: linea.properties.color, weight: 4 } }).addTo(mapa);
    const pts = I.tramo.map(estacion).filter(Boolean);
    if (pts.length === 2) {
      const cerca = (p) => { const [lx, ly] = p.geometry.coordinates; let k = 0, dm = Infinity; coords.forEach(([x, y], i) => { const d = (x - lx) ** 2 + (y - ly) ** 2; if (d < dm) { dm = d; k = i; } }); return k; };
      const [i0, i1] = pts.map(cerca).sort((p, q) => p - q), tramo = coords.slice(i0, i1 + 1).map(([x, y]) => [y, x]);
      L.polyline(tramo, { interactive: false, color: css('--surface'), weight: 9 }).addTo(mapa);
      L.polyline(tramo, { interactive: false, color: css('--bad'), weight: 5, dashArray: '2 9', lineCap: 'round' }).addTo(mapa);
    }
    const lado = { [I.tramo[0]]: 'left', [I.tramo[1]]: 'top' };
    paradas(I.linea).map(estacion).forEach((s) => {
      const [x, y] = s.geometry.coordinates, corte = s.properties.id in lado;
      const c = L.circleMarker([y, x], { radius: corte ? 6 : 4, color: corte ? css('--bad') : linea.properties.color, weight: 2, fillColor: css('--surface'), fillOpacity: 1 }).addTo(mapa);
      c.bindTooltip(esc(s.properties.name), { direction: lado[s.properties.id] || 'top', permanent: corte, className: 'dd-est' + (corte ? ' corte' : '') });
    });
    $('dd-mapa-ley').innerHTML = `<span><i style="background:${linea.properties.color}"></i>${esc(nombreLinea(I.linea))}</span><span><i class="corte"></i>Tramo cortado</span>`;
  }

  // ================================================================== 2 · Plan alternativo
  function initPlan() {
    const I = X.incidencia;
    opciones($('pl-linea'), LINEAS.filter(lineaRed).map((l) => [l, nombreLinea(l)]), I.linea);
    opciones($('pl-tipo'), TIPOS_PLAN.map((t) => [t.id, t.nombre]), I.tipo_escenario);
    $('pl-inicio').value = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
    const conTramo = () => { $('pl-tramo').disabled = !TIPOS_PLAN.find((t) => t.id === $('pl-tipo').value).tramo; };
    const tramos = () => {
      const l = $('pl-linea').value, ps = paradas(l), ops = [['toda', 'Toda la línea']];
      if (l === I.linea) ops.unshift([I.tramo.join('|'), `${nomEst(I.tramo[0])} – ${nomEst(I.tramo[1])}`]);
      ps.slice(0, -1).forEach((id, i) => ops.push([`${id}|${ps[i + 1]}`, `${nomEst(id)} – ${nomEst(ps[i + 1])}`]));
      opciones($('pl-tramo'), ops, ops[0][0]); conTramo();
    };
    $('pl-linea').addEventListener('change', tramos);
    $('pl-tipo').addEventListener('change', conTramo);
    tramos();
    $('pl-form').addEventListener('submit', (e) => { e.preventDefault(); calcularPlan(); });
    $('pl-csv').addEventListener('click', descargarPlan);
    calcularPlan();
  }

  function calcularPlan() {
    const linea = $('pl-linea').value, tipo = TIPOS_PLAN.find((t) => t.id === $('pl-tipo').value), dias = Math.max(1, +$('pl-dias').value || 1);
    const tramoVal = $('pl-tramo').value, tramo = tipo.tramo && tramoVal !== 'toda' ? tramoVal.split('|') : null;
    const r = simular(tipo.modelo, linea), prio = prioridades(r), R = X.reglas_plan;
    const perd = Math.max(-r.perdidos, 0), lo = Math.max(-r.hi, 0), hi = Math.max(-r.lo, 0);

    // Rutas: dimensionadas con reglas sencillas (demo) a partir de los viajes que pierde cada municipio (real)
    const llegada = llegadaBcn(linea), destino = llegada ? nomEst(llegada) : 'Barcelona';
    const busesPara = (viajes) => Math.max(2, Math.ceil(viajes * R.parte_en_punta / R.plazas_bus / R.vueltas_en_punta));
    const rutas = [];
    if (tramo) {
      const ps = paradas(linea), t = tramoIdx(linea, tramo), est = t ? ps.slice(t[0], t[1] + 1).map(nomEst) : tramo.map(nomEst);
      rutas.push({ ruta: 'Bus de sustitución del tramo', recorrido: est.join(' → '), frecuencia: `cada ${R.sustitucion.frecuencia_min} min`, buses: R.sustitucion.buses, quien: 'Concesionaria de la zona' });
    }
    prio.filter((f) => f.m.grupo === 'dependientes' && f.perdidos < 0 && f.acc.nivel !== 'baja').forEach((f) => {
      const alta = f.acc.nivel === 'alta';
      rutas.push({ ruta: alta ? `Lanzadera desde ${f.m.nombre}` : `Refuerzo del ${ALT_NOMBRE[f.m.alternativa.mejor]} en ${f.m.nombre}`,
        recorrido: `${f.m.nombre} → ${destino}`, frecuencia: `cada ${(alta ? R.lanzadera : R.refuerzo).frecuencia_min} min`, buses: busesPara(-f.perdidos), quien: alta ? 'Concesionaria de la zona' : 'Operador de la línea' });
    });
    const BL = busLineas().filter((l) => l.efecto > 30).sort((p, q) => q.efecto - p.efecto);
    if (linea === 'R2S' && BL.length) rutas.push({ ruta: 'Refuerzo de las exprés', recorrido: `${listaY(BL.slice(0, 3).map((l) => l.linea))} hacia Barcelona`, frecuencia: R.expres ? R.expres.frecuencia : '+3–4 exp./h', buses: R.expres ? R.expres.buses : 8, quien: 'Operadores de las líneas' });
    const buses = rutas.reduce((s, x) => s + x.buses, 0);

    $('pl-kpis').innerHTML = [
      kpi(`≈ ${nf(cien(r.expuestos))}`, 'Viajes diarios expuestos', { sub: `${r.dep.length} municipios dependientes de la ${nombreLinea(linea)}` }),
      kpi(nf(cien(perd)), 'Viajes que no se harán', { cls: 'down', sub: `al día (entre ${nf(cien(lo))} y ${nf(cien(hi))})${dias > 1 ? ` · ${nf(dias)} días` : ''}`, tip: 'Coeficientes del Planificador con su intervalo del 95 %.' }),
      kpi(nf(buses), 'Buses necesarios en la punta', { sub: `${rutas.length} rutas del plan` }),
      kpi('—', 'Coste estimado del plan', { sub: 'Según las tarifas de las concesionarias' }),
    ].join('');

    // Adónde irán los viajeros: «No viajan» es el efecto del escenario (real); el resto se reparte (demo)
    const noViajan = r.expuestos ? perd / r.expuestos * 100 : 0, M = X.reparto_viajeros.modos, tot = M.reduce((s, x) => s + x.peso, 0);
    const partes = [...M.map((x, i) => ({ t: x.modo, v: x.peso / tot * (100 - noViajan), c: ['--up', '--brand', '--route', '--warnc'][i] })), { t: 'No viajan', v: noViajan, c: '--neutral' }];
    $('pl-reparto').innerHTML = `<div class="rp-barra" role="img" aria-label="${esc(partes.map((p) => `${p.t}: ${nf(p.v)} %`).join(', '))}">${partes.map((p) => `<span style="flex:${p.v};background:var(${p.c})" data-tip="${esc(`<b>${p.t}</b><br>${nf(p.v, 1)} % de los viajeros`)}">${p.v >= 7 ? nf(p.v) + ' %' : ''}</span>`).join('')}</div>
      <p class="dd-mapa-ley">${partes.map((p) => `<span><i style="background:var(${p.c})"></i>${esc(p.t)}</span>`).join('')}</p>`;

    // Rutas y barrios de llegada (estaciones reales de la línea en Barcelona)
    const ev = (D.barrios_averias || []).find((x) => x.linea === linea), todos = (D.barrios || []).find((x) => x.caso === 'Todos los días de caos' && x.sentido === 'ida');
    $('pl-rutas-sub').innerHTML = ev ? `Destino: barrios con estación. En la avería de la ${nombreLinea(linea)} del ${fecha(ev.fecha)}, los viajes a esos barrios cayeron un ${pct(ev.ida_con_estacion, 1)}; al resto, un ${pct(ev.ida_sin_estacion, 1)}.`
      : todos ? `Destino: barrios con estación. En los días de caos, las llegadas a esos barrios cayeron un ${pct(todos.con_estacion, 1)}; al resto, un ${pct(todos.sin_estacion, 1)}.` : '';
    $('pl-rutas').innerHTML = `<thead><tr><th scope="col">Ruta</th><th scope="col">Recorrido</th><th scope="col" class="num">Frecuencia en la punta</th><th scope="col" class="num">Buses</th><th scope="col">Quién</th></tr></thead>
      <tbody>${rutas.map((x) => `<tr><th scope="row">${esc(x.ruta)}</th><td>${esc(x.recorrido)}</td><td class="num">${esc(x.frecuencia)}</td><td class="num">${nf(x.buses)}</td><td>${esc(x.quien)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Ningún municipio necesita rutas en este escenario.</td></tr>'}</tbody>
      ${rutas.length ? `<tfoot><tr><th scope="row" colspan="3">Total</th><td class="num">${nf(buses)}</td><td></td></tr></tfoot>` : ''}`;
    const B = (X.estaciones_barrio || {}).barrios || {};
    $('pl-barrios').innerHTML = paradas(linea).filter((id) => /^Barcelona/.test(nomEst(id))).map((id) => `<li><b>${esc(B[id] || nomEst(id).replace(/^Barcelona[- ]/, ''))}</b><span>${esc(nomEst(id))}</span></li>`).join('');

    // Municipios priorizados (reales); cada tarjeta abre la ficha del municipio
    $('pl-mun-sub').textContent = `Del análisis: los municipios de la ${nombreLinea(linea)}, con la acción que propone el Planificador. Primero los dependientes sin alternativa.`;
    const n = D.municipios.filter((m) => m.rango_vulnerabilidad).length;
    $('pl-municipios').innerHTML = prio.map((f) => `<button type="button" class="pm" data-ficha="${f.m.codigo}" aria-label="${esc(`${f.m.nombre}: ${f.acc.txt}. Abrir su ficha`)}">
        <span class="pm-top"><b>${esc(f.m.nombre)}</b><span class="pm-ind" data-tip="${esc('Posición en el índice del Observatorio: caída media en los días de caos (1 = el que más cae)')}">${f.m.rango_vulnerabilidad ? `${f.m.rango_vulnerabilidad}.º de ${n}` : ''}</span></span>
        <em class="acc ${f.acc.nivel}">${esc(f.acc.txt)}</em>
        <span class="pm-det">${esc(f.acc.det)}</span>
        <span class="pm-v">${f.perdidos < 0 ? `<b>${nf(-f.perdidos)}</b> viajes menos al día` : 'Sin caída prevista'}</span></button>`).join('');

    planActual = { linea, tipo, rutas, prio };
  }

  function descargarPlan() {
    if (!planActual) return;
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`, P = planActual;
    const filas = [['Tipo', 'Nombre', 'Detalle', 'Valor'],
      ...P.rutas.map((x) => ['Ruta', x.ruta, `${x.recorrido} · ${x.frecuencia}`, x.buses]),
      ...P.prio.map((f) => ['Municipio', f.m.nombre, f.acc.txt, Math.round(Math.max(-f.perdidos, 0))])];
    const csv = '﻿# DEMO R-MOVE en operación: rutas ficticias; municipios y viajes del análisis\n' + filas.map((r) => r.map(q).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `demo_plan_${P.linea}_${P.tipo.id}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ================================================================== 3 · Evaluación
  function initEvaluacion() {
    opciones($('ev-periodo'), X.evaluacion.periodos.map((p, i) => [String(i), p.nombre]), '0');
    $('ev-periodo').addEventListener('change', pintarEvaluacion);
    $('ev-informe').addEventListener('click', () => window.print());
  }
  function pintarEvaluacion() {
    const E = X.evaluacion, P = E.periodos[+$('ev-periodo').value || 0], L = X.incidencia.limite_minutos;
    const inc = P.lineas.reduce((s, x) => s + x.incidencias_largas, 0);
    const aTiempo = P.lineas.reduce((s, x) => s + x.planes_a_tiempo * x.incidencias_largas, 0) / Math.max(inc, 1);
    const perd = P.lineas.reduce((s, x) => s + x.viajes_perdidos, 0);
    $('ev-kpis').innerHTML = [
      kpi(nf(inc), `Incidencias de más de ${nf(L)} min`, { sub: 'Obligan a activar el plan alternativo' }),
      kpi(`${nf(aTiempo)} %`, 'Planes activados a tiempo', { cls: aTiempo < 75 ? 'down' : '', sub: `Primer bus antes de ${nf(L)} min` }),
      kpi(nf(perd), 'Viajes perdidos', { cls: 'down', sub: 'Suma de las líneas' }),
      kpi(`≈ ${nf(P.coste_medidas_meur)} M€`, 'Coste de las medidas paliativas', { sub: P.nombre }),
    ].join('');
    $('ev-tabla').innerHTML = `<thead><tr><th scope="col">Línea</th><th scope="col" class="num">Incidencias &gt; ${nf(L)} min</th><th scope="col" class="num">Horas de afectación</th><th scope="col" class="num">Viajes perdidos</th><th scope="col" class="num">Tiempo medio hasta el primer bus</th><th scope="col">Planes dentro de los ${nf(L)} min</th></tr></thead>
      <tbody>${P.lineas.map((x) => `<tr><th scope="row">${chipLinea(x.linea)}</th><td class="num">${nf(x.incidencias_largas)}</td><td class="num">${nf(x.horas_afectacion)}</td><td class="num">${nf(x.viajes_perdidos)}</td>
        <td class="num"><b class="${x.minutos_primer_bus > L ? 'mal' : ''}">${nf(x.minutos_primer_bus)} min</b></td>
        <td><span class="oc"><span class="oc-b" aria-hidden="true"><i class="${x.planes_a_tiempo < 75 ? 'mal' : 'bien'}" style="width:${x.planes_a_tiempo}%"></i></span><b>${nf(x.planes_a_tiempo)} %</b></span></td></tr>`).join('')}</tbody>`;
    const C = E.recuperacion, cols = ['--up', '--brand', '--neutral'];
    $('ev-rec-sub').textContent = `${C.titulo}: viajes a Barcelona respecto a un día normal, semana a semana.`;
    curvas($('ev-recuperacion'), C.semanas, C.series.map((s, i) => ({ ...s, color: css(cols[i]), dash: i === 2 })));
    $('ev-rec-ley').innerHTML = C.series.map((s, i) => `<span><i class="${i === 2 ? 'dash' : ''}" style="background:var(${cols[i]})"></i>${esc(s.nombre)}</span>`).join('');
    $('ev-medidas').innerHTML = `<thead><tr><th scope="col">Medida</th><th scope="col" class="num">Coste</th><th scope="col" class="num">€ por viaje recuperado</th></tr></thead>
      <tbody>${P.medidas.map((x) => `<tr><th scope="row">${esc(x.medida)}</th><td class="num">${nf(x.coste_meur, 1)} M€</td><td class="num">${nf(x.eur_viaje, 1)} €</td></tr>`).join('')}</tbody>`;
    $('ev-decision').innerHTML = `<b>Decisión estratégica:</b> ${esc(E.decision)}`;
  }

  /* Gráfico de líneas (eje x por categorías, eje y en %) */
  function curvas(el, xs, series) {
    const W = Math.max(el.clientWidth || 520, 280), H = 250, Lm = 44, Rm = 14, T = 12, B = 26;
    const vals = series.flatMap((s) => s.valores), lo = Math.floor(Math.min(...vals) / 10) * 10, hi = 100;
    const x = (i) => Lm + i / (xs.length - 1) * (W - Lm - Rm), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    let s = `<svg class="viz" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map((q) => `${q.nombre}: ${q.valores.map((v) => v + ' %').join(', ')}`).join('. '))}">`;
    for (let t = lo; t <= hi; t += 10) s += `<line class="${t === 100 ? 'zero' : 'grid'}" x1="${Lm}" x2="${W - Rm}" y1="${y(t)}" y2="${y(t)}"/><text x="${Lm - 8}" y="${y(t) + 4}" text-anchor="end">${t} %</text>`;
    const paso = W < 420 ? 2 : 1;
    xs.forEach((d, i) => { if (i % paso === 0) s += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(d)}</text>`; });
    series.forEach((se) => {
      s += `<polyline fill="none" stroke="${se.color}" stroke-width="2.5" stroke-linejoin="round" ${se.dash ? 'stroke-dasharray="6 5"' : ''} points="${se.valores.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>`;
      se.valores.forEach((v, i) => { s += `<circle cx="${x(i)}" cy="${y(v)}" r="6" fill="transparent" data-tip="${esc(`<b>${se.nombre}</b><br>${xs[i]}: ${v} % de un día normal`)}"/>`; });
    });
    el.innerHTML = s + '</svg>';
  }

  // ================================================================== 4 · Fichas municipales
  function initFicha(cod) {
    const ms = D.municipios.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    opciones($('fi-mun'), ms.map((m) => [m.codigo, m.nombre]), cod);
    $('fi-mun').addEventListener('change', () => { pintarFicha(); history.replaceState(null, '', `#ficha?mun=${$('fi-mun').value}`); });
    $('fi-pdf').addEventListener('click', () => window.print());
  }
  function pintarFicha() {
    const m = D.municipios.find((x) => x.codigo === $('fi-mun').value), a = m.alternativa || {}, v = m.vulnerabilidad, acc = accionGestion(m);
    const n = D.municipios.filter((x) => x.rango_vulnerabilidad).length;
    $('fi-nombre').textContent = m.nombre;
    $('fi-sub').innerHTML = [COMARCA.get(m.codigo), `Rodalies ${m.lineas.map(nombreLinea).join(', ')}`, m.dist_km != null ? `${nf(m.dist_km)} km de Barcelona` : null, GRUPO[m.grupo]].filter(Boolean).map(esc).join(' · ');

    // Por qué es vulnerable: indicadores reales; la barra es su posición entre los municipios (más larga, más vulnerable)
    const posicion = (val, k, menorEsPeor) => {
      if (val == null) return 0;
      const vs = D.municipios.map(k).filter((x) => x != null);
      return vs.filter((x) => menorEsPeor ? x > val : x < val).length / Math.max(vs.length - 1, 1);
    };
    const pen = (x) => !x.alternativa ? null : x.alternativa.clase === 'sin alternativa' ? 60 : (x.alternativa.penalizacion ?? 0);
    const motor = (x) => x.vulnerabilidad ? x.vulnerabilidad.motorizacion : null;
    const filas = [
      ['Caída media en los días de caos', pct(m.efecto_medio, 1), posicion(m.efecto_medio, (x) => x.efecto_medio, true)],
      ['Tiempo extra en transporte público', a.clase === 'sin alternativa' ? 'sin alternativa directa' : a.penalizacion != null ? `${a.penalizacion > 0 ? '+' : ''}${nf(a.penalizacion)} min` : '—', posicion(pen(m), pen, false)],
      ['Distancia a Barcelona', m.dist_km != null ? `${nf(m.dist_km)} km` : '—', posicion(m.dist_km, (x) => x.dist_km, false)],
      ['Turismos por 1.000 habitantes', v ? nf(v.motorizacion) : '—', posicion(motor(m), motor, true)],
      ['Viajes a Barcelona un día normal', nf(m.viajes_referencia), posicion(m.viajes_referencia, (x) => x.viajes_referencia, false)],
    ];
    $('fi-vulnerable').innerHTML = `<p class="fi-big"><strong>${m.rango_vulnerabilidad ? `${m.rango_vulnerabilidad}.º` : '—'}</strong><span>de ${n} en el índice del Observatorio<small>Caída media en los días de caos (1 = el que más cae)</small></span></p>
      ${filas.map(([t, val, p]) => `<div class="fi-ind"><span>${esc(t)}</span><b>${esc(val)}</b><span class="oc-b" aria-hidden="true"><i style="width:${Math.max(p * 100, 2)}%"></i></span></div>`).join('')}
      <p class="dm-nota">La barra indica su posición entre los ${D.municipios.length} municipios: cuanto más larga, más vulnerable.</p>`;

    // Hora a hora: perfil horario de demo, escalado a los viajes reales y al efecto de una avería en su línea
    const H = X.perfil_horario, tipo = D.tipos.find((t) => t.id === 'averia'), c = coefMunicipio(tipo, m.lineas[0], m);
    const sumN = H.normal.reduce((s, x) => s + x, 0), normal = H.normal.map((x) => m.viajes_referencia * x / sumN);
    const caida = c ? Math.max(-c.efecto, 0) / 100 * m.viajes_referencia : 0, pesos = H.normal.map((x, i) => x * H.peso_caida[i]), sumP = pesos.reduce((s, x) => s + x, 0);
    barrasPares($('fi-horas'), H.horas, normal, normal.map((x, i) => Math.max(x - caida * pesos[i] / sumP, 0)));
    $('fi-horas-ley').innerHTML = `<span><i style="background:var(--neutral)"></i>Día normal del mismo tipo</span><span><i style="background:var(--brand)"></i>Día con avería en la ${esc(nombreLinea(m.lineas[0]))}</span>
      <span class="muted">${c && c.efecto < 0 ? `${pct(c.efecto, 1)} en todo el día (coeficiente del Planificador); la caída se concentra en la punta de 7 a 9 h.` : 'Sin caída prevista en una avería de su línea.'}</span>`;

    // Cada incidencia: efecto real del municipio; el bus, en el corredor de la R2 Sud (notebook 06)
    const TD = new Map([...D.incidencias.map((i) => [i.fecha, i.titulo]), ...(D.averias || []).map((x) => [x.fecha, x.titulo])]);
    const G = busCorredor(), diaBus = hayBus() ? D.bus.gava.periodo[0] : null;
    $('fi-incidencias').innerHTML = `<thead><tr><th scope="col">Incidencia</th><th scope="col" class="num">Viajes a Barcelona</th><th scope="col" class="num">Bus a Barcelona</th><th scope="col">Lectura</th><th scope="col">Dato</th></tr></thead>
      <tbody>${Object.keys(m.efectos || {}).sort().map((f) => {
        const e = m.efectos[f], sig = e.p < 0.05, bus = f === diaBus && enCorredorBus(m) && G ? `${pct(G.efecto, 1)} (corredor)` : '—';
        const lect = !sig ? 'Sin cambio claro respecto a un día normal' : e.efecto < 0 ? 'Cae: se hacen menos viajes' : 'Sube: más viajes que un día normal';
        return `<tr><th scope="row">${esc(TD.get(f) || 'Incidencia')} <small class="muted">${fecha(f)}</small></th><td class="num ${sig ? (e.efecto < 0 ? 'down' : 'up') : ''}">${pct(e.efecto, 1)}</td><td class="num ${bus !== '—' ? 'up' : ''}">${bus}</td><td>${lect}</td><td><em class="acc obs">Observado</em></td></tr>`;
      }).join('') || '<tr><td colspan="5" class="muted">Sin incidencias analizadas.</td></tr>'}</tbody>`;

    // Alternativas reales
    const alt = [];
    if (a.mejor) alt.push([`${cap(ALT_NOMBRE[a.mejor])} a Barcelona`, `${nf(a.t_alt)} min (tren: ${nf(a.t_rodalies)} min) · ${nf(a.salidas_h_alt, 1)} salidas/h`, a.clase === 'fuerte' ? ['ok', 'Absorbe demanda'] : ['media', 'Lenta o poco frecuente']]);
    else alt.push(['Transporte público directo', 'No hay bus ni FGC directo a Barcelona', ['mal', 'No disponible']]);
    const lin = busLineas().filter((l) => l.municipio === m.nombre && l.efecto > 10).sort((p, q) => q.efecto - p.efecto);
    if (lin.length) alt.push(['Bus exprés del AMB', `${listaY(lin.slice(0, 3).map((l) => `${l.linea} (${pct(l.efecto, 1)})`))} en el corte de Gavà`, ['ok', 'Absorbió demanda']]);
    alt.push(['Metro o FGC', m.grupo === 'metro_fgc' ? 'Hay metro o FGC hasta Barcelona' : 'Sin metro ni FGC hasta Barcelona', m.grupo === 'metro_fgc' ? ['ok', 'Disponible'] : ['', 'No disponible']]);
    if (v) alt.push(['Coche', `${nf(v.turismos_hogar, 2)} turismos por hogar · motorización ${v.nivel_motorizacion}`, ['media', 'Presión en los accesos']]);
    $('fi-alternativas').innerHTML = alt.map(([t, d, [cls, est]]) => `<li><div><b>${esc(t)}</b><span>${esc(d)}</span></div><em class="${cls}">${esc(est)}</em></li>`).join('');

    // Qué debe hacer el ayuntamiento: pasos a partir de su acción y de lo observado
    const llegada = llegadaBcn(m.lineas[0]), dest = llegada ? nomEst(llegada) : 'Barcelona';
    const antes = acc.nivel === 'alta' ? `tener identificadas las paradas de la lanzadera hacia ${dest}.` : acc.nivel === 'media' ? `acordar con el operador del ${ALT_NOMBRE[a.mejor]} los puntos de refuerzo.` : 'tener preparada la información sobre la alternativa para los vecinos.';
    const despues = enCorredorBus(m) ? `pedir que se mantenga el refuerzo unas semanas: tras el corte de Gavà, el bus del corredor siguió ${nf(D.bus.gava.persistencia_exceso, 0)} puntos por encima de lo habitual.` : 'revisar con R-MOVE cómo se recuperaron los viajes y actualizar esta ficha.';
    $('fi-hacer').innerHTML = [
      ['Antes', antes],
      ['Antes', 'avisar con antelación a las empresas del municipio: con las huelgas anunciadas los viajes no caen tanto, se redistribuyen.'],
      ['Día D', `${acc.txt.toLowerCase()}. ${acc.det}`],
      ['Después', despues],
    ].map(([k, t]) => `<li><b>${k}:</b> ${esc(t)}</li>`).join('');
    $('fi-sinplan').innerHTML = v ? `<b>Quién se queda sin plan B:</b> los hogares con pocos coches (${nf(v.turismos_hogar, 2)} turismos por hogar, motorización ${esc(v.nivel_motorizacion)}) y con menos renta (${nf(v.renta)} € netos por persona, nivel ${esc(v.nivel_renta)}).` : '';
  }

  /* Barras por pares (día normal y día con corte) por hora */
  function barrasPares(el, xs, a, b) {
    const W = Math.max(el.clientWidth || 520, 280), H = 220, Lm = 6, Rm = 6, T = 8, B = 22, mx = Math.max(...a, 1);
    const bw = (W - Lm - Rm) / xs.length, y = (v) => T + (1 - v / mx) * (H - T - B), w = Math.max(bw / 2 - 2, 2);
    let s = `<svg class="viz" viewBox="0 0 ${W} ${H}" role="img" aria-label="Viajes por hora en un día normal y en un día con corte">`;
    xs.forEach((h, i) => {
      const x0 = Lm + i * bw + 1;
      s += `<rect x="${x0}" y="${y(a[i])}" width="${w}" height="${H - B - y(a[i])}" fill="var(--neutral)" rx="2"/><rect x="${x0 + w + 1}" y="${y(b[i])}" width="${w}" height="${H - B - y(b[i])}" fill="var(--brand)" rx="2"/>`;
      s += `<rect x="${x0}" y="${T}" width="${bw}" height="${H - B - T}" fill="transparent" data-tip="${esc(`<b>${h} h</b><br>Día normal: ${nf(a[i])} viajes<br>Con corte: ${nf(b[i])} viajes`)}"/>`;
      if (W > 420 || i % 2 === 0) s += `<text x="${x0 + bw / 2 - 1}" y="${H - 6}" text-anchor="middle">${h}</text>`;
    });
    el.innerHTML = s + '</svg>';
  }

  // ------------------------------------------------------------------ pestañas (accesibles con teclado)
  const PESTANAS = { sala: 'dia', plan: 'plan', evaluacion: 'evaluacion', ficha: 'ficha' };
  const EYEBROW = { dia: 'Sala de seguimiento · operativo', plan: 'Plan alternativo · táctico', evaluacion: 'Evaluación · estratégico', ficha: 'Fichas municipales · para los ayuntamientos' };
  function mostrar(id, foco) {
    document.querySelectorAll('#demo-tabs [role="tab"]').forEach((b) => {
      const on = b.id === 'tab-' + id;
      b.classList.toggle('active', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1;
      if (on && foco) b.focus();
      $(b.getAttribute('aria-controls')).hidden = !on;
    });
    $('demo-eyebrow').textContent = EYEBROW[id];
    const h = Object.keys(PESTANAS).find((k) => PESTANAS[k] === id);
    history.replaceState(null, '', '#' + h + (id === 'ficha' ? `?mun=${$('fi-mun').value}` : ''));
    if (id === 'dia') {
      pintarMapa(); if (mapa) mapa.invalidateSize();
      // El esquema de estaciones se desplaza hasta el tramo cortado
      const c = document.querySelector('#dd-estaciones li.corte'), sc = c && c.closest('.tab-scroll');
      if (sc) sc.scrollLeft = c.offsetLeft - sc.clientWidth / 2 + c.offsetWidth;
    }
    if (id === 'evaluacion') pintarEvaluacion();   // los gráficos se dibujan con el ancho visible
    if (id === 'ficha') pintarFicha();
  }
  function initPestanas(inicial) {
    const tabs = [...document.querySelectorAll('#demo-tabs [role="tab"]')], idDe = (b) => b.id.replace('tab-', '');
    tabs.forEach((b, i) => {
      b.addEventListener('click', () => mostrar(idDe(b)));
      b.addEventListener('keydown', (e) => {
        const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (k) { e.preventDefault(); mostrar(idDe(tabs[(i + k + tabs.length) % tabs.length]), true); }
        if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); mostrar(idDe(tabs[e.key === 'Home' ? 0 : tabs.length - 1]), true); }
      });
    });
    // Desde el plan, cada municipio abre su ficha
    $('pl-municipios').addEventListener('click', (e) => { const b = e.target.closest('[data-ficha]'); if (b) { $('fi-mun').value = b.dataset.ficha; mostrar('ficha'); scrollTo(0, 0); } });
    mostrar(inicial);
  }

  // ------------------------------------------------------------------ tema claro / oscuro (como en el Observatorio)
  (function botonTema() {
    const b = $('tema'), raiz = document.documentElement;
    const actual = () => raiz.dataset.tema || 'oscuro';
    const pintar = () => { const otro = actual() === 'oscuro' ? 'claro' : 'oscuro'; b.dataset.actual = actual(); b.title = `Cambiar a tema ${otro}`; b.setAttribute('aria-label', b.title); };
    pintar();
    b.addEventListener('click', () => {
      const nuevo = actual() === 'oscuro' ? 'claro' : 'oscuro';
      try { localStorage.setItem('rmove-tema', nuevo); } catch (e) { /* solo esta visita */ }
      raiz.dataset.tema = nuevo; pintar();
      location.reload();   // el mapa y los gráficos toman los colores del tema al crearse
    });
  })();

  const json = (u, obligatorio) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(u.split('/').pop()); return r.json(); })
    .catch((e) => { if (obligatorio) throw e; return null; });
  Promise.all([json(DATA_URL, true), json(DEMO_URL, true), json(RAIL_URL), json(BASE_URL)]).then(([d, x, rail, base]) => {
    D = d; X = x; RAIL = rail; BASE = base;
    if (BASE) BASE.features.forEach((f) => COMARCA.set(f.properties.codigo, f.properties.comarca));
    const [ruta, qs] = location.hash.replace('#', '').split('?'), mun = qs ? new URLSearchParams(qs).get('mun') : null;
    // Ficha por defecto: el municipio donde empieza el corte de la incidencia
    const def = D.municipios.find((m) => m.nombre === nomEst(X.incidencia.tramo[0])) || D.municipios[0];
    pintarSala(); initPlan(); initEvaluacion();
    initFicha(D.municipios.some((m) => m.codigo === mun) ? mun : def.codigo);
    initPestanas(PESTANAS[ruta] || 'dia');
    let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (!$('panel-evaluacion').hidden) pintarEvaluacion(); if (!$('panel-ficha').hidden) pintarFicha(); }, 150); });
  }).catch((e) => {
    console.error(e);
    $('status').innerHTML = `No se han podido cargar los datos de la demo (${esc(e.message)}). Sirve el repositorio desde la raíz con <code>python -m http.server 8000</code>.`;
  });
})();
