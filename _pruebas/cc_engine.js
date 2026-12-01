// ── CUENTA CORRIENTE DE CLIENTES Y DE PROVEEDORES (01/12/2026, Anibal) ──
// Una sola forma para las dos pantallas:
//  · Pantalla principal: movimientos con filtros (cliente/proveedor con buscador, desde, hasta, comprobante) y 20 por página.
//  · Con un cliente/proveedor elegido: su saldo, cantidad de comprobantes, saldo acumulado y estado de cuenta.
//  · Botón «Resumen de saldos»: saldo de cada uno, con buscador y 20 por página. «Ver movimientos» vuelve con ese elegido.
var CC_POR_PAG = 20;
var CC_ = {};
var CC_CFG = {
  ctc: { page: 'page-cta-cte-clientes', titulo: 'Cuenta corriente de clientes', icono: 'fa-user-clock', quien: 'cliente', quienes: 'clientes', Quien: 'Cliente',
         stMov: 'cta_cte_clientes', stEnt: 'clientes', idEnt: 'ID_CLIENTE', idMov: 'ID_MOV_CTC',
         nom: function(e) { return String((e.APELLIDO || '') + ' ' + (e.NOMBRE || '')).trim(); }, cuit: function(e) { return e.CUIT_DNI || ''; },
         signo: function(m) { return m.TIPO === 'DEBITO' ? 1 : (m.TIPO === 'CREDITO' ? -1 : 0); },
         txtMas: 'Debe (facturas)', txtMenos: 'Haber (cobros y NC)', txtSaldoPos: 'NOS DEBE', txtSaldoNeg: 'SALDO A SU FAVOR', tituloRes: 'Total a cobrar' },
  ctp: { page: 'page-cta-cte-proveedores', titulo: 'Cuenta corriente de proveedores', icono: 'fa-truck', quien: 'proveedor', quienes: 'proveedores', Quien: 'Proveedor',
         stMov: 'cta_cte_proveedores', stEnt: 'proveedores', idEnt: 'ID_PROVEEDOR', idMov: 'ID_MOV_CTP',
         nom: function(e) { return String(e.PROVEEDOR || '').trim(); }, cuit: function(e) { return e.CUIT || ''; },
         signo: function(m) { return m.TIPO === 'CREDITO' ? 1 : (m.TIPO === 'DEBITO' ? -1 : 0); },
         txtMas: 'Debe (compras)', txtMenos: 'Haber (pagos y NC)', txtSaldoPos: 'LE DEBEMOS', txtSaldoNeg: 'SALDO A FAVOR NUESTRO', tituloRes: 'Total a pagar' }
};
function ccEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function ccNorm(s) { return String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); }

async function ccCargar(key) {
  var C = CC_CFG[key], el = $id(C.page); if (!el) return;
  el.innerHTML = '<div class="content"><div class="tc tdim" style="padding:30px">Cargando…</div></div>';
  var b;
  if (isGsMode()) b = await gsRun('gsBatchLoad', [C.stMov, C.stEnt].concat(key === 'ctp' ? ['compras_enc'] : []));
  else { b = {}; b[C.stMov] = await ADB.getAll(C.stMov); b[C.stEnt] = await ADB.getAll(C.stEnt); if (key === 'ctp') b.compras_enc = await ADB.getAll('compras_enc'); }
  var movs = (b[C.stMov] || []).filter(function(m) { return C.signo(m) !== 0; }), ents = b[C.stEnt] || [];
  if (key === 'ctp') { window._ctpMovs = movs; window._ctpProvs = ents; window._ctpComp = b.compras_enc || []; }
  var em = {}; ents.forEach(function(e) { em[String(e[C.idEnt])] = e; });
  var sal = {}, nMov = {};
  movs.forEach(function(m) { var k = String(m[C.idEnt]); sal[k] = (sal[k] || 0) + C.signo(m) * (parseFloat(m.IMPORTE) || 0); nMov[k] = (nMov[k] || 0) + 1; });
  Object.keys(sal).forEach(function(k) { sal[k] = Math.round(sal[k] * 100) / 100; });
  var ant = CC_[key] || {};
  CC_[key] = { movs: movs, ents: ents, em: em, sal: sal, nMov: nMov,
    vista: ant.vista || 'mov', ent: ant.ent || '', desde: ant.desde || '', hasta: ant.hasta || '', comp: ant.comp || '', pag: 0, rq: ant.rq || '', rfil: ant.rfil || 'SALDO', rpag: 0 };
  ccPintar(key);
}
function ccNomDe(key, id) { var C = CC_CFG[key], e = CC_[key].em[String(id)]; return e ? C.nom(e) : (C.Quien + ' ' + id); }

