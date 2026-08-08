const EXCEL_KEY = 'informesHackyExcelData';
const MANUAL_KEY = 'informesHackyManualData';
const DEST_KEY = 'informesHackyDestinatarios';
const FRAME_WIDTH = 960;
const FRAME_HEIGHT = 540;
const PREVIEW_PADDING = 20;

const hackyInfo = document.getElementById('hackyInfo');
const hackyInformeView = document.getElementById('hackyInformeView');
const hackyEnviarView = document.getElementById('hackyEnviarView');

const hackyFileInput = document.getElementById('hackyFileInput');
const hackyEquipoSelect = document.getElementById('hackyEquipoSelect');
const hackyViewToggle = document.getElementById('hackyViewToggle');
const hackyViewToggleThumb = document.getElementById('hackyViewToggleThumb');
const hackyFiltersBtn = document.getElementById('hackyFiltersBtn');
const hackyFiltersPanel = document.getElementById('hackyFiltersPanel');
const hackyFilterCustom = document.getElementById('hackyFilterCustom');
const hackyCustomMin = document.getElementById('hackyCustomMin');
const hackyCustomMax = document.getElementById('hackyCustomMax');
const hackyCustomApply = document.getElementById('hackyCustomApply');
let hackyView = 'general';
let hackyProgressBucket = '';
let hackyCustomRange = { min: 0, max: 100 };

const hackyFecha = document.getElementById('hackyFecha');
const hackyEvaluaciones = document.getElementById('hackyEvaluaciones');
const hackyComentarios = document.getElementById('hackyComentarios');
const hackyInteraccion = document.getElementById('hackyInteraccion');

const hackyStep1 = document.querySelector('.hacky-step[data-step="1"]');
const hackyStepTrash = document.getElementById('hackyStepTrash');

const hackyCopyInlineBtn = document.getElementById('hackyCopyInlineBtn');
const hackyDownloadInlineBtn = document.getElementById('hackyDownloadInlineBtn');

const hackyPreview = document.getElementById('hackyPreview');
const hackyPreviewCopy = document.getElementById('hackyPreviewCopy');
const hackyDownloadBtn = document.getElementById('hackyDownloadBtn');
const hackyDestList = document.getElementById('hackyDestList');
const hackyDestCopy = document.getElementById('hackyDestCopy');

/* ============ DATOS ============ */

function getExcelData(){
  try {
    const raw = localStorage.getItem(EXCEL_KEY);
    const data = raw ? JSON.parse(raw) : null;
    if (data && Array.isArray(data.usuarios)) {
      data.usuarios = data.usuarios.map((u) => ({ ...u, equipo: normalizeTeamName(u.equipo) }));
    }
    return data;
  } catch (err) {
    return null;
  }
}

function saveExcelData(data){
  localStorage.setItem(EXCEL_KEY, JSON.stringify(data));
}

function getManualData(){
  try {
    const raw = localStorage.getItem(MANUAL_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (err) {
    return {};
  }
}

function saveManualData(){
  const data = {
    fecha: hackyFecha.value,
    evaluaciones: hackyEvaluaciones.value,
    comentarios: hackyComentarios.value,
    interaccion: hackyInteraccion.value
  };
  localStorage.setItem(MANUAL_KEY, JSON.stringify(data));
}

function loadManualForm(){
  const data = getManualData();
  hackyFecha.value = data.fecha || new Date().toISOString().slice(0, 10);
  hackyEvaluaciones.value = data.evaluaciones || '';
  hackyComentarios.value = data.comentarios || '';
  hackyInteraccion.value = data.interaccion || '';
}

[hackyFecha, hackyEvaluaciones, hackyComentarios, hackyInteraccion].forEach((input) => {
  input.addEventListener('input', () => {
    saveManualData();
    renderPreview();
  });
});

function escapeHtml(value){
  const div = document.createElement('div');
  div.textContent = value == null ? '' : String(value);
  return div.innerHTML;
}

function fmtNumber(value){
  return Number(value || 0).toLocaleString('es-CO', { maximumFractionDigits: 0 });
}

/* ============ VISTAS ============ */

const views = {
  info: () => hackyInfo,
  informe: () => hackyInformeView,
  enviar: () => hackyEnviarView
};

/* Encoge el contenido si la vista activa no cabe de alto (p.ej. laptops de
   14"), en vez de forzar scroll o cortarse. */
const fitHackyContent = initFitToViewport('.hacky-page', '.hacky-content');

function showView(name){
  Object.values(views).forEach((get) => { get().hidden = true; });
  views[name]().hidden = false;
  fitHackyContent();
}

document.querySelectorAll('.hacky-step').forEach((el) => {
  el.addEventListener('click', () => {
    const step = el.dataset.step;
    if (step === '1') {
      hackyFileInput.click();
    } else if (step === '2') {
      if (!getExcelData()) {
        hackyFileInput.click();
        return;
      }
      loadManualForm();
      showView('informe');
      renderPreview();
    } else if (step === '3') {
      copyForOutlook(el);
    }
  });
});

document.querySelectorAll('[data-back]').forEach((btn) => {
  btn.addEventListener('click', () => showView('info'));
});

/* ============ SUBIR Y LEER EXCEL ============ */

const TEAM_LOWER_WORDS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'en']);

function normalizeTeamName(raw){
  const name = (raw || 'Sin equipo').toString().trim().replace(/\s+/g, ' ');
  if (!name) return 'Sin equipo';
  if (/operaciones empresas/i.test(name)) return 'Operaciones Empresas';
  return name.split(' ').map((word, i) => {
    const lower = word.toLowerCase();
    if (i > 0 && TEAM_LOWER_WORDS.has(lower)) return lower;
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }).join(' ');
}

/* Solo se tienen en cuenta las filas del curso "Producto Comfama Empresas"
   (el nombre puede traer variaciones de mayúsculas o un punto al final) y
   los usuarios con Estado distinto de "Inactivo": el resto no debe entrar
   en las estadísticas del informe. */
