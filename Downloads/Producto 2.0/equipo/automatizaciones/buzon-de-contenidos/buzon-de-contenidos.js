const ITEMS_KEY = 'buzonDeContenidosLista';
const DEST_KEY = 'buzonDeContenidosDestinatarios';
const CABEZOTE_SRC = 'recursos/Cabezote.png';
const PIE_SRC = 'recursos/pie.png';

const buzonInfo = document.getElementById('buzonInfo');
const buzonFormView = document.getElementById('buzonFormView');
const buzonBuzonView = document.getElementById('buzonBuzonView');
const buzonDestView = document.getElementById('buzonDestView');

const buzonModalForm = document.getElementById('buzonModalForm');
const buzonContenido = document.getElementById('buzonContenido');
const buzonTitulo = document.getElementById('buzonTitulo');
const buzonTexto = document.getElementById('buzonTexto');
const buzonSaveBtn = document.getElementById('buzonSaveBtn');
const buzonItemsList = document.getElementById('buzonItemsList');
const buzonListCount = document.getElementById('buzonListCount');

const buzonStepTrash = document.getElementById('buzonStepTrash');
const buzonPreview = document.getElementById('buzonPreview');
const buzonPreviewCopy = document.getElementById('buzonPreviewCopy');
const buzonDownloadBtn = document.getElementById('buzonDownloadBtn');
const buzonDestList = document.getElementById('buzonDestList');
const buzonDestCopy = document.getElementById('buzonDestCopy');
const buzonPlantillaRow = document.getElementById('buzonPlantillaRow');
const buzonColorCopy = document.getElementById('buzonColorCopy');

const buzonEditorToolbar = document.getElementById('buzonEditorToolbar');
const buzonColorText = document.getElementById('buzonColorText');
const buzonColorHighlight = document.getElementById('buzonColorHighlight');
const buzonLinkBtn = document.getElementById('buzonLinkBtn');
const buzonTableWidth = document.getElementById('buzonTableWidth');
const buzonTableWidthValue = document.getElementById('buzonTableWidthValue');

let editingId = null;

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

function escapeHtml(value){
  const div = document.createElement('div');
  div.textContent = value;
  return div.innerHTML;
}

function categoriaNombre(archivo){
  return archivo ? archivo.replace(/\.png$/i, '') : '';
}

/* ============ VISTAS ============ */

const views = {
  info: () => buzonInfo,
  form: () => buzonFormView,
  buzon: () => buzonBuzonView,
  dest: () => buzonDestView
};

/* Encoge el contenido si la vista activa no cabe de alto (p.ej. laptops de
   14"), en vez de forzar scroll o cortarse. Se reajusta cada vez que
   cambia la vista o el contenido dentro de ella cambia de tamaño. */
const fitBuzonContent = initFitToViewport('.buzon-page', '.buzon-content');

function showView(name){
  Object.values(views).forEach((get) => { get().hidden = true; });
  views[name]().hidden = false;
  fitBuzonContent();
}

document.querySelectorAll('.buzon-step').forEach((el) => {
  el.addEventListener('click', () => {
    const step = el.dataset.step;
    if (step === '1') {
      resetForm();
      renderList();
      showView('form');
    } else if (step === '2') {
      showView('buzon');
      renderPreview();
    } else if (step === '3') {
      window.open('https://comfamaadm.sharepoint.com/:w:/r/sites/PortafolioEmpresas/_layouts/15/Doc.aspx?sourcedoc=%7B0C3851EC-A9F9-4BD6-82E9-12210123AA51%7D&file=Contactos%20Buzon.docx&action=default&mobileredirect=true&DefaultItemOpen=1&wdOrigin=EXCELONLINE.SHELL%2CAPPHOME-WEB.FILEBROWSER.RECENT&wdPreviousSession=1c055571-636b-4eb5-9194-b638691a06ec&wdPreviousSessionSrc=AppHomeWeb&ct=1784315922603', '_blank');
    }
  });
});

document.querySelectorAll('[data-back]').forEach((btn) => {
  btn.addEventListener('click', () => showView('info'));
});

/* ============ EDITOR ============ */

function execOnEditor(cmd, value = null){
  buzonTexto.focus();
  document.execCommand(cmd, false, value);
}

buzonEditorToolbar.querySelectorAll('button[data-cmd]').forEach((btn) => {
  btn.addEventListener('mousedown', (e) => e.preventDefault());
  btn.addEventListener('click', () => execOnEditor(btn.dataset.cmd));
});

buzonColorText.addEventListener('input', () => execOnEditor('foreColor', buzonColorText.value));
buzonColorHighlight.addEventListener('input', () => {
  buzonTexto.focus();
  if (!document.execCommand('hiliteColor', false, buzonColorHighlight.value)) {
    document.execCommand('backColor', false, buzonColorHighlight.value);
  }
});

buzonLinkBtn.addEventListener('mousedown', (e) => e.preventDefault());
buzonLinkBtn.addEventListener('click', () => {
  const url = prompt('Pega el enlace (URL):', 'https://');
  if (url && url !== 'https://') execOnEditor('createLink', url);
});

