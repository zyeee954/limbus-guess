/* 新模式：线索模式（罪人 / 性别 / 稀有度 / 技能罪孽属性集合 / 技能攻击属性集合）
 * 独立于 app.js，单独标签页，8 次机会。
 */
(function () {
  'use strict';

  var DATA = Array.isArray(window.LIMBUS_DATA) ? window.LIMBUS_DATA : [];
  var MAX_ATTEMPTS = 8;
  var STATS_KEY = 'limbusGuessSkillSetStatsV1';
  var GAME_KEY = 'limbusGuessSkillSetCurrentV1';

  var SIN_ZH = {
    Wrath: '暴怒', Lust: '色欲', Sloth: '怠惰', Gluttony: '暴食',
    Gloom: '忧郁', Pride: '傲慢', Envy: '嫉妒'
  };
  var DMG_ZH = { Slash: '斩击', Pierce: '突刺', Blunt: '打击' };
  var GENDER_ZH = { '男': '男', '女': '女' };
  var SIN_ORDER = ['Wrath', 'Lust', 'Sloth', 'Gluttony', 'Gloom', 'Pride', 'Envy'];
  var DMG_ORDER = ['Slash', 'Pierce', 'Blunt'];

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
  function norm(s) { return String(s || '').toLowerCase().replace(/[\s·・,，:：/|]/g, ''); }
  function clean(s) { return norm(s); }

  // 三个攻击技能（S1/S2/S3，多形态全部并入）的罪孽属性集合、攻击属性集合
  function skillSets(d) {
    var sins = [];
    var dmgs = [];
    (d.skills || []).forEach(function (s) {
      if (s.slot === 'Skill 1' || s.slot === 'Skill 2' || s.slot === 'Skill 3') {
        if (s.sin && sins.indexOf(s.sin) === -1) sins.push(s.sin);
        if (s.dmgType && dmgs.indexOf(s.dmgType) === -1) dmgs.push(s.dmgType);
      }
    });
    sins.sort(function (a, b) { return SIN_ORDER.indexOf(a) - SIN_ORDER.indexOf(b); });
    dmgs.sort(function (a, b) { return DMG_ORDER.indexOf(a) - DMG_ORDER.indexOf(b); });
    return { sins: sins, dmgs: dmgs };
  }
  var SETS = {};
  DATA.forEach(function (d) { SETS[d.id] = skillSets(d); });

  // 集合比对：全等 hit；有交集但不全等 near；无交集 miss
  function cmpSet(g, a) {
    if (!g.length || !a.length) return 'miss';
    var same = g.length === a.length && g.every(function (x) { return a.indexOf(x) !== -1; });
    if (same) return 'hit';
    var overlap = g.some(function (x) { return a.indexOf(x) !== -1; });
    return overlap ? 'near' : 'miss';
  }
  function cmpEnum(g, a) {
    if (g == null || a == null) return 'miss';
    return g === a ? 'hit' : 'miss';
  }
  // 稀有度：相等绿，差 1~2 黄，差 ≥3 灰；带 ↑↓（答案比猜测高/低）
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
    $('#set-stat-played').textContent = s.played;
    $('#set-stat-winrate').textContent = s.played ? Math.round((s.wins / s.played) * 100) + '%' : '0%';
    $('#set-stat-streak').textContent = s.streak;
    $('#set-stat-best').textContent = s.best;
    var dist = $('#set-dist');
    dist.innerHTML = '';
    var labels = $('#set-dist-labels');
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
    ALIASES[d.id] = (d.aliases || []).concat([d.name, d.nameJa, d.nameKo, d.nameZh, d.titleZh, d.sinnerZh, d.sinZh, d.gender]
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

  function newGame() {
    var pick = DATA[Math.floor(Math.random() * DATA.length)];
    state = { answerId: pick.id, guesses: [], solved: false, ended: false };
    saveGame();
    $('#set-table-wrap').hidden = true;
    $('#set-feedback-body').innerHTML = '';
    $('#set-result-card').hidden = true;
    $('#set-answer-card').hidden = true;
    $('#set-status-msg').className = 'status-msg';
    $('#set-status-msg').textContent = '猜一位罪人的「人格」，看看线索。';
    updateAttempts();
    $('#set-guess-input').value = '';
    $('#set-guess-input').disabled = false;
    $('#set-btn-submit').disabled = false;
    renderStats();
  }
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
    $('#set-attempts-label').innerHTML = '剩余机会 <b>' + left + '</b> / ' + MAX_ATTEMPTS;
  }

  function setText(arr, zhMap) {
    if (!arr || !arr.length) return '—';
    return arr.map(function (x) { return zhMap[x] || x; }).join(' / ');
  }

  function feedbackRow(guess, answer) {
    var gs = SETS[guess.id], as = SETS[answer.id];
    var stars = cmpStars(guess.stars, answer.stars);
    return [
      { v: guess.sinnerZh, status: cmpEnum(guess.sinner, answer.sinner), dir: '' },
      { v: guess.gender || '—', status: cmpEnum(guess.gender, answer.gender), dir: '' },
      { v: guess.stars, status: stars.status, dir: stars.dir },
      { v: setText(gs.sins, SIN_ZH), status: cmpSet(gs.sins, as.sins), dir: '' },
      { v: setText(gs.dmgs, DMG_ZH), status: cmpSet(gs.dmgs, as.dmgs), dir: '' }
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
    if (state.guesses.indexOf(id) !== -1) {
      toast('这位人格已经猜过了');
      return;
    }
    var answer = byId[state.answerId];
    state.guesses.push(id);
    var cols = feedbackRow(guess, answer);
    $('#set-feedback-body').appendChild(renderRow(guess, cols));
    $('#set-table-wrap').hidden = false;
    updateAttempts();

    if (id === answer.id) {
      state.solved = true; state.ended = true;
      finishGame(true);
    } else if (state.guesses.length >= MAX_ATTEMPTS) {
      state.ended = true;
      finishGame(false);
    } else {
      saveGame();
      $('#set-status-msg').className = 'status-msg';
      $('#set-status-msg').textContent = '还没中，继续猜。剩余 ' + (MAX_ATTEMPTS - state.guesses.length) + ' 次机会。';
    }
    $('#set-guess-input').value = '';
    hideSuggest();
  }

  function finishGame(won) {
    var answer = byId[state.answerId];
    var n = state.guesses.length;
    recordGame(won, n);
    saveGame();
    $('#set-guess-input').disabled = true;
    $('#set-btn-submit').disabled = true;
    var msg = $('#set-status-msg');
    if (won) {
      msg.className = 'status-msg ok';
      msg.textContent = '猜中了！答案就是「' + displayName(answer) + '」，用了 ' + n + ' 次机会。';
    } else {
      msg.className = 'status-msg bad';
      msg.textContent = '机会用完了，答案是「' + displayName(answer) + '」。';
    }
    var card = $('#set-result-card');
    card.hidden = false;
    card.innerHTML =
      '<img src="' + esc(answer.portrait) + '" alt="" style="float:right;width:90px;border-radius:8px;margin-left:14px" onerror="this.remove()">' +
      '<h2>' + (won ? '🎉 猜中了' : '💀 惜败') + '</h2>' +
      '<p>答案：<b style="color:#ffe9b0">' + esc(displayName(answer)) + '</b></p>' +
      '<p>英文名：' + esc(answer.name) + '</p>' +
      '<p>' + esc(answer.sinnerZh) + ' · ' + esc(answer.gender || '—') + ' · ' + '★'.repeat(answer.stars) + '</p>' +
      '<div style="margin-top:12px"><button class="btn btn-primary" id="set-btn-again" type="button">再来一局</button></div>';
    var again = $('#set-btn-again');
    if (again) again.addEventListener('click', newGame);

    var ac = $('#set-answer-card');
    ac.hidden = false;
    $('#set-answer-body').innerHTML =
      '<img src="' + esc(answer.portrait) + '" alt="" onerror="this.remove()">' +
      '<div class="a-name">' + esc(displayName(answer)) + '</div>' +
      '<div class="a-en">' + esc(answer.name) + '</div>' +
      '<div class="a-meta">' + esc(answer.sinnerZh) + ' · ' + esc(answer.gender || '—') + ' · ' + '★'.repeat(answer.stars) + '</div>';
  }

  // ---------- 建议下拉 ----------
  function hideSuggest() {
    $('#set-suggest').hidden = true;
    suggestItems = []; suggestIndex = -1; suggestNavigated = false;
  }
  function renderSuggest(list) {
    var ul = $('#set-suggest');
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
        $('#set-guess-input').value = displayName(d);
        hideSuggest();
        submitGuess(d.id);
      });
      ul.appendChild(li);
    });
    ul.hidden = false;
  }
  function onInput() {
    var q = $('#set-guess-input').value;
    if (!q.trim()) { hideSuggest(); return; }
    suggestNavigated = false;
    renderSuggest(searchIdentities(q));
  }
  function submitFromInput() {
    var q = $('#set-guess-input').value.trim();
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
    var ul = $('#set-suggest');
    if (ul.hidden) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      suggestIndex = Math.min(suggestIndex + 1, suggestItems.length - 1);
      suggestNavigated = true;
      $$('#set-suggest li').forEach(function (li, i) { li.classList.toggle('active', i === suggestIndex); });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      suggestIndex = Math.max(suggestIndex - 1, 0);
      suggestNavigated = true;
      $$('#set-suggest li').forEach(function (li, i) { li.classList.toggle('active', i === suggestIndex); });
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
    // main game's tabs
    $$('.tab').forEach(function (t) {
      t.addEventListener('click', function () {
        var name = t.dataset.tab;
        $$('.tab').forEach(function (x) {
          var on = x.dataset.tab === name;
          x.classList.toggle('active', on);
          x.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        $$('.panel').forEach(function (p) {
          p.classList.toggle('active', p.id === 'panel-' + name);
        });
      });
    });
    $('#set-btn-new').addEventListener('click', newGame);
    $('#set-btn-submit').addEventListener('click', submitFromInput);
    var input = $('#set-guess-input');
    input.addEventListener('input', onInput);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var active = $('#set-suggest li.active');
        if (!$('#set-suggest').hidden && active && suggestItems.length && suggestNavigated) {
          var idx = $$('#set-suggest li').indexOf(active);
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
      if (!ev.target.closest('#set-guess-box')) hideSuggest();
    });

    var saved = loadGame();
    if (saved) {
      state = saved;
      var answer = byId[state.answerId];
      state.guesses.forEach(function (gid) {
        var g = byId[gid];
        if (!g) return;
        $('#set-feedback-body').appendChild(renderRow(g, feedbackRow(g, answer)));
      });
      $('#set-table-wrap').hidden = state.guesses.length === 0;
      updateAttempts();
      if (state.ended) {
        $('#set-guess-input').disabled = true;
        $('#set-btn-submit').disabled = true;
        var msg = $('#set-status-msg');
        if (state.solved) {
          msg.className = 'status-msg ok';
          msg.textContent = '上一局已猜中：' + displayName(answer);
        } else {
          msg.className = 'status-msg bad';
          msg.textContent = '上一局机会用完了，答案是：' + displayName(answer);
        }
      } else {
        $('#set-status-msg').textContent = '继续上一局，还剩 ' + (MAX_ATTEMPTS - state.guesses.length) + ' 次机会。';
      }
    } else {
      newGame();
    }
    renderStats();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