const TARGET_COURSE = 'producto comfama empresas';

function normalizeCourseName(value){
  return String(value || '').toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
}

function isProductoComfamaEmpresas(row){
  return normalizeCourseName(row['Nombre del curso']).includes(TARGET_COURSE);
}

function isUsuarioActivo(row){
  return String(row['Estado'] || '').trim().toLowerCase() !== 'inactivo';
}

function parseWorkbook(workbook, fileName){
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' })
    .filter(isProductoComfamaEmpresas)
    .filter(isUsuarioActivo);
  if (!rows.length) throw new Error('El Excel no tiene filas de datos del curso Producto Comfama Empresas con usuarios activos.');

  const byUser = new Map();
  rows.forEach((row) => {
    const id = row['ID'];
    if (id === '' || id === undefined) return;
    if (!byUser.has(id)) byUser.set(id, []);
    byUser.get(id).push(row);
  });
  if (!byUser.size) throw new Error('No se encontró la columna "ID" con datos de usuarios.');

  const activeTotals = {};
  rows.forEach((row) => {
    if (String(row['Curso activo']).trim().toLowerCase() === 'si') {
      const total = Number(row['Total de contenidos del curso']) || 0;
      activeTotals[total] = (activeTotals[total] || 0) + 1;
    }
  });
  let modulos = 0;
  let modulosCount = 0;
  Object.keys(activeTotals).forEach((total) => {
    if (activeTotals[total] > modulosCount) {
      modulosCount = activeTotals[total];
      modulos = Number(total);
    }
  });

  const usuarios = [];
  byUser.forEach((userRows) => {
    const first = userRows[0];
    const progreso = Math.max(...userRows.map((r) => Number(r['Progreso del curso']) || 0));
    const horas = userRows.reduce((sum, r) => sum + (Number(r['Horas consumidas en el curso']) || 0), 0);
    const capsulas = userRows.reduce((sum, r) => sum + (Number(r['Contenidos enviados en el curso']) || 0), 0);
    const puntos = Math.max(...userRows.map((r) => Number(r['Puntos']) || 0));
    const primerNombre = (first['Nombre'] || '').toString().trim().split(' ')[0] || '';
    const primerApellido = (first['Apellido'] || '').toString().trim().split(' ')[0] || '';
    const nombre = `${primerNombre} ${primerApellido}`.trim() || first['Correo'] || 'Sin nombre';
    const nombreCompleto = (first['Nombre'] || '').toString().trim();
    const apellidoCompleto = (first['Apellido'] || '').toString().trim();
    const celular = (first['Celular'] || '').toString().trim();
    const equipo = normalizeTeamName(first['Extra: equipo']);
    usuarios.push({ nombre, nombreCompleto, apellidoCompleto, celular, equipo, progreso, horas, capsulas, puntos });
  });

  return { fileName, modulos, usuarios, parsedAt: new Date().toISOString() };
}

function populateEquipoSelect(data){
  const equipos = [...new Set(data.usuarios.map((u) => u.equipo))].sort((a, b) => a.localeCompare(b, 'es'));
  hackyEquipoSelect.innerHTML = '<option value="">Todos los equipos</option>' +
    equipos.map((eq) => `<option value="${escapeHtml(eq)}">${escapeHtml(eq)}</option>`).join('');
}

function handleFile(file){
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const workbook = XLSX.read(e.target.result, { type: 'array' });
      const data = parseWorkbook(workbook, file.name);
      saveExcelData(data);
      populateEquipoSelect(data);
      hackyEquipoSelect.value = '';
      if (hackyStep1) hackyStep1.classList.add('is-active');
      loadManualForm();
    } catch (err) {
      alert(`No se pudo leer el archivo: ${err.message}`);
    }
  };
  reader.onerror = () => {
    alert('No se pudo leer el archivo.');
  };
  reader.readAsArrayBuffer(file);
}

hackyFileInput.addEventListener('change', (e) => handleFile(e.target.files[0]));
hackyEquipoSelect.addEventListener('change', renderPreview);

/* ============ BORRAR CONTENIDO ============ */

if (hackyStepTrash) hackyStepTrash.addEventListener('click', () => {
  if (!confirm('¿Borrar el Excel cargado y los datos del informe?')) return;
  localStorage.removeItem(EXCEL_KEY);
  localStorage.removeItem(MANUAL_KEY);
  localStorage.removeItem(DEST_KEY);
  hackyEquipoSelect.innerHTML = '<option value="">Todos los equipos</option>';
  hackyDestList.value = '';
  if (hackyStep1) hackyStep1.classList.remove('is-active');
  loadManualForm();
  showView('info');
});

hackyViewToggle.querySelectorAll('.hacky-view-toggle-btn').forEach((btn, index) => {
  btn.addEventListener('click', () => {
    hackyView = btn.dataset.view;
    hackyViewToggle.querySelectorAll('.hacky-view-toggle-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
    hackyViewToggleThumb.style.transform = `translateX(${index * 100}%)`;

    hackyFiltersBtn.hidden = hackyView !== 'personas';
    if (hackyView !== 'personas') {
      hackyFiltersPanel.hidden = true;
      hackyFilterCustom.hidden = true;
      hackyFiltersBtn.classList.remove('is-active');
      hackyProgressBucket = '';
      hackyFiltersPanel.querySelectorAll('.hacky-filter-chip').forEach((chip) => chip.classList.remove('is-active'));
    }
    renderPreview();
  });
});

hackyFiltersBtn.addEventListener('click', () => {
  hackyFiltersPanel.hidden = !hackyFiltersPanel.hidden;
  hackyFiltersBtn.classList.toggle('is-active', !hackyFiltersPanel.hidden);
  if (hackyFiltersPanel.hidden) hackyFilterCustom.hidden = true;
});

hackyFiltersPanel.querySelectorAll('.hacky-filter-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const bucket = chip.dataset.bucket;

    if (bucket === 'custom') {
      hackyFilterCustom.hidden = !hackyFilterCustom.hidden;
      if (!hackyFilterCustom.hidden) {
        hackyCustomMin.value = hackyCustomRange.min;
        hackyCustomMax.value = hackyCustomRange.max;
      }
      return;
    }

    hackyFilterCustom.hidden = true;
    hackyProgressBucket = hackyProgressBucket === bucket ? '' : bucket;
    hackyFiltersPanel.querySelectorAll('.hacky-filter-chip').forEach((c) => c.classList.toggle('is-active', c.dataset.bucket === hackyProgressBucket));
    renderPreview();
  });
});