function ccPintar(key) {
  var C = CC_CFG[key], S = CC_[key], el = $id(C.page); if (!el || !S) return;
  var hd = '<div class="page-hdr"><div><div class="page-title"><i class="fas ' + C.icono + '" style="color:var(--accent)"></i> ' + C.titulo + '</div>' +
    '<div class="page-sub">' + (S.vista === 'res' ? 'RESUMEN DE SALDOS POR ' + C.quien.toUpperCase() : 'MOVIMIENTOS · BUSCÁ EL ' + C.quien.toUpperCase() + ' Y EL PERÍODO') + '</div></div>' +
    '<div>' + (S.vista === 'res' ? '<button class="btn btn-s" onclick="ccVista(\'' + key + '\',\'mov\')"><i class="fas fa-arrow-left"></i> Volver a movimientos</button>'
      : '<button class="btn btn-p" onclick="ccVista(\'' + key + '\',\'res\')"><i class="fas fa-chart-bar"></i> Resumen de saldos</button>') + '</div></div>';
  el.innerHTML = hd + '<div class="content" id="cc-cont-' + key + '">' + (S.vista === 'res' ? ccResHtml(key) : ccMovHtml(key)) + '</div>';
  if (S.vista === 'res') ccResTabla(key); else ccMovTabla(key);
}
function ccVista(key, v) { var S = CC_[key]; S.vista = v; S.pag = 0; S.rpag = 0; ccPintar(key); window.scrollTo(0, 0); }

