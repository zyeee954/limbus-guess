/* 猜技能模式：三种范围（猜我方 / 猜敌方 / 猜全部），8 次机会。
 * 线索：罪孽属性 / 币数 / 基础威力 / 硬币威力 / 效果关键词 / 触发时机。
 * 判定：六项信息全部相同即算猜对，不要求是同一个技能。
 */
(function () {
  'use strict';

  var IDS = Array.isArray(window.LIMBUS_DATA) ? window.LIMBUS_DATA : [];
  var EGOS = Array.isArray(window.LIMBUS_EGOS) ? window.LIMBUS_EGOS : [];
  var ENEMIES = Array.isArray(window.LIMBUS_ENEMIES) ? window.LIMBUS_ENEMIES : [];
  var ABNS = Array.isArray(window.LIMBUS_ABNORMALITIES) ? window.LIMBUS_ABNORMALITIES : [];
  var ASSISTS = Array.isArray(window.LIMBUS_ASSISTS) ? window.LIMBUS_ASSISTS : [];

  var MAX_ATTEMPTS = 8;
  var STATS_KEY = 'limbusGuessSkillStatsV1';
  var GAME_KEY = 'limbusGuessSkillCurrentV1';
  var MODE_KEY = 'limbusGuessSkillModeV1';

  var SIN_ZH = {
    Wrath: '暴怒', Lust: '色欲', Sloth: '怠惰', Gluttony: '暴食',
    Gloom: '忧郁', Pride: '傲慢', Envy: '嫉妒'
  };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clean(s) { return String(s || '').toLowerCase().replace(/[\s·・,，:：/|()（）\[\]]/g, ''); }
  function sinZh(s) { return SIN_ZH[s] || s || '—'; }

  // ---------- 题库 ----------
  var POOLS = { ours: [], enemy: [], all: [] };
  var byKey = {};

  function addEntry(mode, entry, seen) {
    if (seen[entry.key]) return;
    seen[entry.key] = true;
    POOLS[mode].push(entry);
    byKey[entry.key] = entry;
  }

  function addOurs(entry) {
    addEntry('ours', entry, seenOurs);
  }

  var seenOurs = {};
  IDS.forEach(function (id) {
    (id.skills || []).forEach(function (s) {
      if (s.sin == null || s.coins == null || s.base == null || s.coinPower == null) return;
      addOurs({
        key: 'i:' + s.id, mode: 'ours', skillId: s.id,
        name: s.nameZh || s.name || '', nameEn: s.name || '',
        owner: id.nameZh + (id.titleZh ? ' · ' + id.titleZh : ''),
        ownerShort: id.nameZh,
        ownerAliases: (id.aliases || []).join(' '),
        sin: s.sin, coins: s.coins, base: s.base, coinPower: s.coinPower,
        effectKeywords: s.effectKeywords || [], timingKeywords: s.timingKeywords || [],
        effect: s.effect || '', slot: s.slot || '', kindLabel: s.slot || '人格技能'
      });
    });
  });

  EGOS.forEach(function (e) {
    (e.skills || []).forEach(function (s) {
      if (s.sin == null || s.coins == null || s.basePower == null || s.coinPower == null) return;
      addOurs({
        key: 'e:' + s.skillId, mode: 'ours', skillId: s.skillId,
        name: s.name || '', nameEn: '',
        owner: (e.nameZh || e.nameEn) + (e.sinnerZh ? ' · ' + e.sinnerZh : ''),
        ownerShort: e.nameZh || e.nameEn,
        ownerAliases: (e.aliases || []).join(' '),
        sin: s.sin, coins: s.coins, base: s.basePower, coinPower: s.coinPower,
        effectKeywords: s.effectKeywords || [], timingKeywords: s.timingKeywords || [],
        effect: s.effect || '', slot: s.kind || '', kindLabel: s.kind === 'corrosion' ? '侵蚀' : '觉醒'
      });
    });
  });

  [ASSISTS].forEach(function (list) {
    (list || []).forEach(function (u) {
      (u.skills || []).forEach(function (s) {
        var base = s.base != null ? s.base : s.basePower;
        if (s.sin == null || s.coins == null || base == null || s.coinPower == null) return;
        addOurs({
          key: 'a:' + s.skillId, mode: 'ours', skillId: s.skillId,
          name: s.name || s.nameEn || '', nameEn: s.nameEn || '',
          owner: (u.nameZh || u.nameEn || '') + ' · 助战',
          ownerShort: u.nameZh || u.nameEn || '',
          ownerAliases: (u.aliases || []).join(' '),
          sin: s.sin, coins: s.coins, base: base, coinPower: s.coinPower,
          effectKeywords: s.effectKeywords || [], timingKeywords: s.timingKeywords || [],
          effect: s.effect || '', slot: '', kindLabel: '助战'
        });
      });
    });
  });

  var seenEnemy = {};
  function addEnemy(entry) { addEntry('enemy', entry, seenEnemy); }

  [ENEMIES, ABNS].forEach(function (list, idx) {
    (list || []).forEach(function (u) {
      (u.skills || []).forEach(function (s) {
        var base = s.base != null ? s.base : s.basePower;
        if (s.sin == null || s.coins == null || base == null || s.coinPower == null) return;
        var isAbn = idx === 1;
        addEnemy({
          key: (isAbn ? 'n:' : 'x:') + s.skillId, mode: 'enemy', skillId: s.skillId,
          name: s.name || s.nameEn || '', nameEn: s.nameEn || '',
          owner: (u.nameZh || u.nameEn || '') + (isAbn ? ' · 异想体' : ''),
          ownerShort: u.nameZh || u.nameEn || '',
          ownerAliases: (u.aliases || []).join(' '),
          sin: s.sin, coins: s.coins, base: base, coinPower: s.coinPower,
          effectKeywords: s.effectKeywords || [], timingKeywords: s.timingKeywords || [],
          effect: s.effect || '', slot: '', kindLabel: isAbn ? '异想体' : '敌方'
        });
      });
    });
  });

  var seenAll = {};
  POOLS.ours.concat(POOLS.enemy).forEach(function (e) { addEntry('all', e, seenAll); });

  // ---------- 比较 ----------
  function cmpEnum(g, a) {
    if (g == null || a == null) return 'miss';
    return g === a ? 'hit' : 'miss';
  }
  function cmpNum(g, a, tol) {
    if (g == null || a == null) return { status: 'miss', dir: '' };
    var diff = Math.abs(a - g);
    return {
      status: diff === 0 ? 'hit' : (diff <= tol ? 'near' : 'miss'),
      dir: a > g ? '↑' : (a < g ? '↓' : '')
    };
  }
  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    return a.every(function (x) { return b.indexOf(x) !== -1; });
  }
  function cmpSet(g, a) {
    if (sameSet(g, a)) return 'hit';
    var inter = g.filter(function (x) { return a.indexOf(x) !== -1; });
    if (!inter.length) return 'miss';
    if (g.length > a.length && a.every(function (x) { return g.indexOf(x) !== -1; })) return 'super';
    if (a.length > g.length && g.every(function (x) { return a.indexOf(x) !== -1; })) return 'sub';
    return 'near';
  }
  function signature(x) {
    return [
      x.sin, x.coins, x.base, x.coinPower,
      (x.effectKeywords || []).slice().sort().join('\u0001'),
      (x.timingKeywords || []).slice().sort().join('\u0001')
    ].join('\u0002');
  }

  // ---------- 战绩 ----------
  function loadStats() {
    try {
      var raw = localStorage.getItem(STATS_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && typeof s.played === 'number') {
          s.dist = Array.isArray(s.dist) && s.dist.length === MAX_ATTEMPTS ? s.dist : new Array(MAX_ATTEMPTS).fill(0);
          return s;
        }
      }
    } catch (e) { /* ignore */ }
    return { played: 0, wins: 0, streak: 0, best: 0, dist: new Array(MAX_ATTEMPTS).fill(0) };
  }
  function saveStats(s) { try { localStorage.setItem(STATS_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ } }
  function renderStats() {
    var s = loadStats();
    $('#sk-stat-played').textContent = s.played;
    $('#sk-stat-winrate').textContent = s.played ? Math.round((s.wins / s.played) * 100) + '%' : '0%';
    $('#sk-stat-streak').textContent = s.streak;
    $('#sk-stat-best').textContent = s.best;
    var dist = $('#sk-dist'), labels = $('#sk-dist-labels');
    dist.innerHTML = ''; if (labels) labels.innerHTML = '';
    var max = Math.max.apply(null, s.dist.concat([1]));
    s.dist.forEach(function (n, i) {
      var bar = document.createElement('div');
      bar.className = 'bar' + (n ? ' has' : '');
      bar.style.height = (n ? Math.max(12, Math.round((n / max) * 100)) : 4) + '%';
      bar.title = '第 ' + (i + 1) + ' 次猜中：' + n + ' 局';
      dist.appendChild(bar);
      if (labels) { var sp = document.createElement('span'); sp.textContent = i + 1; labels.appendChild(sp); }
    });
  }
  function recordGame(won, attempts) {
    var s = loadStats();
    s.played += 1;
    if (won) { s.wins += 1; s.streak += 1; s.best = Math.max(s.best, s.streak); s.dist[Math.min(attempts, MAX_ATTEMPTS) - 1] += 1; }
    else { s.streak = 0; }
    saveStats(s); renderStats();
  }

  // ---------- 搜索 ----------
  var ALIASES = {};
  function buildAliases() {
    ALIASES = {};
    POOLS.all.forEach(function (e) {
      ALIASES[e.key] = clean([e.name, e.nameEn, e.owner, e.ownerShort, e.ownerAliases, sinZh(e.sin)].join(' '));
    });
  }
  buildAliases();

  function search(q) {
    var query = String(q || '').trim().toLowerCase();
    if (!query) return [];
    var tokens = query.split(/\s+/).map(clean).filter(Boolean);
    var pool = state ? POOLS[state.mode] : POOLS.all;
    var hits = pool.filter(function (e) {
      var hay = ALIASES[e.key] || '';
      return tokens.every(function (t) { return hay.indexOf(t) !== -1; });
    });
    hits.sort(function (a, b) {
      var qn = clean(query);
      var ae = clean(a.name) === qn ? 0 : 1;
      var be = clean(b.name) === qn ? 0 : 1;
      return ae - be;
    });
    return hits.slice(0, 30);
  }
  function exactMatches(q, list) {
    var qn = clean(q);
    return list.filter(function (e) { return clean(e.name) === qn; });
  }

  // ---------- 状态 ----------
  var state = null;
  var suggestItems = [], suggestIndex = -1, suggestNavigated = false;

  function saveGame() { try { localStorage.setItem(GAME_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }
  function loadGame() {
    try {
      var raw = localStorage.getItem(GAME_KEY);
      if (raw) {
        var g = JSON.parse(raw);
        if (g && g.mode && POOLS[g.mode] && byKey[g.answerKey] && Array.isArray(g.guesses)) return g;
      }
    } catch (e) { /* ignore */ }
    return null;
  }
  function currentMode() { return (state && state.mode) || 'ours'; }
  function renderModeButtons() {
    $$('#panel-skillg .sk-mode-btn').forEach(function (b) {
      b.classList.toggle('btn-primary', b.dataset.mode === currentMode());
      b.classList.toggle('btn-ghost', b.dataset.mode !== currentMode());
      var n = POOLS[b.dataset.mode] ? POOLS[b.dataset.mode].length : 0;
      b.textContent = b.dataset.label + '（' + n + '）';
    });
  }
  function updateAttempts() {
    $('#sk-attempts-label').innerHTML = '剩余机会 <b>' + (MAX_ATTEMPTS - state.guesses.length) + '</b> / ' + MAX_ATTEMPTS;
  }
  function modeLabel(mode) {
    return mode === 'ours' ? '我方' : (mode === 'enemy' ? '敌方' : '全部');
  }
  function newGame(mode) {
    mode = mode || currentMode();
    var pool = POOLS[mode] || [];
    if (!pool.length) {
      toast(mode === 'enemy'
        ? '敌方技能缺少数值字段（罪孽属性 / 币数 / 基础威力 / 硬币威力），暂时无法开局'
        : '这个范围没有可用的技能数据');
      return;
    }
    var pick = pool[Math.floor(Math.random() * pool.length)];
    state = { mode: mode, answerKey: pick.key, guesses: [], solved: false, ended: false };
    try { localStorage.setItem(MODE_KEY, mode); } catch (e) { /* ignore */ }
    saveGame();
    $('#sk-table-wrap').hidden = true;
    $('#sk-feedback-body').innerHTML = '';
    $('#sk-result-card').hidden = true;
    $('#sk-answer-card').hidden = true;
    $('#sk-status-msg').className = 'status-msg';
    $('#sk-status-msg').textContent = '【' + modeLabel(mode) + '】猜一个技能，六项信息全部相同即算猜对。';
    updateAttempts();
    renderModeButtons();
    $('#sk-guess-input').value = '';
    $('#sk-guess-input').disabled = false;
    $('#sk-btn-submit').disabled = false;
    renderStats();
  }

  function feedbackRow(guess, answer) {
    var coins = cmpNum(guess.coins, answer.coins, 1);
    var base = cmpNum(guess.base, answer.base, 2);
    var cp = cmpNum(guess.coinPower, answer.coinPower, 1);
    return [
      { v: sinZh(guess.sin), status: cmpEnum(guess.sin, answer.sin), dir: '' },
      { v: guess.coins == null ? '—' : guess.coins, status: coins.status, dir: coins.dir },
      { v: guess.base == null ? '—' : guess.base, status: base.status, dir: base.dir },
      { v: guess.coinPower == null ? '—' : guess.coinPower, status: cp.status, dir: cp.dir },
      { v: (guess.effectKeywords || []).join(' / ') || '—',
        status: cmpSet(guess.effectKeywords || [], answer.effectKeywords || []), dir: '' },
      { v: (guess.timingKeywords || []).join(' / ') || '—',
        status: cmpSet(guess.timingKeywords || [], answer.timingKeywords || []), dir: '' }
    ];
  }

  function renderRow(guess, cols) {
    var tr = document.createElement('tr');
    var td0 = document.createElement('td');
    td0.className = 'guess-cell';
    var name = document.createElement('span');
    name.innerHTML = '<b>' + esc(guess.name || '—') + '</b>' +
      '<span class="g-title">' + esc(guess.owner) + '</span>';
    td0.appendChild(name);
    tr.appendChild(td0);
    cols.forEach(function (c) {
      var td = document.createElement('td');
      td.className = c.status || 'miss';
      var text = (c.v == null || c.v === '') ? '—' : c.v;
      td.innerHTML = esc(text) + (c.dir ? '<span class="arrow">' + c.dir + '</span>' : '');
      tr.appendChild(td);
    });
    return tr;
  }

  function submitGuess(key) {
    if (!state || state.ended) return;
    var guess = byKey[key];
    if (!guess) return;
    var answer = byKey[state.answerKey];
    if (!answer) return;
    if (state.guesses.indexOf(key) !== -1) { toast('这个技能已经猜过了'); return; }
    state.guesses.push(key);
    $('#sk-feedback-body').appendChild(renderRow(guess, feedbackRow(guess, answer)));
    $('#sk-table-wrap').hidden = false;
    updateAttempts();

    var won = signature(guess) === signature(answer);
    if (won) { state.solved = true; state.ended = true; finishGame(true, guess); }
    else if (state.guesses.length >= MAX_ATTEMPTS) { state.ended = true; finishGame(false, guess); }
    else {
      saveGame();
      $('#sk-status-msg').className = 'status-msg';
      $('#sk-status-msg').textContent = '还没中，继续猜。剩余 ' + (MAX_ATTEMPTS - state.guesses.length) + ' 次机会。';
    }
    $('#sk-guess-input').value = '';
    hideSuggest();
  }

  function finishGame(won, lastGuess) {
    var answer = byKey[state.answerKey];
    var n = state.guesses.length;
    recordGame(won, n);
    saveGame();
    $('#sk-guess-input').disabled = true;
    $('#sk-btn-submit').disabled = true;
    var msg = $('#sk-status-msg');
    if (won) {
      msg.className = 'status-msg ok';
      msg.textContent = lastGuess && lastGuess.key !== answer.key
        ? '猜中了！你猜的「' + lastGuess.name + '」与答案信息完全相同。'
        : '猜中了！答案就是「' + answer.name + '」，用了 ' + n + ' 次机会。';
    } else {
      msg.className = 'status-msg bad';
      msg.textContent = '机会用完了，答案是「' + answer.name + '（' + answer.owner + '）」。';
    }
    var card = $('#sk-result-card');
    card.hidden = false;
    card.innerHTML =
      '<h2>' + (won ? '🎉 猜中了' : '💀 惜败') + '</h2>' +
      '<p>答案：<b style="color:#ffe9b0">' + esc(answer.name) + '</b> · ' + esc(answer.owner) + '</p>' +
      '<p>罪孽属性：' + esc(sinZh(answer.sin)) + ' · 币数：' + esc(answer.coins) +
      ' · 基础威力：' + esc(answer.base) + ' · 硬币威力：' + esc(answer.coinPower) + '</p>' +
      '<p>效果关键词：' + esc((answer.effectKeywords || []).join(' / ') || '—') + '</p>' +
      '<p>触发时机：' + esc((answer.timingKeywords || []).join(' / ') || '—') + '</p>' +
      '<p style="font-size:12px;color:#b9b0cf;white-space:pre-wrap">' + esc(answer.effect || '') + '</p>' +
      '<div style="margin-top:12px"><button class="btn btn-primary" id="sk-btn-again" type="button">再来一局</button></div>';
    var again = $('#sk-btn-again');
    if (again) again.addEventListener('click', function () { newGame(state.mode); });

    var ac = $('#sk-answer-card');
    ac.hidden = false;
    $('#sk-answer-body').innerHTML =
      '<div class="a-name">' + esc(answer.name) + '</div>' +
      '<div class="a-en">' + esc(answer.owner) + '</div>' +
      '<div class="a-meta">' + esc(sinZh(answer.sin)) + ' · ' + esc(answer.coins) + ' 币 · 基础 ' +
      esc(answer.base) + ' · 硬币 +' + esc(answer.coinPower) + '</div>';
  }

  // ---------- 建议下拉 ----------
  function hideSuggest() { $('#sk-suggest').hidden = true; suggestItems = []; suggestIndex = -1; suggestNavigated = false; }
  function renderSuggest(list) {
    var ul = $('#sk-suggest');
    ul.innerHTML = '';
    suggestItems = list;
    suggestIndex = list.length ? 0 : -1;
    suggestNavigated = false;
    if (!list.length) {
      ul.hidden = false;
      ul.innerHTML = '<li class="s-empty">没有匹配的技能</li>';
      return;
    }
    list.forEach(function (e, i) {
      var li = document.createElement('li');
      li.className = i === suggestIndex ? 'active' : '';
      li.innerHTML =
        '<span class="s-name"><b>' + esc(e.name) + '</b> · ' + esc(e.owner) + '</span>' +
        '<span class="s-title">' + esc(sinZh(e.sin)) + ' ' + esc(e.coins) + '币 ' + esc(e.base) + '+' + esc(e.coinPower) + '</span>';
      li.addEventListener('mousedown', function (ev) {
        ev.preventDefault();
        $('#sk-guess-input').value = displayName(e);
        hideSuggest();
        submitGuess(e.key);
      });
      ul.appendChild(li);
    });
    ul.hidden = false;
  }
  function displayName(e) { return e.name + ' · ' + e.owner; }
  function onInput() {
    var q = $('#sk-guess-input').value;
    if (!q.trim()) { hideSuggest(); return; }
    suggestNavigated = false;
    renderSuggest(search(q));
  }
  function submitFromInput() {
    var q = $('#sk-guess-input').value.trim();
    if (!q) return;
    var list = search(q);
    if (!list.length) { toast('没找到这个技能，换个名字或归属试试'); return; }
    var exact = exactMatches(q, list);
    if (exact.length === 1 && list.length === 1) { submitGuess(list[0].key); return; }
    if (list.length === 1) { submitGuess(list[0].key); return; }
    renderSuggest(list);
    toast('有 ' + list.length + ' 个匹配，请从列表里选一个');
  }
  function onKeydown(e) {
    var ul = $('#sk-suggest');
    if (ul.hidden) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      suggestIndex = Math.min(suggestIndex + 1, suggestItems.length - 1);
      suggestNavigated = true;
      $$('#sk-suggest li').forEach(function (li, i) { li.classList.toggle('active', i === suggestIndex); });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      suggestIndex = Math.max(suggestIndex - 1, 0);
      suggestNavigated = true;
      $$('#sk-suggest li').forEach(function (li, i) { li.classList.toggle('active', i === suggestIndex); });
    } else if (e.key === 'Escape') { hideSuggest(); }
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2200);
  }

  function init() {
    if (!POOLS.all.length) return;
    try {
      var savedMode = localStorage.getItem(MODE_KEY);
      if (savedMode && POOLS[savedMode]) state = null;
    } catch (e) { /* ignore */ }

    $('#sk-btn-new').addEventListener('click', function () { newGame(currentMode()); });
    $('#sk-btn-submit').addEventListener('click', submitFromInput);
    $$('#panel-skillg .sk-mode-btn').forEach(function (b) {
      b.addEventListener('click', function () { newGame(b.dataset.mode); });
    });
    var input = $('#sk-guess-input');
    input.addEventListener('input', onInput);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var active = $('#sk-suggest li.active');
        if (!$('#sk-suggest').hidden && active && suggestItems.length && suggestNavigated) {
          var idx = $$('#sk-suggest li').indexOf(active);
          if (idx >= 0 && idx < suggestItems.length) {
            var e0 = suggestItems[idx];
            input.value = displayName(e0);
            hideSuggest();
            submitGuess(e0.key);
            return;
          }
        }
        submitFromInput();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { onKeydown(e); }
      else if (e.key === 'Escape') { hideSuggest(); }
    });
    document.addEventListener('click', function (ev) {
      if (!ev.target.closest('#sk-guess-box')) hideSuggest();
    });

    var saved = loadGame();
    if (saved) {
      state = saved;
      var answer = byKey[state.answerKey];
      state.guesses.forEach(function (k) {
        var g = byKey[k];
        if (!g) return;
        $('#sk-feedback-body').appendChild(renderRow(g, feedbackRow(g, answer)));
      });
      $('#sk-table-wrap').hidden = state.guesses.length === 0;
      updateAttempts();
      renderModeButtons();
      if (state.ended) {
        $('#sk-guess-input').disabled = true;
        $('#sk-btn-submit').disabled = true;
        var msg = $('#sk-status-msg');
        if (state.solved) { msg.className = 'status-msg ok'; msg.textContent = '上一局已猜中：' + answer.name; }
        else { msg.className = 'status-msg bad'; msg.textContent = '上一局机会用完了，答案是：' + answer.name; }
      } else {
        $('#sk-status-msg').textContent = '继续上一局（【' + modeLabel(state.mode) + '】），还剩 ' +
          (MAX_ATTEMPTS - state.guesses.length) + ' 次机会。';
      }
    } else {
      var savedMode = 'ours';
      try { savedMode = localStorage.getItem(MODE_KEY) || 'ours'; } catch (e) { /* ignore */ }
      newGame(POOLS[savedMode] ? savedMode : 'ours');
    }
    renderModeButtons();
    renderStats();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