hackyCustomApply.addEventListener('click', () => {
  const min = Number(hackyCustomMin.value);
  const max = Number(hackyCustomMax.value);
  hackyCustomRange = {
    min: Number.isFinite(min) ? min : 0,
    max: Number.isFinite(max) ? max : 100
  };
  hackyProgressBucket = 'custom';
  hackyFiltersPanel.querySelectorAll('.hacky-filter-chip').forEach((c) => c.classList.toggle('is-active', c.dataset.bucket === 'custom'));
  renderPreview();
});

/* ============ CÁLCULO DEL INFORME ============ */

/* El equipo Producto Empresas no debe salir en el Top 10 Puntaje cuando se
   ve el informe general (todos los equipos); si el usuario filtra
   explícitamente por ese equipo, sí debe verse su propio top 10. */
const TOP10_EXCLUDED_TEAM = 'producto empresas';

function computeReport(usuarios, teamFilter){
  const filtered = teamFilter ? usuarios.filter((u) => u.equipo === teamFilter) : usuarios;

  const noIniciado = filtered.filter((u) => u.progreso <= 0).length;
  const horas = filtered.reduce((sum, u) => sum + u.horas, 0);
  const capsulas = filtered.reduce((sum, u) => sum + u.capsulas, 0);

  const teamMap = {};
  usuarios.forEach((u) => {
    if (!teamMap[u.equipo]) teamMap[u.equipo] = [];
    teamMap[u.equipo].push(u.progreso);
  });
  const equipos = Object.keys(teamMap).map((nombre) => {
    const arr = teamMap[nombre];
    const promedio = arr.reduce((a, b) => a + b, 0) / arr.length;
    return { nombre, progreso: Math.round(promedio) };
  }).sort((a, b) => b.progreso - a.progreso);

  const top10 = filtered
    .filter((u) => teamFilter || u.equipo.toLowerCase() !== TOP10_EXCLUDED_TEAM)
    .sort((a, b) => b.puntos - a.puntos)
    .slice(0, 10);

  return {
    usuarios: filtered.length,
    noIniciado,
    enProceso: filtered.length - noIniciado,
    horas: Math.round(horas),
    capsulas: Math.round(capsulas),
    equipos,
    top10
  };
}

function formatFecha(value){
  if (!value) return '';
  const [y, m, d] = value.split('-');
  return `${d}-${m}-${y}`;
}

