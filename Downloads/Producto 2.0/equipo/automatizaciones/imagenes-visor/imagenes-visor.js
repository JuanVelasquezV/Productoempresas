// Lógica de la automatización "Imágenes de Visor" (Célula 2).
// Paso 1: sube el Excel de seguimiento (todas sus columnas, en su orden original).
// Paso 2: sube un ZIP con las imágenes del Visor.
// Paso 3: cada imagen se relaciona por nombre con su fila del Excel
// (exacta o aproximada) y se descarga un solo ZIP con las imágenes ya
// renombradas y el Excel de seguimiento actualizado (mismas filas, mismo
// orden, coloreado por N° de Entrega, con una columna nueva de Imagen/Estado).

const EXCEL_KEY = 'visorImagenesExcelData';
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i;
const EXACT_THRESHOLD = 0.98;
const APPROX_THRESHOLD = 0.45;

/* Paleta pastel que rota por cada N° de Entrega, igual en espíritu al
   archivo original (cada entrega con su color de bloque). */
const ENTREGA_PALETTE = ['FFD1FCFF', 'FFE7FFDB', 'FFFFD9F5', 'FFF0E1B4', 'FFFAEDE6', 'FFE3E0FF', 'FFCAEAD8', 'FFF8FFD1', 'FFFCD7ED', 'FFFAF4E3'];

const visorInfo = document.getElementById('visorInfo');
const visorResultView = document.getElementById('visorResultView');
const visorExcelInput = document.getElementById('visorExcelInput');
const visorZipInput = document.getElementById('visorZipInput');
const visorStepTrash = document.getElementById('visorStepTrash');
const visorSummaryCard = document.getElementById('visorSummaryCard');
const visorTableBody = document.getElementById('visorTableBody');
const visorDownloadAllBtn = document.getElementById('visorDownloadAllBtn');

let processedResults = null; // { baseName, ext, blob, referencia, estado, score, codigo }[]
let excelRowsForExport = null; // filas originales del Excel + matchedIndexes (índices en processedResults)

/* ============ DATOS DEL EXCEL ============ */

function getExcelData(){
  try {
    const raw = localStorage.getItem(EXCEL_KEY);
    const rows = raw ? JSON.parse(raw) : null;
    /* Datos guardados por una versión anterior de la herramienta (solo
       código y referencia, sin N° Entrega/fecha/etc.): se descartan para
       que se vuelva a subir el Excel; si no, el archivo exportado saldría
       con columnas vacías y un solo color para todas las entregas. */
    if (rows && rows.length && rows[0].nEntrega === undefined) {
      clearExcelData();
      clearResultsData();
      return null;
    }
    return rows;
  } catch (err) {
    return null;
  }
}

function saveExcelData(rows){
  localStorage.setItem(EXCEL_KEY, JSON.stringify(rows));
}

function clearExcelData(){
  localStorage.removeItem(EXCEL_KEY);
}

/* ============ PERSISTENCIA DE LAS IMÁGENES (IndexedDB) ============ */
/* Las imágenes son binarios (Blob), así que no caben en localStorage
   (unos pocos MB de límite): se guardan en IndexedDB para que, igual que
   el Excel, sigan cargadas aunque se recargue la página. */

const RESULTS_DB_NAME = 'visorImagenesDB';
const RESULTS_STORE = 'resultados';
const RESULTS_KEY = 'actual';

