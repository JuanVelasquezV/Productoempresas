const knowMoreLink = document.getElementById('knowMoreLink');
const celulaPage = document.querySelector('.celula-page');
const celulaPanels = document.getElementById('celulaPanels');
const backLink = document.getElementById('backLink');

if (knowMoreLink && celulaPage && celulaPanels) {
  knowMoreLink.addEventListener('click', (e) => {
    e.preventDefault();
    celulaPage.classList.add('is-hidden');
    celulaPanels.classList.add('is-visible');
  });
}

if (backLink && celulaPage && celulaPanels) {
  backLink.addEventListener('click', (e) => {
    e.preventDefault();
    celulaPage.classList.remove('is-hidden');
    celulaPanels.classList.remove('is-visible');
  });
}

/* Salida suave hacia páginas propias (ej: automatizaciones) */
document.querySelectorAll('.celula-panel-card[href]:not([href="#"])').forEach((link) => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    const destination = link.getAttribute('href');
    document.body.classList.add('page-leaving');
    setTimeout(() => { window.location.href = destination; }, 350);
  });
});