/* Limpieza de contenido pegado desde Word/Outlook: conserva la estructura
   (negrilla, cursiva, listas, enlaces, tablas, imágenes, colores de texto
   y de fondo) pero descarta fuentes, tamaños y márgenes que traen esos
   correos para que el texto se vea uniforme con el diseño del buzón. */
const PASTE_ALLOWED_TAGS = new Set([
  'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'SPAN',
  'A', 'UL', 'OL', 'LI', 'BR', 'P', 'DIV',
  'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'IMG'
]);
const PASTE_KEEP_ATTRS = { A: ['href'], IMG: ['src', 'alt'] };

/* Word/Outlook suelen marcar negrilla, cursiva, subrayado y tachado con
   estilos en línea (p.ej. <span style="font-weight:bold">) en vez de
   <b>/<i>/<u>/<s>. Como más abajo se descartan todos los estilos, aquí se
   convierte ese formato a las etiquetas semánticas correspondientes antes
   de perderlo. */
function applySemanticFormatting(el){
  const style = el.style;
  if (!style || !el.firstChild) return;
  const weight = style.fontWeight;
  const wantsBold = weight === 'bold' || weight === 'bolder' || (weight && parseInt(weight, 10) >= 600);
  const wantsItalic = style.fontStyle === 'italic' || style.fontStyle === 'oblique';
  const decoration = style.textDecorationLine || style.textDecoration || '';
  const wantsUnderline = /underline/.test(decoration);
  const wantsStrike = /line-through/.test(decoration);

  [wantsBold && 'B', wantsItalic && 'EM', wantsUnderline && 'U', wantsStrike && 'S']
    .filter(Boolean)
    .forEach((tagName) => {
      const wrapper = document.createElement(tagName);
      while (el.firstChild) wrapper.appendChild(el.firstChild);
      el.appendChild(wrapper);
    });
}

/* Algunos correos usan atributos antiguos (<font color>, bgcolor=) en vez
   de CSS. Se normalizan a el.style para que el resto del código solo tenga
   que leer color/backgroundColor de un único lugar. */
function normalizeLegacyColorAttrs(el){
  if (el.tagName === 'FONT' && el.hasAttribute('color') && !el.style.color) {
    el.style.color = el.getAttribute('color');
  }
  if (el.hasAttribute('bgcolor') && !el.style.backgroundColor) {
    el.style.backgroundColor = el.getAttribute('bgcolor');
  }
}

/* Word suele aplicar el color de los títulos vía una clase CSS (p.ej.
   "MsoTitle") definida en un <style> del propio portapapeles, no como
   estilo en línea. Por eso hay que leer el color YA CALCULADO por el
   navegador (getComputedStyle) y no solo el atributo style. Se compara
   contra el color del padre para no marcar como "color propio" lo que en
   realidad es solo herencia (si no, todo el texto normal terminaría con
   un color explícito en vez de quedar uniforme con el diseño). Este
   recorrido se hace ANTES de limpiar nada, mientras el contenido sigue
   con sus clases/estilos originales intactos. */
function collectColors(root, map){
  const all = root.querySelectorAll('*');
  all.forEach((el) => {
    const own = getComputedStyle(el);
    const parentEl = el.parentElement;
    const parent = parentEl ? getComputedStyle(parentEl) : null;
    const props = [];
    if (parent && own.color && own.color !== parent.color) props.push(`color:${own.color}`);
    if (own.backgroundColor && own.backgroundColor !== 'rgba(0, 0, 0, 0)' && (!parent || own.backgroundColor !== parent.backgroundColor)) {
      props.push(`background-color:${own.backgroundColor}`);
    }
    if (props.length) map.set(el, props.join(';'));
  });
}

const TABLE_BORDER = '1px solid #C9C9C9';