// ── Movimientos ──
function ccMovHtml(key) {
  var C = CC_CFG[key], S = CC_[key];
  return '<div class="card"><div class="fbar" style="gap:10px;flex-wrap:wrap;align-items:flex-end">' +
    '<div style="flex:1;min-width:240px;position:relative"><div class="tdim" style="font-size:11px;margin-bottom:3px">' + C.Quien + '</div>' +
      '<div id="cc-ent-' + key + '">' + ccEntHtml(key) + '</div></div>' +
    '<div><div class="tdim" style="font-size:11px;margin-bottom:3px">Desde</div><input id="flt-desde-' + key + '" type="date" class="fi" style="width:150px" value="' + S.desde + '" onchange="ccSet(\'' + key + '\',\'desde\',this.value)"></div>' +
    '<div><div class="tdim" style="font-size:11px;margin-bottom:3px">Hasta</div><input id="flt-hasta-' + key + '" type="date" class="fi" style="width:150px" value="' + S.hasta + '" onchange="ccSet(\'' + key + '\',\'hasta\',this.value)"></div>' +
    '<div><div class="tdim" style="font-size:11px;margin-bottom:3px">N° de comprobante</div><input id="cc-comp-' + key + '" class="fi" style="width:170px" placeholder="Ej.: 00003-00000045" value="' + ccEsc(S.comp) + '" oninput="ccSet(\'' + key + '\',\'comp\',this.value)"></div>' +
    '<div><button class="btn btn-s" onclick="ccLimpiar(\'' + key + '\')"><i class="fas fa-eraser"></i> Limpiar</button></div>' +
    '</div><div id="cc-fic-' + key + '"></div>' +
    '<div class="fbar" id="cc-nav1-' + key + '" style="padding:6px 12px"></div>' +
    '<div class="tw"><table><thead id="cc-th-' + key + '"></thead><tbody id="cc-body-' + key + '"></tbody></table></div>' +
    '<div class="fbar" id="cc-nav2-' + key + '" style="padding:6px 12px"></div></div>';
}
function ccEntHtml(key) {
  var C = CC_CFG[key], S = CC_[key];
  if (S.ent) return '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="uib-tag" style="display:inline-flex;align-items:center;gap:6px;background:#1d4ed8;color:#fff;border-radius:18px;padding:6px 6px 6px 12px;font-weight:700;font-size:14px">' + ccEsc(ccNomDe(key, S.ent)) +
    ' <button title="Sacar" style="background:rgba(255,255,255,.25);border:0;color:#fff;border-radius:50%;width:24px;height:24px;font-size:15px;line-height:1;cursor:pointer" onclick="ccElegir(\'' + key + '\',\'\')">×</button></span></div>';
  return '<input id="cc-q-' + key + '" class="fi" style="width:100%" autocomplete="off" placeholder="Escribí el nombre o el CUIT (vacío = todos)" oninput="ccSug(\'' + key + '\')" onfocus="ccSug(\'' + key + '\')">' +
    '<div id="cc-sug-' + key + '" style="position:absolute;left:0;right:0;z-index:60;background:var(--surface,#fff);border:1px solid var(--border,#cbd5e1);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.15);max-height:300px;overflow:auto;display:none"></div>';
}
function ccSug(key) {
  var C = CC_CFG[key], S = CC_[key], q = ccNorm(($id('cc-q-' + key) || {}).value), qd = q.replace(/\D/g, ''), box = $id('cc-sug-' + key); if (!box) return;
  var conMov = S.ents.filter(function(e) { return S.nMov[String(e[C.idEnt])]; });
  var r = conMov.filter(function(e) { return !q || ccNorm(C.nom(e)).indexOf(q) > -1 || (qd.length > 2 && String(C.cuit(e)).replace(/\D/g, '').indexOf(qd) > -1); })
    .sort(function(a, b) { return C.nom(a).localeCompare(C.nom(b)); }).slice(0, 12);
  box.style.display = 'block';
  box.innerHTML = r.length ? r.map(function(e) { var id = String(e[C.idEnt]), s = S.sal[id] || 0;
      return '<div style="padding:9px 12px;border-bottom:1px solid var(--border,#e5e7eb);cursor:pointer;display:flex;justify-content:space-between;gap:10px" onmousedown="ccElegir(\'' + key + '\',\'' + id + '\')">' +
        '<span><b>' + ccEsc(C.nom(e)) + '</b><br><small class="tdim">CUIT ' + ccEsc(C.cuit(e) || '—') + ' · ' + S.nMov[id] + ' movimientos</small></span><span class="mono ' + (s > 0 ? 'tred' : 'tgreen') + '" style="white-space:nowrap">' + fmt(s) + '</span></div>'; }).join('')
    : '<div class="tdim" style="padding:10px 12px">No hay ' + C.quienes + ' con movimientos que coincidan.</div>';
  var q0 = $id('cc-q-' + key); if (q0) q0.onblur = function() { setTimeout(function() { var b2 = $id('cc-sug-' + key); if (b2) b2.style.display = 'none'; }, 150); };
}
function ccElegir(key, id) { var S = CC_[key]; S.ent = id; S.pag = 0; var w = $id('cc-ent-' + key); if (w) w.innerHTML = ccEntHtml(key); ccMovTabla(key); if (!id) { var q = $id('cc-q-' + key); if (q) q.focus(); } }
function ccSet(key, campo, v) { var S = CC_[key]; S[campo] = v; S.pag = 0; ccMovTabla(key); }
function ccLimpiar(key) { var S = CC_[key]; S.ent = ''; S.desde = ''; S.hasta = ''; S.comp = ''; S.pag = 0; ccPintar(key); }
function ccPag(key, d, cual) { var S = CC_[key]; if (cual === 'res') S.rpag += d; else S.pag += d; if (cual === 'res') ccResTabla(key); else ccMovTabla(key); var t = $id(cual === 'res' ? 'cc-rnav1-' + key : 'cc-nav1-' + key); if (t) t.scrollIntoView({ block: 'nearest' }); }
function ccNav(key, total, pag, cual) {
  var pags = Math.max(1, Math.ceil(total / CC_POR_PAG)), d = total ? pag * CC_POR_PAG + 1 : 0, h = Math.min(total, (pag + 1) * CC_POR_PAG);
  return '<span class="tdim" style="font-size:12.5px">' + d + '–' + h + ' de ' + total + '</span><div style="display:flex;gap:6px;margin-left:auto;align-items:center">' +
    '<button class="btn btn-xs btn-s" ' + (pag <= 0 ? 'disabled' : '') + ' onclick="ccPag(\'' + key + '\',-1,\'' + cual + '\')">‹ Anterior</button>' +
    '<span class="badge b-gray">Página ' + (pag + 1) + ' de ' + pags + '</span>' +
    '<button class="btn btn-xs btn-s" ' + (pag >= pags - 1 ? 'disabled' : '') + ' onclick="ccPag(\'' + key + '\',1,\'' + cual + '\')">Siguiente ›</button></div>';
}
function ccFiltrarMov(key) {
  var C = CC_CFG[key], S = CC_[key];
  var fil = fechaFiltrar(S.movs, 'FECHA', S.desde, S.hasta);
  if (S.ent) fil = fil.filter(function(m) { return String(m[C.idEnt]) === String(S.ent); });
  var qc = String(S.comp || '').replace(/\s/g, '').toUpperCase();
  if (qc) fil = fil.filter(function(m) { return String(m.NRO_COMP || '').toUpperCase().indexOf(qc) > -1 || String(m.CONCEPTO || '').toUpperCase().indexOf(qc) > -1; });
  return fil.sort(function(a, b) { return ((b.FECHA || 0) - (a.FECHA || 0)) || ((parseFloat(b[C.idMov]) || 0) - (parseFloat(a[C.idMov]) || 0)); });
}
function ccMovTabla(key) {
  var C = CC_CFG[key], S = CC_[key], tb = $id('cc-body-' + key); if (!tb) return;
  var fil = ccFiltrarMov(key), pags = Math.max(1, Math.ceil(fil.length / CC_POR_PAG)); if (S.pag > pags - 1) S.pag = pags - 1; if (S.pag < 0) S.pag = 0;
  var acum = {};
  if (S.ent) { var s0 = 0; S.movs.filter(function(m) { return String(m[C.idEnt]) === String(S.ent); })
      .sort(function(a, b) { return ((a.FECHA || 0) - (b.FECHA || 0)) || ((parseFloat(a[C.idMov]) || 0) - (parseFloat(b[C.idMov]) || 0)); })
      .forEach(function(m) { s0 += C.signo(m) * (parseFloat(m.IMPORTE) || 0); acum[m[C.idMov]] = Math.round(s0 * 100) / 100; }); }
  // ficha del elegido
  var fic = $id('cc-fic-' + key);
  if (fic) {
    if (S.ent) { var s = S.sal[String(S.ent)] || 0, mm = S.movs.filter(function(m) { return String(m[C.idEnt]) === String(S.ent); }), nP = mm.filter(function(m) { return C.signo(m) > 0; }).length, nN = mm.length - nP;
      fic.innerHTML = '<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin:4px 12px 8px;padding:10px 14px;border:1px solid var(--border,#e5e7eb);border-radius:10px;background:var(--surface2,#f8fafc)">' +
        '<div><div class="tdim" style="font-size:11px">SALDO ACTUAL</div><div class="mono ' + (s > 0 ? 'tred' : 'tgreen') + '" style="font-size:20px;font-weight:800">' + fmt(Math.abs(s)) + '</div><div style="font-size:11px;font-weight:700">' + (s > 0.005 ? C.txtSaldoPos : (s < -0.005 ? C.txtSaldoNeg : 'AL DÍA')) + '</div></div>' +
        '<div><div class="tdim" style="font-size:11px">COMPROBANTES</div><div style="font-size:14px"><b>' + nP + '</b> ' + C.txtMas.toLowerCase() + ' · <b>' + nN + '</b> ' + C.txtMenos.toLowerCase() + '</div></div>' +
        '<div style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-sm btn-s" onclick="' + (key === 'ctp' ? 'ctpEstadoCuenta' : 'ctcEstadoCuenta') + '(\'' + S.ent + '\')"><i class="fas fa-print"></i> Estado de cuenta</button>' +
        (key === 'ctp' && s > 0.005 ? '<button class="btn btn-sm btn-p" onclick="ctpPagar(\'' + S.ent + '\')"><i class="fas fa-dollar-sign"></i> Pagar</button>' : '') + '</div></div>';
    } else fic.innerHTML = '';
  }
  $id('cc-th-' + key).innerHTML = '<tr><th>Fecha</th>' + (S.ent ? '' : '<th>' + C.Quien + '</th>') + '<th>Comprobante</th><th>Número</th><th class="tr">' + C.txtMas + '</th><th class="tr">' + C.txtMenos + '</th>' + (S.ent ? '<th class="tr">Saldo</th>' : '') + '</tr>';
  var pagRows = fil.slice(S.pag * CC_POR_PAG, (S.pag + 1) * CC_POR_PAG), nc = S.ent ? 6 : 6;
  tb.innerHTML = pagRows.length ? pagRows.map(function(m) { var sg = C.signo(m), imp = parseFloat(m.IMPORTE) || 0;
      return '<tr><td class="mono" style="font-size:12px;white-space:nowrap">' + fmtD(m.FECHA) + '</td>' + (S.ent ? '' : '<td style="font-size:12px"><a href="javascript:void(0)" onclick="ccElegir(\'' + key + '\',\'' + m[C.idEnt] + '\')">' + ccEsc(ccNomDe(key, m[C.idEnt])) + '</a></td>') +
        '<td style="font-size:12px">' + ccEsc(m.CONCEPTO || '—') + '</td><td class="mono" style="font-size:11.5px;white-space:nowrap">' + ccEsc(m.NRO_COMP || '—') + '</td>' +
        '<td class="mono tr" style="white-space:nowrap">' + (sg > 0 ? fmt(imp) : '') + '</td><td class="mono tr tgreen" style="white-space:nowrap">' + (sg < 0 ? fmt(imp) : '') + '</td>' +
        (S.ent ? '<td class="mono tr" style="font-weight:700;white-space:nowrap">' + fmt(acum[m[C.idMov]] || 0) + '</td>' : '') + '</tr>'; }).join('')
    : '<tr><td colspan="7" class="tc tdim" style="padding:16px">Sin movimientos con estos filtros.</td></tr>';
  var n1 = ccNav(key, fil.length, S.pag, 'mov'); $id('cc-nav1-' + key).innerHTML = n1; $id('cc-nav2-' + key).innerHTML = n1;
}

