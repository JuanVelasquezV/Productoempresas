(function(){
  var timeline = document.querySelector('.cycle-timeline');
  var loop = document.querySelector('.cycle-loop');
  var rowTop = document.querySelector('.cycle-row-top');
  var rowBottom = document.querySelector('.cycle-row-bottom');
  var c1 = document.getElementById('cycleCircle1');
  var c4 = document.getElementById('cycleCircle4');
  var c5 = document.getElementById('cycleCircle5');
  var c8 = document.getElementById('cycleCircle8');
  if (!timeline || !loop || !rowTop || !rowBottom || !c1 || !c4 || !c5 || !c8) return;

  var slideInner = timeline.closest('.slide-inner');

  function getScale(el){
    if (!el) return 1;
    var tr = window.getComputedStyle(el).transform;
    if (!tr || tr === 'none') return 1;
    var m = tr.match(/matrix\(([^)]+)\)/);
    if (!m) return 1;
    var a = parseFloat(m[1].split(',')[0]);
    return a || 1;
  }
  function centerX(el, refRect, scale){
    var r = el.getBoundingClientRect();
    return (r.left + r.width/2 - refRect.left) / scale;
  }
  function centerY(el, refRect, scale){
    var r = el.getBoundingClientRect();
    return (r.top + r.height/2 - refRect.top) / scale;
  }
  function reposition(){
    var scale = getScale(slideInner);
    var rt = timeline.getBoundingClientRect();
    var rTop = rowTop.getBoundingClientRect();
    var rBottom = rowBottom.getBoundingClientRect();

    // horizontal line endpoints for each row, based on the real circle positions
    var x1 = centerX(c1, rTop, scale);
    var x4 = centerX(c4, rTop, scale);
    rowTop.style.setProperty('--line-left', x1 + 'px');
    rowTop.style.setProperty('--line-right', (rTop.width/scale - x4) + 'px');

    var x5 = centerX(c5, rBottom, scale);
    var x8 = centerX(c8, rBottom, scale);
    rowBottom.style.setProperty('--line-left', x8 + 'px');
    rowBottom.style.setProperty('--line-right', (rBottom.width/scale - x5) + 'px');

    // vertical loop connecting circle 4 (top row) to circle 5 (bottom row)
    var y4 = centerY(c4, rt, scale);
    var y5 = centerY(c5, rt, scale);
    var xLoop = centerX(c4, rt, scale);
    loop.style.top = y4 + 'px';
    loop.style.height = Math.max(0, y5 - y4) + 'px';
    loop.style.left = xLoop + 'px';
  }
  window.addEventListener('load', reposition);
  window.addEventListener('resize', reposition);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(reposition);
  setTimeout(reposition, 350);
  setTimeout(reposition, 800);
  reposition();
})();

const slides = document.querySelectorAll('.slide');
const dotsContainer = document.getElementById('dots');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const counter = document.getElementById('slideCounter');
let current = 0;
const total = slides.length;

slides.forEach((_, i) => {
  const dot = document.createElement('div');
  dot.className = 'dot' + (i === 0 ? ' active' : '');
  dot.addEventListener('click', () => showSlide(i));
  dotsContainer.appendChild(dot);
});
const dots = document.querySelectorAll('.dot');

function showSlide(idx){
  if(idx < 0 || idx > total - 1) return;
  slides[current].classList.remove('active');
  dots[current].classList.remove('active');
  current = idx;
  slides[current].classList.add('active');
  dots[current].classList.add('active');
  counter.textContent = String(current + 1).padStart(2,'0') + ' / ' + String(total).padStart(2,'0');
  prevBtn.disabled = current === 0;
  nextBtn.disabled = current === total - 1;
}

prevBtn.addEventListener('click', () => showSlide(current - 1));
nextBtn.addEventListener('click', () => showSlide(current + 1));

document.addEventListener('keydown', (e) => {
  if(['ArrowRight','ArrowDown','PageDown',' '].includes(e.key)){ e.preventDefault(); showSlide(current + 1); }
  if(['ArrowLeft','ArrowUp','PageUp'].includes(e.key)){ e.preventDefault(); showSlide(current - 1); }
  if(e.key === 'Home'){ showSlide(0); }
  if(e.key === 'End'){ showSlide(total - 1); }
});

let wheelLock = false;
document.querySelector('.slides').addEventListener('wheel', (e) => {
  if(wheelLock) return;
  if(Math.abs(e.deltaY) < 12) return;
  wheelLock = true;
  if(e.deltaY > 0){ showSlide(current + 1); } else { showSlide(current - 1); }
  setTimeout(() => wheelLock = false, 550);
}, { passive:true });