function sanitizePastedNode(node, colorMap){
  let child = node.firstChild;
  while (child) {
    const next = child.nextSibling;
    if (child.nodeType === Node.ELEMENT_NODE) {
      applySemanticFormatting(child);
      normalizeLegacyColorAttrs(child);
      const colorStyle = colorMap.get(child) || '';
      const tag = child.tagName;
      const originalImgWidth = tag === 'IMG' ? parseInt(child.getAttribute('width'), 10) : NaN;
      if (!PASTE_ALLOWED_TAGS.has(tag)) {
        /* Desenvolver: si traía color de texto o de fondo, se conserva en
           un <span> antes de quitar la etiqueta, para no perderlo. Luego se
           mueven sus hijos al lugar de la etiqueta y se retoma el recorrido
           desde el primero de ellos para que también se les limpien los
           estilos (p.ej. un <b> dentro de un <span> de Word). */
        if (colorStyle && child.firstChild) {
          const span = document.createElement('SPAN');
          span.setAttribute('style', colorStyle);
          while (child.firstChild) span.appendChild(child.firstChild);
          child.appendChild(span);
        }
        const firstMoved = child.firstChild;
        while (child.firstChild) node.insertBefore(child.firstChild, child);
        node.removeChild(child);
        child = firstMoved || next;
        continue;
      }
      const keep = PASTE_KEEP_ATTRS[tag] || [];
      Array.from(child.attributes).forEach((attr) => {
        if (!keep.includes(attr.name)) child.removeAttribute(attr.name);
      });

      const extraStyles = [];
      if (colorStyle) extraStyles.push(colorStyle);
      if (tag === 'TABLE') extraStyles.push('border-collapse:collapse', `border:${TABLE_BORDER}`);
      if (tag === 'TD' || tag === 'TH') extraStyles.push(`border:${TABLE_BORDER}`, 'padding:6px 8px');
      if (tag === 'IMG') {
        /* Outlook (motor de Word) no respeta max-width en CSS, solo un
           ancho fijo en píxeles. Las imágenes deben adaptarse al ancho del
           contenedor del buzón, no al revés: si vienen con su tamaño
           original (p.ej. una captura de pantalla grande) se encogen para
           no ensanchar el contenedor. */
        const maxWidth = FRAME_INNER_WIDTH - CONTENT_PAD * 2;
        const width = Number.isFinite(originalImgWidth) && originalImgWidth > 0
          ? Math.min(originalImgWidth, maxWidth)
          : maxWidth;
        child.setAttribute('width', String(width));
        extraStyles.push(`width:${width}px`, 'height:auto');
      }
      if (extraStyles.length) child.setAttribute('style', extraStyles.join(';'));

      sanitizePastedNode(child, colorMap);
    } else if (child.nodeType !== Node.TEXT_NODE) {
      node.removeChild(child);
    }
    child = next;
  }
}

function sanitizePastedHtml(html){
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  /* Se inyectan temporalmente los <style> del portapapeles en el documento
     real para que getComputedStyle pueda resolver colores definidos por
     clase (p.ej. estilos de título de Word), y luego se retiran. */
  const injectedStyles = Array.from(parsed.querySelectorAll('style')).map((styleTag) => {
    const clone = styleTag.cloneNode(true);
    document.head.appendChild(clone);
    return clone;
  });

  const container = document.createElement('div');
  container.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden;';
  container.innerHTML = parsed.body.innerHTML;
  document.body.appendChild(container);

  const colorMap = new Map();
  collectColors(container, colorMap);
  sanitizePastedNode(container, colorMap);
  const result = container.innerHTML;

  document.body.removeChild(container);
  injectedStyles.forEach((styleTag) => styleTag.remove());
  return result;
}

buzonTexto.addEventListener('paste', (e) => {
  e.preventDefault();
  const clipboard = e.clipboardData || window.clipboardData;
  const html = clipboard.getData('text/html');
  const insertHtml = html
    ? sanitizePastedHtml(html)
    : escapeHtml(clipboard.getData('text/plain')).replace(/\n/g, '<br>');
  document.execCommand('insertHTML', false, insertHtml);
});

/* Tabla activa para el control de ancho */
let activeTable = null;

function findTableFromSelection(){
  const sel = window.getSelection();
  if (!sel || !sel.anchorNode) return null;
  let node = sel.anchorNode;
  if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
  const table = node && node.closest ? node.closest('table') : null;
  return table && buzonTexto.contains(table) ? table : null;
}

function clearInlineWidth(el){
  if (!el || !el.style) return;
  el.style.removeProperty('width');
  el.style.removeProperty('max-width');
  el.style.removeProperty('margin-left');
  el.style.removeProperty('margin-right');
  if (el.hasAttribute && el.hasAttribute('width')) el.removeAttribute('width');
}

/* Las tablas pegadas de Outlook/Word suelen traer anchos fijos (en pt o px)
   en la tabla y en los contenedores que la envuelven; hay que limpiarlos
   para que el control deslizante pueda mandar sobre el ancho real. */
function prepareTableForResize(table){
  clearInlineWidth(table);
  table.querySelectorAll('col').forEach((col) => clearInlineWidth(col));
  let parent = table.parentElement;
  while (parent && parent !== buzonTexto) {
    clearInlineWidth(parent);
    parent = parent.parentElement;
  }
}

function applyTableWidth(table, percent){
  prepareTableForResize(table);
  table.style.width = percent + '%';
}

buzonTexto.addEventListener('click', (e) => {
  const table = e.target.closest ? e.target.closest('table') : null;
  if (table && buzonTexto.contains(table)) {
    activeTable = table;
    prepareTableForResize(table);
    const width = parseInt(table.style.width, 10);
    buzonTableWidth.value = Number.isFinite(width) ? width : 100;
    buzonTableWidthValue.textContent = buzonTableWidth.value + '%';
    applyTableWidth(table, buzonTableWidth.value);
  }
});

buzonTableWidth.addEventListener('input', () => {
  buzonTableWidthValue.textContent = buzonTableWidth.value + '%';
  const table = activeTable || findTableFromSelection() || buzonTexto.querySelector('table');
  if (table) {
    activeTable = table;
    applyTableWidth(table, buzonTableWidth.value);
  }
});

/* ============ LISTA DE CONTENIDOS ============ */

function resetForm(){
  editingId = null;
  buzonContenido.value = '';
  buzonTitulo.value = '';
  buzonTexto.innerHTML = '';
  buzonSaveBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Agregar contenido';
}

