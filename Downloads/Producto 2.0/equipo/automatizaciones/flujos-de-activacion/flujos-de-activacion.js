// Lógica de la automatización "Flujos de Activación" (Célula 1).
// Paso 1: agrega los datos generales del flujo y sus etapas (tipo, texto,
// y para las etapas que sigan a una Decisión, a qué rama pertenecen).
// Paso 2: revisa el diagrama ya armado, en el orden en que se agregaron.
// Paso 3: descarga el diagrama como imagen (PNG).

const ITEMS_KEY = 'flujosActivacionLista';
const META_KEY = 'flujosActivacionMeta';
const LOGO_SRC = 'Recursos/Flujos%20de%20Activaci%C3%B3n.png';

const RAMA_LABELS = { si: 'SI', no: 'NO' };

const flujosInfo = document.getElementById('flujosInfo');
const flujosFormView = document.getElementById('flujosFormView');
const flujosVerView = document.getElementById('flujosVerView');
const flujosDescargarView = document.getElementById('flujosDescargarView');

const flujosMetaReferencia = document.getElementById('flujosMetaReferencia');
const flujosMetaCodigo = document.getElementById('flujosMetaCodigo');
const flujosMetaNegocio = document.getElementById('flujosMetaNegocio');

const flujosModalForm = document.getElementById('flujosModalForm');
const flujosTipo = document.getElementById('flujosTipo');
const flujosProcesoFields = document.getElementById('flujosProcesoFields');
const flujosRama = document.getElementById('flujosRama');
const flujosTexto = document.getElementById('flujosTexto');
const flujosDecisionFields = document.getElementById('flujosDecisionFields');
const flujosDecisionTexto = document.getElementById('flujosDecisionTexto');
const flujosSiTexto = document.getElementById('flujosSiTexto');
const flujosNoTexto = document.getElementById('flujosNoTexto');
const flujosSaveBtn = document.getElementById('flujosSaveBtn');
const flujosItemsList = document.getElementById('flujosItemsList');
const flujosListCount = document.getElementById('flujosListCount');

const flujosStepTrash = document.getElementById('flujosStepTrash');
const flujosDiagramVer = document.getElementById('flujosDiagramVer');
const flujosDiagramDescargar = document.getElementById('flujosDiagramDescargar');
const flujosDownloadBtn = document.getElementById('flujosDownloadBtn');

let editingId = null;
/* Cuando se edita una Decisión, sus ramas SI/NO se editan junto con ella
   en el mismo formulario: acá se guarda el id de la primera etapa de cada
   rama que ya existía (si no había, quedan null y se crean al guardar). */
let editingSiId = null;
let editingNoId = null;

/* Muestra los campos de "Proceso" (texto + rama) o los de "Decisión"
   (pregunta + texto de cada rama) según el tipo elegido. */
function updateFieldsVisibility(){
  const isDecision = flujosTipo.value === 'decision';
  flujosProcesoFields.hidden = isDecision;
  flujosDecisionFields.hidden = !isDecision;
}
flujosTipo.addEventListener('change', updateFieldsVisibility);

/* ============ DATOS ============ */

