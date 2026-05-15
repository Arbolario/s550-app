/* ═══════════════════════════════════════════════════════════════
   APP INSPECCIÓN FASE V · YV3226
   Single source of truth → data.json
   Tabs: Inicio · Jornadas · Sistemas · Materiales · NP · Reporte
   ═══════════════════════════════════════════════════════════════ */

(function(){
'use strict';

// ─────────────────────────────────────────────────────────────
// State + helpers
// ─────────────────────────────────────────────────────────────
const App = {
  data: null,
  derived: null,
  activeTab: 'inicio',
  filters: { np: 'all' },
  charts: {},
};

const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const fmt = n => (n == null ? '—' : String(n));
const fmtN = n => (n == null ? '—' : Number(n).toLocaleString('es-VE'));
const fmtPct = n => (n == null ? '—' : (Number(n).toFixed(1) + '%'));
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

// ─────────────────────────────────────────────────────────────
// Derived stats from data.json (no other source)
// ─────────────────────────────────────────────────────────────
function derive(d){
  const totalTareas = d.sistemas.reduce((a,s)=>a+s.totalTareas, 0);
  const totalEjec   = d.sistemas.reduce((a,s)=>a+s.ejecutadas, 0);
  const pendTareas  = totalTareas - totalEjec;
  const pctAvance   = totalTareas > 0 ? (totalEjec/totalTareas*100) : 0;

  // Items requerimiento aggregated
  const items = d.itemsRequerimiento || [];
  const reqTotal = items.length;
  const reqComp  = items.filter(i=>i.estado==='completo').length;
  const reqParc  = items.filter(i=>i.estado==='parcial').length;
  const reqPend  = items.filter(i=>i.estado==='pendiente').length;
  const solUnid  = items.reduce((a,i)=>a+(i.solicitadas||0),0);
  const recUnid  = items.reduce((a,i)=>a+(i.recibidas||0),0);
  const falUnid  = items.reduce((a,i)=>a+(i.faltantes||0),0);
  const reqPctRec = solUnid ? (recUnid/solUnid*100) : 0;

  // Listings
  const parciales  = items.filter(i=>i.estado==='parcial');
  const pendientes = items.filter(i=>i.estado==='pendiente');
  const completos  = items.filter(i=>i.estado==='completo');

  // NP aggregated
  const np = d.tareasNP || [];
  const npTotalReg   = np.length;
  const npAcceso     = np.filter(n=>n.tipo==='Acceso').length;
  const npHallazgo   = np.filter(n=>n.tipo==='Hallazgo').length;
  const npApoyo      = np.filter(n=>n.tipo==='Apoyo').length;
  const npAcumOfic   = d.reporte.npAcumuladas || 0;
  const npPendClasif = Math.max(npAcumOfic - npTotalReg, 0);

  // NP by sistema
  const npBySisMap = {};
  np.forEach(n => { const s = n.sistema || 'General'; npBySisMap[s] = (npBySisMap[s]||0) + 1; });
  const npBySis = Object.keys(npBySisMap).map(s => ({sistema:s, cantidad:npBySisMap[s]}))
                       .sort((a,b)=>b.cantidad-a.cantidad);

  // Sistema color lookup
  const sisColorMap = {};
  d.sistemas.forEach(s => { sisColorMap[s.nombreSistema] = s.color; });

  // Total jornadas: report's official count
  const jornOfic = d.reporte.jornadasTrabajadas;
  const hhTot    = d.jornadas.reduce((a,j)=>a+(j.hhDia||0), 0);

  // Hard time counts
  const htCrit = (d.hardTimeCriticos||[]).filter(h=>h.tipo==='rojo').length;
  const htWarn = (d.hardTimeCriticos||[]).filter(h=>h.tipo==='ambar').length;

  return {
    totalTareas, totalEjec, pendTareas, pctAvance,
    reqTotal, reqComp, reqParc, reqPend, solUnid, recUnid, falUnid, reqPctRec,
    parciales, pendientes, completos,
    npTotalReg, npAcceso, npHallazgo, npApoyo, npAcumOfic, npPendClasif,
    npBySis, sisColorMap,
    jornOfic, hhTot,
    htCrit, htWarn,
  };
}

// ─────────────────────────────────────────────────────────────
// Top header bind
// ─────────────────────────────────────────────────────────────
function paintHeader(){
  const d = App.data;
  $('#hdr-insp').textContent = d.aeronave.inspeccion;
  $('#hdr-sub').textContent  = d.aeronave.gap + ' · ' + d.aeronave.departamento;
  $('#hdr-sem').textContent  = 'SEM ' + d.reporte.semana + ' / 26';
  $('#hdr-date').textContent = fmtDateShort(d.reporte.fecha);
  document.title = 'Insp. Fase V · ' + d.aeronave.matricula + ' · SEM' + d.reporte.semana;
}
function fmtDateShort(iso){
  if (!iso) return '—';
  const [Y,M,D] = iso.split('-');
  const meses = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  return D + ' ' + meses[parseInt(M,10)-1] + ' ' + Y;
}
function fmtDateLong(iso){
  if (!iso) return '—';
  const [Y,M,D] = iso.split('-');
  return D + '/' + M + '/' + Y;
}

// ─────────────────────────────────────────────────────────────
// Tab navigation
// ─────────────────────────────────────────────────────────────
function bindTabs(){
  $$('#tabbar .tab-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const t = btn.dataset.tab;
      if (t === App.activeTab) {
        // scroll to top of screen
        $('#screen-host').scrollTo({top:0, behavior:'smooth'});
        return;
      }
      goTab(t);
    });
  });
}
function goTab(tab){
  App.activeTab = tab;
  $$('#tabbar .tab-btn').forEach(b => b.classList.toggle('on', b.dataset.tab===tab));
  renderScreen(tab);
  $('#screen-host').scrollTo({top:0});
}

// ─────────────────────────────────────────────────────────────
// Destroy charts before re-render
// ─────────────────────────────────────────────────────────────
function destroyCharts(){
  Object.values(App.charts).forEach(c => { try{ c.destroy(); }catch(e){} });
  App.charts = {};
}

// ─────────────────────────────────────────────────────────────
// Screen dispatch
// ─────────────────────────────────────────────────────────────
function renderScreen(tab){
  destroyCharts();
  const host = $('#screen-host');
  const fn = SCREENS[tab];
  if (!fn) return;
  host.innerHTML = fn();
  // Late-bind: after DOM inserted, init charts + behaviours per tab
  setTimeout(()=>{ if (POST[tab]) POST[tab](); }, 0);
}

const SCREENS = {};
const POST = {};