function renderList(){
  const items = getItems();
  buzonListCount.textContent = `(${items.length})`;
  buzonItemsList.innerHTML = '';

  if (!items.length) {
    buzonItemsList.innerHTML = '<li class="buzon-items-empty">Aún no has agregado contenidos. Diligencia el formulario y presiona "Agregar contenido".</li>';
    return;
  }

  items.forEach((item, index) => {
    const li = document.createElement('li');
    li.className = 'buzon-item-row' + (item.id === editingId ? ' is-editing' : '');
    li.innerHTML = `
      <div class="buzon-item-pos">${index + 1}</div>
      <div class="buzon-item-info">
        <h4>${escapeHtml(item.titulo || '(Sin título)')}</h4>
        <span>${escapeHtml(categoriaNombre(item.contenido))}</span>
      </div>
      <div class="buzon-item-actions">
        <button type="button" data-action="up" data-id="${item.id}" title="Subir" ${index === 0 ? 'disabled' : ''}><i class="fa-solid fa-arrow-up"></i></button>
        <button type="button" data-action="down" data-id="${item.id}" title="Bajar" ${index === items.length - 1 ? 'disabled' : ''}><i class="fa-solid fa-arrow-down"></i></button>
        <button type="button" data-action="edit" data-id="${item.id}" title="Editar"><i class="fa-solid fa-pen"></i></button>
        <button type="button" data-action="delete" data-id="${item.id}" title="Eliminar"><i class="fa-solid fa-xmark"></i></button>
      </div>
    `;
    buzonItemsList.appendChild(li);
  });
}

buzonItemsList.addEventListener('click', (e) => {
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
    if (!confirm('¿Eliminar este contenido?')) return;
    items.splice(index, 1);
    saveItems(items);
    if (editingId === id) resetForm();
  } else if (action === 'edit') {
    const item = items[index];
    editingId = item.id;
    buzonContenido.value = item.contenido || '';
    buzonTitulo.value = item.titulo || '';
    buzonTexto.innerHTML = item.texto || '';
    buzonSaveBtn.innerHTML = '<i class="fa-solid fa-check"></i> Actualizar contenido';
  }

  renderList();
  renderSteps();
});

buzonModalForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const titulo = buzonTitulo.value.trim();
  const texto = buzonTexto.innerHTML.trim();
  const contenido = buzonContenido.value;

  if (!contenido && !titulo && !texto) {
    alert('Diligencia al menos la categoría, el título o el texto.');
    return;
  }

  const items = getItems();

  if (editingId) {
    const index = items.findIndex((item) => item.id === editingId);
    if (index !== -1) items[index] = { ...items[index], contenido, titulo, texto };
  } else {
    items.push({ id: String(Date.now()), contenido, titulo, texto });
  }

  saveItems(items);
  resetForm();
  renderList();
  renderSteps();
});

/* ============ PASOS / BASURA ============ */

function renderSteps(){
  const hasItems = getItems().length > 0;
  document.querySelectorAll('.buzon-step').forEach((el) => {
    el.classList.toggle('is-active', el.dataset.step === '1' ? hasItems : false);
  });
}

if (buzonStepTrash) buzonStepTrash.addEventListener('click', () => {
  if (!confirm('¿Vaciar todo el buzón de contenidos?')) return;
  saveItems([]);
  resetForm();
  renderList();
  renderSteps();
});

/* ============ VISTA PREVIA (BUZÓN) ============ */

/* Anchos fijos en px (no %) para que Outlook/Word no reajuste el
   contenedor completo al hacer zoom o cambiar el tamaño de la ventana. */
const FRAME_WIDTH = 750;
const FRAME_BORDER = 2;
const FRAME_INNER_WIDTH = FRAME_WIDTH - FRAME_BORDER * 2;
const CABEZOTE_PAD = 16;
const CABEZOTE_IMG_WIDTH = FRAME_INNER_WIDTH - CABEZOTE_PAD * 2;
const CONTENT_PAD = 24;
const CONTENT_IMG_WIDTH = Math.round((FRAME_INNER_WIDTH - CONTENT_PAD * 2) * 0.85);
const PIE_IMG_WIDTH = FRAME_INNER_WIDTH;

const STYLE_FRAME = `width:${FRAME_WIDTH}px;box-sizing:border-box;border:${FRAME_BORDER}px solid #C9C9C9;border-radius:20px;overflow:hidden;background:#ffffff;font-family:Arial,sans-serif;`;
const STYLE_IMG = `width:${PIE_IMG_WIDTH}px;display:block;border:0;border-radius:16px;`;
const STYLE_CABEZOTE_WRAP = 'padding:16px 16px 4px;';
const STYLE_CABEZOTE_IMG = `width:${CABEZOTE_IMG_WIDTH}px;display:block;border:0;border-radius:16px;`;
const STYLE_ITEM = 'padding:22px 0;';
const STYLE_IMG_WRAP = 'padding:0 24px;';
const STYLE_IMG_CONTENT = `width:${CONTENT_IMG_WIDTH}px;display:block;margin:0 auto;border:0;`;
const STYLE_TEXT = 'padding:0 24px;';
const STYLE_H3 = 'font-size:16px;font-weight:800;color:#E31C82;margin:16px 0;font-family:Arial,sans-serif;text-align:center;';
const STYLE_BODY = 'font-size:13px;color:#3d3d3d;line-height:1.6;font-family:Arial,sans-serif;text-align:justify;';
const STYLE_HR = 'border:none;border-top:1px solid #C9C9C9;margin:4px 24px;';
const STYLE_HR_INNER = 'border:none;border-top:1px solid #C9C9C9;margin:22px 0;';
const STYLE_CONTACT_WRAP = 'padding:24px 24px 20px;text-align:center;font-family:Arial,sans-serif;font-size:13px;color:#3d3d3d;line-height:1.6;';
const STYLE_CONTACT_EMAIL = 'color:#E31C82;font-weight:700;';