function getItems(){
  try {
    const raw = localStorage.getItem(ITEMS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function saveItems(items){
  localStorage.setItem(ITEMS_KEY, JSON.stringify(items));
}

function getMeta(){
  try {
    const raw = localStorage.getItem(META_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    return {};
  }
}

function saveMeta(meta){
  localStorage.setItem(META_KEY, JSON.stringify(meta));
}

function escapeHtml(value){
  const div = document.createElement('div');
  div.textContent = value == null ? '' : String(value);
  return div.innerHTML;
}

/* ============ META (DATOS GENERALES) ============ */

function loadMetaFields(){
  const meta = getMeta();
  flujosMetaReferencia.value = meta.referencia || '';
  flujosMetaCodigo.value = meta.codigo || '';
  flujosMetaNegocio.value = meta.negocio || '';
}

[flujosMetaReferencia, flujosMetaCodigo, flujosMetaNegocio].forEach((input) => {
  input.addEventListener('input', () => {
    saveMeta({
      referencia: flujosMetaReferencia.value,
      codigo: flujosMetaCodigo.value,
      negocio: flujosMetaNegocio.value
    });
  });
});

/* ============ VISTAS ============ */

const views = {
  info: () => flujosInfo,
  form: () => flujosFormView,
  ver: () => flujosVerView,
  descargar: () => flujosDescargarView
};

/* Encoge el contenido si la vista activa no cabe de alto (p.ej. laptops de
   14"), en vez de forzar scroll o cortarse. */
const fitFlujosContent = initFitToViewport('.flujos-page', '.flujos-content');

function showView(name){
  Object.values(views).forEach((get) => { get().hidden = true; });
  views[name]().hidden = false;
  fitFlujosContent();
}

document.querySelectorAll('.flujos-step').forEach((el) => {
  el.addEventListener('click', () => {
    const step = el.dataset.step;
    if (step === '1') {
      resetForm();
      renderList();
      showView('form');
    } else if (step === '2') {
      renderDiagramInto(flujosDiagramVer);
      showView('ver');
    } else if (step === '3') {
      renderDiagramInto(flujosDiagramDescargar);
      showView('descargar');
    }
  });
});

document.querySelectorAll('[data-back]').forEach((btn) => {
  btn.addEventListener('click', () => showView('info'));
});

/* ============ LISTA DE ETAPAS ============ */

function resetForm(){
  editingId = null;
  editingSiId = null;
  editingNoId = null;
  flujosTipo.value = 'proceso';
  flujosRama.value = '';
  flujosTexto.value = '';
  flujosDecisionTexto.value = '';
  flujosSiTexto.value = '';
  flujosNoTexto.value = '';
  updateFieldsVisibility();
  flujosSaveBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Agregar etapa';
}

/* Encuentra, a partir de una Decisión, la primera etapa de su rama SI y la
   primera de su rama NO (mismo criterio de agrupación que el diagrama):
   las etapas seguidas con "rama" hasta la siguiente que sea de la línea
   principal. Sirve para poder editarlas junto con la decisión. */
function findBranchItems(items, decisionIndex){
  let si = null;
  let no = null;
  let j = decisionIndex + 1;
  while (j < items.length && items[j].rama) {
    if (items[j].rama === 'si' && !si) si = items[j];
    else if (items[j].rama === 'no' && !no) no = items[j];
    j++;
  }
  return { si, no };
}

function ramaBadge(rama){
  return rama ? `<span class="flujos-item-rama">${RAMA_LABELS[rama] || rama}</span>` : '';
}

function renderList(){
  const items = getItems();
  flujosListCount.textContent = `(${items.length})`;
  flujosItemsList.innerHTML = '';

  if (!items.length) {
    flujosItemsList.innerHTML = '<li class="flujos-items-empty">Aún no has agregado etapas. Diligencia el formulario y presiona "Agregar etapa".</li>';
    return;
  }

  items.forEach((item, index) => {
    const li = document.createElement('li');
    li.className = 'flujos-item-row' + (item.id === editingId ? ' is-editing' : '');
    const tipoLabel = item.tipo === 'decision' ? 'Decisión' : 'Proceso';
    li.innerHTML = `
      <div class="flujos-item-pos">${index + 1}</div>
      <div class="flujos-item-info">
        <h4>${escapeHtml(item.texto || '(Sin texto)')}</h4>
        <span>${escapeHtml(tipoLabel)}</span>${ramaBadge(item.rama)}
      </div>
      <div class="flujos-item-actions">
        <button type="button" data-action="up" data-id="${item.id}" title="Subir" ${index === 0 ? 'disabled' : ''}><i class="fa-solid fa-arrow-up"></i></button>
        <button type="button" data-action="down" data-id="${item.id}" title="Bajar" ${index === items.length - 1 ? 'disabled' : ''}><i class="fa-solid fa-arrow-down"></i></button>
        <button type="button" data-action="edit" data-id="${item.id}" title="Editar"><i class="fa-solid fa-pen"></i></button>
        <button type="button" data-action="delete" data-id="${item.id}" title="Eliminar"><i class="fa-solid fa-xmark"></i></button>
      </div>
    `;
    flujosItemsList.appendChild(li);
  });
}

flujosItemsList.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn || btn.disabled) return;
  const { action, id } = btn.dataset;
  const items = getItems();
  const index = items.findIndex((item) => item.id === id);
  if (index === -1) return;

  if (action === 'up' && index > 0) {
    [items[index - 1], items[index]] = [items[index], items[index - 1]];
    saveItems(items);
  } else if (action === 'down' && index < items.length - 1) {
    [items[index + 1], items[index]] = [items[index], items[index + 1]];
    saveItems(items);
  } else if (action === 'delete') {
    if (!confirm('¿Eliminar esta etapa?')) return;
    items.splice(index, 1);
    saveItems(items);
    if (editingId === id) resetForm();
  } else if (action === 'edit') {
    const item = items[index];
    editingId = item.id;
    flujosTipo.value = item.tipo || 'proceso';
    updateFieldsVisibility();
    if (item.tipo === 'decision') {
      const { si, no } = findBranchItems(items, index);
      editingSiId = si ? si.id : null;
      editingNoId = no ? no.id : null;
      flujosDecisionTexto.value = item.texto || '';
      flujosSiTexto.value = si ? si.texto || '' : '';
      flujosNoTexto.value = no ? no.texto || '' : '';
    } else {
      editingSiId = null;
      editingNoId = null;
      flujosRama.value = item.rama || '';
      flujosTexto.value = item.texto || '';
    }
    flujosSaveBtn.innerHTML = '<i class="fa-solid fa-check"></i> Actualizar etapa';
  }

  renderList();
  renderSteps();
});

/* Una Decisión se agrega junto con el texto de sus dos ramas en el mismo
   formulario (en vez de tener que volver a agregar cada rama por
   separado): se crean hasta 3 etapas de una vez (la decisión, y una por
   cada rama que se haya escrito). Al editar, se actualiza o se crea/quita
   cada una según haya quedado el texto. */
function submitDecision(){
  const decisionTexto = flujosDecisionTexto.value.trim();
  const siTexto = flujosSiTexto.value.trim();
  const noTexto = flujosNoTexto.value.trim();

  if (!decisionTexto) {
    alert('Escribe la pregunta de la decisión.');
    return;
  }

  if (editingId) {
    let list = getItems().filter((item) => item.id !== editingSiId && item.id !== editingNoId);
    const idx = list.findIndex((item) => item.id === editingId);
    if (idx !== -1) {
      list[idx] = { ...list[idx], tipo: 'decision', texto: decisionTexto };
      let insertAt = idx + 1;
      if (siTexto) {
        list.splice(insertAt, 0, { id: `${Date.now()}-si`, tipo: 'proceso', rama: 'si', texto: siTexto });
        insertAt++;
      }
      if (noTexto) {
        list.splice(insertAt, 0, { id: `${Date.now()}-no`, tipo: 'proceso', rama: 'no', texto: noTexto });
      }
    }
    saveItems(list);
  } else {
    const items = getItems();
    items.push({ id: `${Date.now()}`, tipo: 'decision', rama: '', texto: decisionTexto });
    if (siTexto) items.push({ id: `${Date.now()}-si`, tipo: 'proceso', rama: 'si', texto: siTexto });
    if (noTexto) items.push({ id: `${Date.now()}-no`, tipo: 'proceso', rama: 'no', texto: noTexto });
    saveItems(items);
  }
}

function submitProceso(){
  const rama = flujosRama.value;
  const texto = flujosTexto.value.trim();

  if (!texto) {
    alert('Escribe el texto de la etapa.');
    return;
  }

  const items = getItems();
  if (editingId) {
    const index = items.findIndex((item) => item.id === editingId);
    if (index !== -1) items[index] = { ...items[index], tipo: 'proceso', rama, texto };
  } else {
    items.push({ id: String(Date.now()), tipo: 'proceso', rama, texto });
  }
  saveItems(items);
}

flujosModalForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (flujosTipo.value === 'decision') {
    submitDecision();
  } else {
    submitProceso();
  }
  resetForm();
  renderList();
  renderSteps();
});