function buildReportHtml(){
  const data = getExcelData();
  const manual = getManualData();

  if (!data) {
    return '<div class="hacky-summary-empty">Sube un Excel en el paso 1 para generar el informe.</div>';
  }

  const teamFilter = hackyEquipoSelect.value;

  if (hackyView === 'personas') {
    return buildPeopleTableHtml(data, teamFilter, hackyProgressBucket, hackyCustomRange);
  }

  const report = computeReport(data.usuarios, teamFilter);

  let teamsPanelHtml;
  if (teamFilter) {
    const eq = report.equipos.find((e) => e.nombre === teamFilter) || { nombre: teamFilter, progreso: 0 };
    teamsPanelHtml = `
      <div class="hacky-report-panel hacky-report-panel--teams">
        <div class="hacky-report-panel-title">Progreso del equipo</div>
        <div class="hacky-report-team-solo">
          <div class="hacky-report-team-name">${escapeHtml(eq.nombre)}</div>
          <div class="hacky-report-team-bar">
            <div class="hacky-report-team-bar-track"><div class="hacky-report-team-bar-fill" style="width:${eq.progreso}%"></div></div>
            <div class="hacky-report-team-pct">${eq.progreso}%</div>
          </div>
        </div>
      </div>
    `;
  } else {
    const half = Math.ceil(report.equipos.length / 2);
    const col1 = report.equipos.slice(0, half);
    const col2 = report.equipos.slice(half);
    const teamColumnHtml = (list) => list.map((eq) => `
      <div class="hacky-report-team">
        <div class="hacky-report-team-name">${escapeHtml(eq.nombre)}</div>
        <div class="hacky-report-team-bar">
          <div class="hacky-report-team-bar-track"><div class="hacky-report-team-bar-fill" style="width:${eq.progreso}%"></div></div>
          <div class="hacky-report-team-pct">${eq.progreso}%</div>
        </div>
      </div>
    `).join('');
    teamsPanelHtml = `
      <div class="hacky-report-panel hacky-report-panel--teams">
        <div class="hacky-report-panel-title">Progresos por equipo</div>
        <div class="hacky-report-teams">
          <div>${teamColumnHtml(col1)}</div>
          <div>${teamColumnHtml(col2)}</div>
        </div>
      </div>
    `;
  }

  const top3 = report.top10.slice(0, 3);
  const order = [top3[1], top3[0], top3[2]];
  const podiumHtml = order.map((p, i) => {
    if (!p) return '';
    const rank = [2, 1, 3][i];
    return `
      <div class="hacky-report-podium-item" data-rank="${rank}">
        <div>${escapeHtml(p.nombre)}</div>
        <div class="hacky-report-podium-num">${rank}</div>
      </div>
    `;
  }).join('');

  const restHtml = report.top10.slice(3).map((p, i) => `
    <li><span>${i + 4}.</span><span>${escapeHtml(p.nombre)}</span></li>
  `).join('');

  const titulo = teamFilter ? `Informe semanal · ${escapeHtml(teamFilter)}` : 'Informe semanal';

  return `
    <div class="hacky-report-frame" id="hackyReportFrame">
      <div class="hacky-report">
        <div class="hacky-report-head">
          <div class="hacky-report-date">${escapeHtml(formatFecha(manual.fecha))}</div>
          <div class="hacky-report-title-row">
            <div class="hacky-report-title">${titulo}</div>
            <img class="hacky-report-badge" src="Recursos/HackyBadge.png" alt="Hacky">
          </div>
        </div>

        <div class="hacky-report-toprow">
          <div class="hacky-kpi-left">
            <div class="hacky-kpi-group">
              <div class="hacky-kpi-cell hacky-kpi-cell--magenta">
                <i class="fa-solid fa-user-group"></i>
                <div><div class="k-label">Usuarios<br>cargados</div><div class="k-value">${fmtNumber(report.usuarios)}</div></div>
              </div>
              <div class="hacky-kpi-divider"></div>
              <div class="hacky-kpi-cell hacky-kpi-cell--teal">
                <i class="fa-solid fa-spinner"></i>
                <div><div class="k-label">En<br>proceso</div><div class="k-value">${fmtNumber(report.enProceso)}</div></div>
              </div>
              <div class="hacky-kpi-divider"></div>
              <div class="hacky-kpi-cell hacky-kpi-cell--red">
                <i class="fa-solid fa-ban"></i>
                <div><div class="k-label">No<br>iniciado</div><div class="k-value">${String(report.noIniciado).padStart(2, '0')}</div></div>
              </div>
            </div>

            <div class="hacky-report-row2">
              <div class="hacky-kpi-pill hacky-kpi-pill--outline"><span class="hacky-icon-box"><i class="fa-solid fa-clock"></i></span><div><div class="k-label">Horas<br>consumidas</div><div class="k-value">${fmtNumber(report.horas)}</div></div></div>
              <div class="hacky-kpi-pill hacky-kpi-pill--outline"><span class="hacky-icon-box"><i class="fa-solid fa-paper-plane"></i></span><div><div class="k-label">Cápsulas<br>enviadas</div><div class="k-value">${fmtNumber(report.capsulas)}</div></div></div>
              <div class="hacky-kpi-pill hacky-kpi-pill--outline"><span class="hacky-icon-box"><i class="fa-solid fa-play"></i></span><div><div class="k-label">Módulos de<br>contenidos</div><div class="k-value">${fmtNumber(data.modulos)}</div></div></div>
              <div class="hacky-kpi-pill hacky-kpi-pill--outline"><span class="hacky-icon-box"><i class="fa-solid fa-check-double"></i></span><div><div class="k-label">Evaluaciones<br>realizadas</div><div class="k-value">${fmtNumber(manual.evaluaciones)}</div></div></div>
            </div>
          </div>

          ${teamFilter ? '' : `
          <div class="hacky-kpi-side">
            <div class="hacky-kpi-side-item"><i class="fa-solid fa-comment"></i><div><div class="k-label">Comentario<br>en videos</div><div class="k-value">${fmtNumber(manual.comentarios)}</div></div></div>
            <div class="hacky-kpi-side-divider"></div>
            <div class="hacky-kpi-side-item"><i class="fa-solid fa-thumbs-up"></i><div><div class="k-label">Interacción<br>con otros</div><div class="k-value">${fmtNumber(manual.interaccion)}</div></div></div>
          </div>
          `}
        </div>

        <div class="hacky-report-panels">
          ${teamsPanelHtml}
          <div class="hacky-report-panel hacky-report-panel--top10">
            <div class="hacky-report-panel-title">Top 10 Puntaje</div>
            <div class="hacky-report-podium">${podiumHtml}</div>
            <ul class="hacky-report-rest">${restHtml}</ul>
          </div>
        </div>
      </div>
    </div>
  `;
}

function matchesProgressBucket(progreso, bucket, customRange){
  if (bucket === '0') return progreso <= 0;
  if (bucket === '1-50') return progreso >= 1 && progreso <= 50;
  if (bucket === '100') return progreso >= 100;
  if (bucket === 'custom') return progreso >= customRange.min && progreso <= customRange.max;
  return true;
}

/* Misma lógica de filtro/orden que usa la tabla en pantalla; se reutiliza
   para exportar a Excel exactamente lo que se está viendo. */
function getFilteredPersonas(){
  const data = getExcelData();
  if (!data) return [];
  const teamFilter = hackyEquipoSelect.value;
  return data.usuarios
    .filter((u) => (teamFilter ? u.equipo === teamFilter : true))
    .filter((u) => matchesProgressBucket(u.progreso, hackyProgressBucket, hackyCustomRange))
    .slice()
    .sort((a, b) => (a.nombreCompleto || '').localeCompare(b.nombreCompleto || '', 'es'));
}

function buildPeopleTableHtml(data, teamFilter, progressBucket, customRange){
  const usuarios = data.usuarios
    .filter((u) => (teamFilter ? u.equipo === teamFilter : true))
    .filter((u) => matchesProgressBucket(u.progreso, progressBucket, customRange))
    .slice()
    .sort((a, b) => (a.nombreCompleto || '').localeCompare(b.nombreCompleto || '', 'es'));

  const rowsHtml = usuarios.map((u) => `
    <tr>
      <td>${escapeHtml(u.nombreCompleto || '')}</td>
      <td>${escapeHtml(u.apellidoCompleto || '')}</td>
      <td>${escapeHtml(u.celular || '')}</td>
      <td>${Math.round(u.progreso)}%</td>
      <td>${escapeHtml(u.equipo)}</td>
    </tr>
  `).join('');

  const tableHtml = usuarios.length
    ? `
      <table class="hacky-people-table">
        <thead>
          <tr><th>Nombre</th><th>Apellidos</th><th>Celular</th><th>Progreso</th><th>Equipo</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `
    : '<div class="hacky-people-empty">No hay personas para este filtro.</div>';

  return `
    <div class="hacky-report-frame" id="hackyReportFrame">
      <div class="hacky-people-view">
        <div class="hacky-people-table-wrap">${tableHtml}</div>
      </div>
    </div>
  `;
}