function prepareBodyHtml(html){
  const wrapper = document.createElement('div');
  wrapper.innerHTML = html;
  wrapper.querySelectorAll('table').forEach((table) => {
    table.style.textAlign = 'left';
    table.style.marginBottom = '14px';
  });
  /* Outlook/Word ignoran el text-align heredado del contenedor al pegar;
     hay que fijarlo en cada bloque de texto para que quede justificado. */
  wrapper.querySelectorAll('p, div, li, ul, ol').forEach((el) => {
    if (el.closest('table')) return;
    el.style.textAlign = 'justify';
  });
  Array.from(wrapper.children).forEach((el) => {
    if (el.tagName === 'P' || el.tagName === 'DIV' || el.tagName === 'UL' || el.tagName === 'OL') {
      el.style.marginTop = '0';
      el.style.marginBottom = '14px';
    }
  });
  /* Outlook (motor de Word) a veces solo respeta el shorthand "background"
     y no "background-color" para el resaltado de texto; se duplica para
     que el pintado hecho en el editor sí se pegue. */
  wrapper.querySelectorAll('[style*="background-color"]').forEach((el) => {
    if (el.style.backgroundColor) el.style.background = el.style.backgroundColor;
  });
  return wrapper.innerHTML;
}

function groupItems(items){
  const order = [];
  const groups = new Map();
  items.forEach((item) => {
    const key = item.contenido || `__sin_categoria_${item.id}`;
    if (!groups.has(key)) {
      groups.set(key, []);
      order.push(key);
    }
    groups.get(key).push(item);
  });
  return order.map((key) => groups.get(key));
}

function renderPreview(){
  const items = getItems();
  const groups = groupItems(items);

  let html = `<div class="buzon-preview-frame" style="${STYLE_FRAME}">`;
  html += `<div style="${STYLE_CABEZOTE_WRAP}"><img style="${STYLE_CABEZOTE_IMG}" width="${CABEZOTE_IMG_WIDTH}" src="${CABEZOTE_SRC}" alt="Cabezote"></div>`;

  groups.forEach((group, groupIndex) => {
    if (groupIndex > 0) html += `<hr style="${STYLE_HR}">`;
    const first = group[0];
    html += `<div style="${STYLE_ITEM}">`;
    if (first.contenido) html += `<div style="${STYLE_IMG_WRAP}"><img style="${STYLE_IMG_CONTENT}" width="${CONTENT_IMG_WIDTH}" src="recursos/Contenidos/${escapeHtml(first.contenido)}" alt="${escapeHtml(categoriaNombre(first.contenido))}"></div>`;

    const blocks = [];
    group.forEach((item) => {
      /* Se usa <div> y no <h3>: Outlook (motor de Word) aplica su propio
         estilo de encabezado a <h1>-<h6> y pisa el color en línea, así que
         el título perdía su color rosa al pegarlo. */
      if (item.titulo) blocks.push(`<div style="${STYLE_H3}">${escapeHtml(item.titulo)}</div>`);
      if (item.texto) blocks.push(`<div style="${STYLE_BODY}">${prepareBodyHtml(item.texto)}</div>`);
    });

    html += `<div style="${STYLE_TEXT}">`;
    html += blocks.map((block, i) => (i > 0 ? `<hr style="${STYLE_HR_INNER}">` : '') + block).join('');
    html += '</div></div>';
  });

  if (groups.length) html += `<hr style="${STYLE_HR}">`;
  html += `<div style="${STYLE_CONTACT_WRAP}">Si tienes inquietudes, escríbenos al buzón<br><span style="${STYLE_CONTACT_EMAIL}">GestionContenidosEmpresariales@comfama.com.co</span></div>`;
  html += `<img style="${STYLE_IMG}" width="${PIE_IMG_WIDTH}" src="${PIE_SRC}" alt="Pie de página">`;
  html += '</div>';

  buzonPreview.innerHTML = `<div class="buzon-preview-scale-outer">${html}</div>`;
  fitPreviewScale();
  /* Las imágenes (cabezote, categorías, pie) aún no han cargado en este
     punto, así que la altura medida arriba puede quedar corta y el buzón
     se ve cortado hasta recargar la página. Se vuelve a ajustar apenas
     cada imagen termina de cargar, sin esperar un refresh manual. */
  Array.from(buzonPreview.querySelectorAll('img')).forEach((img) => {
    if (img.complete) return;
    img.addEventListener('load', fitPreviewScale, { once: true });
    img.addEventListener('error', fitPreviewScale, { once: true });
  });
}

