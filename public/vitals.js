(function(){
  const hasVitals = document.getElementById('vitals');
  if(!hasVitals) return;
  const root = document.getElementById('main-content');
  const uid = Number(root?.dataset?.userId || 1);
  // Seeded RNG per user for distinct but stable baseline values
  let seed = (uid * 9301 + 49297) % 233280;
  function srand(){ seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
  function rnd(n, x){ return Math.floor(srand()*(x-n+1))+n; }
  function rndFloat(min, max, digits=1){ return (srand()*(max-min)+min).toFixed(digits); }
  let stepsTotal = rnd(1000, 6000);
  let calTotal = rnd(200, 900);
  let calTick = 0;
  function update(){
    const heart = rnd(62, 98); // bpm
    const spo2 = rnd(96, 100); // %
    const steps = rnd(5, 65);
  const cal = rnd(1, 6);
    const temp = rndFloat(36.2, 37.4, 1);
    const sys = rnd(108, 128), dia = rnd(72, 86);
    const e = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    e('v-heart', heart + ' bpm');
    e('v-spo2', spo2 + ' %');
  stepsTotal += steps;
  // Only update calories every 4-5 ticks
  calTick++;
  if (calTick >= rnd(4,5)) { calTotal += cal; calTick = 0; }
    const stepsEl = document.getElementById('v-steps'); if (stepsEl){ stepsEl.textContent = stepsTotal; }
    const calEl = document.getElementById('v-cal'); if (calEl){ calEl.textContent = calTotal + ' kcal'; }
    e('v-temp', temp + ' °C');
    e('v-bp', sys + ' / ' + dia);
    // Animate scanning bar
    const scan = document.getElementById('v-scan'); if (scan){ const w = rnd(15, 85); scan.style.width = w + '%'; }
    // Tracking telemetry bars (if present on page)
    const compat = rnd(70, 98);
    const prep = rnd(20, 90);
    const eta = rnd(2, 36); // hours
    const setBar = (idTxt,idBar,val,suffix) => {
      const t = document.getElementById(idTxt); if(t) t.textContent = val + (suffix||'');
      const b = document.getElementById(idBar); if(b) b.style.width = Math.min(100, Math.max(0,val)) + '%';
    };
    setBar('trk-compat','trk-compat-bar', compat, '%');
    setBar('trk-prep','trk-prep-bar', prep, '%');
    const etaTxt = document.getElementById('trk-eta'); if(etaTxt) etaTxt.textContent = eta + 'h';
    const etaBar = document.getElementById('trk-eta-bar'); if(etaBar) etaBar.style.width = (100 - Math.min(100, (eta/36*100))) + '%';
  }
  update();
  setInterval(update, 1600);
})();