/* El contenido varía según cuántos equipos trae el Excel, así que el
   informe se escala para caber siempre dentro del marco 16:9 fijo
   (960x540) sin scroll, en vez de recortarse. */
function fitReportContent(){
  const frame = document.getElementById('hackyReportFrame');
  const report = frame ? frame.querySelector('.hacky-report') : null;
  if (!frame || !report) return;

  report.style.transform = 'none';
  const naturalHeight = report.offsetHeight;
  const scale = naturalHeight > 0 ? Math.min(1, FRAME_HEIGHT / naturalHeight) : 1;
  const offsetX = (FRAME_WIDTH - FRAME_WIDTH * scale) / 2;
  const offsetY = Math.max(0, (FRAME_HEIGHT - naturalHeight * scale) / 2);

  report.style.transformOrigin = 'top left';
  report.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
}

/* La tarjeta blanca se dimensiona en JS para ceñirse exactamente al
   informe escalado + el mismo padding fijo en los 4 lados. La altura del
   marco (16:9) sale del ancho, nunca se mide desde el wrap: como el wrap
   ya no tiene una altura impuesta (se ajusta a su contenido, ver CSS), la
   fila crece hasta lo que necesite el visualizador y el formulario de la
   izquierda se estira hasta ese mismo borde con align-items:stretch. */
function fitPreviewScale(){
  const frame = document.getElementById('hackyReportFrame');
  const outer = hackyPreview.querySelector('.hacky-preview-scale-outer');
  const wrap = document.querySelector('.hacky-preview-wrap');
  const card = document.querySelector('.hacky-preview-card');
  if (!frame || !outer || !wrap || !card) return;

  /* Fuerza el tamaño real del marco a las constantes de arriba, para que
     nunca quede desincronizado de un valor viejo en el CSS. */
  frame.style.width = FRAME_WIDTH + 'px';
  frame.style.height = FRAME_HEIGHT + 'px';

  const availableWidth = wrap.clientWidth - PREVIEW_PADDING * 2;
  const scale = availableWidth > 0 ? Math.min(1, availableWidth / FRAME_WIDTH) : 1;

  const w = FRAME_WIDTH * scale;
  const h = FRAME_HEIGHT * scale;

  frame.style.transformOrigin = 'top left';
  frame.style.transform = `scale(${scale})`;
  outer.style.width = w + 'px';
  outer.style.height = h + 'px';
  card.style.width = (w + PREVIEW_PADDING * 2) + 'px';
  card.style.height = (h + PREVIEW_PADDING * 2) + 'px';
}

function updateCopyInlineBtnLabel(){
  hackyCopyInlineBtn.innerHTML = hackyView === 'personas'
    ? '<i class="fa-solid fa-copy"></i> Copiar Tabla'
    : '<i class="fa-solid fa-copy"></i> Copiar Informe';
  hackyDownloadInlineBtn.innerHTML = '<i class="fa-solid fa-download"></i> Descargar';
}

function renderPreview(){
  hackyPreview.innerHTML = `<div class="hacky-preview-scale-outer">${buildReportHtml()}</div>`;
  fitReportContent();
  fitPreviewScale();
  updateCopyInlineBtnLabel();
}

window.addEventListener('resize', () => {
  if (!hackyInformeView.hidden) fitPreviewScale();
});

/* ============ PASO 3: ENVIAR ============ */

function flashButton(btn, tempHtml){
  const original = btn.innerHTML;
  btn.innerHTML = tempHtml;
  btn.classList.add('copied');
  setTimeout(() => {
    btn.innerHTML = original;
    btn.classList.remove('copied');
  }, 1800);
}

function getReportFrameClone(){
  const frame = document.getElementById('hackyReportFrame');
  if (!frame) return null;
  const clone = frame.cloneNode(true);
  clone.style.transform = '';
  clone.style.transformOrigin = '';
  clone.style.overflow = 'visible';
  clone.style.height = 'auto';

  const report = clone.querySelector('.hacky-report');
  if (report) {
    report.style.transform = 'none';
    report.style.position = 'static';
  }
  return clone;
}

/* ============ COPIAR DESDE EL PASO 2 (junto a "Volver") ============ */

/* window.HACKY_FONDO_DATA_URL viene de fondo-data.js: es Recursos/Fondo.png
   ya convertido a base64 en el propio archivo (ver Recursos/Fondo.png →
   generado con Node, no en el navegador). Al ser un string embebido en el
   JS, nunca se "carga" como recurso externo, así que html2canvas puede
   dibujarlo sin contaminar el canvas — cargarlo en caliente con fetch() o
   con <img>+canvas SÍ lo contamina al abrir el sitio con file://, que es
   lo que fallaba antes. */
function esperarFuentesListas(){
  if (document.fonts && document.fonts.ready) return document.fonts.ready;
  return Promise.resolve();
}

