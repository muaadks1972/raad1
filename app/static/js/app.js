
(function(){
  function ddmmyyyyToIso(v){
    v=(v||'').trim();
    var m=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if(!m) return '';
    var d=m[1].padStart(2,'0'), mo=m[2].padStart(2,'0'), y=m[3];
    return y+'-'+mo+'-'+d;
  }
  function isoToDdmmyyyy(v){
    v=(v||'').trim();
    var m=v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if(!m) return '';
    return m[3]+'/'+m[2]+'/'+m[1];
  }
  document.querySelectorAll('.date-field').forEach(function(field){
    var text=field.querySelector('.date-input');
    var native=field.querySelector('.native-date-input');
    var btn=field.querySelector('.date-picker-btn');
    if(!text || !native || !btn) return;
    native.value=ddmmyyyyToIso(text.value);
    text.addEventListener('change', function(){ native.value=ddmmyyyyToIso(text.value); });
    native.addEventListener('change', function(){ if(native.value){ text.value=isoToDdmmyyyy(native.value); text.dispatchEvent(new Event('input',{bubbles:true})); }});
    btn.addEventListener('click', function(){
      native.value=ddmmyyyyToIso(text.value) || native.value;
      try{ if(native.showPicker) native.showPicker(); else native.click(); }
      catch(e){ native.click(); }
    });
  });
})();

// أدوات اختيار حقول التقرير
(function(){
  const fields = Array.from(document.querySelectorAll('.report-field'));
  if(!fields.length) return;
  const setAll = (checked) => fields.forEach(f => f.checked = checked);
  const selectAll = document.getElementById('selectAllFields');
  const clearAll = document.getElementById('clearAllFields');
  const restore = document.getElementById('restoreDefaultFields');
  if(selectAll) selectAll.addEventListener('click', () => setAll(true));
  if(clearAll) clearAll.addEventListener('click', () => setAll(false));
  if(restore) restore.addEventListener('click', () => fields.forEach(f => f.checked = f.dataset.default === '1'));
})();


// تثبيت موضع قائمة الإعدادات المنبثقة جانبياً حتى لا تختفي بسبب حدود القائمة الجانبية
(function(){
  const flyout = document.querySelector('.settings-flyout');
  if(!flyout) return;
  const panel = flyout.querySelector('.settings-panel');
  if(!panel) return;
  function placePanel(){
    if(window.innerWidth <= 900) return;
    const rect = flyout.getBoundingClientRect();
    const gap = 10;
    const right = Math.max(12, window.innerWidth - rect.left + gap);
    const top = Math.min(Math.max(12, rect.top), window.innerHeight - panel.offsetHeight - 12);
    panel.style.right = right + 'px';
    panel.style.top = top + 'px';
  }
  ['mouseenter','focusin'].forEach(evt => flyout.addEventListener(evt, function(){ placePanel(); flyout.classList.add('open'); }));
  flyout.addEventListener('mouseleave', function(){ flyout.classList.remove('open'); });
  window.addEventListener('resize', placePanel);
  window.addEventListener('scroll', placePanel, true);
})();