function openResultsDb(){
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(RESULTS_DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(RESULTS_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveResultsData(items){
  try {
    const db = await openResultsDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(RESULTS_STORE, 'readwrite');
      tx.objectStore(RESULTS_STORE).put(items, RESULTS_KEY);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    /* Si el navegador no soporta o bloquea IndexedDB, la herramienta sigue
       funcionando; solo no se recuerdan las imágenes entre recargas. */
  }
}

async function loadResultsData(){
  try {
    const db = await openResultsDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(RESULTS_STORE, 'readonly');
      const req = tx.objectStore(RESULTS_STORE).get(RESULTS_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    return null;
  }
}

async function clearResultsData(){
  try {
    const db = await openResultsDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(RESULTS_STORE, 'readwrite');
      tx.objectStore(RESULTS_STORE).delete(RESULTS_KEY);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    /* nada que limpiar */
  }
}

let resultsSaveTimer = null;
/* Guarda los códigos editados a mano en IndexedDB, mismo mecanismo que las
   imágenes, pero con una espera corta para no reescribir todo el ZIP
   guardado en cada tecla que se escribe. */
function scheduleResultsSave(){
  clearTimeout(resultsSaveTimer);
  resultsSaveTimer = setTimeout(() => {
    if (processedResults) saveResultsData({ items: processedResults, rows: excelRowsForExport });
  }, 500);
}

/* ============ NORMALIZACIÓN Y SIMILITUD ============ */

function normalizeText(value){
  return (value == null ? '' : String(value))
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function bigrams(str){
  const result = [];
  for (let i = 0; i < str.length - 1; i++) result.push(str.substr(i, 2));
  return result;
}

/* Similitud de Sørensen–Dice sobre bigramas de caracteres: tolera errores
   de tipeo, palabras de más/menos y orden distinto mejor que una
   comparación exacta o de prefijo. */
function similarity(a, b){
  if (a === b) return 1;
  const bigramsA = bigrams(a);
  const bigramsB = bigrams(b);
  if (!bigramsA.length || !bigramsB.length) return 0;
  const counts = new Map();
  bigramsB.forEach((bg) => counts.set(bg, (counts.get(bg) || 0) + 1));
  let matches = 0;
  bigramsA.forEach((bg) => {
    const count = counts.get(bg);
    if (count > 0) {
      matches++;
      counts.set(bg, count - 1);
    }
  });
  return (2 * matches) / (bigramsA.length + bigramsB.length);
}

function findBestMatch(filenameNoExt, rows){
  const target = normalizeText(filenameNoExt);
  let best = null;
  let bestIndex = -1;
  let bestScore = -1;
  rows.forEach((row, idx) => {
    const score = similarity(target, row.referenciaNorm);
    if (score > bestScore) {
      bestScore = score;
      best = row;
      bestIndex = idx;
    }
  });
  return { row: best, rowIndex: bestIndex, score: bestScore < 0 ? 0 : bestScore };
}

/* ============ VISTAS ============ */

const views = {
  info: () => visorInfo,
  result: () => visorResultView
};

const fitVisorContent = initFitToViewport('.visor-page', '.visor-content');

function showView(name){
  Object.values(views).forEach((get) => { get().hidden = true; });
  views[name]().hidden = false;
  fitVisorContent();
}

document.querySelectorAll('[data-back]').forEach((btn) => {
  btn.addEventListener('click', () => showView('info'));
});

const STEP_LABELS = {
  1: { pending: 'Subir Excel', done: 'Ver Excel' },
  2: { pending: 'Subir imágenes', done: 'Ver imágenes' }
};

function markStepDone(step, done){
  const el = document.querySelector(`.visor-step[data-step="${step}"]`);
  if (!el) return;
  el.classList.toggle('is-done', !!done);
  const labels = STEP_LABELS[step];
  const hoverEl = el.querySelector('.visor-step-hover');
  if (labels && hoverEl) hoverEl.textContent = done ? labels.done : labels.pending;
}

function refreshStepsState(){
  markStepDone(1, !!getExcelData());
  markStepDone(2, !!processedResults);
}

/* El paso 3 ("Descargar") no se pone magenta como los otros: se queda en
   rosado hasta que el usuario realmente descarga algo, momento en el que
   se pone verde. */
function markStepDownloaded(downloaded){
  const el = document.querySelector('.visor-step[data-step="3"]');
  if (el) el.classList.toggle('is-downloaded', !!downloaded);
}

/* Compartido entre el clic normal del paso 1 y la mitad "Subir" (que
   aparece al pasar el mouse, junto a la mitad "BD"). */
function handleUploadExcelClick(){
  /* Si el Excel ya está cargado (incluso de una visita anterior, gracias
     a localStorage) no se vuelve a pedir el archivo: para reemplazarlo
     hay que borrarlo primero con la papelera. */
  if (getExcelData()) {
    alert('El Excel ya está cargado. Si quieres subir otro, primero bórralo con el ícono de la papelera.');
    return;
  }
  visorExcelInput.click();
}

const visorSubirExcelHalf = document.getElementById('visorSubirExcelHalf');
const visorBdLink = document.getElementById('visorBdLink');
visorSubirExcelHalf.addEventListener('click', (e) => {
  e.stopPropagation();
  handleUploadExcelClick();
});
/* El link "BD" ya navega solo (target="_blank"); solo hace falta que el
   clic no le llegue también al paso 1 completo (que pediría el Excel). */
visorBdLink.addEventListener('click', (e) => e.stopPropagation());

document.querySelectorAll('.visor-step').forEach((el) => {
  el.addEventListener('click', () => {
    const step = el.dataset.step;
    if (step === '1') {
      handleUploadExcelClick();
    } else if (step === '2') {
      if (!getExcelData()) {
        alert('Primero sube el Excel de seguimiento (paso 1).');
        return;
      }
      /* Mismo criterio: si las imágenes ya se procesaron (incluso restauradas
         desde IndexedDB al volver a entrar) se muestra el resultado en vez
         de pedir el ZIP de nuevo. */
      if (processedResults) {
        showView('result');
        return;
      }
      visorZipInput.click();
    } else if (step === '3') {
      if (!processedResults) {
        alert('Primero sube el Excel (paso 1) y el ZIP de imágenes (paso 2).');
        return;
      }
      /* Descarga directa: no abre la vista de la tabla, esa sigue
         disponible desde el paso 2 si se quiere revisar o editar algo
         antes de volver a descargar. */
      downloadEverything();
    }
  });
});

visorStepTrash.addEventListener('click', () => {
  clearExcelData();
  clearResultsData();
  processedResults = null;
  excelRowsForExport = null;
  visorExcelInput.value = '';
  visorZipInput.value = '';
  visorTableBody.innerHTML = '';
  visorSummaryCard.innerHTML = '';
  refreshStepsState();
  markStepDownloaded(false);
  showView('info');
});

/* ============ PASO 1: LEER EXCEL ============ */

/* "Entrega equipo de RyA" es una casilla de verificación en el Excel
   original: SheetJS la lee como texto "TRUE"/"FALSE", pero eso no dice
   nada a quien lo lea, así que se traduce a algo legible. */
function formatEntregaEquipo(value){
  const v = String(value || '').trim().toUpperCase();
  if (v === 'TRUE' || v === '1') return 'Entregada';
  if (v === 'FALSE' || v === '0') return 'No entregado';
  return String(value || '').trim();
}

visorExcelInput.addEventListener('change', async () => {
  const file = visorExcelInput.files[0];
  if (!file) return;
  try {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const raw = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });

    const rows = raw.slice(1)
      .filter((r) => r && r[0] !== '' && r[0] != null)
      .map((r) => {
        const codigo = String(r[0]).trim();
        const referencia = String(r[1] || '').trim();
        return {
          codigo,
          referencia,
          referenciaNorm: normalizeText(referencia),
          negocio: String(r[2] || '').trim(),
          programa: String(r[3] || '').trim(),
          modalidad: String(r[4] || '').trim(),
          escenario: String(r[5] || '').trim(),
          entregaEquipo: formatEntregaEquipo(r[6]),
          nEntrega: String(r[7] || '').trim(),
          fecha: String(r[8] || '').trim(),
          matchedIndexes: []
        };
      })
      .filter((r) => r.codigo && r.referencia);

    if (!rows.length) {
      alert('No se encontraron filas válidas en el Excel. Revisa que la columna A tenga el Código SALES y la B la Referencia.');
      return;
    }

    saveExcelData(rows);
    refreshStepsState();
    alert(`Excel cargado: ${rows.length} entregas encontradas. Ahora sube el ZIP de imágenes (paso 2).`);
  } catch (err) {
    alert('No se pudo leer el Excel. Verifica que el archivo tenga el formato esperado.');
  }
});

/* ============ PASO 2: LEER ZIP DE IMÁGENES Y RELACIONAR ============ */

visorZipInput.addEventListener('change', async () => {
  const file = visorZipInput.files[0];
  if (!file) return;
  const rows = getExcelData();
  if (!rows) {
    alert('Primero sube el Excel de seguimiento (paso 1).');
    return;
  }
  /* Si el Excel se cargó con una versión anterior de la herramienta, a sus
     filas les puede faltar "matchedIndexes" (se agregó después). Sin esto,
     usarlo más abajo rompía con cualquier ZIP, aunque fuera válido. */
  rows.forEach((r) => { if (!Array.isArray(r.matchedIndexes)) r.matchedIndexes = []; });

  try {
    const zip = await JSZip.loadAsync(file);
    const entries = Object.values(zip.files).filter((entry) => {
      if (entry.dir || !IMAGE_EXT_RE.test(entry.name)) return false;
      const baseName = entry.name.split('/').pop();
      /* Los ZIP creados en Mac incluyen una copia oculta de cada imagen
         dentro de "__MACOSX/" con el nombre "._imagen.jpg": tiene la misma
         extensión, así que sin este filtro se procesa dos veces (de ahí el
         "código" y "código_2" duplicados). */
      if (entry.name.includes('__MACOSX/')) return false;
      if (baseName.startsWith('._')) return false;
      return true;
    });

    if (!entries.length) {
      alert('El ZIP no contiene imágenes reconocibles (png, jpg, webp, gif, bmp, tiff).');
      return;
    }

    const results = [];

    for (const entry of entries) {
      const baseName = entry.name.split('/').pop();
      const extMatch = baseName.match(IMAGE_EXT_RE);
      const ext = extMatch ? extMatch[0] : '';
      const nameNoExt = baseName.slice(0, baseName.length - ext.length);

      const { row, rowIndex, score } = findBestMatch(nameNoExt, rows);
      let estado = 'none';
      if (row) {
        if (score >= EXACT_THRESHOLD) estado = 'exact';
        else if (score >= APPROX_THRESHOLD) estado = 'approx';
      }

      const blob = await entry.async('blob');
      /* "codigo" es el valor editable que se usa al descargar: para
         coincidencias exactas o aproximadas se sugiere el código encontrado,
         pero el usuario puede borrarlo (deja el nombre original) o escribir
         otro a mano antes de descargar. Para "sin coincidencia" se deja
         vacío, así la imagen conserva su nombre original. */
      results.push({
        baseName,
        ext,
        blob,
        referencia: row ? row.referencia : '—',
        estado,
        score,
        codigo: estado === 'none' ? '' : row.codigo,
        matchedRowIndex: estado !== 'none' && rowIndex >= 0 ? rowIndex : null
      });

      /* Solo se anota la fila del Excel como "con imagen" cuando la
         coincidencia es exacta o aproximada (por encima del umbral); si
         quedó en "sin coincidencia" no se vincula a ninguna fila, aunque
         haya sido la más parecida. */
      if (estado !== 'none' && rowIndex >= 0) {
        rows[rowIndex].matchedIndexes.push(results.length - 1);
      }
    }

    processedResults = results;
    excelRowsForExport = rows;
    renderResults();
    refreshStepsState();
    markStepDownloaded(false);
    showView('result');
    saveResultsData({ items: results, rows });
    warnAllDuplicates();
  } catch (err) {
    alert('No se pudo leer el ZIP de imágenes. Verifica que sea un archivo .zip válido.');
  }
});

/* ============ PASO 3: RESULTADO ============ */

function estadoBadge(estado, score){
  if (estado === 'exact') return '<span class="visor-badge visor-badge--exact" title="Exacta"><i class="fa-solid fa-check"></i></span>';
  if (estado === 'approx') return `<span class="visor-badge visor-badge--approx" title="Aproximada (${Math.round(score * 100)}%)"><i class="fa-solid fa-triangle-exclamation"></i></span>`;
  return '<span class="visor-badge visor-badge--none" title="Sin coincidencia"><i class="fa-solid fa-xmark"></i></span>';
}

function renderResults(){
  const items = processedResults;
  const exactas = items.filter((r) => r.estado === 'exact').length;
  const aproximadas = items.filter((r) => r.estado === 'approx').length;
  const sinMatch = items.filter((r) => r.estado === 'none').length;

  visorSummaryCard.innerHTML = `
    <div class="visor-stat-card visor-stat-card--neutral"><span class="num">${items.length}</span><span class="label">Imágenes</span></div>
    <div class="visor-stat-card visor-stat-card--exact"><span class="num">${exactas}</span><span class="label">Exactas</span></div>
    <div class="visor-stat-card visor-stat-card--approx"><span class="num">${aproximadas}</span><span class="label">Aproximadas</span></div>
    <div class="visor-stat-card visor-stat-card--none"><span class="num">${sinMatch}</span><span class="label">Sin coincidencia</span></div>
  `;

  visorTableBody.innerHTML = items.map((r, i) => `
    <tr class="visor-row--${r.estado}">
      <td>${escapeHtml(r.baseName)}</td>
      <td>${escapeHtml(r.referencia)}</td>
      <td>
        <input type="text" class="visor-code-input" data-idx="${i}" value="${escapeHtml(r.codigo)}" placeholder="Sin código (nombre original)">
      </td>
      <td>${estadoBadge(r.estado, r.score)}</td>
    </tr>
  `).join('');

  hoveredDuplicateInputs.clear();
  focusedDuplicateInputs.clear();

  visorTableBody.querySelectorAll('.visor-code-input').forEach((input) => {
    const idx = Number(input.dataset.idx);
    input.addEventListener('input', () => {
      processedResults[idx].codigo = input.value.trim();
      scheduleResultsSave();
      updateDuplicateHighlight();
    });
    input.addEventListener('change', () => {
      warnIfDuplicate(processedResults[idx].codigo);
    });
    input.addEventListener('mouseenter', () => { hoveredDuplicateInputs.add(idx); updateDuplicateHighlight(); });
    input.addEventListener('mouseleave', () => { hoveredDuplicateInputs.delete(idx); updateDuplicateHighlight(); });
    /* El foco (seleccionar el campo, p. ej. con clic) se queda resaltado aunque
       el mouse se mueva a otro lado; solo se apaga al enfocar otra cosa
       (blur), no con mouseleave. */
    input.addEventListener('focus', () => { focusedDuplicateInputs.add(idx); updateDuplicateHighlight(); });
    input.addEventListener('blur', () => { focusedDuplicateInputs.delete(idx); updateDuplicateHighlight(); });
  });
}

/* ============ CÓDIGOS DUPLICADOS ============ */
/* Dos imágenes no pueden quedar con el mismo Código SALES: se detecta en
   vivo mientras se edita la tabla (no solo al descargar) y se avisa con una
   alerta cuando una edición deja un código repetido. El resaltado en
   naranja/rojo no se queda encendido todo el tiempo: aparece en el campo
   que se pasa el mouse/se selecciona y en el (los) otro(s) que comparten ese
   mismo código. El hover se apaga al sacar el mouse; el foco (haberlo
   seleccionado) se queda encendido hasta que se enfoca otro campo, así el
   mouse se mueva mientras tanto a otra parte de la pantalla. */
const hoveredDuplicateInputs = new Set();
const focusedDuplicateInputs = new Set();

function duplicatedCodes(){
  const counts = new Map();
  processedResults.forEach((r) => {
    const codigo = (r.codigo || '').trim();
    if (codigo) counts.set(codigo, (counts.get(codigo) || 0) + 1);
  });
  const duplicated = new Set();
  counts.forEach((count, codigo) => { if (count > 1) duplicated.add(codigo); });
  return duplicated;
}

const MATCH_HIGHLIGHT_CLASSES = ['visor-code-input--duplicate', 'visor-code-input--match-exact', 'visor-code-input--match-approx', 'visor-code-input--match-none'];

function updateDuplicateHighlight(){
  const duplicated = duplicatedCodes();
  const activeIdx = new Set([...hoveredDuplicateInputs, ...focusedDuplicateInputs]);

  /* Solo los códigos repetidos que estén activos (con el mouse encima o
     seleccionados) se resaltan en rojo; el resto de campos con ese mismo
     código repetido también se marcan, aunque no estén activos ellos mismos. */
  const activeDuplicateCodes = new Set();
  activeIdx.forEach((idx) => {
    const codigo = (processedResults[idx].codigo || '').trim();
    if (codigo && duplicated.has(codigo)) activeDuplicateCodes.add(codigo);
  });

  visorTableBody.querySelectorAll('.visor-code-input').forEach((input) => {
    const idx = Number(input.dataset.idx);
    const item = processedResults[idx];
    const codigo = (item.codigo || '').trim();

    input.classList.remove(...MATCH_HIGHLIGHT_CLASSES);

    if (codigo && activeDuplicateCodes.has(codigo)) {
      input.classList.add('visor-code-input--duplicate');
    } else if (activeIdx.has(idx)) {
      /* No está duplicado: se resalta en verde/amarillo/rojo según qué tan
         buena fue la coincidencia de esa imagen con el Excel, no en rojo de
         "duplicado" (para no confundir ambas alertas). */
      input.classList.add(`visor-code-input--match-${item.estado}`);
    }
  });
  return duplicated;
}

function warnIfDuplicate(codigo){
  const trimmed = (codigo || '').trim();
  if (!trimmed) return;
  const duplicated = duplicatedCodes();
  if (!duplicated.has(trimmed)) return;
  const nombres = processedResults
    .filter((r) => (r.codigo || '').trim() === trimmed)
    .map((r) => r.baseName);
  alert(`El código ${trimmed} está repetido en ${nombres.length} imágenes: ${nombres.join(', ')}. Corrige uno de los dos antes de descargar.`);
}

/* Revisa todos los códigos ya sugeridos automáticamente (dos imágenes
   distintas pueden haber quedado relacionadas con el mismo código sin que
   el usuario haya escrito nada) y avisa de una sola vez con todos los
   grupos repetidos, justo después de procesar el ZIP o de restaurar una
   sesión anterior. */
function warnAllDuplicates(){
  const duplicated = duplicatedCodes();
  if (!duplicated.size) return;
  const lineas = Array.from(duplicated).map((codigo) => {
    const nombres = processedResults
      .filter((r) => (r.codigo || '').trim() === codigo)
      .map((r) => r.baseName);
    return `${codigo}: ${nombres.join(', ')}`;
  });
  alert(`Hay códigos repetidos entre las imágenes, revísalos antes de descargar:\n${lineas.join('\n')}`);
}

function escapeHtml(value){
  const div = document.createElement('div');
  div.textContent = value == null ? '' : String(value);
  return div.innerHTML;
}

/* El nombre final de cada imagen se calcula al momento de descargar, a
   partir del código que haya quedado en su campo (editado o no): si está
   vacío, la imagen conserva su nombre original en vez de forzar un código. */
function computeOutputs(){
  const usedCodes = new Map();
  return processedResults.map((item) => {
    const codigo = (item.codigo || '').trim();
    let filename;
    if (!codigo) {
      filename = item.baseName;
    } else {
      const count = usedCodes.get(codigo) || 0;
      usedCodes.set(codigo, count + 1);
      filename = count > 0 ? `${codigo}_${count + 1}${item.ext}` : `${codigo}${item.ext}`;
    }
    return { ...item, codigo, filename };
  });
}

function todayAsEntregaDate(){
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/* El siguiente N° de Entrega: uno más que el mayor que ya exista en el
   Excel original (si ninguno es numérico, sigue por cantidad de filas). */
function nextEntregaNumber(rows){
  const numeros = rows.map((r) => parseInt(r.nEntrega, 10)).filter((n) => !Number.isNaN(n));
  if (numeros.length) return Math.max(...numeros) + 1;
  return rows.length + 1;
}

/* El N° de Entrega se escribe como número real (no texto) para que el
   filtro/orden de Excel en esa columna lo ordene 1, 2, 3…19, 20 en vez de
   alfabéticamente ("10" antes que "2"). */
function numeroONulo(value){
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? (value || '') : n;
}

/* Cada imagen renombrada corresponde a un producto que YA existe como fila
   en el Excel de seguimiento (es la BD del portafolio): nunca se agrega una
   fila nueva, solo se actualiza la fila de ese código con el N° de Entrega
   y la fecha de hoy, para que quede una sola fila por código, ya diligenciada.
   Se busca primero por la fila que la herramienta relacionó por nombre
   (matchedRowIndex); si el código se editó a mano y ya no coincide con esa
   fila, se busca por código exacto en el resto del Excel. Los códigos que no
   se encuentren en ninguna fila se reportan aparte (no se inventa una fila). */
function applyEntregaUpdates(rows, outputs, nuevaEntrega, hoy){
  const updated = rows.map((row) => ({ ...row }));
  const codigoIndex = new Map();
  updated.forEach((row, idx) => { if (row.codigo) codigoIndex.set(row.codigo, idx); });

  const notFound = [];
  outputs.forEach((item) => {
    const codigo = (item.codigo || '').trim();
    if (!codigo) return;

    let idx = item.matchedRowIndex != null ? item.matchedRowIndex : -1;
    if (idx < 0 || updated[idx].codigo !== codigo) {
      idx = codigoIndex.has(codigo) ? codigoIndex.get(codigo) : -1;
    }

    if (idx < 0) {
      notFound.push(codigo);
      return;
    }

    updated[idx].entregaEquipo = 'Entregada';
    updated[idx].nEntrega = nuevaEntrega;
    updated[idx].fecha = hoy;
  });

  return { rows: updated, notFound };
}

/* Arma el Excel de seguimiento actualizado: las mismas filas del Excel
   original, en su mismo orden, coloreadas por N° de Entrega (las que se
   acaban de entregar ya traen su N° y fecha actualizados por
   applyEntregaUpdates). */
async function buildExcelWorkbook(rows){
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Seguimiento');

  sheet.columns = [
    { header: 'Código', key: 'codigo', width: 14 },
    { header: 'Referencia', key: 'referencia', width: 42 },
    { header: 'Negocio Capacidad', key: 'negocio', width: 24 },
    { header: 'Programa', key: 'programa', width: 24 },
    { header: 'Modalidad', key: 'modalidad', width: 14 },
    { header: 'Escenario', key: 'escenario', width: 22 },
    { header: 'Estado', key: 'entregaEquipo', width: 18 },
    { header: 'N° Entrega', key: 'nEntrega', width: 11 },
    { header: 'Fecha de Entrega', key: 'fecha', width: 15 }
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7F7F7' } };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFD9D9D9' } }, bottom: { style: 'thin', color: { argb: 'FFD9D9D9' } },
      left: { style: 'thin', color: { argb: 'FFD9D9D9' } }, right: { style: 'thin', color: { argb: 'FFD9D9D9' } }
    };
  });

  const entregaColors = new Map();
  let nextColor = 0;

  function paintRow(row2, entregaKey){
    if (!entregaColors.has(entregaKey)) {
      entregaColors.set(entregaKey, ENTREGA_PALETTE[nextColor % ENTREGA_PALETTE.length]);
      nextColor++;
    }
    const color = entregaColors.get(entregaKey);
    row2.eachCell({ includeEmpty: true }, (cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE0E0E0' } }, bottom: { style: 'thin', color: { argb: 'FFE0E0E0' } },
        left: { style: 'thin', color: { argb: 'FFE0E0E0' } }, right: { style: 'thin', color: { argb: 'FFE0E0E0' } }
      };
    });
  }

  rows.forEach((row) => {
    const row2 = sheet.addRow({
      codigo: row.codigo,
      referencia: row.referencia,
      negocio: row.negocio,
      programa: row.programa,
      modalidad: row.modalidad,
      escenario: row.escenario,
      entregaEquipo: row.entregaEquipo,
      nEntrega: numeroONulo(row.nEntrega),
      fecha: row.fecha
    });
    paintRow(row2, row.nEntrega || '');
  });

  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columns.length } };
  return workbook;
}