/* El buzón tiene un ancho fijo (para que Outlook no lo reescale al hacer
   zoom o cambiar el tamaño de ventana), así que aquí solo lo "encogemos"
   visualmente con transform:scale para que quepa sin scroll lateral en el
   visualizador. El HTML que se copia/descarga usa el frame sin este
   transform, así que el tamaño real pegado en Outlook no cambia. */
function fitPreviewScale(){
  const outer = buzonPreview.querySelector('.buzon-preview-scale-outer');
  const frame = buzonPreview.querySelector('.buzon-preview-frame');
  if (!outer || !frame) return;

  const computed = getComputedStyle(buzonPreview);
  const paddingX = parseFloat(computed.paddingLeft) + parseFloat(computed.paddingRight);
  const availableWidth = buzonPreview.clientWidth - paddingX;
  const scale = availableWidth > 0 ? Math.min(1, availableWidth / FRAME_WIDTH) : 1;
  const naturalHeight = frame.offsetHeight;

  frame.style.transformOrigin = 'top left';
  frame.style.transform = `scale(${scale})`;
  outer.style.width = (FRAME_WIDTH * scale) + 'px';
  outer.style.height = (naturalHeight * scale) + 'px';
}

window.addEventListener('resize', () => {
  if (!buzonBuzonView.hidden) fitPreviewScale();
});

/* ============ COPIAR / DESCARGAR ============ */

function getEmbeddedSrc(originalSrc){
  if (!originalSrc || originalSrc.startsWith('data:') || originalSrc.startsWith('http')) return originalSrc;
  const filename = decodeURIComponent(originalSrc.split('/').pop());
  const registry = window.BUZON_IMAGENES || {};
  return registry[filename] || originalSrc;
}

/* Convierte "rgb(a, b, c)" (formato de getComputedStyle) a "#RRGGBB".
   Devuelve null si el color es totalmente transparente. */
function toHexColor(cssColor){
  const m = cssColor && cssColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (!m) return cssColor || null;
  if (m[4] !== undefined && parseFloat(m[4]) === 0) return null;
  return '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0').toUpperCase()).join('');
}

/* Al pegar en Outlook, el motor de Word suele DESCARTAR los estilos CSS en
   línea (por eso el color del título, el subrayado y el resaltado se
   perdían y todo quedaba con el formato por defecto) pero SÍ conserva las
   etiquetas HTML clásicas: <b>, <i>, <u>, <s> y <font color>. Este paso
   recorre la vista previa y duplica cada formato en esas etiquetas legadas,
   además de fijar los estilos heredados (fuente, tamaño, color, alineación)
   directamente en cada bloque de texto para no depender de la herencia,
   que Word también rompe al pegar. Se leen los estilos YA CALCULADOS del
   frame original (el clon no está en el DOM, así que getComputedStyle no
   funcionaría sobre él). */
function makeOutlookProof(frame, clone){
  const originals = [frame, ...frame.querySelectorAll('*')];
  const clones = [clone, ...clone.querySelectorAll('*')];
  const SKIP_TAGS = new Set(['IMG', 'BR', 'HR', 'TABLE', 'THEAD', 'TBODY', 'TR', 'COL', 'COLGROUP']);

  originals.forEach((orig, i) => {
    const el = clones[i];
    if (!el || SKIP_TAGS.has(el.tagName)) return;

    const hasDirectText = Array.from(orig.childNodes)
      .some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
    if (!hasDirectText) return;

    const cs = getComputedStyle(orig);

    /* Estilos base explícitos en cada elemento con texto, para que no
       dependan de la herencia del contenedor. */
    el.style.fontFamily = 'Arial, sans-serif';
    el.style.fontSize = cs.fontSize;
    el.style.lineHeight = cs.lineHeight === 'normal' ? '1.6' : cs.lineHeight;
    if (cs.textAlign && cs.textAlign !== 'start') el.style.textAlign = cs.textAlign;

    const bgColor = toHexColor(cs.backgroundColor);
    if (bgColor && el.tagName !== 'TD' && el.tagName !== 'TH' && bgColor !== '#FFFFFF') {
      el.style.backgroundColor = bgColor;
      el.style.background = bgColor;
    }

    const isBold = parseInt(cs.fontWeight, 10) >= 600 || cs.fontWeight === 'bold' || cs.fontWeight === 'bolder';
    const inBoldTag = el.tagName === 'B' || el.tagName === 'STRONG' || !!orig.parentElement.closest('b,strong');
    /* Sin esto, Word puede "contagiar" la negrilla del título o de otro
       bloque a todo el texto pegado. */
    el.style.fontWeight = isBold ? 'bold' : 'normal';

    const isItalic = cs.fontStyle === 'italic' || cs.fontStyle === 'oblique';
    const inItalicTag = el.tagName === 'I' || el.tagName === 'EM' || !!orig.parentElement.closest('i,em');
    const decoration = cs.textDecorationLine || cs.textDecoration || '';
    const isUnderline = /underline/.test(decoration);
    const inUnderlineTag = el.tagName === 'U' || el.tagName === 'A' || !!orig.parentElement.closest('u,a');
    const isStrike = /line-through/.test(decoration);
    const inStrikeTag = el.tagName === 'S' || el.tagName === 'STRIKE' || !!orig.parentElement.closest('s,strike');
    const color = toHexColor(cs.color);

    /* Se envuelve el contenido en las etiquetas legadas, de adentro hacia
       afuera: <font color> pegado al texto y los formatos alrededor. */
    const wrappers = [];
    if (color) {
      const font = document.createElement('font');
      font.setAttribute('color', color);
      font.style.color = color;
      wrappers.push(font);
    }
    if (isBold && !inBoldTag && el.tagName !== 'B' && el.tagName !== 'STRONG') wrappers.push(document.createElement('b'));
    if (isItalic && !inItalicTag) wrappers.push(document.createElement('i'));
    if (isUnderline && !inUnderlineTag) wrappers.push(document.createElement('u'));
    if (isStrike && !inStrikeTag) wrappers.push(document.createElement('s'));

    wrappers.forEach((wrapper) => {
      while (el.firstChild) wrapper.appendChild(el.firstChild);
      el.appendChild(wrapper);
    });
  });
}