function esperarSiguienteFrame(){
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

/* Genera la imagen del informe GENERAL (no la tabla de Personas) como
   Blob PNG, sin importar qué esté mostrando el visualizador en este
   momento. Se reutiliza tanto para "Copiar Informe" (paso 2) como para el
   correo combinado de "Enviar" (paso 3). */
async function generateInformeImageBlob(){
  if (typeof html2canvas !== 'function') {
    throw new Error('No se pudo cargar el generador de imágenes. Revisa tu conexión e inténtalo de nuevo.');
  }

  const frame = document.getElementById('hackyReportFrame');
  const report = frame ? frame.querySelector('.hacky-report') : null;
  if (!report) throw new Error('No se pudo generar la imagen del informe.');

  const clone = report.cloneNode(true);
  clone.style.transform = 'none';
  clone.style.position = 'static';
  clone.style.width = FRAME_WIDTH + 'px';
  clone.classList.add('hacky-capturing');
  if (window.HACKY_FONDO_DATA_URL) {
    clone.style.backgroundImage = `url('${window.HACKY_FONDO_DATA_URL}')`;
  }
  /* Igual que el fondo: cualquier <img> cargada desde archivo local
     contamina el canvas y hace fallar toBlob(). Se cambia el src del badge
     por su versión en base64 solo en el clon que se captura. */
  const badgeImg = clone.querySelector('.hacky-report-badge');
  if (badgeImg && window.HACKY_BADGE_DATA_URL) {
    badgeImg.src = window.HACKY_BADGE_DATA_URL;
  }

  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-99999px';
  wrapper.style.top = '0';
  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  /* Sin esperar a que las fuentes (Manrope/Playfair) terminen de cargar,
     html2canvas puede capturar con la tipografía de reserva del sistema,
     que mide distinto y "corre" el texto y las tarjetas respecto a como
     se ve en pantalla. Un frame extra de margen deja que el navegador
     termine de pintar el clon recién insertado. */
  await esperarFuentesListas();
  await esperarSiguienteFrame();

  try {
    const canvas = await html2canvas(clone, { backgroundColor: '#ffffff', scale: 2 });
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo generar la imagen.'))), 'image/png');
    });
    return blob;
  } finally {
    document.body.removeChild(wrapper);
  }
}

function blobToDataUrl(blob){
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No se pudo leer la imagen generada.'));
    reader.readAsDataURL(blob);
  });
}

async function copyGeneralAsImage(){
  if (!getExcelData()) {
    alert('Sube un Excel y genera el informe antes de copiarlo.');
    return;
  }

  /* html2canvas tarda un momento en generar la imagen; para entonces el
     navegador puede considerar que ya no hay un clic "reciente" del usuario
     y bloquear el portapapeles. Pasar la imagen como promesa (en vez de ya
     resuelta) hace que el permiso se pida en el momento de llamar a
     clipboard.write, no cuando la promesa termina, evitando ese bloqueo. */
  const blobPromise = generateInformeImageBlob();

  if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
      flashButton(hackyCopyInlineBtn, '<i class="fa-solid fa-check"></i> Informe copiado');
      return;
    } catch (err) {
      /* Sigue al respaldo de descarga (algunos navegadores, o abrir el
         archivo con file://, no permiten copiar imágenes al portapapeles). */
    }
  }

  try {
    const blob = await blobPromise;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'informe-hacky.png';
    link.click();
    URL.revokeObjectURL(link.href);
    alert('Tu navegador no permite copiar imágenes al portapapeles, así que se descargó el informe como archivo PNG.');
  } catch (err) {
    alert('No se pudo generar la imagen del informe.');
  }
}

/* El portapapeles no viaja con el archivo CSS del sitio: si se copia el
   <table> tal cual (con solo clases), al pegarlo en Word/Excel/Gmail se
   pierden los bordes y colores porque esos estilos viven en informes-hacky.css,
   no en el propio HTML. Hay que reescribirlo con estilos inline. */
function buildInlineTableHtml(table){
  const thStyle = 'background:#FBE1EC;color:#7A0E45;font-family:Arial,Manrope,sans-serif;font-size:11px;text-transform:uppercase;font-weight:800;text-align:center;padding:10px 12px;border:1px solid #e5e3e0;';
  const tdStyleBase = 'font-family:Arial,Manrope,sans-serif;font-size:12px;color:#262626;padding:8px 12px;border:1px solid #e5e3e0;text-align:center;vertical-align:middle;';

  const headHtml = Array.from(table.querySelectorAll('thead th'))
    .map((th) => `<th style="${thStyle}">${escapeHtml(th.textContent)}</th>`)
    .join('');

  const bodyHtml = Array.from(table.querySelectorAll('tbody tr')).map((tr, i) => {
    const rowStyle = tdStyleBase + (i % 2 === 1 ? 'background:#faf9f8;' : 'background:#ffffff;');
    const cellsHtml = Array.from(tr.children)
      .map((td) => `<td style="${rowStyle}">${escapeHtml(td.textContent)}</td>`)
      .join('');
    return `<tr>${cellsHtml}</tr>`;
  }).join('');

  return `<table style="border-collapse:collapse;width:100%;"><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table>`;
}

/* Igual que buildInlineTableHtml, pero arma la tabla directamente desde una
   lista de usuarios (no desde una tabla ya en el DOM) — la usan las tablas
   de "Personas en 0%" / "menos del 50%" del correo combinado, que no están
   necesariamente en pantalla en ese momento. */
function buildInlineTableFromUsuarios(usuarios){
  if (!usuarios.length) {
    return '<p style="font-style:italic;color:#666;font-family:Arial,sans-serif;font-size:12px;">No hay personas en este grupo.</p>';
  }
  const thStyle = 'background:#FBE1EC;color:#7A0E45;font-family:Arial,Manrope,sans-serif;font-size:11px;text-transform:uppercase;font-weight:800;text-align:center;padding:10px 12px;border:1px solid #e5e3e0;';
  const tdStyleBase = 'font-family:Arial,Manrope,sans-serif;font-size:12px;color:#262626;padding:8px 12px;border:1px solid #e5e3e0;text-align:center;vertical-align:middle;';

  const headHtml = ['Nombre', 'Apellidos', 'Celular', 'Progreso', 'Equipo']
    .map((h) => `<th style="${thStyle}">${h}</th>`).join('');

  const bodyHtml = usuarios.map((u, i) => {
    const rowStyle = tdStyleBase + (i % 2 === 1 ? 'background:#faf9f8;' : 'background:#ffffff;');
    return `<tr>
      <td style="${rowStyle}">${escapeHtml(u.nombreCompleto || '')}</td>
      <td style="${rowStyle}">${escapeHtml(u.apellidoCompleto || '')}</td>
      <td style="${rowStyle}">${escapeHtml(u.celular || '')}</td>
      <td style="${rowStyle}">${Math.round(u.progreso)}%</td>
      <td style="${rowStyle}">${escapeHtml(u.equipo)}</td>
    </tr>`;
  }).join('');

  return `<table style="border-collapse:collapse;width:100%;"><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table>`;
}