/* ============ PASOS / BASURA ============ */

function renderSteps(){
  const hasItems = getItems().length > 0;
  document.querySelectorAll('.flujos-step').forEach((el) => {
    el.classList.toggle('is-active', el.dataset.step === '1' ? hasItems : false);
  });
}

if (flujosStepTrash) flujosStepTrash.addEventListener('click', () => {
  if (!confirm('¿Vaciar todo el flujo?')) return;
  saveItems([]);
  resetForm();
  renderList();
  renderSteps();
});

/* ============ DIAGRAMA ============ */

/* Agrupa la lista plana de etapas en un árbol: las etapas seguidas de una
   Decisión que tengan "rama" (SI/NO) se cuelgan como ramas de esa
   decisión, hasta la siguiente etapa de la línea principal (sin rama). El
   resto queda en la línea principal, en orden. No soporta decisiones
   anidadas dentro de una rama (poco común en este tipo de flujo), pero sí
   varias decisiones seguidas una tras otra en la línea principal. */
function buildFlowTree(items){
  const root = [];
  let i = 0;
  while (i < items.length) {
    const item = items[i];
    if (item.tipo === 'decision') {
      const si = [];
      const no = [];
      let j = i + 1;
      while (j < items.length && items[j].rama) {
        if (items[j].rama === 'si') si.push(items[j]);
        else if (items[j].rama === 'no') no.push(items[j]);
        j++;
      }
      root.push({ ...item, si, no });
      i = j;
    } else {
      root.push(item);
      i++;
    }
  }
  return root;
}

