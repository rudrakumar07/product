(function(){
  const radios = Array.from(document.querySelectorAll('input[name="role"]'));
  const hint = document.getElementById('signup-hint');
  function update() {
    const selected = radios.find(r => r.checked);
    if (!selected) { hint.style.display = 'none'; return; }
    hint.style.display = selected.value === 'patient' ? 'block' : 'none';
  }
  radios.forEach(r => r.addEventListener('change', update));
  update();
})();
