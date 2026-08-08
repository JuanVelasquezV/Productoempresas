// Lógica de la página "Equipo": el resaltado de cada integrante (los demás
// en blanco y negro, el elegido más grande, con su nombre y cargo) se hace
// completo en CSS con :hover — acá solo queda el tour de ayuda.

initPageTour([
  {
    selector: '.equipo-intro',
    title: 'Conoce nuestro equipo',
    text: 'Aquí presentamos al equipo de Producto Empresas y lo que hacemos.'
  },
  {
    selector: '.equipo-gallery',
    title: 'Integrantes',
    text: 'Pasa el cursor sobre cualquier integrante para ver su nombre y cargo; los demás se ponen en blanco y negro mientras tanto.'
  }
]);
