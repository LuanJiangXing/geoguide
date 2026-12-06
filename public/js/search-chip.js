//
//
//
(function () {
  function initBox(box) {
    if (box._searchChipInited) return;
    box._searchChipInited = true;

    var toggle = box.querySelector('.search-chip__toggle');
    var field = box.querySelector('.search-chip__field');
    var input = box.querySelector('.search-chip__input');
    var clear = box.querySelector('.search-chip__clear');
    if (!toggle || !field || !input || !clear) return;

    function syncClear() { clear.hidden = input.value === ''; }
    function fire() { input.dispatchEvent(new Event('input', { bubbles: true })); }

    function setOpen(open) {
      field.hidden = !open;
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) input.focus();
    }

    toggle.addEventListener('click', function () {
      if (field.hidden) {
        setOpen(true);
        syncClear();
      } else {
        var had = input.value !== '';
        input.value = '';
        syncClear();
        if (had) fire();
        setOpen(false);
      }
    });

    input.addEventListener('input', syncClear);

    document.addEventListener('click', function (e) {
      if (box.contains(e.target)) return;
      if (field.hidden || input.value !== '') return;
      setOpen(false);
    });

    clear.addEventListener('click', function () {
      input.value = '';
      syncClear();
      fire();
      input.focus();
    });

    input.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (input.value) {
        input.value = '';
        syncClear();
        fire();
      } else {
        setOpen(false);
        toggle.focus();
      }
    });
  }

  function initAll() {
    var boxes = document.querySelectorAll('.search-chip');
    for (var i = 0; i < boxes.length; i++) initBox(boxes[i]);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }
  window.initSearchChips = initAll;
})();
