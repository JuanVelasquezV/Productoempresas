/* Transición al cambiar de página desde el menú superior (General, Célula 1,
   Célula 2, Célula 3): retrasa la navegación lo justo para que se alcance a
   ver el desplazamiento de salida del contenido (definido en
   shared/header.css, el menú en sí nunca se anima) en vez de un salto
   brusco entre páginas. */
document.querySelectorAll('.top-menu a[href]').forEach((link) => {
  if (link.classList.contains('active')) return;
  link.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const destination = link.getAttribute('href');
    document.body.classList.add('page-leaving');
    setTimeout(() => { window.location.href = destination; }, 280);
  });
});
