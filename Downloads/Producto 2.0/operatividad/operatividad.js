// Lógica de la página "Operatividad": accesos directos a todas las
// automatizaciones del equipo, sin importar de qué célula sean.

/* Si el contenido no cabe en el alto disponible (p.ej. laptops de 14"),
   se encoge en vez de forzar scroll o cortarse. */
initFitToViewport('.auto-page', '.auto-content');

/* ============ DESCARGAR ACTA ============ */
/* Botón redondo arriba a la derecha de cada tarjeta: descarga el acta de
   esa automatización sin disparar la navegación de la tarjeta (que es un
   <a> completo), por eso el clic no debe "burbujear" hasta ella. */
document.querySelectorAll('.slider-panel-download').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const url = btn.dataset.acta;
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = '';
    document.body.appendChild(link);
    link.click();
    link.remove();
  });
});

/* ============ TOUR DE AYUDA ============ */

initPageTour([
  {
    selector: '.slider-track',
    title: 'Operatividad',
    text: 'Aquí encuentras todas las automatizaciones del equipo, sin importar de qué célula sean. Pasa el cursor o toca cada tarjeta para ver de qué se trata y entrar a usarla.'
  }
]);