/* ============ FORMATO "ACTUALIZACIÓN FOTOS PRODUCTO EMPRESARIAL" ============ */
/* Este formato es un archivo SAP con muchas pestañas, fórmulas, enlaces
   externos y demás: no se reconstruye con ExcelJS (se arriesga a romper
   cosas que no tocamos). En vez de eso se edita el .xlsx como lo que es
   por dentro, un .zip, y se cambian solo los caracteres exactos de las
   celdas A y B en la pestaña "Sales-Portafolio", dejando todo lo demás
   byte por byte igual a como venía.

   El archivo va embebido en base64 (recursos/formato-sales-portafolio-data.js,
   variable SALES_PORTAFOLIO_BASE64) en vez de cargarse con fetch(): si esta
   página se abre directamente desde el explorador de archivos (file://) en
   lugar de un servidor, fetch() a otro archivo local falla por seguridad del
   navegador, y con esto no depende de eso. */
const SALES_PORTAFOLIO_SHEET_PATH = 'xl/worksheets/sheet13.xml';

function escapeXmlText(value){
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function base64ToArrayBuffer(base64){
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

/* Devuelve el ArrayBuffer del formato ya relleno, o null si no se pudo
   (por ejemplo si el archivo no está disponible): en ese caso el resto de
   la descarga sigue normal, solo sin este archivo adicional. */
async function buildSalesPortafolioBuffer(outputs){
  const filas = outputs.filter((item) => (item.codigo || '').trim());
  if (!filas.length) return null;

  if (typeof SALES_PORTAFOLIO_BASE64 === 'undefined') {
    throw new Error('No se encontró el formato de Sales-Portafolio.');
  }
  const templateBuffer = base64ToArrayBuffer(SALES_PORTAFOLIO_BASE64);

  const zip = await JSZip.loadAsync(templateBuffer);
  const sheetFile = zip.file(SALES_PORTAFOLIO_SHEET_PATH);
  if (!sheetFile) throw new Error('El formato no tiene la pestaña Sales-Portafolio esperada.');
  let sheetXml = await sheetFile.async('string');

  /* El formato trae productos ya cargados de entregas anteriores: se
     borran (se dejan las celdas vacías, igual que en una fila libre) para
     que la pestaña quede solo con los productos que se acaban de
     convertir, no acumulando entregas viejas. Columna A tiene el código en
     <v>; columna B es un texto de la lista de cadenas compartidas
     (t="s"), con su propio índice en <v>. Las filas 1 y 2 son encabezados
     (también usan t="s" para su título) y no se tocan, solo desde la 3. */
  sheetXml = sheetXml.replace(/<c r="A(\d+)" s="(\d+)"><v>[^<]*<\/v><\/c>/g, (match, row, s) => (
    parseInt(row, 10) >= 3 ? `<c r="A${row}" s="${s}"/>` : match
  ));
  sheetXml = sheetXml.replace(/<c r="B(\d+)" s="(\d+)" t="s"><v>[^<]*<\/v><\/c>/g, (match, row, s) => (
    parseInt(row, 10) >= 3 ? `<c r="B${row}" s="${s}"/>` : match
  ));

  /* Ahora todas las filas (las que traían productos y las que ya venían
     libres) están vacías por igual; se llenan en orden desde la primera,
     una por cada imagen convertida. */
  const filasLibres = [...sheetXml.matchAll(/<c r="A(\d+)" s="\d+"\/>/g)].map((m) => parseInt(m[1], 10));

  if (filasLibres.length < filas.length) {
    throw new Error('El formato no tiene suficientes filas libres en Sales-Portafolio para todos los productos.');
  }

  filas.forEach((item, i) => {
    const fila = filasLibres[i];
    const nombre = escapeXmlText(item.referencia && item.referencia !== '—' ? item.referencia : item.baseName);

    const aRegex = new RegExp(`<c r="A${fila}" s="(\\d+)"\\/>`);
    sheetXml = sheetXml.replace(aRegex, (_, s) => `<c r="A${fila}" s="${s}"><v>${escapeXmlText(item.codigo)}</v></c>`);

    const bRegex = new RegExp(`<c r="B${fila}" s="(\\d+)"\\/>`);
    sheetXml = sheetXml.replace(bRegex, (_, s) => `<c r="B${fila}" s="${s}" t="inlineStr"><is><t>${nombre}</t></is></c>`);
  });

  zip.file(SALES_PORTAFOLIO_SHEET_PATH, sheetXml);
  /* Sin especificar compresión, JSZip empaqueta cada parte del .xlsx sin
     comprimir (STORE), así que el archivo final puede pesar varias veces
     más que la plantilla original (que sí viene comprimida). Con DEFLATE
     queda del tamaño esperado, muy por debajo del límite de 10 MB. */
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } });
}