// ── Resumen de saldos ──
function ccResHtml(key) {
  var C = CC_CFG[key], S = CC_[key], ids = Object.keys(S.sal), pos = 0, neg = 0, nPos = 0;
  ids.forEach(function(k) { var s = S.sal[k]; if (s > 0.005) { pos += s; nPos++; } else if (s < -0.005) neg -= s; });
  var alDia = S.ents.filter(function(e) { var s = S.sal[String(e[C.idEnt])] || 0; return Math.abs(s) <= 0.005; }).length;
  return '<div class="g3 mb4">' +
    '<div class="stat" style="border-top:3px solid var(--danger)"><div class="stat-label">' + C.tituloRes + '</div><div class="stat-val sv-red">' + fmt(pos) + '</div><div class="stat-sub">' + nPos + ' ' + (nPos === 1 ? C.quien : C.quienes) + ' con saldo</div></div>' +
    '<div class="stat" style="border-top:3px solid var(--accent)"><div class="stat-label">Saldos a favor</div><div class="stat-val sv-blue">' + fmt(neg) + '</div><div class="stat-sub">Pagos de más o notas de crédito sin usar</div></div>' +
    '<div class="stat" style="border-top:3px solid var(--success)"><div class="stat-label">' + C.quienes.charAt(0).toUpperCase() + C.quienes.slice(1) + ' al día</div><div class="stat-val sv-green">' + alDia + '</div><div class="stat-sub">Sin saldo pendiente</div></div></div>' +
    '<div class="card"><div class="fbar" style="gap:10px;flex-wrap:wrap;align-items:flex-end">' +
    '<div style="flex:1;min-width:240px"><div class="tdim" style="font-size:11px;margin-bottom:3px">Buscar ' + C.quien + '</div><input id="cc-rq-' + key + '" class="fi" style="width:100%" autocomplete="off" placeholder="Nombre o CUIT" value="' + ccEsc(S.rq) + '" oninput="CC_[\'' + key + '\'].rq=this.value;CC_[\'' + key + '\'].rpag=0;ccResTabla(\'' + key + '\')"></div>' +
    '<div><div class="tdim" style="font-size:11px;margin-bottom:3px">Mostrar</div><select class="fs" id="cc-rfil-' + key + '" onchange="CC_[\'' + key + '\'].rfil=this.value;CC_[\'' + key + '\'].rpag=0;ccResTabla(\'' + key + '\')">' +
      '<option value="SALDO"' + (S.rfil === 'SALDO' ? ' selected' : '') + '>Con saldo</option><option value="TODOS"' + (S.rfil === 'TODOS' ? ' selected' : '') + '>Todos con movimientos</option></select></div></div>' +
    '<div class="fbar" id="cc-rnav1-' + key + '" style="padding:6px 12px"></div>' +
    '<div class="tw"><table><thead><tr><th>' + C.Quien + '</th><th>CUIT</th><th class="tr">Comprobantes</th><th class="tr">Saldo</th><th>Estado</th><th></th></tr></thead><tbody id="cc-rbody-' + key + '"></tbody></table></div>' +
    '<div class="fbar" id="cc-rnav2-' + key + '" style="padding:6px 12px"></div></div>';
}
function ccResTabla(key) {
  var C = CC_CFG[key], S = CC_[key], tb = $id('cc-rbody-' + key); if (!tb) return;
  var q = ccNorm(S.rq), qd = q.replace(/\D/g, '');
  var r = S.ents.filter(function(e) { var id = String(e[C.idEnt]); if (!S.nMov[id]) return false; if (S.rfil === 'SALDO' && Math.abs(S.sal[id] || 0) <= 0.005) return false;
      return !q || ccNorm(C.nom(e)).indexOf(q) > -1 || (qd.length > 2 && String(C.cuit(e)).replace(/\D/g, '').indexOf(qd) > -1); })
    .sort(function(a, b) { return (S.sal[String(b[C.idEnt])] || 0) - (S.sal[String(a[C.idEnt])] || 0); });
  var pags = Math.max(1, Math.ceil(r.length / CC_POR_PAG)); if (S.rpag > pags - 1) S.rpag = pags - 1; if (S.rpag < 0) S.rpag = 0;
  var pg = r.slice(S.rpag * CC_POR_PAG, (S.rpag + 1) * CC_POR_PAG);
  tb.innerHTML = pg.length ? pg.map(function(e) { var id = String(e[C.idEnt]), s = S.sal[id] || 0;
      return '<tr><td style="font-weight:600">' + ccEsc(C.nom(e)) + '</td><td class="mono" style="font-size:12px">' + ccEsc(C.cuit(e) || '—') + '</td><td class="tr">' + S.nMov[id] + '</td>' +
        '<td class="mono tr ' + (s > 0 ? 'tred' : 'tgreen') + '" style="font-weight:700;white-space:nowrap">' + fmt(Math.abs(s)) + '</td>' +
        '<td>' + (s > 0.005 ? '<span class="badge b-red" style="font-size:9px">' + C.txtSaldoPos + '</span>' : (s < -0.005 ? '<span class="badge b-green" style="font-size:9px">' + C.txtSaldoNeg + '</span>' : '<span class="badge b-gray" style="font-size:9px">AL DÍA</span>')) + '</td>' +
        '<td style="white-space:nowrap"><button class="btn btn-xs btn-info" onclick="ccVerMov(\'' + key + '\',\'' + id + '\')"><i class="fas fa-list"></i> Ver movimientos</button></td></tr>'; }).join('')
    : '<tr><td colspan="6" class="tc tdim" style="padding:16px">No hay ' + C.quienes + ' que coincidan.</td></tr>';
  var n = ccNav(key, r.length, S.rpag, 'res'); $id('cc-rnav1-' + key).innerHTML = n; $id('cc-rnav2-' + key).innerHTML = n;
}
function ccVerMov(key, id) { var S = CC_[key]; S.ent = id; S.desde = ''; S.hasta = ''; S.comp = ''; ccVista(key, 'mov'); }