function buildEmbeddedHtml(){
  const frame = buzonPreview.querySelector('.buzon-preview-frame');
  const clone = frame.cloneNode(true);
  clone.style.transform = '';
  clone.style.transformOrigin = '';
  makeOutlookProof(frame, clone);
  clone.querySelectorAll('img').forEach((img) => {
    img.setAttribute('src', getEmbeddedSrc(img.getAttribute('src')));
  });
  /* Outlook renderiza con el motor de Word: ignora el ancho fijo en <div>
     pero sí respeta el ancho de <table>/<td>, así que el contenedor debe
     ir envuelto en una tabla para que no se expanda con la ventana o el zoom. */
  return `<table role="presentation" width="${FRAME_WIDTH}" cellpadding="0" cellspacing="0" border="0" style="width:${FRAME_WIDTH}px;max-width:${FRAME_WIDTH}px;border-collapse:collapse;"><tr><td style="width:${FRAME_WIDTH}px;">${clone.outerHTML}</td></tr></table>`;
}

function flashButton(btn, html){
  const original = btn.innerHTML;
  btn.classList.add('copied');
  btn.innerHTML = html;
  setTimeout(() => {
    btn.classList.remove('copied');
    btn.innerHTML = original;
  }, 2200);
}

/* Copia seleccionando un nodo real del DOM y ejecutando el comando de
   copiado del navegador, igual que si el usuario seleccionara con el mouse
   y presionara Ctrl+C. Se usa este camino y NO navigator.clipboard.write
   porque la API asíncrona pasa el HTML por un sanitizador del navegador
   que altera/descarta estilos en línea, y Outlook terminaba pegando el
   texto sin colores ni resaltados. */
function copyHtmlViaSelection(html){
  const host = document.createElement('div');
  /* Debe estar renderizado (no display:none) para poder seleccionarlo;
     se saca de la vista y se evita que mueva el scroll. */
  host.style.cssText = 'position:fixed;left:-99999px;top:0;opacity:0;pointer-events:none;';
  host.setAttribute('contenteditable', 'true');
  host.innerHTML = html;
  document.body.appendChild(host);

  const selection = window.getSelection();
  const previousRanges = [];
  for (let i = 0; i < selection.rangeCount; i++) previousRanges.push(selection.getRangeAt(i));

  const range = document.createRange();
  range.selectNodeContents(host);
  selection.removeAllRanges();
  selection.addRange(range);

  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (err) {
    ok = false;
  }

  selection.removeAllRanges();
  previousRanges.forEach((r) => selection.addRange(r));
  document.body.removeChild(host);
  return ok;
}

buzonPreviewCopy.addEventListener('click', async () => {
  if (!getItems().length) {
    alert('Agrega al menos un contenido antes de copiar el buzón.');
    return;
  }
  const html = buildEmbeddedHtml();
  if (copyHtmlViaSelection(html)) {
    flashButton(buzonPreviewCopy, '<i class="fa-solid fa-check"></i> Buzón copiado');
    return;
  }
  /* Respaldo con la API asíncrona por si execCommand deja de existir. */
  try {
    const text = buzonPreview.innerText;
    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' })
      })]);
    } else {
      await navigator.clipboard.writeText(text);
    }
    flashButton(buzonPreviewCopy, '<i class="fa-solid fa-check"></i> Buzón copiado');
  } catch (err) {
    alert('No se pudo copiar automáticamente. Selecciona el contenido de la vista previa y copia con Ctrl+C.');
  }
});