/* Texto de la solicitud que se manda junto con las imágenes: agrupa la
   cantidad de imágenes por Negocio Capacidad (según la fila del Excel con
   la que quedó relacionada cada una) para armar el resumen. */
function buildResumenTexto(outputs, nuevaEntrega){
  const negocioCounts = new Map();
  outputs.forEach((item) => {
    const matchedRow = item.matchedRowIndex != null ? excelRowsForExport[item.matchedRowIndex] : null;
    const negocio = matchedRow && matchedRow.negocio ? matchedRow.negocio : 'Sin negocio';
    negocioCounts.set(negocio, (negocioCounts.get(negocio) || 0) + 1);
  });
  const negociosTexto = Array.from(negocioCounts.entries())
    .map(([negocio, count]) => `${negocio} (${count})`)
    .join(', ');

  return `Tipo de solicitud: Modificar\n\nApagado de productos: NO\n\nPrioridad: Normal\n\nResumen: Adjunto la entrega N°${nuevaEntrega} de imágenes para actualización en la nueva herramienta de Portafolio Empresarial. Estarán adjuntas ${outputs.length} imágenes correspondientes a: ${negociosTexto}`;
}

/* Arma y descarga el ZIP completo (imágenes + Excel de seguimiento +
   formato Sales-Portafolio). La usan tanto el botón de la vista de
   resultado como el clic directo en el paso 3. */
