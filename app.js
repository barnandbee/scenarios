/* Spoilt for Choice: scenario randomiser.
   Plain JavaScript, no build step. Scenarios come from scenarios.json. */
(function () {
  'use strict';

  // ---------- Settings ----------

  var QUESTIONS = [
    'How might you instinctively act in/approach that scenario?',
    'How might you be a ‘critical mediator’ and engage with and/or plan for student AI use in this scenario?',
    'What is easy and what is difficult in the scenario?'
  ];
  var TIMER_SECONDS = 6 * 60;
  var WARN_SECONDS = 60;
  var STORE_KEY = 'spoilt-for-choice:drawn';
  var ALL = '__all__';
  var FILTER_GROUPS = [
    { key: 'setting', label: 'Setting' },
    { key: 'learning', label: 'Career learning' }
  ];

  var ICON_LINK = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  var ICON_EXPAND = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // ---------- State ----------

  var state = {
    loaded: false,
    scenarios: [],
    byId: new Map(),
    filters: { setting: new Set(), learning: new Set() },
    drawn: new Set(),
    currentId: null,
    deal: [],
    dialogIndex: -1,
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

  // ---------- Data ----------

  function clean(v) { return v == null ? '' : String(v).trim(); }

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

  function restoreDrawn() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
      if (Array.isArray(saved)) saved.forEach(function (id) { if (state.byId.has(String(id))) state.drawn.add(String(id)); });
    } catch (e) { /* storage unavailable: start fresh */ }
  }
  function saveDrawn() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(Array.from(state.drawn))); } catch (e) { /* ignore */ }
  }

  // Load every font face the page uses straight away, while the network is
  // good, so nothing has to be fetched later in the session.
  function preloadFonts() {
    if (!document.fonts || !document.fonts.load) return;
    var text = document.body.textContent + QUESTIONS.join('') +
      state.scenarios.map(function (s) { return s.title + s.text + s.setting + s.learning; }).join('');
    var sample = Array.from(new Set(Array.from(text))).join('');
    ['600 1em "Josefin Sans"', '700 1em "Josefin Sans"',
      '400 1em "Source Sans 3"', '600 1em "Source Sans 3"', '700 1em "Source Sans 3"']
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
    var input = $('#group-count');
    input.max = String(Math.max(1, n));
    updateDrawProgress();
    renderBrowse();
    $('#deal-btn').disabled = n === 0;
    $('#print-btn').title = 'Print ' + plural(n, 'scenario slip');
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
    if (s.setting && !skipSetting) items.push(h('li', { class: 'tag tag-setting' }, h('span', { class: 'visually-hidden', text: 'Setting: ' }), s.setting));
    if (s.learning) items.push(h('li', { class: 'tag tag-learning' }, h('span', { class: 'visually-hidden', text: 'Career learning: ' }), s.learning));
    if (!items.length) return null;
    return h('ul', { class: 'tags' + (extraClass ? ' ' + extraClass : ''), 'aria-label': 'Tags' }, items);
  }

  function questionsBlock() {
    return h('section', { class: 'questions', 'aria-label': 'Discussion questions' },
      h('h3', { class: 'questions-title', text: 'Discuss' }),
      h('ol', null, QUESTIONS.map(function (q) { return h('li', { text: q }); }))
    );
  }

  function copyButton(hash, label, ariaLabel, extraClass) {
    var btn = h('button', { type: 'button', class: 'btn btn-quiet btn-small copy-btn' + (extraClass ? ' ' + extraClass : ''), 'aria-label': ariaLabel },
      h('span', { icon: ICON_LINK, style: 'display:contents' }),
      h('span', { class: 'copy-label', text: label })
    );
    btn.addEventListener('click', function () { copyLink(hash, btn); });
    return btn;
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

  function scenarioCard(s, opts) {
    opts = opts || {};
    return h('article', { class: 'scenario-card', 'aria-labelledby': opts.titleId || null },
      h('h2', { class: 'scenario-title', id: opts.titleId || null, text: s.title }),
      h('p', { class: 'scenario-text', text: s.text }),
      h('div', { class: 'scenario-meta' },
        tagsList(s),
        h('div', { class: 'scenario-ref' },
          h('p', { class: 'scenario-num', text: 'Scenario ' + s.id }),
          copyButton('#scenario-' + s.id, 'Copy link', 'Copy link to scenario ' + s.id)
        )
      ),
      questionsBlock()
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
  }

  function drawScenario() {
    if (!state.loaded) return;
    var list = pool();
    if (!list.length) { announce('No scenarios match these filters.'); return; }
    var remaining = list.filter(function (s) { return !state.drawn.has(s.id); });
    if (!remaining.length) {
      // Every scenario in this filter has been drawn: start a new round.
      list.forEach(function (s) { state.drawn.delete(s.id); });
      remaining = list.length > 1 ? list.filter(function (s) { return s.id !== state.currentId; }) : list;
    }
    var pick = remaining[randomInt(remaining.length)];
    state.drawn.add(pick.id);
    saveDrawn();
    showScenario(pick, true);
    setHash('#scenario-' + pick.id);
    updateDrawProgress();
    announce('Scenario ' + pick.id + ': ' + pick.title + '. ' + progressText() + '.');
  }

  function resetDraws() {
    state.drawn.clear();
    state.currentId = null;
    saveDrawn();
    var card = $('#draw-stage .scenario-card');
    if (card) card.remove();
    $('#draw-empty').hidden = false;
    setHash('#draw');
    updateDrawProgress();
    announce('Reset. ' + progressText() + '.');
    $('#draw-btn').focus();
  }

  function showNotFound(id) {
    var stage = $('#draw-stage');
    var old = $('.scenario-card', stage);
    if (old) old.remove();
    state.currentId = null;
    var empty = $('#draw-empty');
    empty.hidden = false;
    empty.replaceChildren(
      h('h2', { class: 'empty-title', text: 'Scenario ' + id + ' isn’t in the list' }),
      h('p', { text: 'The link may be out of date. Press Draw a scenario to pick one at random, or open Browse all.' })
    );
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

  // Columns for the projected grid: 6 groups sit as 3 x 2, 8 as 4 x 2, and so on.
  function columnsFor(n) {
    if (n <= 4) return n;
    if (n <= 6 || n === 9) return 3;
    return 4;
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
    $('#dialog-body').replaceChildren(scenarioCard(s, { titleId: 'dialog-title' }));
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

  function closeDialog() {
    var dialog = $('#card-dialog');
    if (!dialog.open) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    onDialogClosed();
  }

  function onDialogClosed() {
    var opener = $('.group-open[data-index="' + state.dialogIndex + '"]');
    if (opener) opener.focus();
  }

  // ---------- Browse ----------

  function renderBrowse() {
    if (!state.loaded) return;
    var list = pool();
    var total = state.scenarios.length;
    $('#browse-count').textContent = filtersActive() ? 'Showing ' + list.length + ' of ' + total : plural(total, 'scenario');

    var groups = new Map();
    list.forEach(function (s) {
      var key = s.setting || 'Other';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s);
    });

    var wrap = $('#browse-list');
    var sections = [];
    groups.forEach(function (items, name) {
      sections.push(h('section', { class: 'browse-section' },
        h('h2', { class: 'browse-heading' }, name, h('span', { class: 'count', text: plural(items.length, 'scenario') })),
        h('ul', { class: 'browse-grid' }, items.map(browseCard))
      ));
    });
    if (!sections.length) {
      sections.push(h('div', { class: 'empty-state' }, h('p', { text: 'No scenarios match these filters.' })));
    }
    wrap.replaceChildren.apply(wrap, sections);
  }

  function browseCard(s) {
    return h('li', null,
      h('article', { class: 'browse-card' },
        h('p', { class: 'scenario-num', text: 'Scenario ' + s.id }),
        h('h3', { text: s.title }),
        tagsList(s, 'tags-small', true), // setting is already the section heading
        h('p', { class: 'browse-text', text: s.text }),
        h('div', { class: 'browse-actions' },
          h('a', { class: 'btn btn-primary btn-small', href: '#scenario-' + s.id, 'aria-label': 'Show scenario ' + s.id + ', ' + s.title + ', on screen' }, 'Show on screen'),
          copyButton('#scenario-' + s.id, 'Copy link', 'Copy link to scenario ' + s.id)
        )
      )
    );
  }

  // ---------- Print ----------

  function buildPrintSheet() {
    if (!state.loaded) return;
    var list = pool();
    var sheet = $('#print-sheet');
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
      h('p', { class: 'slip-foot', text: 'Spoilt for Choice · NAGCAS 2026' })
    );
  }

  // ---------- Views and routing ----------

  function showView(view, moveFocus) {
    var changed = state.view !== view;
    state.view = view;
    $$('.view').forEach(function (el) { el.hidden = el.dataset.view !== view; });
    $$('[data-view-link]').forEach(function (a) {
      if (a.dataset.viewLink === view) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    var viewEl = $('#view-' + view);
    placeFilters(viewEl);
    if (changed && moveFocus) {
      window.scrollTo(0, 0);
      var heading = $('h1', viewEl);
      if (heading) heading.focus({ preventScroll: true });
    }
  }

  function route(event) {
    if (!state.loaded) return;
    var moveFocus = !!event;
    var hash = decodeURIComponent(location.hash.replace(/^#/, ''));
    var m;
    if ($('#card-dialog').open) closeDialog();

    if ((m = hash.match(/^scenario-(.+)$/))) {
      showView('draw', moveFocus);
      var s = state.byId.get(m[1]);
      if (s) {
        state.drawn.add(s.id);
        saveDrawn();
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
    } else if (hash === 'browse') {
      showView('browse', moveFocus);
    } else {
      showView('draw', moveFocus);
      if (state.currentId != null) setHash('#scenario-' + state.currentId);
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

  // ---------- Keyboard ----------

  function onKeydown(e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target;
    if (t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
    var dialogOpen = $('#card-dialog').open;
    var key = e.key;

    if (key === ' ' || key === 'Spacebar') {
      if (dialogOpen || state.view !== 'draw') return;
      if (t.closest && t.closest('button, summary, label')) return; // let the focused control handle it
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
    } else if (dialogOpen && (key === 'ArrowLeft' || key === 'ArrowRight')) {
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
    $('#draw-btn').addEventListener('click', drawScenario);
    $('#reset-btn').addEventListener('click', resetDraws);

    $('#timer-toggle').addEventListener('click', toggleTimer);
    $('#timer-reset').addEventListener('click', resetTimer);
    renderTimer();

    var fsBtn = $('#fullscreen-btn');
    if (fullscreenEnabled()) {
      fsBtn.addEventListener('click', toggleFullscreen);
      document.addEventListener('fullscreenchange', onFullscreenChange);
      document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    } else {
      fsBtn.hidden = true;
    }

    $('#print-btn').addEventListener('click', function () { buildPrintSheet(); window.print(); });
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
    $('#dialog-close').addEventListener('click', closeDialog);
    $('#dialog-prev').addEventListener('click', function () { stepDialog(-1); });
    $('#dialog-next').addEventListener('click', function () { stepDialog(1); });
    dialog.addEventListener('close', onDialogClosed);
    dialog.addEventListener('cancel', function (e) { e.preventDefault(); closeDialog(); }); // Escape
    dialog.addEventListener('click', function (e) { if (e.target === dialog) closeDialog(); });

    $('#skip-link').addEventListener('click', function (e) {
      e.preventDefault();
      $('#main').focus();
    });

    document.addEventListener('keydown', onKeydown);
  }

  function start() {
    bindUI();
    registerServiceWorker();
    loadScenarios().then(function (raw) {
      state.scenarios = normalise(raw);
      if (!state.scenarios.length) throw new Error('scenarios.json has no scenarios in it.');
      state.byId = new Map(state.scenarios.map(function (s) { return [s.id, s]; }));
      state.loaded = true;
      restoreDrawn();
      buildFilters();
      onFiltersChanged();
      route();
      window.addEventListener('hashchange', route);
      preloadFonts();
    }).catch(showLoadError);
  }

  start();
})();
