const buzonForm = document.getElementById('buzonForm');
const buzonList = document.getElementById('buzonList');
const buzonEmpty = document.getElementById('buzonEmpty');
const buzonCount = document.getElementById('buzonCount');
const buzonCopyBtn = document.getElementById('buzonCopyBtn');

const STORAGE_KEY = 'buzonDeContenidos';
let items = [];

function loadItems(){
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    items = raw ? JSON.parse(raw) : [];
  } catch (err) {
    items = [];
  }
}

function saveItems(){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function formatDate(value){
  if (!value) return '';
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

function renderItems(){
  if (!buzonList || !buzonCount || !buzonEmpty) return;
  buzonList.querySelectorAll('.buzon-item').forEach((el) => el.remove());
  buzonCount.textContent = `(${items.length})`;
  buzonEmpty.style.display = items.length ? 'none' : 'block';

  items.forEach((item, index) => {
    const li = document.createElement('li');
    li.className = 'buzon-item';

    const meta = [item.categoria, formatDate(item.fecha)].filter(Boolean).join(' · ');

    li.innerHTML = `
      <button type="button" class="buzon-item-remove" data-index="${index}" aria-label="Eliminar"><i class="fa-solid fa-xmark"></i></button>
      <h4>${item.nombre}</h4>
      ${meta ? `<span class="buzon-item-meta">${meta}</span>` : ''}
      ${item.descripcion ? `<p>${item.descripcion}</p>` : ''}
      ${item.enlace ? `<a href="${item.enlace}" target="_blank" rel="noopener">${item.enlace}</a>` : ''}
    `;
    buzonList.appendChild(li);
  });
}

if (buzonForm) {
  loadItems();
  renderItems();

  buzonForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const nombre = document.getElementById('contenidoNombre').value.trim();
    const categoria = document.getElementById('contenidoCategoria').value.trim();
    const fecha = document.getElementById('contenidoFecha').value;
    const descripcion = document.getElementById('contenidoDescripcion').value.trim();
    const enlace = document.getElementById('contenidoEnlace').value.trim();

    if (!nombre) return;

    items.unshift({ nombre, categoria, fecha, descripcion, enlace });
    saveItems();
    renderItems();
    buzonForm.reset();
  });

  if (buzonList) buzonList.addEventListener('click', (e) => {
    const btn = e.target.closest('.buzon-item-remove');
    if (!btn) return;
    const index = Number(btn.dataset.index);
    items.splice(index, 1);
    saveItems();
    renderItems();
  });

  if (buzonCopyBtn) buzonCopyBtn.addEventListener('click', async () => {
    if (!items.length) return;
    const text = items.map((item) => {
      const meta = [item.categoria, formatDate(item.fecha)].filter(Boolean).join(' · ');
      return [
        item.nombre,
        meta,
        item.descripcion,
        item.enlace
      ].filter(Boolean).join('\n');
    }).join('\n\n');

    try {
      await navigator.clipboard.writeText(text);
      buzonCopyBtn.classList.add('copied');
      buzonCopyBtn.innerHTML = '<i class="fa-solid fa-check"></i> Copiado';
      setTimeout(() => {
        buzonCopyBtn.classList.remove('copied');
        buzonCopyBtn.innerHTML = '<i class="fa-solid fa-copy"></i> Copiar';
      }, 1800);
    } catch (err) {
      alert('No se pudo copiar automáticamente. Copia el texto manualmente.');
    }
  });
}