/* Cada etapa "proceso" se dibuja como tarjeta blanca, sea cual sea su
   posición: el color nunca depende de qué etapa haya quedado de última.
   Al final de la línea principal se agrega, aparte, una tarjeta fija
   "FIN DEL PROCESO" (marcada con __banner) junto a la última etapa real.
   Las "decisión" se dibujan como un rombo (cuadrado rotado 45° con el
   contenido contra-rotado adentro). */
function renderProcesoNode(item){
  const texto = escapeHtml(item.texto || 'Etapa');
  const bannerClass = item.__banner ? ' flujo-node--banner' : '';
  return `<div class="flujo-node flujo-node--proceso${bannerClass}"><span class="flujo-node-title">${texto}</span></div>`;
}

function renderDecisionNode(item){
  const texto = escapeHtml(item.texto || 'Etapa');
  return `
    <div class="flujo-node flujo-node--decision">
      <div class="flujo-node-shape">
        <div class="flujo-node-shape-inner"><span class="flujo-node-title">${texto}</span></div>
      </div>
    </div>
  `;
}

/* Una fila de una rama (NO arriba, SI abajo) dentro de la cuadrícula del
   "tenedor": misma columna de entrada que la decisión (que ocupa esa
   columna en las dos filas a la vez, con grid-row:span 2), y de ahí en
   adelante una caja por posición, conectadas entre sí con flechas. La
   primera flecha de cada fila se reemplaza por la etiqueta SI/NO. */
function renderForkLane(laneItems, { rowNum, reverse, totalCols, label, decisionCol }){
  const cells = [];
  const labelClass = label === 'SI' ? 'flujo-fork-label--si' : 'flujo-fork-label--no';
  const labelCol = reverse ? decisionCol - 1 : decisionCol + 1;
  cells.push(`<div class="flujo-fork-label ${labelClass}" style="grid-row:${rowNum}; grid-column:${labelCol}">${label}</div>`);

  laneItems.forEach((item, idx) => {
    const col = forkColumn(idx + 1, reverse, totalCols);
    const isDecision = item.tipo === 'decision';
    const boxClass = isDecision ? 'flujo-snake-box flujo-snake-box--decision' : 'flujo-snake-box';
    const content = isDecision ? renderDecisionNode(item) : renderProcesoNode(item);
    cells.push(`<div class="${boxClass}" style="grid-row:${rowNum}; grid-column:${col}">${content}</div>`);

    if (idx > 0) {
      const chevronCol = reverse ? col + 1 : col - 1;
      cells.push(`<div class="flujo-snake-chevron" style="grid-row:${rowNum}; grid-column:${chevronCol}"><i class="fa-solid ${chevronIcon(reverse)}"></i></div>`);
    }
  });
  return cells.join('');
}