async function copyPersonasAsTable(){
  if (!getExcelData()) {
    alert('Sube un Excel y genera el informe antes de copiarlo.');
    return;
  }
  const table = document.querySelector('#hackyReportFrame .hacky-people-table');
  if (!table) {
    alert('No hay tabla para copiar con este filtro.');
    return;
  }
  try {
    const html = buildInlineTableHtml(table);
    const text = table.innerText;
    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' })
      })]);
    } else {
      await navigator.clipboard.writeText(text);
    }
    flashButton(hackyCopyInlineBtn, '<i class="fa-solid fa-check"></i> Tabla copiada');
  } catch (err) {
    alert('No se pudo copiar automáticamente. Selecciona la tabla y copia con Ctrl+C.');
  }
}

hackyCopyInlineBtn.addEventListener('click', () => {
  if (hackyView === 'personas') {
    copyPersonasAsTable();
  } else {
    copyGeneralAsImage();
  }
});

async function downloadGeneralAsImage(){
  if (!getExcelData()) {
    alert('Sube un Excel y genera el informe antes de descargarlo.');
    return;
  }
  try {
    const blob = await generateInformeImageBlob();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'informe-hacky.png';
    link.click();
    URL.revokeObjectURL(link.href);
  } catch (err) {
    alert('No se pudo generar la imagen del informe: ' + (err && err.message ? err.message : err));
  }
}

function downloadPersonasAsExcel(){
  if (!getExcelData()) {
    alert('Sube un Excel y genera el informe antes de descargarlo.');
    return;
  }
  const usuarios = getFilteredPersonas();
  if (!usuarios.length) {
    alert('No hay personas para descargar con este filtro.');
    return;
  }
  const rows = usuarios.map((u) => ({
    Nombre: u.nombreCompleto || '',
    Apellidos: u.apellidoCompleto || '',
    Celular: u.celular || '',
    Progreso: Math.round(u.progreso) + '%',
    Equipo: u.equipo
  }));
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Personas');
  XLSX.writeFile(workbook, 'personas-hacky.xlsx');
}

hackyDownloadInlineBtn.addEventListener('click', () => {
  if (hackyView === 'personas') {
    downloadPersonasAsExcel();
  } else {
    downloadGeneralAsImage();
  }
});

/* Correo combinado para Outlook: imagen del informe general + tabla de
   personas en 0% + tabla de personas con menos del 50% (sin contar las de
   0%), ordenadas de menor a mayor progreso. Siempre usa el informe GENERAL
   con TODOS los equipos, sin importar qué esté mostrando el visualizador
   en ese momento (se restaura al terminar). */
function flashStepTile(el){
  if (!el) return;
  el.classList.add('is-copied');
  setTimeout(() => el.classList.remove('is-copied'), 1800);
}

async function copyForOutlook(trigger){
  if (!getExcelData()) {
    alert('Sube un Excel y genera el informe antes de copiarlo.');
    return;
  }

  const originalView = hackyView;
  const originalTeam = hackyEquipoSelect.value;
  /* No basta con comparar contra hackyView/hackyEquipoSelect: si todavía no
     se había pasado por el paso 2, el informe nunca se dibujó en el DOM
     (aunque el estado "lógico" ya fuera general/todos los equipos), y
     entonces no hay nada que capturar. Por eso también se revisa si el
     marco realmente existe ahora mismo. */
  const alreadyReady = originalView === 'general' && originalTeam === ''
    && !!document.querySelector('#hackyReportFrame .hacky-report');

  function setToggleView(view){
    hackyViewToggle.querySelectorAll('.hacky-view-toggle-btn').forEach((b, i) => {
      b.classList.toggle('is-active', b.dataset.view === view);
      if (b.dataset.view === view) hackyViewToggleThumb.style.transform = `translateX(${i * 100}%)`;
    });
  }

  const restore = () => {
    if (alreadyReady) return;
    hackyView = originalView;
    hackyEquipoSelect.value = originalTeam;
    setToggleView(originalView);
    renderPreview();
  };

  /* Igual que con "Copiar Informe": todo lo que tarda (cambiar de vista,
     esperar el repintado, generar la imagen con html2canvas) va DENTRO de
     esta promesa, pero navigator.clipboard.write() se llama enseguida más
     abajo, sin esperarla primero — así el navegador todavía reconoce el
     clic reciente y no bloquea el portapapeles. */
  const buildPromise = (async () => {
    if (!alreadyReady) {
      hackyView = 'general';
      hackyEquipoSelect.value = '';
      setToggleView('general');
      renderPreview();
      await esperarSiguienteFrame();
    }

    const imageBlob = await generateInformeImageBlob();
    const imageDataUrl = await blobToDataUrl(imageBlob);

    const data = getExcelData();
    const ceroUsuarios = data.usuarios
      .filter((u) => u.progreso <= 0)
      .sort((a, b) => (a.nombreCompleto || '').localeCompare(b.nombreCompleto || '', 'es'));
    const menos50Usuarios = data.usuarios
      .filter((u) => u.progreso > 0 && u.progreso < 50)
      .sort((a, b) => a.progreso - b.progreso);

    const labelStyle = 'font-family:Arial,sans-serif;font-size:15px;font-weight:800;color:#262626;margin:0 0 10px;';
    const html = `
      <div style="font-family:Arial,sans-serif;">
        <p style="${labelStyle}">Informe General:</p>
        <img src="${imageDataUrl}" alt="Informe general" style="max-width:960px;width:100%;height:auto;display:block;">
        <p style="${labelStyle}margin-top:26px;">Personas en 0%:</p>
        ${buildInlineTableFromUsuarios(ceroUsuarios)}
        <p style="${labelStyle}margin-top:26px;">Personas con menos del 50%:</p>
        ${buildInlineTableFromUsuarios(menos50Usuarios)}
      </div>
    `;
    const text = [
      'Informe General:',
      '[imagen del informe]',
      '',
      'Personas en 0%:',
      ceroUsuarios.map((u) => `${u.nombreCompleto} ${u.apellidoCompleto} - ${u.equipo}`).join('\n') || 'Ninguna',
      '',
      'Personas con menos del 50%:',
      menos50Usuarios.map((u) => `${u.nombreCompleto} ${u.apellidoCompleto} - ${Math.round(u.progreso)}% - ${u.equipo}`).join('\n') || 'Ninguna'
    ].join('\n');

    return { html, text };
  })();

  buildPromise.finally(restore);

  try {
    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': buildPromise.then((r) => new Blob([r.html], { type: 'text/html' })),
        'text/plain': buildPromise.then((r) => new Blob([r.text], { type: 'text/plain' }))
      })]);
    } else {
      const r = await buildPromise;
      await navigator.clipboard.writeText(r.text);
    }
    if (trigger === hackyPreviewCopy) {
      flashButton(hackyPreviewCopy, '<i class="fa-solid fa-check"></i> Copiado');
    } else {
      flashStepTile(trigger);
    }
  } catch (err) {
    console.error('copyForOutlook', err);
    alert('No se pudo copiar automáticamente: ' + (err && err.message ? err.message : err));
  }
}