buzonDownloadBtn.addEventListener('click', () => {
  if (!getItems().length) {
    alert('Agrega al menos un contenido antes de descargar el buzón.');
    return;
  }
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Buzón de contenidos</title></head><body style="margin:0;padding:20px;background:#f5f5f5;">${buildEmbeddedHtml()}</body></html>`;
  const blob = new Blob([html], { type: 'text/html' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'buzon-de-contenidos.html';
  link.click();
  URL.revokeObjectURL(link.href);
});

if (buzonColorCopy) buzonColorCopy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('e71d73');
    flashButton(buzonColorCopy, '<span class="buzon-color-swatch"></span><span>Color copiado</span>');
  } catch (err) {
    alert('No se pudo copiar automáticamente. Copia el color manualmente: e71d73');
  }
});

/* ============ DESTINATARIOS ============ */

buzonDestList.addEventListener('input', () => {
  localStorage.setItem(DEST_KEY, buzonDestList.value);
});

buzonDestCopy.addEventListener('click', async () => {
  const value = buzonDestList.value.trim();
  if (!value) {
    alert('Escribe primero los correos de los destinatarios.');
    return;
  }
  try {
    await navigator.clipboard.writeText(value);
    flashButton(buzonDestCopy, '<i class="fa-solid fa-check"></i> Destinatarios copiados');
  } catch (err) {
    alert('No se pudo copiar automáticamente. Selecciona el texto y copia con Ctrl+C.');
  }
});

/* ============ PLANTILLA ============ */

const PLANTILLA_KEY = 'buzonDeContenidosPlantilla';

function renderPlantillaSelection(){
  const selected = localStorage.getItem(PLANTILLA_KEY) || 'martes';
  buzonPlantillaRow.querySelectorAll('.buzon-plantilla-card').forEach((card) => {
    card.classList.toggle('is-selected', card.dataset.plantilla === selected);
  });
}

buzonPlantillaRow.addEventListener('click', (e) => {
  const card = e.target.closest('.buzon-plantilla-card');
  if (!card) return;
  localStorage.setItem(PLANTILLA_KEY, card.dataset.plantilla);
  renderPlantillaSelection();
});

/* ============ TOUR DE AYUDA ============ */
/* Motor compartido en shared/tour.js. El botón de información muestra
   pasos distintos según qué contenedor esté visible (portada, paso 1 o
   paso 2), evaluado cada vez que se abre el tour. */

const INFO_TOUR_STEPS = [
  {
    selector: '.buzon-info h1',
    title: 'Buzón de Contenidos',
    text: 'Aquí armas el boletín semanal de contenidos para compartir con los asesores.'
  },
  {
    selector: '.buzon-step[data-step="1"]',
    title: 'Agregar datos',
    text: 'Agrega la categoría, el título y el texto de cada contenido que quieras incluir en el buzón.'
  },
  {
    selector: '.buzon-step[data-step="2"]',
    title: 'Ver buzón',
    text: 'Visualiza el buzón ya armado, elige la plantilla y cópialo listo para pegar en Outlook.'
  },
  {
    selector: '.buzon-step[data-step="3"]',
    title: 'Contactos',
    text: 'Abre el listado de contactos a los que se les envía el buzón.'
  },
  {
    selector: '#buzonStepTrash',
    title: 'Vaciar buzón',
    text: 'Vacía el buzón de contenidos y vuelve a empezar desde el primer paso.'
  },
  {
    selector: '.page-back-btn',
    title: 'Volver',
    text: 'Regresa a la página de Operatividad.'
  }
];

const FORM_TOUR_STEPS = [
  {
    selector: '.buzon-form-row',
    title: 'Categoría y título',
    text: 'Elige la categoría del contenido y escribe un título llamativo para el correo.'
  },
  {
    selector: '.buzon-modal-field-grow',
    title: 'Texto del contenido',
    text: 'Escribe o pega el texto del correo. Puedes usar negrilla, colores, listas y tablas con la barra de herramientas.'
  },
  {
    selector: '#buzonSaveBtn',
    title: 'Agregar contenido',
    text: 'Guarda este contenido en la lista; puedes agregar varios antes de pasar a ver el buzón.'
  },
  {
    selector: '.buzon-list-panel',
    title: 'Contenidos agregados',
    text: 'Aquí se acumulan los contenidos que vas agregando: puedes reordenarlos, editarlos o eliminarlos.'
  }
];

const BUZON_TOUR_STEPS = [
  {
    selector: '.buzon-plantilla-row',
    title: 'Selecciona la plantilla',
    text: 'Elige la plantilla del boletín: Martes, Jueves o Extraordinario.'
  },
  {
    selector: '.buzon-actions-row',
    title: 'Listo para enviar',
    text: 'Copia el buzón listo para pegar en Outlook, o descárgalo como archivo.'
  },
  {
    selector: '.buzon-preview-card',
    title: 'Visualizador',
    text: 'Aquí ves el buzón armado tal como quedará. Si Outlook no pega los colores del título, usa el botón para copiarlo manualmente.'
  }
];

initPageTour(() => {
  if (!buzonFormView.hidden) return FORM_TOUR_STEPS;
  if (!buzonBuzonView.hidden) return BUZON_TOUR_STEPS;
  return INFO_TOUR_STEPS;
});

/* ============ INICIO ============ */

renderPlantillaSelection();
renderSteps();