/* ============ SERPENTEO (LÍNEA PRINCIPAL) ============ */
/* Las etapas "proceso" de la línea principal se acomodan en renglones que
   se leen de izquierda a derecha; al llegar al borde derecho, el renglón
   siguiente se lee de derecha a izquierda (y así sucesivamente), como en
   la referencia. Cada etapa "decisión" corta el renglón donde va apareciendo
   (se dibuja aparte, con sus ramas) y el serpenteo sigue después de ella. */

/* Cuadrícula fija de 5 casillas por renglón (9 columnas de grid: 5 para
   cajas + 4 angostas para las flechas entre ellas). Si un renglón trae
   menos de 5 etapas, las que sobran quedan vacías en vez de estirarse
   para llenar el ancho — así una sola etapa en un renglón ocupa una sola
   casilla de las cinco, igual que las demás. */
const ROW_CAPACITY = 5;
const GRID_COLUMNS = ROW_CAPACITY * 2 - 1;

function computeRowCapacity(){
  return ROW_CAPACITY;
}

/* Columna de grid (1-index) donde va la caja de posición "idx" dentro del
   renglón: de izquierda a derecha si no está invertido, de derecha a
   izquierda si sí (empezando siempre desde el borde del lado por donde
   entra el flujo). */
function boxColumn(idx, reverse){
  return reverse ? GRID_COLUMNS - 2 * idx : 1 + 2 * idx;
}

function chevronIcon(reverse){
  return reverse ? 'fa-angles-left' : 'fa-angles-right';
}

/* Misma idea que boxColumn, pero para la cuadrícula del "tenedor" de una
   decisión, cuyo ancho (totalCols) cambia según cuántas etapas tenga la
   rama más larga, en vez de ser siempre la de 5 casillas del serpenteo. */
function forkColumn(idx, reverse, totalCols){
  return reverse ? totalCols - 2 * idx : 1 + 2 * idx;
}

/* Renglón real (con las cajas, cada una en su columna fija) y, si hay más
   contenido después, un renglón fantasma con una sola flecha hacia abajo
   colocada en la MISMA columna que la última caja de este renglón: al
   compartir la misma cuadrícula de 9 columnas, queda perfectamente
   alineada sin importar la cantidad de etapas ni la dirección. Una
   "decisión" puede ir como una caja más del renglón (queda integrada en
   la ruta, conectada por las mismas flechas), en vez de aparte. */
function renderSnakeRow(rowItems, { reverse, hasMore }){
  const n = rowItems.length;
  const cells = [];
  rowItems.forEach((item, idx) => {
    const col = boxColumn(idx, reverse);
    const isDecision = item.tipo === 'decision';
    const boxClass = isDecision ? 'flujo-snake-box flujo-snake-box--decision' : 'flujo-snake-box';
    const content = isDecision ? renderDecisionNode(item) : renderProcesoNode(item);
    cells.push(`<div class="${boxClass}" style="grid-column:${col}">${content}</div>`);
    if (idx < n - 1) {
      const chevronCol = reverse ? col - 1 : col + 1;
      cells.push(`<div class="flujo-snake-chevron" style="grid-column:${chevronCol}"><i class="fa-solid ${chevronIcon(reverse)}"></i></div>`);
    }
  });
  const dirClass = reverse ? ' flujo-snake-row--reverse' : '';
  let html = `<div class="flujo-snake-row${dirClass}">${cells.join('')}</div>`;

  if (hasMore) {
    const lastCol = boxColumn(n - 1, reverse);
    html += `<div class="flujo-snake-row flujo-snake-row--connector"><div class="flujo-snake-down" style="grid-column:${lastCol}"><i class="fa-solid fa-caret-down"></i></div></div>`;
  }
  return html;
}

/* Calcula en qué renglón y columna de la cuadrícula terminaría cayendo un
   ítem que continúa en un renglón nuevo (no a mitad de uno que ya iba). */

/* Una decisión ocupa DOS renglones a la vez (un "tenedor"): ella misma va
   en la columna de entrada, con grid-row:span 2, y de ahí en adelante la
   rama NO continúa por el renglón de ARRIBA y la SI por el de ABAJO, cada
   una como su propio camino del serpenteo (misma dirección que traía el
   flujo al llegar a la decisión). Al terminar las dos ramas, el serpenteo
   sigue de nuevo en un solo renglón, alternando dirección como siempre. */