let touchStartY = 0;
document.querySelector('.slides').addEventListener('touchstart', (e) => {
  touchStartY = e.touches[0].clientY;
}, { passive:true });
document.querySelector('.slides').addEventListener('touchend', (e) => {
  const diff = touchStartY - e.changedTouches[0].clientY;
  if(Math.abs(diff) > 60){
    if(diff > 0){ showSlide(current + 1); } else { showSlide(current - 1); }
  }
}, { passive:true });

/* ===== AUTO-FIT: zoom out only the slides whose content is taller/wider than the available space ===== */
function fitAllSlides(){
  slides.forEach(slideEl => {
    const inner = slideEl.querySelector('.slide-inner');
    if(!inner) return;
    inner.style.transform = 'none'; // reset before measuring natural size
    const cs = getComputedStyle(slideEl);
    const padTop = parseFloat(cs.paddingTop) || 0;
    const padBottom = parseFloat(cs.paddingBottom) || 0;
    const padLeft = parseFloat(cs.paddingLeft) || 0;
    const padRight = parseFloat(cs.paddingRight) || 0;
    const availableHeight = slideEl.clientHeight - padTop - padBottom;
    const availableWidth = slideEl.clientWidth - padLeft - padRight;
    const naturalHeight = inner.scrollHeight;
    const naturalWidth = inner.scrollWidth;
    let scale = Math.min(1, availableHeight / naturalHeight, availableWidth / naturalWidth);
    scale = Math.max(scale, 0.4); // safety floor so text never becomes unreadably tiny
    scale = Math.round(scale * 1000) / 1000;
    inner.style.transform = scale < 0.999 ? `scale(${scale})` : 'none';
  });
}

function debounce(fn, wait){
  let t;
  return function(...args){
    clearTimeout(t);
    t = setTimeout(() => fn.apply(this, args), wait);
  };
}

let revealed = false;
function revealSlides(){
  fitAllSlides();
  if (!revealed) {
    document.querySelector('.slides').style.visibility = 'visible';
    revealed = true;
  }
}

window.addEventListener('load', revealSlides);
window.addEventListener('resize', debounce(fitAllSlides, 150));
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(revealSlides);
}
setTimeout(revealSlides, 350); // extra safety net in case icon fonts load late
setTimeout(revealSlides, 900); // final fallback so slides never stay hidden

showSlide(0);
revealSlides();

/* ===== TEAM CAROUSEL ===== */
const teamTrack = document.getElementById('teamTrack');
const teamPrevBtn = document.getElementById('teamPrevBtn');
const teamNextBtn = document.getElementById('teamNextBtn');
if (teamTrack && teamPrevBtn && teamNextBtn) {
  const teamStep = () => {
    const card = teamTrack.querySelector('.team-card');
    if (!card) return teamTrack.clientWidth;
    const gap = parseFloat(getComputedStyle(teamTrack).columnGap) || 0;
    return card.getBoundingClientRect().width + gap;
  };
  teamPrevBtn.addEventListener('click', () => teamTrack.scrollBy({ left: -teamStep(), behavior: 'smooth' }));
  teamNextBtn.addEventListener('click', () => teamTrack.scrollBy({ left: teamStep(), behavior: 'smooth' }));
  teamTrack.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
}

/* ===== LÍNEAS DE NEGOCIO CAROUSELS ===== */
function setupCarousel(trackId, prevId, nextId, cardSelector){
  const track = document.getElementById(trackId);
  const prevBtn = document.getElementById(prevId);
  const nextBtn = document.getElementById(nextId);
  if (!track || !prevBtn || !nextBtn) return;
  const step = () => {
    const card = track.querySelector(cardSelector);
    if (!card) return track.clientWidth;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    return card.getBoundingClientRect().width + gap;
  };
  prevBtn.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: 'smooth' }));
  nextBtn.addEventListener('click', () => track.scrollBy({ left: step(), behavior: 'smooth' }));
  track.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
}
setupCarousel('lineTrack1', 'linePrevBtn1', 'lineNextBtn1', '.line-card');

/* ===== BUSCADOR DE PORTAFOLIO ===== */
const lineSearchInput = document.getElementById('lineSearchInput');
const lineSearchBox = document.getElementById('lineSearchBox');
const lineSearchToggle = document.getElementById('lineSearchToggle');
if (lineSearchInput) {
  lineSearchInput.addEventListener('input', () => {
    const term = lineSearchInput.value.trim().toLowerCase();
    document.querySelectorAll('#lineTrack1 .line-card').forEach((card) => {
      const text = card.textContent.toLowerCase();
      card.style.display = term === '' || text.includes(term) ? '' : 'none';
    });
  });
}
if (lineSearchToggle && lineSearchBox && lineSearchInput) {
  lineSearchToggle.addEventListener('click', () => {
    lineSearchBox.classList.add('active');
    lineSearchInput.focus();
  });
  lineSearchInput.addEventListener('blur', () => {
    if (!lineSearchInput.value.trim()) lineSearchBox.classList.remove('active');
  });
}
