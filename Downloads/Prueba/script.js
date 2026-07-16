// Tabs (Apartment / Office / Warehouse)
const tabs = document.querySelectorAll('.tab');
tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
  });
});

// Listing dots navigation
const dots = document.querySelectorAll('#dots .dot');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
let currentDot = 0;

function setActiveDot(index) {
  dots.forEach((d, i) => d.classList.toggle('active', i === index));
}

nextBtn.addEventListener('click', () => {
  currentDot = (currentDot + 1) % dots.length;
  setActiveDot(currentDot);
});

prevBtn.addEventListener('click', () => {
  currentDot = (currentDot - 1 + dots.length) % dots.length;
  setActiveDot(currentDot);
});

dots.forEach((dot, i) => {
  dot.addEventListener('click', () => {
    currentDot = i;
    setActiveDot(currentDot);
  });
});