function renderForkBlock(item, reverse){
  const maxLen = Math.max(item.no.length, item.si.length, 1);
  const totalCols = 1 + 2 * maxLen;
  const decisionCol = forkColumn(0, reverse, totalCols);

  const decisionCell = `<div class="flujo-snake-box flujo-snake-box--decision flujo-snake-box--fork" style="grid-row:1 / span 2; grid-column:${decisionCol}">${renderDecisionNode(item)}</div>`;
  const noRow = renderForkLane(item.no, { rowNum: 1, reverse, totalCols, label: 'NO', decisionCol });
  const siRow = renderForkLane(item.si, { rowNum: 2, reverse, totalCols, label: 'SI', decisionCol });

  return `
    <div class="flujo-fork-grid" style="grid-template-columns:repeat(${maxLen}, minmax(0,1fr) 34px) minmax(0,1fr)">
      ${decisionCell}${noRow}${siRow}
    </div>
  `;
}

function renderTree(tree, capacity){
  const parts = [];
  let buffer = [];
  let rowIndex = 0;

  function flushBuffer(hasMore){
    if (!buffer.length) return;
    while (buffer.length) {
      const chunk = buffer.splice(0, capacity);
      const chunkHasMore = buffer.length > 0 || hasMore;
      parts.push(renderSnakeRow(chunk, { reverse: rowIndex % 2 === 1, hasMore: chunkHasMore }));
      rowIndex++;
    }
    buffer = [];
  }

  tree.forEach((item) => {
    if (item.tipo === 'decision') {
      /* La decisión siempre empieza su propio renglón (nunca a mitad de
         uno con etapas de proceso), para poder repartir sus dos ramas con
         claridad arriba y abajo. */
      flushBuffer(true);
      const reverse = rowIndex % 2 === 1;
      parts.push(renderForkBlock(item, reverse));
      rowIndex++;

      /* Siempre hay algo después de la decisión (al menos la tarjeta fija
         "FIN DEL PROCESO" que se agrega al final), así que el conector
         de salida del tenedor nunca se omite. */
      parts.push('<div class="flujo-merge"><i class="fa-solid fa-code-merge"></i></div>');
      parts.push('<div class="flujo-connector"><i class="fa-solid fa-caret-down"></i></div>');
    } else {
      buffer.push(item);
    }
  });
  /* "FIN DEL PROCESO" es una tarjeta aparte, siempre junto a la última
     etapa real: nunca reemplaza ni recolorea la última etapa que
     agregaste, para que sus tarjetas se mantengan blancas sin importar
     el orden. */
  buffer.push({ tipo: 'proceso', texto: 'FIN DEL PROCESO', __banner: true });
  flushBuffer(false);

  return parts.join('');
}

function renderDiagramHeader(meta){
  const referencia = meta.referencia ? escapeHtml(meta.referencia) : 'Nombre de la referencia';
  const codigo = meta.codigo ? escapeHtml(meta.codigo) : '—';
  const negocio = meta.negocio ? escapeHtml(meta.negocio).toUpperCase() : 'Negocio Capacidad';
  return `
    <div class="flujo-diagram-header">
      <img class="flujo-diagram-logo" src="${LOGO_SRC}" alt="Flujos de Activación">
      <div class="flujo-diagram-divider"></div>
      <div class="flujo-diagram-meta">
        <div class="flujo-diagram-negocio">${negocio}</div>
        <div class="flujo-diagram-referencia">${referencia}</div>
        <div class="flujo-diagram-codigo">CÓDIGO: ${codigo}</div>
      </div>
    </div>
  `;
}

function renderDiagramInto(container){
  const items = getItems();
  const meta = getMeta();
  const header = renderDiagramHeader(meta);

  if (!items.length) {
    container.innerHTML = `<div class="flujo-diagram">${header}<div class="flujo-empty">Aún no has agregado etapas. Ve al paso 1 para agregar la primera.</div></div>`;
    return;
  }

  const tree = buildFlowTree(items);
  const capacity = computeRowCapacity(container.clientWidth || 900);
  const nodes = renderTree(tree, capacity);
  container.innerHTML = `<div class="flujo-diagram">${header}<div class="flujo-diagram-body">${nodes}</div></div>`;
}

