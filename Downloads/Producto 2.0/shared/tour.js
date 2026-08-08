/* Motor genérico del tour de ayuda ("coach marks"). Cada página lo usa así:
   initPageTour([
     { selector: '.mi-seccion', title: 'Título', text: 'Explicación breve.' },
     ...
   ]);
   También acepta una función en vez de un arreglo fijo, útil cuando la
   página tiene varias vistas/contenedores y cada uno necesita su propio
   recorrido (la función se evalúa cada vez que se abre el tour, así
   siempre refleja qué contenedor está visible en ese momento):
   initPageTour(() => (vistaActiva === 'x' ? pasosX : pasosY));

   Arma el botón de información y el overlay por JS, así cada página solo
   necesita incluir este archivo + shared/tour.css y llamar a la función. */
function initPageTour(stepsInput){
  if (!stepsInput) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'page-tour-btn';
  btn.setAttribute('aria-label', 'Ver información de esta página');
  btn.innerHTML = '<i class="fa-solid fa-info"></i>';
  document.body.appendChild(btn);

  const overlay = document.createElement('div');
  overlay.className = 'page-tour-overlay';
  overlay.hidden = true;
  overlay.innerHTML = `
    <button type="button" class="page-tour-close" aria-label="Cerrar"><i class="fa-solid fa-xmark"></i></button>
    <div class="page-tour-card">
      <div class="page-tour-card-head">
        <span class="page-tour-card-num">1</span>
        <span class="page-tour-card-title"></span>
      </div>
      <p class="page-tour-card-text"></p>
      <div class="page-tour-card-foot">
        <div class="page-tour-dots"></div>
        <div class="page-tour-nav">
          <button type="button" class="page-tour-prev">Anterior</button>
          <button type="button" class="page-tour-next">Siguiente</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  /* El resaltado real NO se hace elevando el z-index del elemento original
     (algunas páginas tienen ancestros que crean su propio contexto de
     apilamiento —p.ej. una animación de entrada— y lo dejan atrapado por
     debajo del overlay sin importar el z-index). En vez de eso se muestra
     una COPIA visual del elemento, fijada por JS sobre las coordenadas
     reales del original, no interactiva (pointer-events:none), que sí
     queda garantizada por encima del overlay al ser un hijo directo suyo. */
  const backdrop = document.createElement('div');
  backdrop.className = 'page-tour-backdrop';
  overlay.appendChild(backdrop);

  let clone = null;

  const card = overlay.querySelector('.page-tour-card');
  const closeBtn = overlay.querySelector('.page-tour-close');
  const numEl = overlay.querySelector('.page-tour-card-num');
  const titleEl = overlay.querySelector('.page-tour-card-title');
  const textEl = overlay.querySelector('.page-tour-card-text');
  const dotsEl = overlay.querySelector('.page-tour-dots');
  const prevBtn = overlay.querySelector('.page-tour-prev');
  const nextBtn = overlay.querySelector('.page-tour-next');

  let steps = [];
  let index = 0;
  let target = null;

  function resolveSteps(){
    return typeof stepsInput === 'function' ? (stepsInput() || []) : stepsInput;
  }

  function stripIds(el){
    el.removeAttribute('id');
    el.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  }

  function clearTarget(){
    target = null;
    if (clone) { clone.remove(); clone = null; }
    backdrop.classList.remove('is-visible');
  }

  function syncClonePosition(){
    if (!target || !clone) return;
    const rect = target.getBoundingClientRect();
    clone.style.top = rect.top + 'px';
    clone.style.left = rect.left + 'px';
    clone.style.width = rect.width + 'px';
    clone.style.height = rect.height + 'px';
  }

  function positionBackdrop(){
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const isHeading = target.tagName === 'H1' || target.tagName === 'H2';
    const padX = isHeading ? 14 : 10;
    const padY = 10;

    backdrop.style.borderRadius = isHeading ? '16px' : '22px';
    backdrop.style.top = (rect.top - padY) + 'px';
    backdrop.style.left = (rect.left - padX) + 'px';
    backdrop.style.width = (rect.width + padX * 2) + 'px';
    backdrop.style.height = (rect.height + padY * 2) + 'px';
  }

  function positionCard(){
    if (!target) return;
    positionBackdrop();
    syncClonePosition();
    const margin = 16;
    const gap = 24;
    const targetRect = target.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();

    let top = targetRect.bottom + gap;
    if (top + cardRect.height > window.innerHeight - margin) {
      top = targetRect.top - gap - cardRect.height;
    }
    top = Math.max(margin, Math.min(top, window.innerHeight - cardRect.height - margin));

    let left = targetRect.left + targetRect.width / 2 - cardRect.width / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - cardRect.width - margin));

    card.style.top = top + 'px';
    card.style.left = left + 'px';
  }

  function renderStep(){
    const step = steps[index];
    clearTarget();
    target = document.querySelector(step.selector);

    if (target) {
      clone = target.cloneNode(true);
      stripIds(clone);
      clone.className = target.className + ' page-tour-target-clone';
      overlay.appendChild(clone);
    }

    numEl.textContent = String(index + 1);
    titleEl.textContent = step.title;
    textEl.textContent = step.text;
    prevBtn.disabled = index === 0;
    nextBtn.textContent = index === steps.length - 1 ? 'Entendido' : 'Siguiente';

    dotsEl.innerHTML = '';
    steps.forEach((_, i) => {
      const dot = document.createElement('span');
      dot.className = i === index ? 'is-active' : '';
      dotsEl.appendChild(dot);
    });

    card.classList.remove('is-visible');
    requestAnimationFrame(() => {
      positionCard();
      requestAnimationFrame(() => {
        card.classList.add('is-visible');
        if (target) backdrop.classList.add('is-visible');
      });
    });
  }

  function open(){
    steps = resolveSteps();
    if (!steps.length) return;
    index = 0;
    overlay.hidden = false;
    requestAnimationFrame(() => overlay.classList.add('is-visible'));
    renderStep();
    window.addEventListener('resize', positionCard);
  }

  function close(){
    overlay.classList.remove('is-visible');
    card.classList.remove('is-visible');
    clearTarget();
    window.removeEventListener('resize', positionCard);
    setTimeout(() => { overlay.hidden = true; }, 300);
  }

  btn.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !overlay.hidden) close();
  });
  nextBtn.addEventListener('click', () => {
    if (index === steps.length - 1) { close(); return; }
    index += 1;
    renderStep();
  });
  prevBtn.addEventListener('click', () => {
    if (index === 0) return;
    index -= 1;
    renderStep();
  });
}