async function downloadEverything(){
  if (!processedResults || !processedResults.length || !excelRowsForExport) return;
  const outputs = computeOutputs();
  const nuevaEntrega = String(nextEntregaNumber(excelRowsForExport));
  const hoy = todayAsEntregaDate();

  const { rows: updatedRows, notFound } = applyEntregaUpdates(excelRowsForExport, outputs, nuevaEntrega, hoy);

  const workbook = await buildExcelWorkbook(updatedRows);
  const excelBuffer = await workbook.xlsx.writeBuffer();

  const zip = new JSZip();
  const imagesFolder = zip.folder('imagenes');
  outputs.forEach((item) => imagesFolder.file(item.filename, item.blob));
  zip.file('Seguimiento_actualizado.xlsx', excelBuffer);
  zip.file('Solicitud.txt', buildResumenTexto(outputs, nuevaEntrega));

  try {
    const salesPortafolioBuffer = await buildSalesPortafolioBuffer(outputs);
    if (salesPortafolioBuffer) {
      zip.file('Formato_Actualizacion_Fotos_Producto_Empresarial.xlsx', salesPortafolioBuffer);
    }
  } catch (err) {
    alert('No se pudo rellenar el Formato de Actualización de Fotos (Sales-Portafolio). Se descargan igual las imágenes y el Excel de seguimiento.');
  }

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  downloadBlob(blob, `Entrega_${nuevaEntrega}.zip`);

  /* Las filas actualizadas quedan como el nuevo estado del Excel en memoria,
     para que si se descarga otra vez sin recargar la página (o se sigue
     editando código en la tabla), la siguiente exportación parta de aquí en
     vez de repetir la actualización sobre los datos viejos. */
  excelRowsForExport = updatedRows;
  saveResultsData({ items: processedResults, rows: excelRowsForExport });

  if (notFound.length) {
    alert(`Estos códigos no se encontraron en ninguna fila del Excel de seguimiento, así que no se actualizó nada para ellos (las imágenes sí quedaron renombradas en el ZIP): ${notFound.join(', ')}`);
  }

  /* Se pone verde solo un momento (no se queda así): es la confirmación de
     que la descarga ya se disparó, luego el paso 3 vuelve a su color. */
  markStepDownloaded(true);
  clearTimeout(downloadFlashTimer);
  downloadFlashTimer = setTimeout(() => markStepDownloaded(false), 2200);
}