/* ============ DESCARGAR ============ */

flujosDownloadBtn.addEventListener('click', async () => {
  const items = getItems();
  if (!items.length) {
    alert('Agrega al menos una etapa antes de descargar el flujo.');
    return;
  }
  if (typeof html2canvas !== 'function') {
    alert('No se pudo cargar el generador de imágenes. Revisa tu conexión e inténtalo de nuevo.');
    return;
  }

  const diagram = flujosDiagramDescargar.querySelector('.flujo-diagram');
  if (!diagram) return;

  const originalLabel = flujosDownloadBtn.innerHTML;
  flujosDownloadBtn.disabled = true;
  try {
    const canvas = await html2canvas(diagram, { backgroundColor: '#e9e7e4', scale: 2 });
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo generar la imagen.'))), 'image/png');
    });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'Flujo-de-Activacion.png';
    link.click();
    URL.revokeObjectURL(link.href);

    flujosDownloadBtn.classList.add('copied');
    flujosDownloadBtn.innerHTML = '<i class="fa-solid fa-check"></i> Descargado';
    setTimeout(() => {
      flujosDownloadBtn.classList.remove('copied');
      flujosDownloadBtn.innerHTML = originalLabel;
    }, 2200);
  } catch (err) {
    alert('No se pudo generar la imagen del flujo. Inténtalo de nuevo.');
  } finally {
    flujosDownloadBtn.disabled = false;
  }
});

/* ============ TOUR DE AYUDA ============ */

const INFO_TOUR_STEPS = [
  {
    selector: '.flujos-info h1',
    title: 'Flujos de Activación',
    text: 'Aquí armas el diagrama de un flujo de activación, etapa por etapa.'
  },
  {
    selector: '.flujos-step[data-step="1"]',
    title: 'Agregar datos',
    text: 'Agrega los datos generales del flujo y cada una de sus etapas.'
  },
  {
    selector: '.flujos-step[data-step="2"]',
    title: 'Ver flujo',
    text: 'Revisa el diagrama ya armado con las etapas en orden.'
  },
  {
    selector: '.flujos-step[data-step="3"]',
    title: 'Descargar flujo',
    text: 'Descarga el diagrama como imagen, lista para compartir.'
  },
  {
    selector: '#flujosStepTrash',
    title: 'Vaciar flujo',
    text: 'Vacía el flujo y vuelve a empezar desde el primer paso.'
  },
  {
    selector: '.page-back-btn',
    title: 'Volver',
    text: 'Regresa a la página de Operatividad.'
  }
];

const FORM_TOUR_STEPS = [
  {
    selector: '#flujosTipo',
    title: 'Tipo de etapa',
    text: 'Elige "Proceso" para un paso normal, o "Decisión" para un punto donde el flujo se ramifica en SI/NO.'
  },
  {
    selector: '#flujosDecisionFields',
    title: 'Decisión, SI y NO en un solo paso',
    text: 'Al elegir "Decisión" escribes la pregunta y, de una vez, el texto que va en la rama SI y en la rama NO: se crean las tres etapas juntas y el diagrama sigue normal por la misma línea después de unirse.'
  },
  {
    selector: '#flujosSaveBtn',
    title: 'Agregar etapa',
    text: 'Guarda esta etapa (o la decisión con sus dos ramas) en la lista; puedes agregar varias antes de ver el flujo.'
  },
  {
    selector: '.flujos-list-panel',
    title: 'Etapas agregadas',
    text: 'Aquí se acumulan las etapas que vas agregando: puedes reordenarlas, editarlas o eliminarlas.'
  }
];

const VER_TOUR_STEPS = [
  {
    selector: '.flujos-diagram-card',
    title: 'Tu flujo',
    text: 'Así queda el diagrama con las etapas en el orden en que las agregaste.'
  }
];

initPageTour(() => {
  if (!flujosFormView.hidden) return FORM_TOUR_STEPS;
  if (!flujosVerView.hidden) return VER_TOUR_STEPS;
  return INFO_TOUR_STEPS;
});

/* ============ INICIO ============ */

loadMetaFields();
renderSteps();