// ═════════════════════════════════════════════════════════════
// SCREEN 1: INICIO  (dashboard de bienvenida)
// ═════════════════════════════════════════════════════════════
SCREENS.inicio = function(){
  const d = App.data, x = App.derived, ae = d.aeronave, r = d.reporte;
  const pct = x.pctAvance;
  return `
    <div class="screen">
      <!-- aircraft identification -->
      <div class="id-card">
        <div class="id-row">
          <div class="id-l">
            <div class="id-mat">${esc(ae.matricula)}</div>
            <div class="id-mod">${esc(ae.modelo)}</div>
            <div class="id-mot">${esc(ae.motores)}</div>
          </div>
          <div class="id-r">
            <div class="id-fase">Inspección</div>
            <div class="id-fase-v">${esc(ae.inspeccion.replace('Inspección ',''))}</div>
            <div class="id-hvt-l">HVT</div>
            <div class="id-hvt-v">${fmtN(ae.hvt_horas)} Hrs · ${fmtN(ae.hvt_ciclos)} ciclos</div>
          </div>
        </div>
        <div class="id-author">
          <span>Analista: <strong>${esc(ae.autor)}</strong></span>
          <span>SEM ${r.semana}/26</span>
        </div>
      </div>

      <!-- big progress -->
      <div class="sec-title">Avance General de la Inspección</div>
      <div class="big-prog">
        <div class="bp-donut">
          <canvas id="ch-inicio-donut"></canvas>
        </div>
        <div class="bp-r">
          <div class="bp-lbl">% Avance</div>
          <div class="bp-val">${pct.toFixed(1)}%</div>
          <div class="bp-sub">${x.totalEjec} de ${x.totalTareas} tareas ejecutadas</div>
          <div class="bp-meta">
            <div class="bp-meta-i">
              <div class="v g">${x.totalEjec}</div>
              <div class="l">Cumplidas</div>
            </div>
            <div class="bp-meta-i">
              <div class="v r">${x.pendTareas}</div>
              <div class="l">Pendientes</div>
            </div>
          </div>
        </div>
      </div>

      <!-- KPIs of week -->
      <div class="sec-title">KPIs · Semana ${r.semana}<span class="sec-count">${fmtDateLong(r.fechaInicio)} → ${fmtDateLong(r.fechaFin)}</span></div>
      <div class="kpi-grid c4">
        <div class="kpi-cell">
          <div class="kpi-lbl">HH Acum.</div>
          <div class="kpi-val">${fmtN(r.hhAcumuladas)}</div>
          <div class="kpi-sub">Horas Hombre</div>
        </div>
        <div class="kpi-cell alt">
          <div class="kpi-lbl">Jornadas</div>
          <div class="kpi-val">${r.jornadasTrabajadas}</div>
          <div class="kpi-sub">Trabajadas</div>
        </div>
        <div class="kpi-cell">
          <div class="kpi-lbl">NP Acum.</div>
          <div class="kpi-val amber">${r.npAcumuladas}</div>
          <div class="kpi-sub">Tareas no prog.</div>
        </div>
        <div class="kpi-cell alt">
          <div class="kpi-lbl">Semana</div>
          <div class="kpi-val">${r.semana}<span style="font-size:13px;color:var(--dgray);font-weight:600">/26</span></div>
          <div class="kpi-sub">En curso</div>
        </div>
      </div>

      <!-- Hard Time -->
      <div class="sec-title">Componentes Hard Time<span class="sec-count">${x.htCrit} críticos · ${x.htWarn} alerta</span></div>
      <div class="card">
        <div class="card-body tight">
          ${d.hardTimeCriticos.map(h => `
            <div class="ht-row ${h.tipo==='rojo'?'crit':'warn'}">
              <div class="ht-l">${esc(h.componente)}</div>
              <span class="bdg ${h.tipo==='rojo'?'bdg-r':'bdg-a'}">${esc(h.estado)}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- Materials quick -->
      <div class="sec-title">Materiales · Resumen<span class="sec-count">Ítems del requerimiento</span></div>
      <div class="tinted-grid c4">
        <div class="tinted"><div class="tv">${x.reqTotal}</div><div class="tl">Total</div></div>
        <div class="tinted green"><div class="tv">${x.reqComp}</div><div class="tl">Completos</div></div>
        <div class="tinted amber"><div class="tv">${x.reqParc}</div><div class="tl">Parciales</div></div>
        <div class="tinted red"><div class="tv">${x.reqPend}</div><div class="tl">Pendientes</div></div>
      </div>
    </div>`;
};

POST.inicio = function(){
  const x = App.derived;
  const ctx = $('#ch-inicio-donut');
  if (!ctx) return;
  const pct = x.pctAvance;
  App.charts.inicioDonut = new Chart(ctx, {
    type:'doughnut',
    data:{
      labels:['Ejecutado','Pendiente'],
      datasets:[{ data:[pct, 100-pct], backgroundColor:['#C8A84B', 'rgba(200,168,75,0.16)'], borderWidth:2, borderColor:'#fff' }]
    },
    options:{
      responsive:true, maintainAspectRatio:false, cutout:'68%',
      plugins:{ legend:{display:false}, tooltip:{enabled:false} },
      animation:{ duration:600 }
    },
    plugins:[{
      id:'centerLabel',
      afterDraw(chart){
        const ctx2 = chart.ctx, ca = chart.chartArea;
        const cx = (ca.left+ca.right)/2, cy = (ca.top+ca.bottom)/2;
        ctx2.save();
        ctx2.textAlign='center'; ctx2.textBaseline='middle';
        ctx2.fillStyle = '#1C2B4A';
        ctx2.font = 'bold 22px "Segoe UI"';
        ctx2.fillText(pct.toFixed(1)+'%', cx, cy-3);
        ctx2.font = '10px "Segoe UI"';
        ctx2.fillStyle = '#6B7280';
        ctx2.fillText('avance', cx, cy+15);
        ctx2.restore();
      }
    }]
  });
};

// ═════════════════════════════════════════════════════════════
// SCREEN 2: JORNADAS  (lista cronológica responsive)
// ═════════════════════════════════════════════════════════════
SCREENS.jornadas = function(){
  const d = App.data, x = App.derived;
  const arr = d.jornadas.slice().reverse(); // most recent first
  return `
    <div class="screen">
      <div class="screen-intro">
        <h2>Registro Cronológico</h2>
        <p>${d.jornadas.length} jornadas · ${x.hhTot} HH acumuladas · ${arr[arr.length-1].fecha} → ${arr[0].fecha}</p>
      </div>

      <div class="tinted-grid c4" style="margin-bottom:12px">
        <div class="tinted"><div class="tv">${d.reporte.jornadasTrabajadas}</div><div class="tl">Jornadas</div></div>
        <div class="tinted blue"><div class="tv">${fmtN(d.reporte.hhAcumuladas)}</div><div class="tl">HH Acum.</div></div>
        <div class="tinted amber"><div class="tv">${d.reporte.npAcumuladas}</div><div class="tl">NP</div></div>
        <div class="tinted green"><div class="tv">${x.pctAvance.toFixed(1)}%</div><div class="tl">Avance</div></div>
      </div>

      <div class="filter-row">
        <div class="fr-l">${d.jornadas.length} entradas · más reciente arriba</div>
      </div>

      ${arr.map(j => `
        <div class="list-card">
          <div class="lc-hdr">
            <div class="lc-fecha">${esc(j.fecha)}</div>
            <div class="lc-orden">Jornada N°${j.orden} · ${j.avancePct.toFixed(1)}% av.</div>
          </div>
          <div class="lc-stats">
            <div class="lc-stat"><div class="lc-stat-l">Ej. día</div><div class="lc-stat-v">${j.ejecutadasDia}</div></div>
            <div class="lc-stat"><div class="lc-stat-l">Ej. acum</div><div class="lc-stat-v">${j.ejecutadasAcum}</div></div>
            <div class="lc-stat"><div class="lc-stat-l">NP</div><div class="lc-stat-v" style="color:${j.npDia>0?'var(--amber)':'var(--dgray)'}">${j.npDia}</div></div>
            <div class="lc-stat"><div class="lc-stat-l">HH</div><div class="lc-stat-v">${j.hhDia}<small style="font-size:9px;color:var(--dgray);font-weight:500"> hh</small></div></div>
          </div>
          <div class="lc-acts">${esc(j.actividades)}</div>
        </div>
      `).join('')}
    </div>`;
};

// ═════════════════════════════════════════════════════════════
// SCREEN 3: SISTEMAS (distribución + barras)
// ═════════════════════════════════════════════════════════════
SCREENS.sistemas = function(){
  const d = App.data, x = App.derived;
  return `
    <div class="screen">
      <div class="screen-intro">
        <h2>Sistemas Operacionales</h2>
        <p>${d.sistemas.length} sistemas · ${x.totalTareas} tareas programadas · ${x.totalEjec} ejecutadas</p>
      </div>

      <div class="tinted-grid c3" style="margin-bottom:12px">
        <div class="tinted"><div class="tv">${x.totalTareas}</div><div class="tl">Tareas Total</div></div>
        <div class="tinted green"><div class="tv">${x.totalEjec}</div><div class="tl">Ejecutadas</div></div>
        <div class="tinted red"><div class="tv">${x.pendTareas}</div><div class="tl">Pendientes</div></div>
      </div>

      <div class="sec-title">Distribución General de las ${x.totalTareas} Tareas</div>
      <div class="card"><div class="card-body">
        <div class="donut-legend-pair side">
          <div class="chart-wrap h160" style="width:140px;height:140px;margin:0 auto;position:relative">
            <canvas id="ch-sis-donut"></canvas>
          </div>
          <div class="chart-legend col1" id="lgd-sis"></div>
        </div>
      </div></div>

      <div class="sec-title">Avance por Sistema Operacional</div>
      <div class="card"><div class="card-body tight">
        ${d.sistemas.slice().sort((a,b)=> (b.ejecutadas/b.totalTareas) - (a.ejecutadas/a.totalTareas)).map(s=>{
          const pct = s.totalTareas>0 ? (s.ejecutadas/s.totalTareas*100) : 0;
          return `
            <div class="sys-bar">
              <div class="sys-bar-l">
                <div class="sys-bar-name">
                  <span class="sys-dot" style="background:${s.color}"></span>
                  ${esc(s.nombreSistema)}
                </div>
                <div class="sys-bar-track">
                  <div class="sys-bar-fill" style="width:${pct}%;background:${s.color}"></div>
                </div>
              </div>
              <div class="sys-bar-r">
                ${s.ejecutadas} / ${s.totalTareas}
                <small>${pct.toFixed(0)}%</small>
              </div>
            </div>`;
        }).join('')}
      </div></div>
    </div>`;
};

POST.sistemas = function(){
  const d = App.data, x = App.derived;
  const ctx = $('#ch-sis-donut');
  if (!ctx) return;
  const slices = d.sistemas.map(s=>({n:s.nombreSistema, v:s.totalTareas, c:s.color}));
  App.charts.sisDonut = new Chart(ctx,{
    type:'doughnut',
    data:{ labels:slices.map(s=>s.n), datasets:[{ data:slices.map(s=>s.v), backgroundColor:slices.map(s=>s.c), borderWidth:1.5, borderColor:'#fff' }] },
    options:{ responsive:true, maintainAspectRatio:false, cutout:'48%',
      plugins:{ legend:{display:false}, tooltip:{callbacks:{label:c=>slices[c.dataIndex].n+': '+slices[c.dataIndex].v}} } },
    plugins:[{
      id:'centerTxt', afterDraw(ch){
        const c=ch.ctx, a=ch.chartArea, cx=(a.left+a.right)/2, cy=(a.top+a.bottom)/2;
        c.save(); c.textAlign='center'; c.textBaseline='middle';
        c.fillStyle='#1C2B4A'; c.font='bold 18px "Segoe UI"'; c.fillText(x.totalTareas, cx, cy-5);
        c.font='9px "Segoe UI"'; c.fillStyle='#6B7280'; c.fillText('tareas', cx, cy+10);
        c.restore();
      }
    }]
  });
  // legend
  const leg = $('#lgd-sis');
  if (leg){
    leg.innerHTML = slices.map(s => `
      <div class="lgd-row">
        <div class="lgd-dot" style="background:${s.c}"></div>
        <div class="lgd-lbl">${esc(s.n)}</div>
        <div class="lgd-val">${s.v}</div>
      </div>`).join('');
  }
};

// ═════════════════════════════════════════════════════════════
// SCREEN 4: MATERIALES
// ═════════════════════════════════════════════════════════════
SCREENS.materiales = function(){
  const d = App.data, x = App.derived;
  return `
    <div class="screen">
      <div class="screen-intro">
        <h2>Materiales y Requerimientos</h2>
        <p>${x.reqTotal} ítems del requerimiento · ${fmtN(x.solUnid)} unidades solicitadas</p>
      </div>

      <div class="sec-title">Estado del Requerimiento</div>
      <div class="tinted-grid c4" style="margin-bottom:5px">
        <div class="tinted"><div class="tv">${x.reqTotal}</div><div class="tl">Total Ítems</div></div>
        <div class="tinted green"><div class="tv">${x.reqComp}</div><div class="tl">Completos</div></div>
        <div class="tinted amber"><div class="tv">${x.reqParc}</div><div class="tl">Parciales</div></div>
        <div class="tinted red"><div class="tv">${x.reqPend}</div><div class="tl">Pendientes</div></div>
      </div>
      <div class="tinted-grid c3">
        <div class="tinted"><div class="tv">${fmtN(x.solUnid)}</div><div class="tl">Solicitadas</div></div>
        <div class="tinted green"><div class="tv">${fmtN(x.recUnid)}</div><div class="tl">Recibidas</div></div>
        <div class="tinted red"><div class="tv">${fmtN(x.falUnid)}</div><div class="tl">Faltantes</div></div>
      </div>
      <div class="note">Recibido al ${x.reqPctRec.toFixed(1)}% del total solicitado.</div>

      <div class="sec-title">Ítems con Recepción Parcial<span class="sec-count">${x.parciales.length} ítems</span></div>
      <div class="tbl-wrap scroll">
        <table class="tbl">
          <thead><tr><th>#</th><th>Descripción</th><th>N/P</th><th class="num">Sol.</th><th class="num">Rec.</th><th class="num">Falt.</th></tr></thead>
          <tbody>
            ${x.parciales.map(p=>`
              <tr>
                <td class="num">${p.numero}</td>
                <td>${esc(p.descripcion)}</td>
                <td class="pn">${esc(p.partNumber)}</td>
                <td class="num">${p.solicitadas}</td>
                <td class="num">${p.recibidas}</td>
                <td class="num"><span class="bdg bdg-r">${p.faltantes}</span></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>

      <div class="sec-title">Ítems Pendientes de Recepción<span class="sec-count">${x.pendientes.length} ítems</span></div>
      <div class="tbl-wrap">
        <table class="tbl">
          <thead><tr><th>#</th><th>Descripción</th><th>N/P</th><th class="num">Falt.</th></tr></thead>
          <tbody>
            ${x.pendientes.map((p,i)=>`
              <tr>
                <td class="num">${i+1}</td>
                <td>${esc(p.descripcion)}</td>
                <td class="pn">${esc(p.partNumber)}</td>
                <td class="num"><span class="bdg bdg-r">${p.faltantes}</span></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>

      <div class="sec-title">Requerimientos Críticos<span class="sec-count">${d.requerimientosCriticos.length} ítems</span></div>
      <div class="tbl-wrap scroll">
        <table class="tbl">
          <thead><tr><th>#</th><th>Descripción</th><th>N/P</th><th class="num">Qty</th><th class="nowrap">Solic.</th><th>Proveedor</th><th>Estatus</th></tr></thead>
          <tbody>
            ${d.requerimientosCriticos.map(r=>`
              <tr>
                <td class="num">${r.numero}</td>
                <td>${esc(r.descripcion)}</td>
                <td class="pn">${esc(r.partNumber)}</td>
                <td class="num">${r.cantidad}</td>
                <td class="nowrap" style="font-size:10.5px">${esc(r.numSolicitud)}<br><small style="color:var(--dgray)">${esc(r.fechaSolicitud)}</small></td>
                <td style="font-size:10.5px">${esc(r.proveedor)}</td>
                <td><span class="bdg bdg-r">${esc(r.estatus)}</span></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="note crit">NOTA: Ítem N°2 (ENGINE LH/RH — JT15D-4B) — ambos motores en extensión +150 HRS.</div>

      <div class="sec-title">Material en Tapizado · Acta N°026<span class="sec-count">Aeroservicios Myra C.A.</span></div>
      <div class="tbl-wrap">
        <table class="tbl">
          <thead><tr><th>Ít.</th><th>Descripción</th><th class="num">Cant.</th></tr></thead>
          <tbody>
            ${d.actaTapiceria.map(a=>`
              <tr>
                <td class="num">${esc(a.item)}</td>
                <td>${esc(a.descripcion)}</td>
                <td class="num">${esc(a.cantidad)}</td>
              </tr>`).join('')}
          </tbody>
          <tfoot><tr><td colspan="2">TOTAL — ${d.actaTapiceria.length} ítems</td><td class="num">107 EA</td></tr></tfoot>
        </table>
      </div>
      <div class="note">Entrega el 14/04/2026 · En proceso de tapizado — retorno pendiente.</div>

      <div class="sec-title">Compras Locales · Pendiente<span class="sec-count">${d.comprasLocales.length} ítems</span></div>
      <div class="tbl-wrap scroll">
        <table class="tbl">
          <thead><tr><th>Ít.</th><th>Descripción</th><th>N/P</th><th class="num">Cant.</th><th>Prior.</th></tr></thead>
          <tbody>
            ${d.comprasLocales.map(c=>`
              <tr>
                <td class="num">${esc(c.item)}</td>
                <td>${esc(c.descripcion)}</td>
                <td class="pn">${esc(c.partNumber)}</td>
                <td class="num">${esc(c.cantidad)}</td>
                <td><span class="pill pill-${c.prioridad.toLowerCase()}">${esc(c.prioridad)}</span></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="note crit">Tripod Jacks, Jack Pads Kit, Adapter y Tail Stand son indispensables para el jacking de la aeronave.</div>
    </div>`;
};

// ═════════════════════════════════════════════════════════════
// SCREEN 5: NP
// ═════════════════════════════════════════════════════════════
SCREENS.np = function(){
  const d = App.data, x = App.derived;
  const f = App.filters.np;
  const list = d.tareasNP.filter(n => f==='all' ? true : (
    f==='sinclasif' ? false : n.tipo.toLowerCase() === f
  ));
  return `
    <div class="screen">
      <div class="screen-intro">
        <h2>Tareas No Programadas</h2>
        <p>${x.npAcumOfic} NP acumuladas · ${x.npTotalReg} documentadas · ${x.npPendClasif} por clasificar</p>
      </div>

      <div class="sec-title">KPIs · Tareas NP</div>
      <div class="tinted-grid" style="grid-template-columns:repeat(5,1fr);gap:4px">
        <div class="tinted"><div class="tv">${x.npAcumOfic}</div><div class="tl">Total NP</div></div>
        <div class="tinted blue"><div class="tv">${x.npAcceso}</div><div class="tl">Acceso</div></div>
        <div class="tinted red"><div class="tv">${x.npHallazgo}</div><div class="tl">Hallazgos</div></div>
        <div class="tinted green"><div class="tv">${x.npApoyo}</div><div class="tl">Apoyo</div></div>
        <div class="tinted amber"><div class="tv">${x.npPendClasif}</div><div class="tl">Pend. clasif.</div></div>
      </div>

      <div class="sec-title">Distribución por Tipo</div>
      <div class="card"><div class="card-body">
        <div class="donut-legend-pair side">
          <div class="chart-wrap" style="width:140px;height:140px;margin:0 auto;position:relative">
            <canvas id="ch-np-donut"></canvas>
          </div>
          <div class="chart-legend col1" id="lgd-np-tipo"></div>
        </div>
      </div></div>

      <div class="sec-title">Por Sistema Operacional</div>
      <div class="card"><div class="card-body tight">
        ${x.npBySis.map(b=>{
          const c = x.sisColorMap[b.sistema] || '#9E9E9E';
          const maxV = Math.max(...x.npBySis.map(z=>z.cantidad));
          const pct = maxV ? (b.cantidad/maxV*100) : 0;
          return `
            <div class="sys-bar">
              <div class="sys-bar-l">
                <div class="sys-bar-name"><span class="sys-dot" style="background:${c}"></span>${esc(b.sistema)}</div>
                <div class="sys-bar-track">
                  <div class="sys-bar-fill" style="width:${pct}%;background:${c}"></div>
                </div>
              </div>
              <div class="sys-bar-r">${b.cantidad}<small>NP</small></div>
            </div>`;
        }).join('')}
      </div></div>

      <div class="sec-title">Lista Detalle<span class="sec-count">${list.length} resultado${list.length===1?'':'s'}</span></div>
      <div class="chips" id="np-chips">
        <div class="chip ${f==='all'?'on':''}" data-f="all">Todas <span class="chip-n">${x.npTotalReg}</span></div>
        <div class="chip ${f==='acceso'?'on':''}" data-f="acceso">Acceso <span class="chip-n">${x.npAcceso}</span></div>
        <div class="chip ${f==='hallazgo'?'on':''}" data-f="hallazgo">Hallazgo <span class="chip-n">${x.npHallazgo}</span></div>
        <div class="chip ${f==='apoyo'?'on':''}" data-f="apoyo">Apoyo <span class="chip-n">${x.npApoyo}</span></div>
      </div>

      <div style="margin-top:10px">
        ${list.map((n,i)=>{
          const tipoClass = n.tipo.toLowerCase();
          const bdgClass = ({Acceso:'bdg-b', Hallazgo:'bdg-r', Apoyo:'bdg-g'})[n.tipo] || 'bdg-n';
          return `
            <div class="np-card t-${tipoClass}">
              <div class="npc-hdr">
                <div>
                  <span class="bdg ${bdgClass}">${esc(n.tipo.toUpperCase())}</span>
                  <span class="npc-num"> · N°${n.orden}</span>
                </div>
                <div class="npc-fecha">${esc(n.fecha)}</div>
              </div>
              <div class="npc-desc">${esc(n.descripcion)}</div>
              <div class="npc-sis">Sistema: <strong>${esc(n.sistema)}</strong></div>
            </div>`;
        }).join('')}
      </div>
    </div>`;
};

POST.np = function(){
  // chips behaviour
  $$('#np-chips .chip').forEach(c=>{
    c.addEventListener('click', ()=>{
      App.filters.np = c.dataset.f;
      renderScreen('np');
    });
  });

  // donut chart
  const x = App.derived;
  const ctx = $('#ch-np-donut');
  if (!ctx) return;
  const labels = ['Acceso','Hallazgo','Apoyo','Pend. Clasif.'];
  const colors = ['#1565C0','#B71C1C','#2E7D32','#E65100'];
  const vals = [x.npAcceso, x.npHallazgo, x.npApoyo, x.npPendClasif];
  App.charts.npDonut = new Chart(ctx, {
    type:'doughnut',
    data:{ labels, datasets:[{ data:vals, backgroundColor:colors, borderWidth:1.5, borderColor:'#fff' }] },
    options:{ responsive:true, maintainAspectRatio:false, cutout:'48%',
      plugins:{ legend:{display:false}, tooltip:{callbacks:{label:c=>labels[c.dataIndex]+': '+vals[c.dataIndex]}} } },
    plugins:[{
      id:'centerTxt', afterDraw(ch){
        const c=ch.ctx, a=ch.chartArea, cx=(a.left+a.right)/2, cy=(a.top+a.bottom)/2;
        c.save(); c.textAlign='center'; c.textBaseline='middle';
        c.fillStyle='#1C2B4A'; c.font='bold 18px "Segoe UI"'; c.fillText(x.npAcumOfic, cx, cy-5);
        c.font='9px "Segoe UI"'; c.fillStyle='#6B7280'; c.fillText('NP total', cx, cy+10);
        c.restore();
      }
    }]
  });
  const leg = $('#lgd-np-tipo');
  if (leg){
    leg.innerHTML = labels.map((l,i)=>`
      <div class="lgd-row">
        <div class="lgd-dot" style="background:${colors[i]}"></div>
        <div class="lgd-lbl">${l}</div>
        <div class="lgd-val">${vals[i]}</div>
      </div>`).join('');
  }
};

// ═════════════════════════════════════════════════════════════
// SCREEN 6: REPORTE  (mirror of HTML weekly report, mobile-stacked)
// ═════════════════════════════════════════════════════════════
SCREENS.reporte = function(){
  const d = App.data, x = App.derived, ae = d.aeronave, r = d.reporte;
  const total = x.totalTareas, ejec = x.totalEjec, pend = x.pendTareas;
  const pa = x.pctAvance.toFixed(1);

  // tipos NP colors for list
  const tipoCol = {
    'Acceso':{bg:'#E3F2FD',c:'#1565C0',l:'ACCESO'},
    'Hallazgo':{bg:'#FFEBEE',c:'#B71C1C',l:'HALLAZGO'},
    'Apoyo':{bg:'#E8F5E9',c:'#2E7D32',l:'APOYO'},
  };
  const defCol = {bg:'#FFF8E1',c:'#E65100',l:'OTRO'};

  return `
    <div class="screen dense">
      <div class="screen-intro">
        <h2>Reporte Semanal · SEM ${r.semana}</h2>
        <p>Mismo orden y posicionamiento del reporte oficial · ${fmtDateLong(r.fechaInicio)} → ${fmtDateLong(r.fechaFin)}</p>
      </div>

      <!-- "PAPER" container, mobile-stacked -->
      <article class="rep-paper">

        <!-- Header bar -->
        <div class="rep-paper-hdr">
          <div class="rep-paper-hdr-l">
            <div class="l1">${esc(ae.gap.toUpperCase())} · ${esc(ae.departamento.toUpperCase())} · ${esc(ae.escuela.toUpperCase())}</div>
            <div class="l2">CESSNA CITATION S/II · S-550 · ${esc(ae.matricula)} · ${esc(ae.motores)} · HVT: ${fmtN(ae.hvt_horas)} Hrs / ${fmtN(ae.hvt_ciclos)} ciclos</div>
            <div class="l3">Analista: ${esc(ae.autor)}</div>
          </div>
          <div class="rep-paper-hdr-r">
            <div class="d">${fmtDateShort(r.fecha)}</div>
            <div class="s">Sem. ${r.semana}/26</div>
            <div class="s">${fmtDateLong(r.fechaInicio)} al ${fmtDateLong(r.fechaFin)}</div>
          </div>
        </div>

        <div class="rep-paper-body">

          <!-- 1. KPIs Globales -->
          <div class="sec-title">KPIs Globales · Inspección Fase V</div>
          <div class="tinted-grid c4" style="margin-bottom:5px">
            <div class="tinted"><div class="tv">${total}</div><div class="tl">Total Tareas</div></div>
            <div class="tinted green"><div class="tv">${ejec}</div><div class="tl">Ejecutadas</div></div>
            <div class="tinted red"><div class="tv">${pend}</div><div class="tl">Pendientes</div></div>
            <div class="tinted"><div class="tv">${pa}%</div><div class="tl">% Avance</div></div>
          </div>
          <div class="tinted-grid c4">
            <div class="tinted amber"><div class="tv">${r.npAcumuladas}</div><div class="tl">No Prog.</div></div>
            <div class="tinted"><div class="tv">${fmtN(r.hhAcumuladas)}</div><div class="tl">HH Acum.</div></div>
            <div class="tinted"><div class="tv">${r.jornadasTrabajadas}</div><div class="tl">Jornadas</div></div>
            <div class="tinted gold"><div class="tv">${r.semana}/26</div><div class="tl">Semana</div></div>
          </div>

          <!-- 2. Avance por Sistema (bars) -->
          <div class="sec-title">Avance por Sistema Operacional</div>
          <div class="card"><div class="card-body tight">
            ${d.sistemas.slice().sort((a,b)=>(b.ejecutadas/b.totalTareas)-(a.ejecutadas/a.totalTareas)).map(s=>{
              const pct = s.totalTareas>0?(s.ejecutadas/s.totalTareas*100):0;
              return `
                <div class="sys-bar">
                  <div class="sys-bar-l">
                    <div class="sys-bar-name"><span class="sys-dot" style="background:${s.color}"></span>${esc(s.nombreSistema)}</div>
                    <div class="sys-bar-track"><div class="sys-bar-fill" style="width:${pct}%;background:${s.color}"></div></div>
                  </div>
                  <div class="sys-bar-r">${s.ejecutadas} / ${s.totalTareas}<small>${pct.toFixed(0)}%</small></div>
                </div>`;
            }).join('')}
          </div></div>

          <!-- 3. Distribución General (donut) -->
          <div class="sec-title">Distribución General de las ${total} Tareas</div>
          <div class="card"><div class="card-body">
            <div class="donut-legend-pair side">
              <div style="width:140px;height:140px;position:relative;margin:0 auto"><canvas id="ch-rep-donut"></canvas></div>
              <div class="chart-legend col1" id="lgd-rep-sis"></div>
            </div>
          </div></div>

          <!-- 4. Avance General Inspección (gold donut) -->
          <div class="sec-title">Avance General de la Inspección</div>
          <div class="card"><div class="card-body" style="text-align:center">
            <div style="width:160px;height:160px;position:relative;margin:0 auto"><canvas id="ch-rep-avgral"></canvas></div>
            <div style="margin-top:6px;font-size:10px;color:var(--dgray)">${pa}% ejecutado · ${ejec} de ${total} tareas</div>
          </div></div>

          <!-- 5. Registro Cronológico -->
          <div class="sec-title">Registro Cronológico de Actividades<span class="sec-count">${d.jornadas.length} jornadas</span></div>
          <div class="tbl-wrap scroll">
            <table class="tbl">
              <thead><tr><th>Fecha</th><th class="num">% Av.</th><th class="num">Ej.D</th><th class="num">Ej.A</th><th class="num">NP</th><th class="num">HH</th><th>Actividades</th></tr></thead>
              <tbody>
                ${d.jornadas.map(j=>{
                  const acts = j.actividades.split('.').map(s=>s.trim()).filter(Boolean).map(s=>`<li>${esc(s)}.</li>`).join('');
                  return `<tr>
                    <td class="nowrap">${esc(j.fecha)}</td>
                    <td class="num">${j.avancePct.toFixed(1)}%</td>
                    <td class="num">${j.ejecutadasDia}</td>
                    <td class="num">${j.ejecutadasAcum}</td>
                    <td class="num">${j.npDia}</td>
                    <td class="num">${j.hhDia}H</td>
                    <td><ul>${acts}</ul></td>
                  </tr>`;
                }).join('')}
              </tbody>
              <tfoot>
                <tr><td colspan="5">${d.jornadas.length} jornadas · 06/04 → ${d.jornadas[d.jornadas.length-1].fecha}</td><td class="num">${x.hhTot}H</td><td>${pa}% · ${ejec}/${total}</td></tr>
              </tfoot>
            </table>
          </div>

          <!-- 6. Estado del Requerimiento -->
          <div class="sec-title">Estado del Requerimiento de Materiales</div>
          <div class="tinted-grid" style="grid-template-columns:repeat(5,1fr);gap:4px;margin-bottom:4px">
            <div class="tinted"><div class="tv">${x.reqTotal}</div><div class="tl">Total Ítems</div></div>
            <div class="tinted green"><div class="tv">${x.reqComp}</div><div class="tl">Completos</div></div>
            <div class="tinted amber"><div class="tv">${x.reqParc}</div><div class="tl">Parciales</div></div>
            <div class="tinted red"><div class="tv">${x.reqPend}</div><div class="tl">Pendientes</div></div>
            <div class="tinted blue"><div class="tv">${x.reqPctRec.toFixed(1)}%</div><div class="tl">% Recibido</div></div>
          </div>
          <div class="tinted-grid c3">
            <div class="tinted"><div class="tv">${fmtN(x.solUnid)}</div><div class="tl">Solicitadas</div></div>
            <div class="tinted green"><div class="tv">${fmtN(x.recUnid)}</div><div class="tl">Recibidas</div></div>
            <div class="tinted red"><div class="tv">${fmtN(x.falUnid)}</div><div class="tl">Faltantes</div></div>
          </div>

          <!-- 7. Ítems Parciales -->
          <div class="sec-title">Ítems con Recepción Parcial<span class="sec-count">${x.parciales.length}</span></div>
          <div class="tbl-wrap scroll">
            <table class="tbl">
              <thead><tr><th>#</th><th>Descripción</th><th>N/P</th><th class="num">Sol.</th><th class="num">Rec.</th><th class="num">Falt.</th></tr></thead>
              <tbody>
                ${x.parciales.map(p=>`<tr>
                  <td class="num">${p.numero}</td>
                  <td>${esc(p.descripcion)}</td>
                  <td class="pn">${esc(p.partNumber)}</td>
                  <td class="num">${p.solicitadas}</td>
                  <td class="num">${p.recibidas}</td>
                  <td class="num"><span class="bdg bdg-r">${p.faltantes}</span></td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>

          <!-- 8. Ítems Pendientes -->
          <div class="sec-title">Ítems Pendientes de Recepción<span class="sec-count">${x.pendientes.length}</span></div>
          <div class="tbl-wrap">
            <table class="tbl">
              <thead><tr><th>#</th><th>Descripción</th><th>N/P</th><th class="num">Falt.</th></tr></thead>
              <tbody>
                ${x.pendientes.map((p,i)=>`<tr>
                  <td class="num">${i+1}</td>
                  <td>${esc(p.descripcion)}</td>
                  <td class="pn">${esc(p.partNumber)}</td>
                  <td class="num"><span class="bdg bdg-r">${p.faltantes}</span></td>
                </tr>`).join('')}
              </tbody>
              <tfoot><tr><td colspan="3" style="color:var(--red)">TOTAL FALTANTE — ${x.pendientes.length} ÍTEMS</td><td class="num" style="color:var(--red)">${x.pendientes.reduce((a,p)=>a+p.faltantes,0)}</td></tr></tfoot>
            </table>
          </div>

          <!-- 9. Hard Time -->
          <div class="sec-title">Estado de los Componentes Hard Time</div>
          <div class="tbl-wrap">
            <table class="tbl">
              <thead><tr><th>Componente</th><th>Condición</th></tr></thead>
              <tbody>
                ${d.hardTimeCriticos.map(h=>`<tr>
                  <td>${esc(h.componente)}</td>
                  <td><span class="bdg ${h.tipo==='rojo'?'bdg-r':'bdg-a'}">${esc(h.estado)}</span></td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>

          <!-- 10. Requerimientos Críticos -->
          <div class="sec-title">Requerimientos Críticos Pendientes</div>
          <div class="tbl-wrap scroll">
            <table class="tbl">
              <thead><tr><th>#</th><th>Descripción</th><th>N/P</th><th class="num">Qty</th><th class="nowrap">N° Sol.</th><th>Proveedor</th><th>Estatus</th></tr></thead>
              <tbody>
                ${d.requerimientosCriticos.map(r=>`<tr>
                  <td class="num">${r.numero}</td>
                  <td>${esc(r.descripcion)}</td>
                  <td class="pn">${esc(r.partNumber)}</td>
                  <td class="num">${r.cantidad}</td>
                  <td class="nowrap">${esc(r.numSolicitud)}<br><small style="color:var(--dgray)">${esc(r.fechaSolicitud)}</small></td>
                  <td style="font-size:10.5px">${esc(r.proveedor)}</td>
                  <td><span class="bdg bdg-r">${esc(r.estatus)}</span></td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div class="note crit">NOTA: Ítem N°2 (ENGINE LH/RH — JT15D-4B, Solic. N°019) — ambos motores en extensión +150 HRS.</div>

          <!-- 11. Acta tapicería -->
          <div class="sec-title">Material en Proceso de Tapizado · Acta N°026</div>
          <div class="note" style="margin:0 2px 6px">Fecha: <strong>14/04/2026</strong> · Empresa: <strong>Aeroservicios Myra C.A.</strong> · Estado: <span style="color:var(--amber);font-weight:600">En proceso — retorno pendiente</span></div>
          <div class="tbl-wrap">
            <table class="tbl">
              <thead><tr><th>Ít.</th><th>Descripción</th><th class="num">Cant.</th></tr></thead>
              <tbody>
                ${d.actaTapiceria.map(a=>`<tr>
                  <td class="num">${esc(a.item)}</td>
                  <td>${esc(a.descripcion)}</td>
                  <td class="num">${esc(a.cantidad)}</td>
                </tr>`).join('')}
              </tbody>
              <tfoot><tr><td colspan="2">TOTAL — ${d.actaTapiceria.length} ÍTEMS</td><td class="num">107 EA</td></tr></tfoot>
            </table>
          </div>

          <!-- 12. Compras Locales -->
          <div class="sec-title">Compras Locales · Pendiente</div>
          <div class="note" style="margin:0 2px 6px">Ref: <strong>Memo GAP-4-MANTENIMIENTO-040-2026</strong> · Nota Entrega N°031 del 07/04/2026</div>
          <div class="tbl-wrap scroll">
            <table class="tbl">
              <thead><tr><th>Ít.</th><th>Descripción</th><th>N/P</th><th class="num">Cant.</th><th>Prior.</th></tr></thead>
              <tbody>
                ${d.comprasLocales.map(c=>`<tr>
                  <td class="num">${esc(c.item)}</td>
                  <td>${esc(c.descripcion)}</td>
                  <td class="pn">${esc(c.partNumber)}</td>
                  <td class="num">${esc(c.cantidad)}</td>
                  <td><span class="pill pill-${c.prioridad.toLowerCase()}">${esc(c.prioridad)}</span></td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div class="note crit">NOTA: Tripod Jacks, Jack Pads Kit, Adapter y Tail Stand son indispensables para el jacking de la aeronave.</div>

          <!-- 13. KPIs Tareas NP -->
          <div class="sec-title">KPIs Tareas NP</div>
          <div class="tinted-grid" style="grid-template-columns:repeat(5,1fr);gap:4px">
            <div class="tinted"><div class="tv">${x.npAcumOfic}</div><div class="tl">Total NP</div></div>
            <div class="tinted blue"><div class="tv">${x.npAcceso}</div><div class="tl">Acceso</div></div>
            <div class="tinted red"><div class="tv">${x.npHallazgo}</div><div class="tl">Hallazgos</div></div>
            <div class="tinted green"><div class="tv">${x.npApoyo}</div><div class="tl">Apoyo</div></div>
            <div class="tinted amber"><div class="tv">${x.npPendClasif}</div><div class="tl">Pend. clasif.</div></div>
          </div>

          <!-- 14. NP Distribución (donut) -->
          <div class="sec-title">NP · Distribución General</div>
          <div class="card"><div class="card-body">
            <div class="donut-legend-pair side">
              <div style="width:140px;height:140px;position:relative;margin:0 auto"><canvas id="ch-rep-np-donut"></canvas></div>
              <div class="chart-legend col1" id="lgd-rep-np"></div>
            </div>
          </div></div>

          <!-- 15. NP por Sistema -->
          <div class="sec-title">NP por Sistema Operacional</div>
          <div class="card"><div class="card-body tight">
            ${x.npBySis.map(b=>{
              const c = x.sisColorMap[b.sistema] || '#9E9E9E';
              const maxV = Math.max(...x.npBySis.map(z=>z.cantidad));
              const pct = maxV?(b.cantidad/maxV*100):0;
              return `<div class="sys-bar">
                <div class="sys-bar-l">
                  <div class="sys-bar-name"><span class="sys-dot" style="background:${c}"></span>${esc(b.sistema)}</div>
                  <div class="sys-bar-track"><div class="sys-bar-fill" style="width:${pct}%;background:${c}"></div></div>
                </div>
                <div class="sys-bar-r">${b.cantidad}<small>NP</small></div>
              </div>`;
            }).join('')}
          </div></div>

          <!-- 16. NP Avance General -->
          <div class="sec-title">NP · Avance de Clasificación</div>
          <div class="card"><div class="card-body" style="text-align:center">
            <div style="width:140px;height:140px;position:relative;margin:0 auto"><canvas id="ch-rep-np-avance"></canvas></div>
            <div style="margin-top:6px;font-size:10px;color:var(--dgray)">${x.npTotalReg} de ${x.npAcumOfic} NP clasificadas</div>
          </div></div>

          <!-- 17. NP Lista Detalle -->
          <div class="sec-title">Tareas No Programadas · Lista Detalle<span class="sec-count">${d.tareasNP.length}</span></div>
          <div class="tbl-wrap scroll">
            <table class="tbl">
              <thead><tr><th>#</th><th>Fecha</th><th>Tipo</th><th>Descripción</th><th>Sistema</th></tr></thead>
              <tbody>
                ${d.tareasNP.map((n,i)=>{
                  const t = tipoCol[n.tipo] || defCol;
                  return `<tr>
                    <td class="num">${i+1}</td>
                    <td class="nowrap">${esc(n.fecha)}</td>
                    <td><span class="bdg" style="background:${t.bg};color:${t.c}">${t.l}</span></td>
                    <td>${esc(n.descripcion)}</td>
                    <td>${esc(n.sistema)}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>

          <div class="rep-footer">© ${esc(ae.autor)} · ${esc(ae.gap)} · ${esc(ae.departamento)}</div>
        </div>
      </article>
    </div>`;
};

POST.reporte = function(){
  const d = App.data, x = App.derived;

  // Distribución general donut
  const slices = d.sistemas.map(s=>({n:s.nombreSistema,v:s.totalTareas,c:s.color}));
  const ctxA = $('#ch-rep-donut');
  if (ctxA){
    App.charts.repDonut = new Chart(ctxA, {
      type:'doughnut',
      data:{ labels:slices.map(s=>s.n), datasets:[{ data:slices.map(s=>s.v), backgroundColor:slices.map(s=>s.c), borderWidth:1.5, borderColor:'#fff' }] },
      options:{ responsive:true, maintainAspectRatio:false, cutout:'48%', plugins:{legend:{display:false}, tooltip:{callbacks:{label:c=>slices[c.dataIndex].n+': '+slices[c.dataIndex].v}}} },
      plugins:[{ id:'c1', afterDraw(ch){ const c=ch.ctx,a=ch.chartArea, cx=(a.left+a.right)/2, cy=(a.top+a.bottom)/2;
        c.save(); c.textAlign='center'; c.textBaseline='middle';
        c.fillStyle='#1C2B4A'; c.font='bold 18px "Segoe UI"'; c.fillText(x.totalTareas, cx, cy-5);
        c.font='9px "Segoe UI"'; c.fillStyle='#6B7280'; c.fillText('tareas', cx, cy+10);
        c.restore();
      }}]
    });
    $('#lgd-rep-sis').innerHTML = slices.map(s=>`
      <div class="lgd-row"><div class="lgd-dot" style="background:${s.c}"></div><div class="lgd-lbl">${esc(s.n)}</div><div class="lgd-val">${s.v}</div></div>`).join('');
  }

  // Avance general (gold)
  const ctxB = $('#ch-rep-avgral');
  if (ctxB){
    const pN = x.pctAvance;
    App.charts.repAvgral = new Chart(ctxB, {
      type:'doughnut',
      data:{ labels:['Ejecutado','Pendiente'], datasets:[{ data:[pN, 100-pN], backgroundColor:['#C8A84B','rgba(200,168,75,0.15)'], borderWidth:2, borderColor:'#fff' }] },
      options:{ responsive:true, maintainAspectRatio:false, cutout:'55%', plugins:{ legend:{display:false}, tooltip:{enabled:false} } },
      plugins:[{ id:'c2', afterDraw(ch){ const c=ch.ctx,a=ch.chartArea, cx=(a.left+a.right)/2, cy=(a.top+a.bottom)/2;
        c.save(); c.textAlign='center'; c.textBaseline='middle';
        c.fillStyle='#1C2B4A'; c.font='bold 22px "Segoe UI"'; c.fillText(pN.toFixed(1)+'%', cx, cy-4);
        c.font='10px "Segoe UI"'; c.fillStyle='#6B7280'; c.fillText('avance', cx, cy+15);
        c.restore();
      }}]
    });
  }

  // NP donut
  const labels = ['Acceso','Hallazgo','Apoyo','Pend. Clasif.'];
  const colors = ['#1565C0','#B71C1C','#2E7D32','#E65100'];
  const vals = [x.npAcceso, x.npHallazgo, x.npApoyo, x.npPendClasif];
  const ctxC = $('#ch-rep-np-donut');
  if (ctxC){
    App.charts.repNpDonut = new Chart(ctxC, {
      type:'doughnut',
      data:{ labels, datasets:[{ data:vals, backgroundColor:colors, borderWidth:1.5, borderColor:'#fff' }] },
      options:{ responsive:true, maintainAspectRatio:false, cutout:'45%', plugins:{legend:{display:false}, tooltip:{callbacks:{label:c=>labels[c.dataIndex]+': '+vals[c.dataIndex]}}} },
      plugins:[{ id:'c3', afterDraw(ch){ const c=ch.ctx,a=ch.chartArea, cx=(a.left+a.right)/2, cy=(a.top+a.bottom)/2;
        c.save(); c.textAlign='center'; c.textBaseline='middle';
        c.fillStyle='#1C2B4A'; c.font='bold 18px "Segoe UI"'; c.fillText(x.npAcumOfic, cx, cy-5);
        c.font='9px "Segoe UI"'; c.fillStyle='#6B7280'; c.fillText('NP', cx, cy+10);
        c.restore();
      }}]
    });
    $('#lgd-rep-np').innerHTML = labels.map((l,i)=>`
      <div class="lgd-row"><div class="lgd-dot" style="background:${colors[i]}"></div><div class="lgd-lbl">${l}</div><div class="lgd-val">${vals[i]}</div></div>`).join('');
  }

  // NP avance
  const ctxD = $('#ch-rep-np-avance');
  if (ctxD){
    const pct = x.npAcumOfic ? (x.npTotalReg/x.npAcumOfic*100) : 0;
    App.charts.repNpAvance = new Chart(ctxD, {
      type:'doughnut',
      data:{ labels:['Clasificadas','Pendientes'], datasets:[{ data:[x.npTotalReg, x.npPendClasif], backgroundColor:['#7EB8D4','rgba(126,184,212,0.18)'], borderWidth:2, borderColor:'#fff' }] },
      options:{ responsive:true, maintainAspectRatio:false, cutout:'52%', plugins:{ legend:{display:false}, tooltip:{enabled:false} } },
      plugins:[{ id:'c4', afterDraw(ch){ const c=ch.ctx,a=ch.chartArea, cx=(a.left+a.right)/2, cy=(a.top+a.bottom)/2;
        c.save(); c.textAlign='center'; c.textBaseline='middle';
        c.fillStyle='#1C2B4A'; c.font='bold 20px "Segoe UI"'; c.fillText(pct.toFixed(0)+'%', cx, cy-4);
        c.font='10px "Segoe UI"'; c.fillStyle='#6B7280'; c.fillText('clasif.', cx, cy+13);
        c.restore();
      }}]
    });
  }
};

// ═════════════════════════════════════════════════════════════
// BOOT
// ═════════════════════════════════════════════════════════════
function loadBundled(){
  const el = document.getElementById('bundled-data');
  if (!el) throw new Error('No hay datos embebidos en index.html (#bundled-data).');
  try{
    return JSON.parse(el.textContent);
  }catch(e){
    throw new Error('JSON embebido inválido: ' + e.message);
  }
}

async function loadData(){
  // 1) Try fetch (works when served via http(s))
  try{
    const res = await fetch('data.json', { cache:'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    console.info('[YV3226] data.json cargado desde la red.');
    return json;
  }catch(err){
    console.warn('[YV3226] fetch(data.json) falló — usando datos embebidos.', err.message);
  }
  // 2) Fallback: inlined JSON in index.html
  const bundled = loadBundled();
  console.info('[YV3226] Datos embebidos cargados (offline / file://).');
  return bundled;
}

async function boot(){
  try{
    App.data = await loadData();
    App.derived = derive(App.data);
    paintHeader();
    bindTabs();
    renderScreen(App.activeTab);
  }catch(err){
    $('#screen-host').innerHTML = `<div class="loading-state" style="color:var(--red)">
      <div style="font-size:34px">⚠</div>
      <div><strong>No se pudieron cargar los datos</strong></div>
      <div style="font-size:11px;color:var(--dgray)">${esc(err.message)}</div>
    </div>`;
    console.error(err);
  }
}
window.addEventListener('DOMContentLoaded', boot);
})();