let downloadFlashTimer = null;

visorDownloadAllBtn.addEventListener('click', downloadEverything);

function downloadBlob(blob, filename){
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/* ============ INICIO ============ */

refreshStepsState();

/* Restaura las imágenes ya procesadas (si las hay) al recargar la página,
   igual que ya pasa con el Excel: no hace falta volver a subir el ZIP. */
loadResultsData().then((stored) => {
  if (stored && Array.isArray(stored.items) && stored.items.length) {
    /* Resultados procesados con la versión anterior (filas del Excel sin
       N° Entrega/fecha): se descartan para que se procese todo de nuevo. */
    if (!Array.isArray(stored.rows) || !stored.rows.length || stored.rows[0].nEntrega === undefined) {
      clearResultsData();
      return;
    }
    processedResults = stored.items;
    excelRowsForExport = stored.rows;
    renderResults();
    refreshStepsState();
  }
});

/* ============ TOUR DE AYUDA ============ */

initPageTour([
  {
    selector: '.visor-info',
    title: 'Imágenes de Visor',
    text: 'Sube el Excel de seguimiento y el ZIP de imágenes; la herramienta las relaciona por nombre y te entrega las imágenes ya renombradas con su Código SALES.'
  },
  {
    selector: '.visor-steps-card',
    title: 'Pasos a seguir',
    text: 'Paso 1: sube el Excel. Paso 2: sube el ZIP de imágenes. Paso 3: revisa la tabla y descarga.'
  }
]);
