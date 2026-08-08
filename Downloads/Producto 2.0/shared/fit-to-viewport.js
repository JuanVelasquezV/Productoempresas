/* Encoge (nunca recorta ni fuerza scroll) el contenido de una página
   cuando no cabe en el espacio disponible: mismo principio que ya usa
   general.js para las diapositivas, generalizado para reutilizar en otras
   páginas de una sola pantalla (sin scroll).
   stageSelector: contenedor de tamaño fijo (el "slot" disponible).
   contentSelector: lo que hay que encoger si no cabe. */
function initFitToViewport(stageSelector, contentSelector, opts = {}){
  const floor = opts.floor ?? 0.4;
  const stage = document.querySelector(stageSelector);
  const content = document.querySelector(contentSelector);
  if (!stage || !content) return () => {};

  function fit(){
    content.style.transform = 'none';
    const cs = getComputedStyle(stage);
    const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const availW = stage.clientWidth - padX;
    const availH = stage.clientHeight - padY;
    const naturalW = content.scrollWidth;
    const naturalH = content.scrollHeight;
    let scale = Math.min(1, availH / naturalH, availW / naturalW);
    scale = Math.max(scale, floor);
    scale = Math.round(scale * 1000) / 1000;
    content.style.transform = scale < 0.999 ? `scale(${scale})` : 'none';
  }

  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('load', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);

  /* ResizeObserver detecta cambios de tamaño del propio contenido (p.ej.
     agregar/quitar contenidos en Buzón, cambiar de vista en Informes
     Hacky) sin depender de que cada punto del código llame fit()
     manualmente. Mide el layout box, no lo afecta el scale que aplicamos
     aquí, así que no hay riesgo de bucle. */
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => fit());
    ro.observe(stage);
    ro.observe(content);
  }

  return fit;
}