hackyPreviewCopy.addEventListener('click', () => copyForOutlook(hackyPreviewCopy));

hackyDownloadBtn.addEventListener('click', () => {
  if (!getExcelData()) {
    alert('Sube un Excel y genera el informe antes de descargarlo.');
    return;
  }
  const clone = getReportFrameClone();
  if (!clone) return;
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Informe Hacky</title></head><body style="margin:0;padding:20px;background:#f5f5f5;">${clone.outerHTML}</body></html>`;
  const blob = new Blob([html], { type: 'text/html' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'informe-hacky.html';
  link.click();
  URL.revokeObjectURL(link.href);
});

hackyDestList.addEventListener('input', () => {
  localStorage.setItem(DEST_KEY, hackyDestList.value);
});

hackyDestCopy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(hackyDestList.value);
    flashButton(hackyDestCopy, '<i class="fa-solid fa-check"></i> Destinatarios copiados');
  } catch (err) {
    alert('No se pudo copiar automáticamente. Selecciona el texto y copia con Ctrl+C.');
  }
});

/* ============ TOUR DE AYUDA ============ */
/* Motor compartido en shared/tour.js. El botón de información muestra
   pasos distintos según qué contenedor esté visible (portada, paso 2 o
   paso 3), evaluado cada vez que se abre el tour. */

const HERO_TOUR_STEPS = [
  {
    selector: '.hacky-info',
    title: 'Informes Hacky',
    text: 'Genera el informe semanal de Hacky en tres pasos: sube el Excel, revisa el informe y envíalo.'
  },
  {
    selector: '.hacky-step[data-step="1"]',
    title: 'Subir Excel',
    text: 'Sube el Excel de usuarios. Al elegirlo, pasarás directo al informe generado.'
  },
  {
    selector: '.hacky-step[data-step="2"]',
    title: 'Informes',
    text: 'Aquí completas los datos que no vienen en el Excel y puedes ver el informe general o filtrado por equipo.'
  },
  {
    selector: '.hacky-step[data-step="3"]',
    title: 'Enviar',
    text: 'Copia o descarga el informe y guarda la lista de correos a los que lo envías.'
  },
  {
    selector: '#hackyStepTrash',
    title: 'Borrar informe',
    text: 'Borra el informe cargado y vuelve a empezar desde el primer paso.'
  },
  {
    selector: '.page-back-btn',
    title: 'Volver',
    text: 'Regresa a la página de Operatividad.'
  }
];

const INFORME_TOUR_STEPS = [
  {
    selector: '.hacky-actions-card',
    title: 'Datos adicionales',
    text: 'Completa la fecha del informe, evaluaciones, comentarios en videos e interacción con otros: son datos que no vienen en el Excel.'
  },
  {
    selector: '#hackyEquipoSelect',
    title: 'Informe por equipos',
    text: 'Filtra el informe por un equipo específico, o déjalo en "Todos los equipos" para ver el resumen general.'
  },
  {
    selector: '#hackyViewToggle',
    title: 'General / Personas',
    text: 'Cambia entre el resumen general del equipo y el listado detallado de cada persona.'
  },
  {
    selector: '.hacky-actions-row',
    title: 'Copiar o descargar',
    text: 'Copia el informe como imagen lista para pegar, o descárgalo si prefieres guardarlo.'
  },
  {
    selector: '.hacky-preview-card',
    title: 'Vista previa',
    text: 'Aquí ves el informe tal como quedará al copiarlo o descargarlo.'
  }
];

const ENVIAR_TOUR_STEPS = [
  {
    selector: '#hackyEnviarView .hacky-form-plain',
    title: 'Enviar informe',
    text: 'Copia la imagen del informe general junto con las tablas de personas en 0% y menos del 50%, lista para pegar en Outlook, o descárgala.'
  },
  {
    selector: '.hacky-dest-card',
    title: 'Lista de correos',
    text: 'Guarda y copia la lista de destinatarios a los que envías el informe.'
  }
];

initPageTour(() => {
  if (!hackyInformeView.hidden) return INFORME_TOUR_STEPS;
  if (!hackyEnviarView.hidden) return ENVIAR_TOUR_STEPS;
  return HERO_TOUR_STEPS;
});

loadManualForm();
if (getExcelData()) {
  populateEquipoSelect(getExcelData());
  if (hackyStep1) hackyStep1.classList.add('is-active');
}
