/* 关键词模式：罪人 / 稀有度 / 技能效果关键词集合 / 触发时机集合
 * 独立标签页，8 次机会，与其它模式互不影响。
 */
(function () {
  'use strict';

  var DATA = Array.isArray(window.LIMBUS_DATA) ? window.LIMBUS_DATA : [];
  var MAX_ATTEMPTS = 8;
  var STATS_KEY = 'limbusGuessKwStatsV1';
  var GAME_KEY = 'limbusGuessKwCurrentV1';

  var SIN_ZH = {
    Wrath: '暴怒', Lust: '色欲', Sloth: '怠惰', Gluttony: '暴食',
    Gloom: '忧郁', Pride: '傲慢', Envy: '嫉妒'
  };

  var byId = {};
  DATA.forEach(function (d) { byId[d.id] = d; });

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function displayName(d) { return d.nameZh + (d.titleZh ? ' · ' + d.titleZh : ''); }
  function clean(s) { return String(s || '').toLowerCase().replace(/[\s·・,，:：/|]/g, ''); }

  // 三个攻击技能（S1/S2/S3，多形态全部并入）的关键词集合
  function kwSets(d) {
    var effects = [];
    var timings = [];
    (d.skills || []).forEach(function (s) {
      if (s.slot !== 'Skill 1' && s.slot !== 'Skill 2' && s.slot !== 'Skill 3') return;
      (s.effectKeywords || []).forEach(function (k) {
        if (effects.indexOf(k) === -1) effects.push(k);
      });
      (s.timingKeywords || []).forEach(function (k) {
        if (timings.indexOf(k) === -1) timings.push(k);
      });
    });
    return { effects: effects, timings: timings };
  }
  var SETS = {};
  DATA.forEach(function (d) { SETS[d.id] = kwSets(d); });

  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    return a.every(function (x) { return b.indexOf(x) !== -1; });
  }
  // hit 完全相同 / super 猜的包含答案且更多 / sub 答案包含猜测且更多
  // near 有交集但互不包含 / miss 无交集
  function cmpSet(g, a) {
    if (sameSet(g, a)) return 'hit';
    var inter = g.filter(function (x) { return a.indexOf(x) !== -1; });
    if (!inter.length) return 'miss';
    var guessHasAll = a.every(function (x) { return g.indexOf(x) !== -1; });
    if (guessHasAll && g.length > a.length) return 'super';
    var answerHasAll = g.every(function (x) { return a.indexOf(x) !== -1; });
    if (answerHasAll && a.length > g.length) return 'sub';
    return 'near';
  }
  function cmpEnum(g, a) {
    if (g == null || a == null) return 'miss';
    return g === a ? 'hit' : 'miss';
  }
  function cmpStars(g, a) {
    if (g == null || a == null) return { status: 'miss', dir: '' };
    var diff = Math.abs(a - g);
    var st = diff === 0 ? 'hit' : (diff <= 2 ? 'near' : 'miss');
    return { status: st, dir: a > g ? '↑' : (a < g ? '↓' : '') };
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
  function saveStats(s) {
    try { localStorage.setItem(STATS_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
  }
  function renderStats() {
    var s = loadStats();
    $('#kw-stat-played').textContent = s.played;
    $('#kw-stat-winrate').textContent = s.played ? Math.round((s.wins / s.played) * 100) + '%' : '0%';
    $('#kw-stat-streak').textContent = s.streak;
    $('#kw-stat-best').textContent = s.best;
    var dist = $('#kw-dist');
    var labels = $('#kw-dist-labels');
    dist.innerHTML = '';
    if (labels) labels.innerHTML = '';
    var max = Math.max.apply(null, s.dist.concat([1]));
    s.dist.forEach(function (n, i) {
      var bar = document.createElement('div');
      bar.className = 'bar' + (n ? ' has' : '');
      bar.style.height = (n ? Math.max(12, Math.round((n / max) * 100)) : 4) + '%';
      bar.title = '第 ' + (i + 1) + ' 次猜中：' + n + ' 局';
      dist.appendChild(bar);
      if (labels) {
        var sp = document.createElement('span');
        sp.textContent = i + 1;
        labels.appendChild(sp);
      }
    });
  }
  function recordGame(won, attempts) {
    var s = loadStats();
    s.played += 1;
    if (won) {
      s.wins += 1;
      s.streak += 1;
      s.best = Math.max(s.best, s.streak);
      s.dist[Math.min(attempts, MAX_ATTEMPTS) - 1] += 1;
    } else {
      s.streak = 0;
    }
    saveStats(s);
    renderStats();
  }

  // ---------- 搜索 ----------
  var ALIASES = {};
  DATA.forEach(function (d) {
    ALIASES[d.id] = (d.aliases || []).concat([d.name, d.nameJa, d.nameKo, d.nameZh, d.titleZh, d.sinnerZh, d.sinZh]
    ).filter(Boolean).join(' | ').toLowerCase();
  });
  function searchIdentities(q) {
    var query = String(q || '').trim().toLowerCase();
    if (!query) return [];
    var tokens = query.split(/\s+/).map(clean).filter(Boolean);
    var hits = DATA.filter(function (d) {
      var hay = clean(ALIASES[d.id]);
      return tokens.every(function (t) { return hay.indexOf(t) !== -1; });
    });
    hits.sort(function (a, b) {
      var qn = clean(query);
      var ae = (clean(a.nameZh) === qn || clean(a.nameZh + a.titleZh) === qn || clean(a.name) === qn || aliasHit(a, qn)) ? 0 : 1;
      var be = (clean(b.nameZh) === qn || clean(b.nameZh + b.titleZh) === qn || clean(b.name) === qn || aliasHit(b, qn)) ? 0 : 1;
      return ae - be;
    });
    return hits.slice(0, 30);
  }
  function aliasHit(d, qn) {
    return (d.aliases || []).some(function (a) { return clean(a) === qn; });
  }
  function exactMatches(q, list) {
    var qn = clean(q);
    return list.filter(function (d) {
      return clean(d.nameZh) === qn || clean(d.nameZh + d.titleZh) === qn ||
        clean(d.name) === qn || clean(d.name + d.titleZh) === qn || aliasHit(d, qn);
    });
  }

  // ---------- 状态 ----------
  var state = null;
  var suggestItems = [];
  var suggestIndex = -1;
  var suggestNavigated = false;

  function saveGame() {
    try { localStorage.setItem(GAME_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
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
    $('#kw-attempts-label').innerHTML = '剩余机会 <b>' + left + '</b> / ' + MAX_ATTEMPTS;
  }
  function newGame() {
    var pick = DATA[Math.floor(Math.random() * DATA.length)];
    state = { answerId: pick.id, guesses: [], solved: false, ended: false };
    saveGame();
    $('#kw-table-wrap').hidden = true;
    $('#kw-feedback-body').innerHTML = '';
    $('#kw-result-card').hidden = true;
    $('#kw-answer-card').hidden = true;
    $('#kw-status-msg').className = 'status-msg';
    $('#kw-status-msg').textContent = '猜一位罪人的「人格」，看看关键词线索。';
    updateAttempts();
    $('#kw-guess-input').value = '';
    $('#kw-guess-input').disabled = false;
    $('#kw-btn-submit').disabled = false;
    renderStats();
  }

  function kwText(arr) {
    return (arr && arr.length) ? arr.join(' / ') : '—';
  }

  function feedbackRow(guess, answer) {
    var g = SETS[guess.id], a = SETS[answer.id];
    var stars = cmpStars(guess.stars, answer.stars);
    return [
      { v: guess.sinnerZh, status: cmpEnum(guess.sinner, answer.sinner), dir: '' },
      { v: guess.stars, status: stars.status, dir: stars.dir },
      { v: kwText(g.effects), status: cmpSet(g.effects, a.effects), dir: '' },
      { v: kwText(g.timings), status: cmpSet(g.timings, a.timings), dir: '' }
    ];
  }

  function renderRow(guess, cols) {
    var tr = document.createElement('tr');
    var td0 = document.createElement('td');
    td0.className = 'guess-cell';
    var img = document.createElement('img');
    img.src = guess.portrait; img.alt = guess.nameZh; img.loading = 'lazy';
    img.onerror = function () { img.style.display = 'none'; };
    td0.appendChild(img);
    var name = document.createElement('span');
    name.innerHTML = '<b>' + esc(guess.nameZh) + '</b>' +
      (guess.titleZh ? '<span class="g-title">' + esc(guess.titleZh) + '</span>' : '');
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
    if (state.guesses.indexOf(id) !== -1) { toast('这位人格已经猜过了'); return; }
    var answer = byId[state.answerId];
    state.guesses.push(id);
    $('#kw-feedback-body').appendChild(renderRow(guess, feedbackRow(guess, answer)));
    $('#kw-table-wrap').hidden = false;
    updateAttempts();

    if (id === answer.id) {
      state.solved = true; state.ended = true;
      finishGame(true);
    } else if (state.guesses.length >= MAX_ATTEMPTS) {
      state.ended = true;
      finishGame(false);
    } else {
      saveGame();
      $('#kw-status-msg').className = 'status-msg';
      $('#kw-status-msg').textContent = '还没中，继续猜。剩余 ' + (MAX_ATTEMPTS - state.guesses.length) + ' 次机会。';
    }
    $('#kw-guess-input').value = '';
    hideSuggest();
  }

  function finishGame(won) {
    var answer = byId[state.answerId];
    var n = state.guesses.length;
    recordGame(won, n);
    saveGame();
    $('#kw-guess-input').disabled = true;
    $('#kw-btn-submit').disabled = true;
    var msg = $('#kw-status-msg');
    if (won) {
      msg.className = 'status-msg ok';
      msg.textContent = '猜中了！答案就是「' + displayName(answer) + '」，用了 ' + n + ' 次机会。';
    } else {
      msg.className = 'status-msg bad';
      msg.textContent = '机会用完了，答案是「' + displayName(answer) + '」。';
    }
    var card = $('#kw-result-card');
    card.hidden = false;
    card.innerHTML =
      '<img src="' + esc(answer.portrait) + '" alt="" style="float:right;width:90px;border-radius:8px;margin-left:14px" onerror="this.remove()">' +
      '<h2>' + (won ? '🎉 猜中了' : '💀 惜败') + '</h2>' +
      '<p>答案：<b style="color:#ffe9b0">' + esc(displayName(answer)) + '</b></p>' +
      '<p>英文名：' + esc(answer.name) + '</p>' +
      '<p>' + esc(answer.sinnerZh) + ' · ' + '★'.repeat(answer.stars) + '</p>' +
      '<div style="margin-top:12px"><button class="btn btn-primary" id="kw-btn-again" type="button">再来一局</button></div>';
    var again = $('#kw-btn-again');
    if (again) again.addEventListener('click', newGame);

    var ac = $('#kw-answer-card');
    ac.hidden = false;
    $('#kw-answer-body').innerHTML =
      '<img src="' + esc(answer.portrait) + '" alt="" onerror="this.remove()">' +
      '<div class="a-name">' + esc(displayName(answer)) + '</div>' +
      '<div class="a-en">' + esc(answer.name) + '</div>' +
      '<div class="a-meta">' + esc(answer.sinnerZh) + ' · ' + '★'.repeat(answer.stars) + '</div>';
  }

  // ---------- 建议下拉 ----------
  function hideSuggest() {
    $('#kw-suggest').hidden = true;
    suggestItems = []; suggestIndex = -1; suggestNavigated = false;
  }
  function renderSuggest(list) {
    var ul = $('#kw-suggest');
    ul.innerHTML = '';
    suggestItems = list;
    suggestIndex = list.length ? 0 : -1;
    suggestNavigated = false;
    if (!list.length) {
      ul.hidden = false;
      ul.innerHTML = '<li class="s-empty">没有匹配的人格</li>';
      return;
    }
    list.forEach(function (d, i) {
      var li = document.createElement('li');
      li.className = i === suggestIndex ? 'active' : '';
      li.innerHTML =
        '<img src="' + esc(d.portrait) + '" alt="" onerror="this.remove()">' +
        '<span class="s-name"><b>' + esc(d.nameZh) + '</b>' + (d.titleZh ? ' · ' + esc(d.titleZh) : '') + '</span>' +
        '<span class="s-title">' + esc(d.name) + '</span>';
      li.addEventListener('mousedown', function (ev) {
        ev.preventDefault();
        $('#kw-guess-input').value = displayName(d);
        hideSuggest();
        submitGuess(d.id);
      });
      ul.appendChild(li);
    });
    ul.hidden = false;
  }
  function onInput() {
    var q = $('#kw-guess-input').value;
    if (!q.trim()) { hideSuggest(); return; }
    suggestNavigated = false;
    renderSuggest(searchIdentities(q));
  }
  function submitFromInput() {
    var q = $('#kw-guess-input').value.trim();
    if (!q) return;
    var list = searchIdentities(q);
    if (!list.length) { toast('没找到这个人格，换个关键词试试'); return; }
    var exact = exactMatches(q, list);
    if (exact.length === 1) { submitGuess(exact[0].id); return; }
    if (exact.length > 1) { renderSuggest(list); toast('有 ' + exact.length + ' 个匹配，请从列表里选一个'); return; }
    if (list.length === 1) { submitGuess(list[0].id); return; }
    renderSuggest(list);
    toast('没有完全匹配，请从列表中选择');
  }
  function onKeydown(e) {
    var ul = $('#kw-suggest');
    if (ul.hidden) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      suggestIndex = Math.min(suggestIndex + 1, suggestItems.length - 1);
      suggestNavigated = true;
      $$('#kw-suggest li').forEach(function (li, i) { li.classList.toggle('active', i === suggestIndex); });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      suggestIndex = Math.max(suggestIndex - 1, 0);
      suggestNavigated = true;
      $$('#kw-suggest li').forEach(function (li, i) { li.classList.toggle('active', i === suggestIndex); });
    } else if (e.key === 'Escape') {
      hideSuggest();
    }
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
    $('#kw-btn-new').addEventListener('click', newGame);
    $('#kw-btn-submit').addEventListener('click', submitFromInput);
    var input = $('#kw-guess-input');
    input.addEventListener('input', onInput);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var active = $('#kw-suggest li.active');
        if (!$('#kw-suggest').hidden && active && suggestItems.length && suggestNavigated) {
          var idx = $$('#kw-suggest li').indexOf(active);
          if (idx >= 0 && idx < suggestItems.length) {
            var d = suggestItems[idx];
            input.value = displayName(d);
            hideSuggest();
            submitGuess(d.id);
            return;
          }
        }
        submitFromInput();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        onKeydown(e);
      } else if (e.key === 'Escape') {
        hideSuggest();
      }
    });
    document.addEventListener('click', function (ev) {
      if (!ev.target.closest('#kw-guess-box')) hideSuggest();
    });

    var saved = loadGame();
    if (saved) {
      state = saved;
      var answer = byId[state.answerId];
      state.guesses.forEach(function (gid) {
        var g = byId[gid];
        if (!g) return;
        $('#kw-feedback-body').appendChild(renderRow(g, feedbackRow(g, answer)));
      });
      $('#kw-table-wrap').hidden = state.guesses.length === 0;
      updateAttempts();
      if (state.ended) {
        $('#kw-guess-input').disabled = true;
        $('#kw-btn-submit').disabled = true;
        var msg = $('#kw-status-msg');
        if (state.solved) {
          msg.className = 'status-msg ok';
          msg.textContent = '上一局已猜中：' + displayName(answer);
        } else {
          msg.className = 'status-msg bad';
          msg.textContent = '上一局机会用完了，答案是：' + displayName(answer);
        }
      } else {
        $('#kw-status-msg').textContent = '继续上一局，还剩 ' + (MAX_ATTEMPTS - state.guesses.length) + ' 次机会。';
      }
    } else {
      newGame();
    }
    renderStats();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
