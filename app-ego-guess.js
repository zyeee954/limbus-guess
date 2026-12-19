/* 猜 E.G.O 模式：线索为 所属罪人 / 等级 / 罪孽属性 / 攻击容量，8 次机会。 */
(function () {
  'use strict';

  var DATA = Array.isArray(window.LIMBUS_EGOS) ? window.LIMBUS_EGOS : [];
  var MAX_ATTEMPTS = 8;
  var STATS_KEY = 'limbusGuessEgoStatsV1';
  var GAME_KEY = 'limbusGuessEgoCurrentV1';

  var SIN_ZH = {
    Wrath: '暴怒', Lust: '色欲', Sloth: '怠惰', Gluttony: '暴食',
    Gloom: '忧郁', Pride: '傲慢', Envy: '嫉妒'
  };
  var GRADE_ORDER = { ZAYIN: 1, TETH: 2, HE: 3, WAW: 4, ALEPH: 5 };

  var byId = {};
  DATA.forEach(function (e) { byId[e.id] = e; });

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clean(s) { return String(s || '').toLowerCase().replace(/[\s·・,，:：/|()（）\[\]]/g, ''); }
  function primarySin(e) { return (e.skills && e.skills[0] && e.skills[0].sin) || ''; }
  function displayName(e) { return (e.nameZh || e.nameEn) + ' · ' + e.sinnerZh; }

  function cmpEnum(g, a) {
    if (g == null || a == null) return 'miss';
    return g === a ? 'hit' : 'miss';
  }
  // 等级：相同绿，差 1 黄，差 ≥2 灰，带 ↑↓
  function cmpGrade(g, a) {
    var gi = GRADE_ORDER[g] || 0, ai = GRADE_ORDER[a] || 0;
    if (!gi || !ai) return { status: 'miss', dir: '' };
    var diff = Math.abs(ai - gi);
    return {
      status: diff === 0 ? 'hit' : (diff === 1 ? 'near' : 'miss'),
      dir: ai > gi ? '↑' : (ai < gi ? '↓' : '')
    };
  }
  // 攻击容量：相同绿，差 1 黄，差 ≥2 灰，带 ↑↓
  function cmpWeight(g, a) {
    if (g == null || a == null) return { status: 'miss', dir: '' };
    var diff = Math.abs(a - g);
    return {
      status: diff === 0 ? 'hit' : (diff === 1 ? 'near' : 'miss'),
      dir: a > g ? '↑' : (a < g ? '↓' : '')
    };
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
    $('#eg-stat-played').textContent = s.played;
    $('#eg-stat-winrate').textContent = s.played ? Math.round((s.wins / s.played) * 100) + '%' : '0%';
    $('#eg-stat-streak').textContent = s.streak;
    $('#eg-stat-best').textContent = s.best;
    var dist = $('#eg-dist'), labels = $('#eg-dist-labels');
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
  DATA.forEach(function (e) {
    ALIASES[e.id] = (e.aliases || []).concat([e.nameZh, e.nameEn, e.nameKr, e.sinnerZh, e.sinner, e.abnormality, e.grade])
      .filter(Boolean).join(' | ').toLowerCase();
  });
  function search(q) {
    var query = String(q || '').trim().toLowerCase();
    if (!query) return [];
    var tokens = query.split(/\s+/).map(clean).filter(Boolean);
    var hits = DATA.filter(function (e) {
      var hay = clean(ALIASES[e.id]);
      return tokens.every(function (t) { return hay.indexOf(t) !== -1; });
    });
    hits.sort(function (a, b) {
      var qn = clean(query);
      var ae = (clean(a.nameZh) === qn || clean(a.nameEn) === qn || aliasHit(a, qn)) ? 0 : 1;
      var be = (clean(b.nameZh) === qn || clean(b.nameEn) === qn || aliasHit(b, qn)) ? 0 : 1;
      return ae - be;
    });
    return hits.slice(0, 30);
  }
  function aliasHit(e, qn) {
    return (e.aliases || []).some(function (a) { return clean(a) === qn; });
  }
  function exactMatches(q, list) {
    var qn = clean(q);
    return list.filter(function (e) {
      return clean(e.nameZh) === qn || clean(e.nameEn) === qn || clean(e.nameZh + e.sinnerZh) === qn || aliasHit(e, qn);
    });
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
        if (g && byId[g.answerId] && Array.isArray(g.guesses)) return g;
      }
    } catch (e) { /* ignore */ }
    return null;
  }
  function updateAttempts() {
    var left = MAX_ATTEMPTS - state.guesses.length;
    $('#eg-attempts-label').innerHTML = '剩余机会 <b>' + left + '</b> / ' + MAX_ATTEMPTS;
  }
  function newGame() {
    var pick = DATA[Math.floor(Math.random() * DATA.length)];
    state = { answerId: pick.id, guesses: [], solved: false, ended: false };
    saveGame();
    $('#eg-table-wrap').hidden = true;
    $('#eg-feedback-body').innerHTML = '';
    $('#eg-result-card').hidden = true;
    $('#eg-answer-card').hidden = true;
    $('#eg-status-msg').className = 'status-msg';
    $('#eg-status-msg').textContent = '猜一件 E.G.O，看看线索。';
    updateAttempts();
    $('#eg-guess-input').value = '';
    $('#eg-guess-input').disabled = false;
    $('#eg-btn-submit').disabled = false;
    renderStats();
  }

  function feedbackRow(guess, answer) {
    var grade = cmpGrade(guess.grade, answer.grade);
    var weight = cmpWeight(guess.atkWeight, answer.atkWeight);
    return [
      { v: guess.sinnerZh, status: cmpEnum(guess.sinner, answer.sinner), dir: '' },
      { v: guess.grade, status: grade.status, dir: grade.dir },
      { v: SIN_ZH[primarySin(guess)] || '—', status: cmpEnum(primarySin(guess), primarySin(answer)), dir: '' },
      { v: guess.atkWeight == null ? '—' : guess.atkWeight, status: weight.status, dir: weight.dir }
    ];
  }

  function renderRow(guess, cols) {
    var tr = document.createElement('tr');
    var td0 = document.createElement('td');
    td0.className = 'guess-cell';
    var img = document.createElement('img');
    img.src = 'assets/ego/' + guess.id + '.webp';
    img.alt = guess.nameZh; img.loading = 'lazy';
    img.onerror = function () { img.style.display = 'none'; };
    td0.appendChild(img);
    var name = document.createElement('span');
    name.innerHTML = '<b>' + esc(guess.nameZh || guess.nameEn) + '</b>' +
      '<span class="g-title">' + esc(guess.nameEn) + '</span>';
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

  function submitGuess(id) {
    if (!state || state.ended) return;
    var guess = byId[id];
    if (!guess) return;
    if (state.guesses.indexOf(id) !== -1) { toast('这件 E.G.O 已经猜过了'); return; }
    var answer = byId[state.answerId];
    state.guesses.push(id);
    $('#eg-feedback-body').appendChild(renderRow(guess, feedbackRow(guess, answer)));
    $('#eg-table-wrap').hidden = false;
    updateAttempts();

    if (id === answer.id) { state.solved = true; state.ended = true; finishGame(true); }
    else if (state.guesses.length >= MAX_ATTEMPTS) { state.ended = true; finishGame(false); }
    else {
      saveGame();
      $('#eg-status-msg').className = 'status-msg';
      $('#eg-status-msg').textContent = '还没中，继续猜。剩余 ' + (MAX_ATTEMPTS - state.guesses.length) + ' 次机会。';
    }
    $('#eg-guess-input').value = '';
    hideSuggest();
  }

  function finishGame(won) {
    var answer = byId[state.answerId];
    var n = state.guesses.length;
    recordGame(won, n);
    saveGame();
    $('#eg-guess-input').disabled = true;
    $('#eg-btn-submit').disabled = true;
    var msg = $('#eg-status-msg');
    if (won) {
      msg.className = 'status-msg ok';
      msg.textContent = '猜中了！答案是「' + displayName(answer) + '」，用了 ' + n + ' 次机会。';
    } else {
      msg.className = 'status-msg bad';
      msg.textContent = '机会用完了，答案是「' + displayName(answer) + '」。';
    }
    var card = $('#eg-result-card');
    card.hidden = false;
    card.innerHTML =
      '<img src="assets/ego/' + answer.id + '.webp" alt="" style="float:right;width:90px;border-radius:8px;margin-left:14px" onerror="this.remove()">' +
      '<h2>' + (won ? '🎉 猜中了' : '💀 惜败') + '</h2>' +
      '<p>答案：<b style="color:#ffe9b0">' + esc(displayName(answer)) + '</b></p>' +
      '<p>英文名：' + esc(answer.nameEn) + '</p>' +
      '<p>' + esc(answer.grade) + ' · ' + esc(SIN_ZH[primarySin(answer)] || '—') +
      ' · 攻击容量 ' + esc(answer.atkWeight == null ? '—' : answer.atkWeight) + '</p>' +
      '<div style="margin-top:12px"><button class="btn btn-primary" id="eg-btn-again" type="button">再来一局</button></div>';
    var again = $('#eg-btn-again');
    if (again) again.addEventListener('click', newGame);

    var ac = $('#eg-answer-card');
    ac.hidden = false;
    $('#eg-answer-body').innerHTML =
      '<img src="assets/ego/' + answer.id + '.webp" alt="" onerror="this.remove()">' +
      '<div class="a-name">' + esc(answer.nameZh || answer.nameEn) + '</div>' +
      '<div class="a-en">' + esc(answer.nameEn) + '</div>' +
      '<div class="a-meta">' + esc(answer.sinnerZh) + ' · ' + esc(answer.grade) + '</div>';
  }

  // ---------- 建议下拉 ----------
  function hideSuggest() { $('#eg-suggest').hidden = true; suggestItems = []; suggestIndex = -1; suggestNavigated = false; }
  function renderSuggest(list) {
    var ul = $('#eg-suggest');
    ul.innerHTML = '';
    suggestItems = list;
    suggestIndex = list.length ? 0 : -1;
    suggestNavigated = false;
    if (!list.length) {
      ul.hidden = false;
      ul.innerHTML = '<li class="s-empty">没有匹配的 E.G.O</li>';
      return;
    }
    list.forEach(function (e, i) {
      var li = document.createElement('li');
      li.className = i === suggestIndex ? 'active' : '';
      li.innerHTML =
        '<img src="assets/ego/' + e.id + '.webp" alt="" onerror="this.remove()">' +
        '<span class="s-name"><b>' + esc(e.nameZh || e.nameEn) + '</b> · ' + esc(e.sinnerZh) + '</span>' +
        '<span class="s-title">' + esc(e.grade) + '</span>';
      li.addEventListener('mousedown', function (ev) {
        ev.preventDefault();
        $('#eg-guess-input').value = displayName(e);
        hideSuggest();
        submitGuess(e.id);
      });
      ul.appendChild(li);
    });
    ul.hidden = false;
  }
  function onInput() {
    var q = $('#eg-guess-input').value;
    if (!q.trim()) { hideSuggest(); return; }
    suggestNavigated = false;
    renderSuggest(search(q));
  }
  function submitFromInput() {
    var q = $('#eg-guess-input').value.trim();
    if (!q) return;
    var list = search(q);
    if (!list.length) { toast('没找到这件 E.G.O，换个关键词试试'); return; }
    var exact = exactMatches(q, list);
    if (exact.length === 1) { submitGuess(exact[0].id); return; }
    if (exact.length > 1) { renderSuggest(list); toast('有 ' + exact.length + ' 个匹配，请从列表里选一个'); return; }
    if (list.length === 1) { submitGuess(list[0].id); return; }
    renderSuggest(list);
    toast('没有完全匹配，请从列表中选择');
  }
  function onKeydown(e) {
    var ul = $('#eg-suggest');
    if (ul.hidden) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      suggestIndex = Math.min(suggestIndex + 1, suggestItems.length - 1);
      suggestNavigated = true;
      $$('#eg-suggest li').forEach(function (li, i) { li.classList.toggle('active', i === suggestIndex); });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      suggestIndex = Math.max(suggestIndex - 1, 0);
      suggestNavigated = true;
      $$('#eg-suggest li').forEach(function (li, i) { li.classList.toggle('active', i === suggestIndex); });
    } else if (e.key === 'Escape') { hideSuggest(); }
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 1800);
  }

  function init() {
    if (!DATA.length) return;
    $('#eg-btn-new').addEventListener('click', newGame);
    $('#eg-btn-submit').addEventListener('click', submitFromInput);
    var input = $('#eg-guess-input');
    input.addEventListener('input', onInput);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var active = $('#eg-suggest li.active');
        if (!$('#eg-suggest').hidden && active && suggestItems.length && suggestNavigated) {
          var idx = $$('#eg-suggest li').indexOf(active);
          if (idx >= 0 && idx < suggestItems.length) {
            var e0 = suggestItems[idx];
            input.value = displayName(e0);
            hideSuggest();
            submitGuess(e0.id);
            return;
          }
        }
        submitFromInput();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { onKeydown(e); }
      else if (e.key === 'Escape') { hideSuggest(); }
    });
    document.addEventListener('click', function (ev) {
      if (!ev.target.closest('#eg-guess-box')) hideSuggest();
    });

    var saved = loadGame();
    if (saved) {
      state = saved;
      var answer = byId[state.answerId];
      state.guesses.forEach(function (gid) {
        var g = byId[gid];
        if (!g) return;
        $('#eg-feedback-body').appendChild(renderRow(g, feedbackRow(g, answer)));
      });
      $('#eg-table-wrap').hidden = state.guesses.length === 0;
      updateAttempts();
      if (state.ended) {
        $('#eg-guess-input').disabled = true;
        $('#eg-btn-submit').disabled = true;
        var msg = $('#eg-status-msg');
        if (state.solved) { msg.className = 'status-msg ok'; msg.textContent = '上一局已猜中：' + displayName(answer); }
        else { msg.className = 'status-msg bad'; msg.textContent = '上一局机会用完了，答案是：' + displayName(answer); }
      } else {
        $('#eg-status-msg').textContent = '继续上一局，还剩 ' + (MAX_ATTEMPTS - state.guesses.length) + ' 次机会。';
      }
    } else { newGame(); }
    renderStats();
  }

  document.addEventListener('DOMContentLoaded', init);
})();