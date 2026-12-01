/* Spoilt for Choice: scenarios.
   Plain JavaScript, no build step. Scenarios come from scenarios.json. */
(function () {
  'use strict';

  // ---------- Settings ----------

  var QUESTIONS = [
    'How might you instinctively act in/approach that scenario?',
    'How might you be a ‘critical mediator’ and engage with and/or plan for student AI use in this scenario?',
    'What is easy and what is difficult in the scenario?'
  ];
  var TIMER_SECONDS = 10 * 60;
  var WARN_SECONDS = 60;
  var KEYS = {
    drawn: 'spoilt-for-choice:drawn',
    notes: 'spoilt-for-choice:notes',
    own: 'spoilt-for-choice:own',
    name: 'spoilt-for-choice:name'
  };
  var ALL = '__all__';
  var FILTER_GROUPS = [
    { key: 'setting', label: 'Setting' },
    { key: 'learning', label: 'Career learning' }
  ];
  var CREDIT = 'Barnaby Mollett · futurereferenced.com';
  var MAX_TITLE = 80;
  var MAX_TEXT = 1500;

  var ICON_LINK = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  var ICON_EXPAND = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICON_DOWNLOAD = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // ---------- State ----------

  var state = {
    loaded: false,
    scenarios: [],          // from scenarios.json
    byId: new Map(),
    own: [],                // added by this person, kept on this device
    notes: {},              // { scenarioId: { a: [q1, q2, q3], t: timestamp } }
    name: '',
    filters: { setting: new Set(), learning: new Set() },
    drawn: new Set(),
    currentId: null,
    deal: [],
    dialogIndex: -1,
    editingId: null,
    printMode: null,
    view: null
  };

  // ---------- Helpers ----------

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  // Build DOM nodes. Data is only ever set as text, never parsed as HTML.
  function h(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'icon') node.innerHTML = v; // constant SVG strings only
        else if (k === 'onclick') node.addEventListener('click', v);
        else node.setAttribute(k, v === true ? '' : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) append(node, arguments[i]);
    return node;
  }
  function append(node, kid) {
    if (kid == null || kid === false) return;
    if (Array.isArray(kid)) { kid.forEach(function (k) { append(node, k); }); return; }
    node.append(kid);
  }
  function iconSpan(svg) { return h('span', { icon: svg, style: 'display:contents' }); }

  function randomInt(n) {
    if (window.crypto && window.crypto.getRandomValues) {
      var a = new Uint32Array(1);
      window.crypto.getRandomValues(a);
      return a[0] % n;
    }
    return Math.floor(Math.random() * n);
  }
  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = randomInt(i + 1);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function announce(msg) {
    var el = $('#announcer');
    el.textContent = '';
    window.setTimeout(function () { el.textContent = msg; }, 60);
  }

  function setHash(hash) {
    if (location.hash === hash) return;
    history.replaceState(null, '', hash);
  }
  function baseUrl() { return location.href.split('#')[0]; }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function clean(v) { return v == null ? '' : String(v).trim(); }

  // Browser storage can be missing or full; the page still works without it.
  function readStore(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  // ---------- Data ----------

  function normalise(raw) {
    var out = [];
    var seen = new Set();
    raw.forEach(function (item, i) {
      if (!item || typeof item !== 'object') return;
      var s = {
        id: clean(item.id) || String(i + 1),
        title: clean(item.title),
        text: clean(item.text),
        setting: clean(item.setting != null ? item.setting : item.context),
        learning: clean(item.learning)
      };
      if (!s.title && !s.text) return;
      if (seen.has(s.id)) {
        console.warn('scenarios.json: id ' + s.id + ' is used more than once. Give each scenario its own id.');
        s.id = s.id + '-' + (i + 1);
      }
      seen.add(s.id);
      out.push(s);
    });
    return out;
  }

  function loadScenarios() {
    return fetch('scenarios.json', { cache: 'no-cache' }).then(function (res) {
      if (!res.ok) throw new Error('scenarios.json could not be fetched (HTTP ' + res.status + ').');
      return res.json();
    }).then(function (raw) {
      if (!Array.isArray(raw)) throw new Error('scenarios.json should contain a list of scenarios, wrapped in [ ].');
      return raw;
    });
  }

  function getScenario(id) {
    if (state.byId.has(id)) return state.byId.get(id);
    for (var i = 0; i < state.own.length; i++) if (state.own[i].id === id) return state.own[i];
    return null;
  }

  function restoreSaved() {
    var drawn = readStore(KEYS.drawn, []);
    if (Array.isArray(drawn)) drawn.forEach(function (id) { if (state.byId.has(String(id))) state.drawn.add(String(id)); });

    var own = readStore(KEYS.own, []);
    if (Array.isArray(own)) {
      state.own = own.filter(function (s) { return s && s.id && s.text; }).map(function (s) {
        return { id: String(s.id), title: clean(s.title) || 'Our scenario', setting: clean(s.setting), learning: '', text: clean(s.text), own: true };
      });
    }

    var notes = readStore(KEYS.notes, {});
    if (notes && typeof notes === 'object') state.notes = notes;
    state.name = clean(readStore(KEYS.name, ''));
  }

  function saveDrawn() { writeStore(KEYS.drawn, Array.from(state.drawn)); }
  function saveOwn() {
    return writeStore(KEYS.own, state.own.map(function (s) {
      return { id: s.id, title: s.title, setting: s.setting, text: s.text };
    }));
  }

  // ---------- Notes ----------

  function getNotes(id) {
    var n = state.notes[id];
    var a = n && Array.isArray(n.a) ? n.a : [];
    return QUESTIONS.map(function (q, i) { return typeof a[i] === 'string' ? a[i] : ''; });
  }
  function hasNotes(id) { return getNotes(id).some(function (t) { return t.trim() !== ''; }); }

  var saveTimer = 0;
  function setNote(id, index, value, statusEl) {
    var a = getNotes(id);
    a[index] = value;
    state.notes[id] = { a: a, t: Date.now() };
    if (statusEl) statusEl.textContent = 'Saving…';
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(function () { flushNotes(statusEl); }, 400);
    updatePdfLabel();
  }
  function flushNotes(statusEl) {
    window.clearTimeout(saveTimer);
    var ok = writeStore(KEYS.notes, state.notes);
    if (statusEl) {
      statusEl.textContent = ok ? 'Saved on this device' : 'Not saved on this device. Download a PDF before you leave.';
      statusEl.classList.toggle('is-warning', !ok);
    }
  }
  function clearNotes(id) {
    delete state.notes[id];
    writeStore(KEYS.notes, state.notes);
  }

  // Scenarios to put in the PDF: the one on screen first, then any others with notes.
  function pdfIds() {
    var ids = Object.keys(state.notes).filter(function (id) { return hasNotes(id) && getScenario(id); });
    ids.sort(function (a, b) { return (state.notes[b].t || 0) - (state.notes[a].t || 0); });
    if (state.currentId && getScenario(state.currentId)) {
      ids = ids.filter(function (id) { return id !== state.currentId; });
      ids.unshift(state.currentId);
    }
    return ids;
  }

  function updatePdfLabel() {
    var label = $('#download-pdf .pdf-label');
    if (!label) return;
    var n = pdfIds().length;
    label.textContent = n > 1 ? 'Download notes as PDF (' + n + ' scenarios)' : 'Download notes as PDF';
  }

  // ---------- Your own scenarios ----------

  function newOwnId() {
    return 'own-' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  function encodeOwn(s) {
    var bytes = new TextEncoder().encode(JSON.stringify({ t: s.title, s: s.setting, x: s.text }));
    var bin = '';
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeOwn(str) {
    var b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var data = JSON.parse(new TextDecoder().decode(bytes));
    var text = clean(data && data.x).slice(0, MAX_TEXT);
    if (!text) throw new Error('empty');
    return { title: clean(data.t).slice(0, MAX_TITLE) || 'Our scenario', setting: clean(data.s).slice(0, 80), text: text };
  }

  function importShared(encoded) {
    var data;
    try { data = decodeOwn(encoded); } catch (e) { return null; }
    var existing = state.own.filter(function (s) { return s.text === data.text && s.title === data.title; })[0];
    if (existing) return existing;
    var s = { id: newOwnId(), title: data.title, setting: data.setting, learning: '', text: data.text, own: true };
    state.own.unshift(s);
    saveOwn();
    return s;
  }

  function buildSettingOptions() {
    var select = $('#own-setting');
    var opts = [h('option', { value: '', text: 'Choose a setting' })];
    valueCounts('setting').forEach(function (n, value) { opts.push(h('option', { value: value, text: value })); });
    opts.push(h('option', { value: 'Other', text: 'Other' }));
    select.replaceChildren.apply(select, opts);
  }

  function openOwnDialog(editId) {
    var dialog = $('#own-dialog');
    var s = editId ? getScenario(editId) : null;
    state.editingId = s ? s.id : null;
    $('#own-heading').textContent = s ? 'Edit your scenario' : 'Add your own scenario';
    $('#own-submit').textContent = s ? 'Save changes' : 'Save and start';
    $('#own-title').value = s ? s.title : '';
    $('#own-setting').value = s ? s.setting : '';
    if (s && $('#own-setting').value !== s.setting) $('#own-setting').value = 'Other';
    $('#own-text').value = s ? s.text : '';
    $('#own-error').textContent = '';
    $('#own-text').removeAttribute('aria-invalid');
    updateOwnCount();
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    $('#own-text').focus();
  }

  function closeOwnDialog() {
    var dialog = $('#own-dialog');
    if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open');
  }

  function updateOwnCount() {
    $('#own-count').textContent = $('#own-text').value.length + ' / ' + MAX_TEXT;
  }

  function submitOwn(e) {
    e.preventDefault();
    var text = clean($('#own-text').value);
    if (!text) {
      $('#own-error').textContent = 'Write the scenario before saving.';
      $('#own-text').setAttribute('aria-invalid', 'true');
      $('#own-text').focus();
      return;
    }
    var title = clean($('#own-title').value) || 'Our scenario';
    var setting = clean($('#own-setting').value);
    var s;
    if (state.editingId) {
      s = getScenario(state.editingId);
      s.title = title; s.setting = setting; s.text = text;
    } else {
      s = { id: newOwnId(), title: title, setting: setting, learning: '', text: text, own: true };
      state.own.unshift(s);
    }
    var saved = saveOwn();
    closeOwnDialog();
    if (!saved) announce('This browser couldn’t save your scenario, so it will be lost if you reload. Download a PDF before you leave.');
    if (state.view === 'draw' && state.currentId === s.id) {
      showScenario(s, false);
    } else {
      location.hash = '#scenario-' + s.id;
    }
    renderBrowse();
  }

  function deleteOwn(s) {
    if (!window.confirm('Delete “' + s.title + '” and its notes from this device?')) return;
    state.own = state.own.filter(function (o) { return o.id !== s.id; });
    saveOwn();
    clearNotes(s.id);
    if (state.currentId === s.id) clearStage();
    renderBrowse();
    announce('Scenario deleted.');
  }

  // Make the page available offline as early as possible: fonts for the screen
  // and the PDF tools are all on this site, cached by the service worker.
  function preloadFonts() {
    if (!document.fonts || !document.fonts.load) return;
    var text = document.body.textContent + QUESTIONS.join('') +
      state.scenarios.map(function (s) { return s.title + s.text + s.setting + s.learning; }).join('');
    var sample = Array.from(new Set(Array.from(text))).join('');
    ['400 1em "Josefin Sans"', '600 1em "Josefin Sans"', '700 1em "Josefin Sans"',
      '600 1em "Raleway"', '700 1em "Raleway"']
      .forEach(function (font) { document.fonts.load(font, sample).catch(function () {}); });
  }

  // ---------- Filters ----------

  function matches(s) {
    return FILTER_GROUPS.every(function (g) {
      var set = state.filters[g.key];
      return set.size === 0 || set.has(s[g.key]);
    });
  }
  function pool() { return state.scenarios.filter(matches); }
  function filtersActive() {
    return FILTER_GROUPS.some(function (g) { return state.filters[g.key].size > 0; });
  }

  function valueCounts(key) {
    var counts = new Map();
    state.scenarios.forEach(function (s) {
      if (s[key]) counts.set(s[key], (counts.get(s[key]) || 0) + 1);
    });
    return counts;
  }

  function buildFilters() {
    var panel = $('#filter-panel');
    panel.replaceChildren();
    var groups = 0;
    FILTER_GROUPS.forEach(function (g) {
      var counts = valueCounts(g.key);
      if (counts.size < 2) return; // nothing to choose between
      groups++;
      var chips = h('div', { class: 'chips' }, chip(g.key, ALL, 'All', null));
      counts.forEach(function (n, value) { chips.append(chip(g.key, value, value, n)); });
      panel.append(h('fieldset', { class: 'chip-group' }, h('legend', { text: g.label }), chips));
    });
    $('#filter-toggle').hidden = groups === 0;
    syncChips();
  }

  function chip(key, value, label, count) {
    var input = h('input', { type: 'checkbox', name: 'filter-' + key, value: value });
    input.addEventListener('change', function () { onChipChange(key, value, input.checked); });
    return h('label', { class: 'chip' },
      input,
      h('span', { class: 'chip-mark', 'aria-hidden': 'true' }),
      h('span', { class: 'chip-label', text: label }),
      count == null ? null : h('span', { class: 'chip-count' }, String(count), h('span', { class: 'visually-hidden', text: count === 1 ? ' scenario' : ' scenarios' }))
    );
  }

  function onChipChange(key, value, checked) {
    var set = state.filters[key];
    if (value === ALL) set.clear();
    else if (checked) set.add(value);
    else set.delete(value);
    syncChips();
    onFiltersChanged();
  }

  function syncChips() {
    $$('#filter-panel input[type="checkbox"]').forEach(function (input) {
      var key = input.name.replace('filter-', '');
      var set = state.filters[key];
      input.checked = input.value === ALL ? set.size === 0 : set.has(input.value);
      input.closest('.chip').classList.toggle('is-checked', input.checked);
    });
  }

  function onFiltersChanged() {
    var n = pool().length;
    var total = state.scenarios.length;
    $('#filter-summary').textContent = filtersActive() ? n + ' of ' + total : 'All';
    $('#group-count').max = String(Math.max(1, n));
    updateDrawProgress();
    renderBrowse();
    $('#deal-btn').disabled = n === 0;
    $('#print-btn').title = 'Print ' + plural(n, 'scenario slip') + ', four per A4 page';
  }

  function placeFilters(viewEl) {
    var slot = $('.filter-slot', viewEl);
    var panelSlot = $('.filter-panel-slot', viewEl);
    if (slot) slot.append($('#filter-toggle'));
    if (panelSlot) panelSlot.append($('#filter-panel'));
  }

  // ---------- Rendering ----------

  function tagsList(s, extraClass, skipSetting) {
    var items = [];
    if (s.own) items.push(h('li', { class: 'tag tag-own', text: 'Your own' }));
    if (s.setting && !skipSetting) items.push(h('li', { class: 'tag tag-setting' }, h('span', { class: 'visually-hidden', text: 'Setting: ' }), s.setting));
    if (s.learning) items.push(h('li', { class: 'tag tag-learning' }, h('span', { class: 'visually-hidden', text: 'Career learning: ' }), s.learning));
    if (!items.length) return null;
    return h('ul', { class: 'tags' + (extraClass ? ' ' + extraClass : ''), 'aria-label': 'Tags' }, items);
  }

  function questionsBlock() {
    return h('section', { class: 'questions', 'aria-label': 'Discussion prompts' },
      h('h3', { class: 'questions-title', text: 'Discuss' }),
      h('ol', null, QUESTIONS.map(function (q) { return h('li', { text: q }); }))
    );
  }

  function scenarioHash(s) { return s.own ? '#own=' + encodeOwn(s) : '#scenario-' + s.id; }

  function copyButton(hash, label, ariaLabel, extraClass) {
    var btn = h('button', { type: 'button', class: 'btn btn-quiet btn-small copy-btn' + (extraClass ? ' ' + extraClass : ''), 'aria-label': ariaLabel },
      iconSpan(ICON_LINK), h('span', { class: 'copy-label', text: label }));
    btn.addEventListener('click', function () { copyLink(typeof hash === 'function' ? hash() : hash, btn); });
    return btn;
  }

  function shareButton(s) {
    return s.own
      ? copyButton(function () { return scenarioHash(s); }, 'Share with group', 'Copy a link that shares this scenario with your group')
      : copyButton('#scenario-' + s.id, 'Copy link', 'Copy link to scenario ' + s.id);
  }

  function copyLink(hash, btn) {
    var url = baseUrl() + hash;
    var done = function () {
      var label = $('.copy-label', btn);
      if (!btn.dataset.label) btn.dataset.label = label.textContent;
      label.textContent = 'Link copied';
      btn.classList.add('is-copied');
      announce('Link copied');
      window.clearTimeout(btn._copyTimer);
      btn._copyTimer = window.setTimeout(function () {
        label.textContent = btn.dataset.label;
        btn.classList.remove('is-copied');
      }, 2200);
    };
    var fallback = function () { window.prompt('Copy this link:', url); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(url).then(done, fallback);
    } else {
      fallback();
    }
  }

  function autoGrow(ta) {
    ta.style.height = 'auto';
    ta.style.height = (ta.scrollHeight + 2) + 'px';
  }

  function notesBlock(s) {
    var notes = getNotes(s.id);
    var status = h('p', { class: 'save-status', role: 'status', text: hasNotes(s.id) ? 'Saved on this device' : 'Notes save on this device as you type' });
    var items = QUESTIONS.map(function (q, i) {
      var id = 'note-' + (i + 1);
      var ta = h('textarea', { id: id, class: 'note-input', rows: '3', placeholder: 'Your notes' });
      ta.value = notes[i];
      ta.addEventListener('input', function () { autoGrow(ta); setNote(s.id, i, ta.value, status); });
      return h('li', { class: 'prompt' },
        h('label', { class: 'prompt-q', for: id },
          h('span', { class: 'prompt-num', 'aria-hidden': 'true', text: String(i + 1) }),
          h('span', { text: q })),
        ta);
    });

    var nameInput = h('input', { type: 'text', id: 'notes-name', maxlength: '80', autocomplete: 'off', placeholder: 'Optional' });
    nameInput.value = state.name;
    nameInput.addEventListener('input', function () {
      state.name = nameInput.value;
      writeStore(KEYS.name, state.name);
    });

    var download = h('button', { type: 'button', class: 'btn btn-primary', id: 'download-pdf' },
      iconSpan(ICON_DOWNLOAD), h('span', { class: 'pdf-label', text: 'Download notes as PDF' }));
    download.addEventListener('click', function () { downloadPdf(download); });

    var clear = h('button', { type: 'button', class: 'btn btn-quiet', text: 'Clear notes' });
    clear.addEventListener('click', function () {
      if (!hasNotes(s.id)) return;
      if (!window.confirm('Clear your notes on “' + s.title + '”?')) return;
      clearNotes(s.id);
      $$('.note-input').forEach(function (ta) { ta.value = ''; autoGrow(ta); });
      status.textContent = 'Notes cleared';
      updatePdfLabel();
    });

    return h('section', { class: 'notes', 'aria-labelledby': 'notes-heading' },
      h('div', { class: 'notes-head' },
        h('h3', { class: 'notes-title', id: 'notes-heading', text: 'Discuss and make notes' }),
        status),
      h('ol', { class: 'prompts' }, items),
      h('div', { class: 'notes-foot' },
        h('div', { class: 'name-field' },
          h('label', { for: 'notes-name', text: 'Your name or group (shown on the PDF)' }),
          nameInput),
        h('div', { class: 'notes-actions' }, clear, download))
    );
  }

  function scenarioCard(s, opts) {
    opts = opts || {};
    var ref = [h('p', { class: 'scenario-num', text: s.own ? 'Your scenario' : 'Scenario ' + s.id })];
    if (opts.notes !== false) ref.push(shareButton(s));
    if (s.own && opts.notes !== false) {
      ref.push(h('button', { type: 'button', class: 'btn btn-quiet btn-small', text: 'Edit', 'aria-label': 'Edit your scenario', onclick: function () { openOwnDialog(s.id); } }));
      ref.push(h('button', { type: 'button', class: 'btn btn-quiet btn-small', text: 'Delete', 'aria-label': 'Delete your scenario', onclick: function () { deleteOwn(s); } }));
    }
    return h('article', { class: 'scenario-card', 'aria-labelledby': opts.titleId || null },
      h('h2', { class: 'scenario-title', id: opts.titleId || null, text: s.title }),
      h('p', { class: 'scenario-text', text: s.text }),
      h('div', { class: 'scenario-meta' }, tagsList(s), h('div', { class: 'scenario-ref' }, ref)),
      opts.notes === false ? questionsBlock() : notesBlock(s)
    );
  }

  // ---------- Draw view ----------

  function progressText() {
    var list = pool();
    var drawn = list.filter(function (s) { return state.drawn.has(s.id); }).length;
    if (!list.length) return 'No scenarios match these filters';
    if (drawn === list.length) return 'All ' + list.length + ' drawn';
    return drawn + ' of ' + list.length + ' drawn';
  }

  function updateDrawProgress() {
    if (!state.loaded) return;
    var list = pool();
    var allDrawn = list.length > 0 && list.every(function (s) { return state.drawn.has(s.id); });
    var p = $('#draw-progress');
    p.textContent = progressText();
    p.title = allDrawn ? 'The next draw starts a new round' : '';
    $('#draw-btn').disabled = list.length === 0;
    $('#reset-btn').disabled = state.drawn.size === 0 && state.currentId == null;
  }

  function showScenario(s, animate) {
    var stage = $('#draw-stage');
    var card = scenarioCard(s, { titleId: 'scenario-title' });
    if (animate) card.classList.add('is-entering');
    $('#draw-empty').hidden = true;
    var old = $('.scenario-card', stage);
    if (old) old.replaceWith(card); else stage.append(card);
    state.currentId = s.id;
    $$('.note-input', card).forEach(autoGrow);
    updatePdfLabel();
  }

  function clearStage() {
    var card = $('#draw-stage .scenario-card');
    if (card) card.remove();
    state.currentId = null;
    restoreEmptyState();
    $('#draw-empty').hidden = false;
    if (state.view === 'draw') setHash('#draw');
  }

  function drawScenario() {
    if (!state.loaded) return;
    var list = pool();
    if (!list.length) { announce('No scenarios match these filters.'); return; }
    var current = state.currentId && getScenario(state.currentId);
    if (current && hasNotes(current.id) &&
        !window.confirm('Your notes on “' + current.title + '” are saved on this device, and you can find them again in Browse all. Draw a different scenario?')) {
      return;
    }
    var remaining = list.filter(function (s) { return !state.drawn.has(s.id); });
    if (!remaining.length) {
      // Every scenario in this filter has been drawn: start a new round.
      list.forEach(function (s) { state.drawn.delete(s.id); });
      remaining = list.length > 1 ? list.filter(function (s) { return s.id !== state.currentId; }) : list;
    }
    var pick = remaining[randomInt(remaining.length)];
    state.drawn.add(pick.id);
    saveDrawn();
    if (state.view !== 'draw') showView('draw');
    showScenario(pick, true);
    setHash('#scenario-' + pick.id);
    updateDrawProgress();
    announce('Scenario ' + pick.id + ': ' + pick.title + '. ' + progressText() + '.');
  }

  function resetDraws() {
    state.drawn.clear();
    saveDrawn();
    clearStage();
    updateDrawProgress();
    announce('Reset. ' + progressText() + '. Your notes are kept.');
    $('#draw-btn').focus();
  }

  var emptyStateHTML = null;
  function restoreEmptyState() {
    var empty = $('#draw-empty');
    if (emptyStateHTML != null && empty.dataset.changed) {
      empty.innerHTML = emptyStateHTML; // the page's own original markup
      delete empty.dataset.changed;
      bindEmptyActions();
    }
  }

  function showNotFound(id) {
    var stage = $('#draw-stage');
    var old = $('.scenario-card', stage);
    if (old) old.remove();
    state.currentId = null;
    var empty = $('#draw-empty');
    empty.hidden = false;
    empty.dataset.changed = '1';
    var isOwn = /^own-/.test(id);
    empty.replaceChildren(
      h('h2', { class: 'empty-title', text: isOwn ? 'That scenario is on another device' : 'Scenario ' + id + ' isn’t in the list' }),
      h('p', { text: isOwn
        ? 'Scenarios you add yourself are saved on the device where they were added. To send one to someone else, open it there and use Share with group.'
        : 'The link may be out of date. Draw a scenario, or choose one from Browse all.' }),
      h('div', { class: 'empty-actions' },
        h('button', { type: 'button', class: 'btn btn-primary', text: 'Draw a scenario', onclick: drawScenario }),
        h('a', { class: 'btn btn-quiet', href: '#browse', text: 'Browse all' }))
    );
  }

  function bindEmptyActions() {
    $$('#draw-empty [data-draw]').forEach(function (b) { b.addEventListener('click', drawScenario); });
    $$('#draw-empty [data-add-own]').forEach(function (b) { b.addEventListener('click', function () { openOwnDialog(); }); });
  }

  // ---------- Group mode ----------

  function dealHash() { return '#groups-' + state.deal.join('-'); }

  function dealGroups(requested) {
    var list = pool();
    if (!list.length) return;
    var n = Math.max(1, Math.min(requested, list.length));
    var ids = shuffle(list.map(function (s) { return s.id; })).slice(0, n);
    renderDeal(ids);
    setHash(dealHash());
    var note = '';
    if (requested > list.length) {
      note = 'Only ' + plural(list.length, 'scenario') + ' match the current filters, so ' + plural(n, 'group') + ' got one each.';
    }
    $('#deal-note').textContent = note;
    announce('Dealt ' + plural(n, 'scenario') + ' to ' + plural(n, 'group') + '.');
  }

  // Columns for the projected grid: 6 groups sit as 3 x 2, 8 as 4 x 2, and so on.
  function columnsFor(n) {
    if (n <= 4) return n;
    if (n <= 6 || n === 9) return 3;
    return 4;
  }

  function renderDeal(ids) {
    state.deal = ids;
    var grid = $('#group-grid');
    grid.dataset.cols = String(columnsFor(ids.length));
    grid.replaceChildren.apply(grid, ids.map(function (id, i) { return groupCard(state.byId.get(id), i); }));
    $('#groups-empty').hidden = ids.length > 0;
    $('#copy-deal-btn').hidden = ids.length === 0;
    $('#deal-btn').textContent = ids.length ? 'Deal again' : 'Deal scenarios';
    if (ids.length) $('#group-count').value = String(ids.length);
  }

  function groupCard(s, i) {
    var open = h('button', { type: 'button', class: 'group-open', 'aria-haspopup': 'dialog', 'data-index': String(i) },
      h('span', { class: 'visually-hidden', text: 'Group ' + (i + 1) + ': ' }), s.title);
    open.addEventListener('click', function () { openDialog(i); });
    return h('li', null,
      h('article', { class: 'group-card' },
        h('p', { class: 'group-num', 'aria-hidden': 'true' }, h('span', { text: 'Group' }), h('span', { class: 'group-badge', text: String(i + 1) })),
        h('h2', { class: 'group-title' }, open),
        tagsList(s, 'tags-small'),
        h('p', { class: 'group-text', text: s.text }),
        h('span', { class: 'group-expand', 'aria-hidden': 'true', icon: ICON_EXPAND })
      )
    );
  }

  function openDialog(index) {
    var dialog = $('#card-dialog');
    var s = state.byId.get(state.deal[index]);
    if (!s) return;
    state.dialogIndex = index;
    $('#dialog-group-label').replaceChildren(
      h('span', { text: 'Group' }), h('span', { class: 'group-badge', text: String(index + 1) }),
      h('span', { class: 'visually-hidden', text: ' of ' + state.deal.length })
    );
    $('#dialog-body').replaceChildren(scenarioCard(s, { titleId: 'dialog-title', notes: false }));
    $('#dialog-work').href = '#scenario-' + s.id;
    $('#dialog-prev').disabled = index === 0;
    $('#dialog-next').disabled = index === state.deal.length - 1;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      $('#dialog-close').focus();
    }
  }

  function stepDialog(delta) {
    var next = state.dialogIndex + delta;
    if (next < 0 || next >= state.deal.length) return;
    openDialog(next);
    var btn = delta < 0 ? $('#dialog-prev') : $('#dialog-next');
    if (btn.disabled) $('#dialog-close').focus();
  }

  function closeDialog(restoreFocus) {
    var dialog = $('#card-dialog');
    if (!dialog.open) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    if (restoreFocus !== false) onDialogClosed();
  }

  function onDialogClosed() {
    if (state.view !== 'groups') return;
    var opener = $('.group-open[data-index="' + state.dialogIndex + '"]');
    if (opener) opener.focus();
  }

  // ---------- Browse ----------

  function renderBrowse() {
    if (!state.loaded) return;
    var list = pool();
    var total = state.scenarios.length;
    $('#browse-count').textContent = filtersActive() ? 'Showing ' + list.length + ' of ' + total : plural(total, 'scenario');

    var sections = [];
    if (state.own.length) {
      sections.push(h('section', { class: 'browse-section' },
        h('h2', { class: 'browse-heading' }, 'Your own', h('span', { class: 'count', text: plural(state.own.length, 'scenario') + ', on this device' })),
        h('ul', { class: 'browse-grid' }, state.own.map(function (s) { return browseCard(s, false); }))
      ));
    }

    var groups = new Map();
    list.forEach(function (s) {
      var key = s.setting || 'Other';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s);
    });
    groups.forEach(function (items, name) {
      sections.push(h('section', { class: 'browse-section' },
        h('h2', { class: 'browse-heading' }, name, h('span', { class: 'count', text: plural(items.length, 'scenario') })),
        h('ul', { class: 'browse-grid' }, items.map(function (s) { return browseCard(s, true); }))
      ));
    });
    if (!list.length) {
      sections.push(h('div', { class: 'empty-state' }, h('p', { text: 'No scenarios match these filters.' })));
    }
    var wrap = $('#browse-list');
    wrap.replaceChildren.apply(wrap, sections);
  }

  function browseCard(s, skipSetting) {
    return h('li', null,
      h('article', { class: 'browse-card' },
        h('div', { class: 'browse-top' },
          h('p', { class: 'scenario-num', text: s.own ? 'Your scenario' : 'Scenario ' + s.id }),
          hasNotes(s.id) ? h('span', { class: 'badge-notes', text: 'Your notes' }) : null),
        h('h3', { text: s.title }),
        tagsList(s, 'tags-small', skipSetting),
        h('p', { class: 'browse-text', text: s.text }),
        h('div', { class: 'browse-actions' },
          h('a', { class: 'btn btn-primary btn-small', href: '#scenario-' + s.id, 'aria-label': 'Choose ' + (s.own ? 'your scenario' : 'scenario ' + s.id) + ', ' + s.title }, 'Choose this scenario'),
          shareButton(s)
        )
      )
    );
  }

  // ---------- PDF of notes ----------

  var pdfTools = null;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Could not load ' + src)); };
      document.head.append(s);
    });
  }

  function loadBinary(url) {
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error('Could not load ' + url);
      return res.arrayBuffer();
    }).then(function (buf) {
      var bytes = new Uint8Array(buf);
      var out = '';
      for (var i = 0; i < bytes.length; i += 0x8000) {
        out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      }
      return out;
    });
  }

  // Raleway for headings, Josefin Sans for text, as on the page.
  var PDF_FONTS = [
    { file: 'fonts/pdf/josefin-sans-regular.ttf', family: 'JosefinSans', style: 'normal' },
    { file: 'fonts/pdf/josefin-sans-bold.ttf', family: 'JosefinSans', style: 'bold' },
    { file: 'fonts/pdf/raleway-bold.ttf', family: 'Raleway', style: 'bold' }
  ];

  function loadPdfTools() {
    if (pdfTools) return pdfTools;
    pdfTools = Promise.all([
      window.jspdf ? Promise.resolve() : loadScript('vendor/jspdf.umd.min.js'),
      Promise.all(PDF_FONTS.map(function (f) { return loadBinary(f.file); }))
    ]).then(function (results) {
      return { fonts: results[1] };
    });
    pdfTools.catch(function () { pdfTools = null; });
    return pdfTools;
  }

  // Keep only characters the embedded fonts can draw.
  function pdfText(str) {
    return String(str || '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/[^\n -~ -ɏ‐-‧‰-›€™←-↓−]/g, function (ch) {
      var base = ch.normalize('NFKD').replace(/[̀-ͯ]/g, '');
      return /^[ -~ -ɏ]+$/.test(base) ? base : '';
    });
  }

  function buildPdf(ids, fonts) {
    var jsPDF = window.jspdf.jsPDF;
    var doc = new jsPDF({ unit: 'mm', format: 'a4' });
    PDF_FONTS.forEach(function (f, i) {
      var name = f.file.split('/').pop();
      doc.addFileToVFS(name, fonts[i]);
      doc.addFont(name, f.family, f.style);
    });

    var INK = [73, 89, 104], TEAL = [128, 203, 196], YELLOW = [255, 214, 121], WASH = [237, 246, 244], RULE = [176, 188, 196];
    var PAGE_W = 210, PAGE_H = 297, M = 18, CW = PAGE_W - 2 * M, BOTTOM = PAGE_H - 20;
    var PT = 0.3528; // mm per point
    var y = M;

    doc.setTextColor(INK[0], INK[1], INK[2]);

    function font(family, style, size) { doc.setFont(family, style); doc.setFontSize(size); }
    function newPage() { doc.addPage(); y = M; }
    function ensure(space) { if (y + space > BOTTOM) newPage(); }
    // Write wrapped text from the current y, breaking onto new pages as needed.
    function write(text, x, width, size, lineHeight, opts) {
      var lines = doc.splitTextToSize(pdfText(text), width);
      var lh = size * PT * (lineHeight || 1.35);
      lines.forEach(function (line) {
        ensure(lh);
        doc.text(line, x, y + size * PT * 0.85, opts || {});
        y += lh;
      });
    }

    var date = new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });

    // Title block
    font('Raleway', 'bold', 24);
    doc.text('Spoilt for Choice', M, y + 8);
    y += 14;
    font('JosefinSans', 'normal', 12.5);
    write('Scenario notes · ' + date, M, CW, 12.5);
    if (clean(state.name)) write(clean(state.name), M, CW, 12.5);
    y += 6;

    ids.forEach(function (id, n) {
      var s = getScenario(id);
      if (!s) return;
      if (n > 0) newPage();
      var notes = getNotes(id);

      // Scenario
      font('Raleway', 'bold', 8.5);
      var kicker = (s.own ? 'Your own scenario' : 'Scenario ' + s.id) + (s.setting ? ' · ' + s.setting : '') + (s.learning ? ' · ' + s.learning : '');
      write(kicker.toUpperCase(), M, CW, 8.5, 1.4, { charSpace: 0.4 });
      y += 1;
      font('Raleway', 'bold', 18);
      write(s.title, M, CW, 18, 1.2);
      y += 2;

      // Scenario text in a tinted box
      font('JosefinSans', 'normal', 13);
      var textLines = doc.splitTextToSize(pdfText(s.text), CW - 10);
      var boxH = textLines.length * 13 * PT * 1.4 + 8;
      ensure(Math.min(boxH, 60));
      if (y + boxH <= BOTTOM) {
        doc.setFillColor(WASH[0], WASH[1], WASH[2]);
        doc.setDrawColor(TEAL[0], TEAL[1], TEAL[2]);
        doc.setLineWidth(0.5);
        doc.roundedRect(M, y, CW, boxH, 3, 3, 'FD');
        y += 4;
        write(s.text, M + 5, CW - 10, 13, 1.4);
        y += 4;
      } else {
        write(s.text, M, CW, 13, 1.4);
      }
      y += 7;

      // Prompts and notes
      QUESTIONS.forEach(function (q, i) {
        ensure(24);
        doc.setFillColor(YELLOW[0], YELLOW[1], YELLOW[2]);
        doc.circle(M + 3.2, y + 2.6, 3.2, 'F');
        font('Raleway', 'bold', 10);
        doc.text(String(i + 1), M + 3.2, y + 4.0, { align: 'center' });
        font('JosefinSans', 'bold', 12.5);
        write(q, M + 9, CW - 9, 12.5, 1.35);
        y += 1.5;
        var text = notes[i].trim();
        if (text) {
          font('JosefinSans', 'normal', 12.5);
          write(text, M + 9, CW - 9, 12.5, 1.45);
        } else {
          // Blank lines to write on
          for (var l = 0; l < 4; l++) {
            ensure(9);
            y += 8;
            doc.setDrawColor(RULE[0], RULE[1], RULE[2]);
            doc.setLineWidth(0.3);
            doc.line(M + 9, y, M + CW, y);
          }
          y += 1;
        }
        y += 7;
      });
    });

    // Footer on every page
    var pages = doc.getNumberOfPages();
    for (var p = 1; p <= pages; p++) {
      doc.setPage(p);
      font('JosefinSans', 'normal', 9.5);
      doc.text(CREDIT, M, PAGE_H - 10);
      doc.text('Page ' + p + ' of ' + pages, PAGE_W - M, PAGE_H - 10, { align: 'right' });
    }
    return doc;
  }

  function pdfFileName() {
    var d = new Date();
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return 'spoilt-for-choice-notes-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '.pdf';
  }

  function downloadPdf(btn) {
    var ids = pdfIds();
    if (!ids.length) return;
    flushNotes($('.save-status'));
    var label = $('.pdf-label', btn);
    var old = label.textContent;
    btn.disabled = true;
    label.textContent = 'Preparing PDF…';
    loadPdfTools().then(function (tools) {
      var doc = buildPdf(ids, tools.fonts);
      doc.save(pdfFileName());
      announce('PDF downloaded.');
    }).catch(function (err) {
      console.error(err);
      window.alert('The PDF couldn’t be created here. The print window will open instead: choose “Save as PDF” as the printer.');
      state.printMode = 'notes';
      window.print();
    }).then(function () {
      btn.disabled = false;
      label.textContent = old;
      updatePdfLabel();
    });
  }

  // ---------- Print ----------

  function buildPrintSheet() {
    if (!state.loaded) return;
    var mode = state.printMode ||
      (state.view === 'draw' && state.currentId ? 'notes'
        : state.view === 'ai' || state.view === 'slides' ? 'about'
        : state.view === 'qr' ? 'qr' : 'slips');
    state.printMode = null;
    var sheet = $('#print-sheet');
    if (mode === 'qr') {
      // One A4 page with the QR code, to stick up or hand round
      sheet.replaceChildren(h('div', { class: 'print-qr' },
        h('p', { class: 'print-qr-brand', text: 'Spoilt for Choice: scenarios' }),
        h('img', { class: 'print-qr-code', src: $('#qr-code').getAttribute('src'), alt: '' }),
        h('p', { class: 'print-qr-url', text: 'barnandbee.github.io/scenarios' })
      ));
      return;
    }
    if (mode === 'about') {
      // Print the statement (or the slides page) on its own, without page ids or the back button
      var copy = $(state.view === 'slides' ? '#slides-content' : '#about-content').cloneNode(true);
      copy.removeAttribute('id');
      $$('[id]', copy).forEach(function (el) { el.removeAttribute('id'); });
      var back = $('.about-back', copy);
      if (back) back.parentNode.removeChild(back);
      sheet.replaceChildren(h('div', { class: 'print-notes print-about' }, copy));
      return;
    }
    if (mode === 'notes') {
      sheet.replaceChildren(notesSheet());
      return;
    }
    var list = pool();
    var pages = [];
    for (var i = 0; i < list.length; i += 4) {
      var slips = [];
      for (var j = 0; j < 4; j++) {
        var s = list[i + j];
        slips.push(s ? slip(s) : h('div', { class: 'slip' }));
      }
      pages.push(h('div', { class: 'print-page' }, slips));
    }
    sheet.replaceChildren.apply(sheet, pages);
  }

  function slip(s) {
    return h('div', { class: 'slip' },
      h('p', { class: 'slip-num', text: 'Scenario ' + s.id }),
      h('h2', { class: 'slip-title', text: s.title }),
      tagsList(s),
      h('p', { class: 'slip-text', text: s.text }),
      h('p', { class: 'slip-foot', text: 'Spoilt for Choice' })
    );
  }

  // Printable notes: used if the PDF can't be made, or with the browser's Print command.
  function notesSheet() {
    return h('div', { class: 'print-notes' },
      h('p', { class: 'print-notes-brand', text: 'Spoilt for Choice' }),
      h('p', { class: 'print-notes-meta', text: 'Scenario notes' + (clean(state.name) ? ' · ' + clean(state.name) : '') }),
      pdfIds().map(function (id) {
        var s = getScenario(id);
        var notes = getNotes(id);
        return h('section', { class: 'print-notes-item' },
          h('h2', { text: s.title }),
          h('p', { class: 'print-notes-text', text: s.text }),
          QUESTIONS.map(function (q, i) {
            return h('div', { class: 'print-notes-q' }, h('h3', { text: (i + 1) + '. ' + q }), h('p', { text: notes[i] || ' ' }));
          }));
      }),
      h('p', { class: 'print-notes-foot', text: CREDIT })
    );
  }

  // ---------- Views and routing ----------

  function showView(view, moveFocus) {
    var changed = state.view !== view;
    state.view = view;
    // The QR page fills the window below the top bar, with no footer
    document.documentElement.classList.toggle('is-qr', view === 'qr');
    $$('.view').forEach(function (el) { el.hidden = el.dataset.view !== view; });
    $('#context-note').hidden = ['draw', 'browse', 'groups'].indexOf(view) === -1;
    $$('[data-view-link]').forEach(function (a) {
      if (a.dataset.viewLink === view) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    var viewEl = $('#view-' + view);
    placeFilters(viewEl);
    if (view === 'browse') renderBrowse();
    if (changed && moveFocus) {
      window.scrollTo(0, 0);
      var heading = $('h1', viewEl);
      if (heading) heading.focus({ preventScroll: true });
    }
  }

  function route(event) {
    if (!state.loaded) return;
    var moveFocus = !!event;
    var raw = location.hash.replace(/^#/, '');
    var m;
    closeDialog(false);
    if ($('#own-dialog').open) closeOwnDialog();

    if ((m = raw.match(/^own=([A-Za-z0-9_-]+)$/))) {
      var shared = importShared(m[1]);
      showView('draw', moveFocus);
      if (shared) {
        showScenario(shared, true);
        setHash('#scenario-' + shared.id);
        announce('Shared scenario added: ' + shared.title + '.');
      } else {
        showNotFound('shared');
      }
      return;
    }

    var hash = decodeURIComponent(raw);
    if ((m = hash.match(/^scenario-(.+)$/))) {
      showView('draw', moveFocus);
      var s = getScenario(m[1]);
      if (s) {
        if (!s.own) { state.drawn.add(s.id); saveDrawn(); }
        showScenario(s, state.currentId !== s.id);
        updateDrawProgress();
      } else {
        showNotFound(m[1]);
      }
    } else if ((m = hash.match(/^groups-(.+)$/))) {
      showView('groups', moveFocus);
      var parts = m[1].split('-');
      var ids = parts.filter(function (id, i) { return state.byId.has(id) && parts.indexOf(id) === i; });
      renderDeal(ids);
      $('#deal-note').textContent = ids.length < parts.length
        ? 'Some scenarios in this link are no longer in the list, so ' + plural(ids.length, 'group') + ' are shown.'
        : '';
    } else if (hash === 'groups') {
      showView('groups', moveFocus);
      if (state.deal.length) setHash(dealHash());
    } else if (hash === 'how-ai-was-used') {
      showView('ai', moveFocus);
    } else if (hash === 'slides') {
      showView('slides', moveFocus);
    } else if (hash.toLowerCase() === 'qr') {
      showView('qr', moveFocus);
    } else if (hash === 'browse') {
      showView('browse', moveFocus);
    } else {
      showView('draw', moveFocus);
      if (state.currentId != null) setHash('#scenario-' + state.currentId);
      else restoreEmptyState();
    }
  }

  // ---------- Timer ----------

  var timer = { remaining: TIMER_SECONDS * 1000, running: false, endAt: 0, handle: 0, warned: false };

  function formatTime(ms) {
    var secs = Math.ceil(ms / 1000);
    var m = Math.floor(secs / 60);
    var s = secs % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function renderTimer() {
    var el = $('#timer');
    var low = timer.remaining <= WARN_SECONDS * 1000;
    var done = timer.remaining <= 0;
    $('#timer-time').textContent = formatTime(timer.remaining);
    el.classList.toggle('is-running', timer.running);
    el.classList.toggle('is-low', low && !done);
    el.classList.toggle('is-done', done);
    var toggle = $('#timer-toggle');
    var label = timer.running ? 'Pause timer' : (done ? 'Restart timer' : (timer.remaining < TIMER_SECONDS * 1000 ? 'Resume timer' : 'Start timer'));
    toggle.setAttribute('aria-label', label);
    toggle.title = label + ' (T)';
  }

  function tick() {
    timer.remaining = Math.max(0, timer.endAt - Date.now());
    if (!timer.warned && timer.remaining <= WARN_SECONDS * 1000 && timer.remaining > 0) {
      timer.warned = true;
      announce('One minute left.');
    }
    if (timer.remaining <= 0) {
      timer.running = false;
      window.clearInterval(timer.handle);
      announce('Time is up.');
    }
    renderTimer();
  }

  function toggleTimer() {
    if (timer.running) {
      timer.remaining = Math.max(0, timer.endAt - Date.now());
      timer.running = false;
      window.clearInterval(timer.handle);
      renderTimer();
      announce('Timer paused at ' + formatTime(timer.remaining) + '.');
      return;
    }
    if (timer.remaining <= 0) { timer.remaining = TIMER_SECONDS * 1000; timer.warned = false; }
    timer.endAt = Date.now() + timer.remaining;
    timer.running = true;
    timer.handle = window.setInterval(tick, 250);
    renderTimer();
    announce('Timer running: ' + formatTime(timer.remaining) + '.');
  }

  function resetTimer() {
    window.clearInterval(timer.handle);
    timer.running = false;
    timer.remaining = TIMER_SECONDS * 1000;
    timer.warned = false;
    renderTimer();
    announce('Timer reset to ' + formatTime(timer.remaining) + '.');
  }

  // ---------- Full screen ----------

  function fullscreenEnabled() {
    return !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  }
  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }
  function toggleFullscreen() {
    if (!fullscreenEnabled()) return;
    var result;
    if (isFullscreen()) {
      result = (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      var root = document.documentElement;
      result = (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
    }
    if (result && typeof result.catch === 'function') result.catch(function () {});
  }
  function onFullscreenChange() {
    var on = isFullscreen();
    document.documentElement.classList.toggle('is-fullscreen', on);
    $('#fullscreen-label').textContent = on ? 'Exit full screen' : 'Full screen';
    $('#fullscreen-btn').title = (on ? 'Exit full screen' : 'Full screen') + ' (F)';
  }

  // ---------- Light and dark ----------
  // The page follows the device's setting. The switch saves a choice only when it
  // differs from the device, so switching back means "follow the device" again.

  var THEME_KEY = 'spoilt-for-choice:theme';
  var HEADER_COLOURS = { light: '#495968', dark: '#34404B' };
  var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function deviceTheme() { return darkQuery && darkQuery.matches ? 'dark' : 'light'; }
  function chosenTheme() {
    var t = document.documentElement.getAttribute('data-theme');
    return t === 'light' || t === 'dark' ? t : null;
  }
  function currentTheme() { return chosenTheme() || deviceTheme(); }

  function renderTheme() {
    var dark = currentTheme() === 'dark';
    var chosen = chosenTheme();
    document.documentElement.classList.toggle('is-dark', dark);
    var btn = $('#theme-btn');
    btn.setAttribute('aria-pressed', String(dark));
    btn.title = dark ? 'Dark mode is on' : 'Dark mode is off';
    // Phone browser bar colour: matches the header
    $$('meta[name="theme-color"]').forEach(function (meta) {
      var forDark = /dark/.test(meta.getAttribute('media') || '');
      meta.setAttribute('content', HEADER_COLOURS[chosen || (forDark ? 'dark' : 'light')]);
    });
  }

  function toggleTheme() {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    var root = document.documentElement;
    try {
      if (next === deviceTheme()) localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next);
    } catch (e) { /* not saved: still switches for this visit */ }
    if (next === deviceTheme()) root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', next);
    renderTheme();
  }

  function initTheme() {
    $('#theme-btn').addEventListener('click', toggleTheme);
    if (darkQuery) {
      var onDeviceChange = function () { renderTheme(); };
      if (darkQuery.addEventListener) darkQuery.addEventListener('change', onDeviceChange);
      else if (darkQuery.addListener) darkQuery.addListener(onDeviceChange);
    }
    renderTheme();
  }

  // ---------- Keyboard ----------

  function onKeydown(e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target;
    if (t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
    if ($('#own-dialog').open) return;
    var cardDialogOpen = $('#card-dialog').open;
    var key = e.key;

    if (key === ' ' || key === 'Spacebar') {
      if (cardDialogOpen || state.view !== 'draw') return;
      if (t.closest && t.closest('button, summary, label, a')) return; // let the focused control handle it
      e.preventDefault();
      if (!e.repeat) drawScenario();
    } else if (key === 'f' || key === 'F') {
      if (e.repeat) return;
      e.preventDefault();
      toggleFullscreen();
    } else if (key === 't' || key === 'T') {
      if (e.repeat) return;
      e.preventDefault();
      toggleTimer();
    } else if (cardDialogOpen && (key === 'ArrowLeft' || key === 'ArrowRight')) {
      e.preventDefault();
      stepDialog(key === 'ArrowLeft' ? -1 : 1);
    }
  }

  // ---------- Errors ----------

  function showLoadError(err) {
    console.error(err);
    showView('draw');
    var empty = $('#draw-empty');
    empty.hidden = false;
    empty.classList.add('is-error');
    var isFile = location.protocol === 'file:';
    empty.replaceChildren(
      h('h2', { class: 'empty-title', text: 'The scenarios didn’t load' }),
      h('p', { text: isFile
        ? 'Browsers block scenarios.json when the page is opened straight from a file. Serve the folder instead (for example, run python3 -m http.server in it) and open the address it prints.'
        : 'Check that scenarios.json sits next to index.html and is valid JSON, then reload the page.' }),
      h('p', { class: 'error-detail', text: String(err && err.message ? err.message : err) })
    );
    $('#draw-progress').textContent = '';
  }

  // ---------- Offline support ----------

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    var register = function () { navigator.serviceWorker.register('sw.js').catch(function () {}); };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register);
  }

  // ---------- Start ----------

  function bindUI() {
    emptyStateHTML = $('#draw-empty').innerHTML;
    $('#draw-btn').addEventListener('click', drawScenario);
    $('#reset-btn').addEventListener('click', resetDraws);
    bindEmptyActions();
    $$('[data-add-own]').forEach(function (b) {
      if (!b.closest('#draw-empty')) b.addEventListener('click', function () { openOwnDialog(); });
    });

    $('#timer-toggle').addEventListener('click', toggleTimer);
    $('#timer-reset').addEventListener('click', resetTimer);
    renderTimer();

    initTheme();

    // Remember whether the note at the top is minimised (read back by the inline script after it)
    var contextNote = $('#context-note');
    contextNote.addEventListener('toggle', function () {
      try {
        if (contextNote.open) localStorage.removeItem('spoilt-for-choice:note');
        else localStorage.setItem('spoilt-for-choice:note', 'closed');
      } catch (e) { /* storage blocked: the note just opens again next time */ }
    });

    var fsBtn = $('#fullscreen-btn');
    if (fullscreenEnabled()) {
      fsBtn.addEventListener('click', toggleFullscreen);
      document.addEventListener('fullscreenchange', onFullscreenChange);
      document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    } else {
      fsBtn.hidden = true;
    }

    $('#print-btn').addEventListener('click', function () { state.printMode = 'slips'; window.print(); });
    window.addEventListener('beforeprint', buildPrintSheet);

    var toggle = $('#filter-toggle');
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      $('#filter-panel').hidden = !open;
    });

    $('#deal-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var n = parseInt($('#group-count').value, 10);
      if (!isFinite(n) || n < 1) n = 1;
      dealGroups(n);
    });
    var stepGroups = function (delta) {
      var input = $('#group-count');
      var max = parseInt(input.max, 10) || 1;
      var n = parseInt(input.value, 10);
      if (!isFinite(n)) n = 0;
      input.value = String(Math.max(1, Math.min(max, n + delta)));
    };
    $('#group-minus').addEventListener('click', function () { stepGroups(-1); });
    $('#group-plus').addEventListener('click', function () { stepGroups(1); });
    $('#copy-deal-btn').addEventListener('click', function () { copyLink(dealHash(), $('#copy-deal-btn')); });

    var dialog = $('#card-dialog');
    $('#dialog-close').addEventListener('click', function () { closeDialog(); });
    $('#dialog-prev').addEventListener('click', function () { stepDialog(-1); });
    $('#dialog-next').addEventListener('click', function () { stepDialog(1); });
    dialog.addEventListener('close', onDialogClosed);
    dialog.addEventListener('cancel', function (e) { e.preventDefault(); closeDialog(); }); // Escape
    dialog.addEventListener('click', function (e) { if (e.target === dialog) closeDialog(); });

    var ownDialog = $('#own-dialog');
    $('#own-form').addEventListener('submit', submitOwn);
    $('#own-close').addEventListener('click', closeOwnDialog);
    $('#own-cancel').addEventListener('click', closeOwnDialog);
    $('#own-text').addEventListener('input', function () {
      updateOwnCount();
      if (clean($('#own-text').value)) { $('#own-error').textContent = ''; $('#own-text').removeAttribute('aria-invalid'); }
    });
    ownDialog.addEventListener('click', function (e) { if (e.target === ownDialog) closeOwnDialog(); });

    $('#skip-link').addEventListener('click', function (e) {
      e.preventDefault();
      $('#main').focus();
    });

    document.addEventListener('keydown', onKeydown);
    // Make sure the last few keystrokes are saved if the page is closed.
    window.addEventListener('pagehide', function () { flushNotes(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) flushNotes(); });
  }

  function start() {
    bindUI();
    registerServiceWorker();
    loadScenarios().then(function (raw) {
      state.scenarios = normalise(raw);
      if (!state.scenarios.length) throw new Error('scenarios.json has no scenarios in it.');
      state.byId = new Map(state.scenarios.map(function (s) { return [s.id, s]; }));
      state.loaded = true;
      restoreSaved();
      buildFilters();
      buildSettingOptions();
      onFiltersChanged();
      route();
      window.addEventListener('hashchange', route);
      preloadFonts();
    }).catch(showLoadError);
  }

  start();
})();
