(function(){
  // Toggle visibility of dashboard sections when sidebar menu buttons clicked
  const menus = document.querySelectorAll('.js-menu');
  // Removed 'implants' section; organs are shown inside the monitor section now
  const sections = ['monitor','appointments','orders'];
  function hideAll(){ sections.forEach(id=>{ const el=document.getElementById(id); if(el) el.classList.add('hidden'); }); }
  function show(id){ const el=document.getElementById(id); if(el){ hideAll(); el.classList.remove('hidden'); window.location.hash = id; } }
  menus.forEach(btn => btn.addEventListener('click', ()=>{ show(btn.dataset.target); }));
  // On load, show section in hash or default to monitor
  const initial = location.hash ? location.hash.slice(1) : 'monitor';
  if (sections.includes(initial)) show(initial); else show('monitor');
})();