// Estado de cuenta del cliente (todos los movimientos o el período elegido), igual que el de proveedores
function ctcEstadoCuenta(idCli) {
  var C = CC_CFG.ctc, S = CC_.ctc; if (!S) return;
  var movs = S.movs.filter(function(m) { return String(m.ID_CLIENTE) === String(idCli); })
    .sort(function(a, b) { return ((a.FECHA || 0) - (b.FECHA || 0)) || ((parseFloat(a.ID_MOV_CTC) || 0) - (parseFloat(b.ID_MOV_CTC) || 0)); });
  var e = S.em[String(idCli)] || {}, nom = C.nom(e) || ('Cliente ' + idCli);
  var desde = S.desde, hasta = S.hasta, dMs = desde ? new Date(desde + 'T00:00:00-03:00').getTime() : 0, hMs = hasta ? new Date(hasta + 'T23:59:59-03:00').getTime() : 9e15;
  var sAnt = 0, s = 0, filas = '', debe = 0, haber = 0;
  movs.forEach(function(m) { var imp = parseFloat(m.IMPORTE) || 0, sg = C.signo(m), f = Number(m.FECHA) || 0;
    if (f < dMs) { sAnt += sg * imp; s = sAnt; return; } if (f > hMs) return;
    s += sg * imp; if (sg > 0) debe += imp; else haber += imp;
    filas += '<tr><td>' + fmtD(m.FECHA) + '</td><td>' + ccEsc(m.CONCEPTO || '') + '</td><td>' + ccEsc(m.NRO_COMP || '') + '</td><td class="n">' + (sg > 0 ? fmt(imp) : '') + '</td><td class="n">' + (sg < 0 ? fmt(imp) : '') + '</td><td class="n"><b>' + fmt(s) + '</b></td></tr>'; });
  var h = pcEncImp('ESTADO DE CUENTA', nom, (desde || hasta) ? 'Del ' + (desde ? desde.split('-').reverse().join('/') : 'inicio') + ' al ' + (hasta ? hasta.split('-').reverse().join('/') : 'hoy') : 'Todos los movimientos') +
    '<div class="dat"><div><b>Cliente</b>' + ccEsc(nom) + '</div><div><b>CUIT</b>' + ccEsc(C.cuit(e) || '—') + '</div><div><b>Saldo anterior</b>' + fmt(sAnt) + '</div><div><b>Saldo final</b>' + fmt(s) + '</div></div>' +
    '<table><thead><tr><th>Fecha</th><th>Concepto</th><th>Comprobante</th><th class="n">Debe (facturas)</th><th class="n">Haber (cobros y NC)</th><th class="n">Saldo</th></tr></thead><tbody>' +
    (filas || '<tr><td colspan="6">Sin movimientos en el período.</td></tr>') +
    '<tr class="tot"><td colspan="3"><b>Totales del período</b></td><td class="n"><b>' + fmt(debe) + '</b></td><td class="n"><b>' + fmt(haber) + '</b></td><td class="n"><b>' + fmt(s) + '</b></td></tr></tbody></table>' +
    '<div style="margin-top:10px;font-size:13px;font-weight:800">' + (s > 0.005 ? 'Saldo a cobrar: ' + fmt(s) : (s < -0.005 ? 'Saldo a favor del cliente: ' + fmt(-s) : 'Cuenta saldada')) + '</div>';
  pcImprimir('Estado de cuenta ' + nom, h, false);
}
async function renderCtaCteClientes() { await ccCargar('ctc'); }
async function renderCtaCteProveedores() { await ccCargar('ctp'); }
function ctcRefresh() { ccMovTabla('ctc'); }
function ctpRefresh() { ccMovTabla('ctp'); }
function ctcVerCliente(id) { ccVerMov('ctc', id); }
function ctpVerProv(id) { ccVerMov('ctp', id); }
