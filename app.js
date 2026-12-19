/* 猜边狱巴士人格 · 前端逻辑（无框架、无后端，可直接本地打开） */
(function () {
  'use strict';

  var DATA = Array.isArray(window.LIMBUS_DATA) ? window.LIMBUS_DATA : [];
  var MAX_ATTEMPTS = 8;
  var STORAGE_KEY = 'limbusGuessStatsV1';

  var SIN_ZH = {
    Wrath: '暴怒', Lust: '色欲', Sloth: '怠惰', Gluttony: '暴食',
    Gloom: '忧郁', Pride: '傲慢', Envy: '嫉妒'
  };
  var DMG_ZH = { Slash: '斩击', Pierce: '突刺', Blunt: '打击' };
  var DEF_ZH = { Guard: '守备', Evade: '闪避', Counter: '反击' };
  var RES_ZH = { 2: '×2 弱点', 1: '×1 普通', 0.5: '×0.5 抗性' };

  var byId = {};
  DATA.forEach(function (d) { byId[d.id] = d; });

  // ---------- 小工具 ----------
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, '').trim(); }
  function clean(s) { return String(s || '').toLowerCase().replace(/[\s·・,，:：/|]/g, ''); }
  function displayName(d) { return d.nameZh + (d.titleZh ? ' · ' + d.titleZh : ''); }

  function skillOf(d, slot) {
    if (!d || !d.skills) return null;
    return d.skills.find(function (s) { return s.slot === slot; }) || null;
  }
  function defenseOf(d) {
    if (!d) return null;
    if (d.defense) return d.defense;
    if (!d.skills) return null;
    return d.skills.find(function (s) { return s.slot === 'Defense' && s.defKind; }) || null;
  }
  function sinZhOf(s) { return s && s.sin ? (SIN_ZH[s.sin] || s.sin) : '—'; }
  function dmgZhOf(s) { return s && s.dmgType ? (DMG_ZH[s.dmgType] || s.dmgType) : '—'; }
  function defZhOf(s) { return s && s.defKind ? (DEF_ZH[s.defKind] || s.defKind) : '—'; }
  function resZhOf(v) { return RES_ZH[v] || (v == null ? '—' : String(v)); }
  function arrow(a, g) { return a > g ? '↑' : (a < g ? '↓' : ''); }

  function cmpNumber(g, a, tol) {
    if (g == null || a == null) return { status: 'miss', dir: '' };
    var diff = Math.abs(a - g);
    var st = diff === 0 ? 'hit' : (diff <= tol ? 'near' : 'miss');
    return { status: st, dir: arrow(a, g) };
  }
  function cmpRes(g, a) {
    if (g == null || a == null) return { status: 'miss', dir: '' };
    if (g === a) return { status: 'hit', dir: '' };
    var st = Math.abs(g - a) <= 0.5 ? 'near' : 'miss';
    return { status: st, dir: arrow(a, g) };
  }
  function cmpEnum(g, a) {
    if (g == null || a == null) return { status: 'miss', dir: '' };
    return { status: g === a ? 'hit' : 'miss', dir: '' };
  }

  // ---------- 本地战绩 ----------
  function loadStats() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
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
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
  }
  function renderStats() {
    var s = loadStats();
    $('#stat-played').textContent = s.played;
    $('#stat-winrate').textContent = s.played ? Math.round((s.wins / s.played) * 100) + '%' : '0%';
    $('#stat-streak').textContent = s.streak;
    $('#stat-best').textContent = s.best;

    var dist = $('#dist');
    dist.innerHTML = '';
    var max = Math.max.apply(null, s.dist.concat([1]));
    s.dist.forEach(function (n, i) {
      var bar = document.createElement('div');
      bar.className = 'bar' + (n ? ' has' : '');
      bar.style.height = (n ? Math.max(12, Math.round((n / max) * 100)) : 4) + '%';
      bar.title = '第 ' + (i + 1) + ' 次猜中：' + n + ' 局';
      dist.appendChild(bar);
    });
    var labels = document.createElement('div');
    labels.className = 'dist-labels';
    for (var i = 1; i <= MAX_ATTEMPTS; i++) {
      var sp = document.createElement('span'); sp.textContent = i; labels.appendChild(sp);
    }
    if ($('.dist-labels', dist.parentNode)) $('.dist-labels', dist.parentNode).remove();
    dist.parentNode.insertBefore(labels, dist.nextSibling);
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
  function aliasesOf(d) {
    var parts = [d.name, d.nameJa, d.nameKo, d.nameZh, d.titleZh, d.sinnerZh, d.sinZh];
    var c = d.sinner + ' ' + d.sin;
    parts.push(c);
    (d.aliases || []).forEach(function (a) { if (a) parts.push(a); });
    return parts.filter(Boolean).join(' | ').toLowerCase();
  }
  var ALIASES = {};
  DATA.forEach(function (d) { ALIASES[d.id] = aliasesOf(d); });

  function searchIdentities(q) {
    var query = String(q || '').trim().toLowerCase();
    if (!query) return [];
    var tokens = query.split(/\s+/).map(clean).filter(Boolean);
    var hits = DATA.filter(function (d) {
      var hay = clean(ALIASES[d.id]);
      return tokens.every(function (t) { return hay.indexOf(t) !== -1; });
    });
    // 精确匹配优先
    hits.sort(function (a, b) {
      var qn = clean(query);
      var ae = (clean(a.nameZh) === qn || clean(a.nameZh + a.titleZh) === qn || clean(a.name) === qn || aliasHit(a, qn)) ? 0 : 1;
      var be = (clean(b.nameZh) === qn || clean(b.nameZh + b.titleZh) === qn || clean(b.name) === qn || aliasHit(b, qn)) ? 0 : 1;
      return ae - be;
    });
    return hits.slice(0, 30);
  }

  // ---------- 游戏状态 ----------
  var state = null;

  function loadGame() {
    try {
      var raw = localStorage.getItem('limbusGuessCurrentV1');
      if (raw) {
        var g = JSON.parse(raw);
        if (g && byId[g.answerId] && Array.isArray(g.guesses)) return g;
      }
    } catch (e) { /* ignore */ }
    return null;
  }
  function saveGame() {
    try { localStorage.setItem('limbusGuessCurrentV1', JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  function newGame() {
    var pool = DATA.filter(function (d) {
      return skillOf(d, 'Skill 1') && skillOf(d, 'Skill 2') && skillOf(d, 'Skill 3');
    });
    var pick = pool[Math.floor(Math.random() * pool.length)];
    state = { answerId: pick.id, guesses: [], solved: false, ended: false };
    saveGame();
    $('#table-wrap').hidden = true;
    $('#feedback-body').innerHTML = '';
    $('#result-card').hidden = true;
    $('#answer-card').hidden = true;
    $('#status-msg').className = 'status-msg';
    $('#status-msg').textContent = '猜一位罪人的「人格」，看看线索。';
    updateAttempts();
    $('#guess-input').value = '';
    $('#guess-input').disabled = false;
    $('#btn-submit').disabled = false;
    renderStats();
  }
  function updateAttempts() {
    var left = MAX_ATTEMPTS - state.guesses.length;
    $('#attempts-label').innerHTML = '剩余机会 <b>' + left + '</b> / ' + MAX_ATTEMPTS;
  }

  function feedbackRow(guess, answer) {
    var g1 = skillOf(guess, 'Skill 1'), a1 = skillOf(answer, 'Skill 1');
    var g2 = skillOf(guess, 'Skill 2'), a2 = skillOf(answer, 'Skill 2');
    var g3 = skillOf(guess, 'Skill 3'), a3 = skillOf(answer, 'Skill 3');
    var gd = defenseOf(guess), ad = defenseOf(answer);

    var cols = [
      { cls: 'sinner', v: guess.sinnerZh || guess.sin, ...cmpEnum(guess.sinner, answer.sinner) },
      { v: guess.stars, ...cmpNumber(guess.stars, answer.stars, 1) },
      { v: guess.hp, ...cmpNumber(guess.hp, answer.hp, 10) },
      { v: guess.maxSpeed, ...cmpNumber(guess.maxSpeed, answer.maxSpeed, 1) },
      { v: guess.defCorrection, ...cmpNumber(guess.defCorrection, answer.defCorrection, 2), signed: true },
      { v: resZhOf(guess.slashTaken), ...cmpRes(guess.slashTaken, answer.slashTaken) },
      { v: resZhOf(guess.pierceTaken), ...cmpRes(guess.pierceTaken, answer.pierceTaken) },
      { v: resZhOf(guess.bluntTaken), ...cmpRes(guess.bluntTaken, answer.bluntTaken) },

      { v: sinZhOf(g1), ...cmpEnum(g1 && g1.sin, a1 && a1.sin) },
      { v: dmgZhOf(g1), ...cmpEnum(g1 && g1.dmgType, a1 && a1.dmgType) },
      { v: g1 ? g1.coins : null, ...cmpNumber(g1 && g1.coins, a1 && a1.coins, 1) },
      { v: sinZhOf(g2), ...cmpEnum(g2 && g2.sin, a2 && a2.sin) },
      { v: dmgZhOf(g2), ...cmpEnum(g2 && g2.dmgType, a2 && a2.dmgType) },
      { v: g2 ? g2.coins : null, ...cmpNumber(g2 && g2.coins, a2 && a2.coins, 1) },
      { v: sinZhOf(g3), ...cmpEnum(g3 && g3.sin, a3 && a3.sin) },
      { v: dmgZhOf(g3), ...cmpEnum(g3 && g3.dmgType, a3 && a3.dmgType) },
      { v: g3 ? g3.coins : null, ...cmpNumber(g3 && g3.coins, a3 && a3.coins, 1) },

      { v: defZhOf(gd), ...cmpEnum(gd && gd.defKind, ad && ad.defKind) },
      { v: gd ? gd.coins : null, ...cmpNumber(gd && gd.coins, ad && ad.coins, 1) },
      { v: gd ? gd.base : null, ...cmpNumber(gd && gd.base, ad && ad.base, 2) }
    ];
    return cols;
  }

  function renderRow(guess, cols) {
    var tr = document.createElement('tr');

    var td0 = document.createElement('td');
    td0.className = 'guess-cell';
    var img = document.createElement('img');
    img.src = guess.portrait;
    img.alt = guess.nameZh;
    img.loading = 'lazy';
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
      if (c.signed && typeof c.v === 'number' && c.v > 0) text = '+' + c.v;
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
    var tbody = $('#feedback-body');
    tbody.appendChild(renderRow(guess, cols));
    $('#table-wrap').hidden = false;
    updateAttempts();

    var isCorrect = id === answer.id;
    if (isCorrect) {
      state.solved = true;
      state.ended = true;
      finishGame(true);
    } else if (state.guesses.length >= MAX_ATTEMPTS) {
      state.ended = true;
      finishGame(false);
    } else {
      saveGame();
      $('#status-msg').className = 'status-msg';
      $('#status-msg').textContent = '还没中，继续猜。剩余 ' + (MAX_ATTEMPTS - state.guesses.length) + ' 次机会。';
    }
    $('#guess-input').value = '';
    hideSuggest();
  }

  function finishGame(won) {
    var answer = byId[state.answerId];
    var n = state.guesses.length;
    recordGame(won, n);
    saveGame();

    $('#guess-input').disabled = true;
    $('#btn-submit').disabled = true;

    var msg = $('#status-msg');
    if (won) {
      msg.className = 'status-msg ok';
      msg.textContent = '猜中了！答案就是「' + displayName(answer) + '」，用了 ' + n + ' 次机会。';
    } else {
      msg.className = 'status-msg bad';
      msg.textContent = '机会用完了，答案是「' + displayName(answer) + '」。';
    }

    var card = $('#result-card');
    card.hidden = false;
    card.innerHTML =
      '<img src="' + esc(answer.portrait) + '" alt="" style="float:right;width:90px;border-radius:8px;margin-left:14px" onerror="this.remove()">' +
      '<h2>' + (won ? '🎉 猜中了' : '💀 惜败') + '</h2>' +
      '<p>答案：<b style="color:#ffe9b0">' + esc(displayName(answer)) + '</b></p>' +
      '<p>英文名：' + esc(answer.name) + '</p>' +
      '<p>' + esc(answer.sinnerZh) + ' · ' + esc(answer.sinZh) + ' · ' + '★'.repeat(answer.stars) + '</p>' +
      '<div style="margin-top:12px"><button class="btn btn-primary" id="btn-again" type="button">再来一局</button></div>';
    var again = $('#btn-again');
    if (again) again.addEventListener('click', newGame);

    var ac = $('#answer-card');
    ac.hidden = false;
    $('#answer-body').innerHTML =
      '<img src="' + esc(answer.portrait) + '" alt="" onerror="this.remove()">' +
      '<div class="a-name">' + esc(displayName(answer)) + '</div>' +
      '<div class="a-en">' + esc(answer.name) + '</div>' +
      '<div class="a-meta">' + esc(answer.sinnerZh) + ' · ' + esc(answer.sinZh) + ' · ' + '★'.repeat(answer.stars) + '</div>';
  }

  // ---------- 建议下拉 ----------
  var suggestItems = [];
  var suggestIndex = -1;
  var suggestNavigated = false;

  function hideSuggest() {
    $('#suggest').hidden = true;
    suggestItems = [];
    suggestIndex = -1;
    suggestNavigated = false;
  }
  function renderSuggest(list) {
    var ul = $('#suggest');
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
        '<span class="s-name"><b>' + esc(d.nameZh) + '</b>' +
        (d.titleZh ? ' · ' + esc(d.titleZh) : '') + '</span>' +
        '<span class="s-title">' + esc(d.name) + '</span>';
      li.addEventListener('mousedown', function (ev) {
        ev.preventDefault();
        $('#guess-input').value = displayName(d);
        hideSuggest();
        submitGuess(d.id);
      });
      ul.appendChild(li);
    });
    ul.hidden = false;
  }

  // 外号命中（输入外号等价于输入全称）
  function aliasHit(d, qn) {
    return (d.aliases || []).some(function (a) { return clean(a) === qn; });
  }

  // 返回精确匹配（按「李箱」「李箱 LCB 罪人」等完整写法）
  function exactMatches(q, list) {
    var qn = clean(q);
    return list.filter(function (d) {
      return clean(d.nameZh) === qn ||
        clean(d.nameZh + d.titleZh) === qn ||
        clean(d.name) === qn ||
        clean(d.name + d.titleZh) === qn ||
        aliasHit(d, qn);
    });
  }

  function onInput() {
    var q = $('#guess-input').value;
    if (!q.trim()) { hideSuggest(); return; }
    suggestNavigated = false;
    renderSuggest(searchIdentities(q));
  }
  function onKeydown(e) {
    var ul = $('#suggest');
    if (ul.hidden) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      suggestIndex = Math.min(suggestIndex + 1, suggestItems.length - 1);
      suggestNavigated = true;
      $$('#suggest li').forEach(function (li, i) { li.classList.toggle('active', i === suggestIndex); });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      suggestIndex = Math.max(suggestIndex - 1, 0);
      suggestNavigated = true;
      $$('#suggest li').forEach(function (li, i) { li.classList.toggle('active', i === suggestIndex); });
    } else if (e.key === 'Escape') {
      hideSuggest();
    }
  }
  function submitFromInput() {
    var q = $('#guess-input').value.trim();
    if (!q) return;
    var list = searchIdentities(q);
    if (!list.length) {
      toast('没找到这个人格，换个关键词试试');
      return;
    }
    var exact = exactMatches(q, list);
    if (exact.length === 1) { submitGuess(exact[0].id); return; }
    if (exact.length > 1) {
      renderSuggest(list);
      toast('有 ' + exact.length + ' 个匹配，请从列表里选一个');
      return;
    }
    if (list.length === 1) { submitGuess(list[0].id); return; }
    renderSuggest(list);
    toast('没有完全匹配，请从列表中选择');
  }

  // ---------- 图鉴 ----------
  function renderCodex(filter) {
    var q = String(filter || '').trim().toLowerCase();
    var list = DATA;
    if (q) {
      list = DATA.filter(function (d) {
        return aliasesOf(d).indexOf(q) !== -1 || String(d.id).indexOf(q) !== -1;
      });
    }
    $('#codex-count').textContent = '共 ' + list.length + ' 位人格';
    var grid = $('#codex-grid');
    grid.innerHTML = '';
    list.forEach(function (d) {
      var card = document.createElement('div');
      card.className = 'codex-card';
      card.innerHTML =
        '<img src="' + esc(d.portrait) + '" alt="" loading="lazy" onerror="this.remove()">' +
        '<div class="cc-body"><div class="cc-name">' + esc(d.nameZh) + '</div>' +
        '<div class="cc-title">' + esc(d.titleZh) + '</div>' +
        '<div class="cc-meta">' + esc(d.sinnerZh) + ' · ' + esc(d.sinZh) + ' · ' + '★'.repeat(d.stars) + '</div></div>';
      card.addEventListener('click', function () { openDetail(d); });
      grid.appendChild(card);
    });
  }

  function openDetail(d) {
    var el = $('#codex-detail');
    var slotted = (d.skills || []).filter(function (s) {
      return ['Skill 1', 'Skill 2', 'Skill 3', 'Defense'].indexOf(s.slot) !== -1;
    });
    function skillLine(s) {
      if (!s) return '';
      var label = s.slot === 'Defense' ? '守备' : s.slot.replace('Skill ', 'S');
      var meta = [sinZhOf(s), s.dmgType ? dmgZhOf(s) : '', s.defKind ? defZhOf(s) : '']
        .filter(Boolean).join(' · ');
      var nums = (s.coins != null ? s.coins + ' 币 ' : '') +
        (s.coinPower != null ? '+' + s.coinPower + ' · ' : '') +
        '基础 ' + (s.base != null ? s.base : '—');
      var eff = s.effect
        ? '<div class="cd-effect">' + esc(s.effect) +
          (s.effectLevel && s.effectLevel < 4
            ? '<span class="cd-eff-lvl">（同步 ' + s.effectLevel + ' 起文字未再改动，与同步 4 相同）</span>'
            : '') +
          '</div>'
        : '<div class="cd-effect cd-effect-empty">无特殊效果</div>';
      var chips = '';
      if ((s.effectKeywords || []).length || (s.timingKeywords || []).length || (s.comboKeywords || []).length) {
        chips = '<div class="cd-kw">' +
          (s.effectKeywords || []).map(function (k) {
            return '<span class="cd-kw-chip kw-effect">' + esc(k) + '</span>';
          }).join('') +
          (s.comboKeywords || []).map(function (k) {
            return '<span class="cd-kw-chip kw-combo">' + esc(k) + '</span>';
          }).join('') +
          (s.timingKeywords || []).map(function (k) {
            return '<span class="cd-kw-chip kw-timing">' + esc(k) + '</span>';
          }).join('') +
          '</div>';
      }
      return '<div class="cd-skill"><b>' + esc(label) + ' ' + esc(s.name) + '</b>' +
        '<div class="cd-skill-sub">' + esc(meta) + ' · ' + esc(nums) + '</div>' + chips + eff + '</div>';
    }
    el.innerHTML =
      '<div class="cd-panel">' +
      '<button class="cd-close" type="button" aria-label="关闭">✕</button>' +
      '<img class="cd-art" src="' + esc(d.portrait) + '" alt="" onerror="this.remove()">' +
      '<div class="cd-info">' +
      '<h3>' + esc(d.nameZh) + (d.titleZh ? ' · ' + esc(d.titleZh) : '') + '</h3>' +
      '<div class="cd-en">' + esc(d.name) + ' · ' + esc(d.nameJa) + '</div>' +
      '<div class="cd-tags">' +
      '<span class="cd-tag">' + esc(d.sinnerZh) + '</span>' +
      '<span class="cd-tag">' + esc(d.sinZh) + '</span>' +
      '<span class="cd-tag">' + '★'.repeat(d.stars) + '</span>' +
      '</div>' +
      '<div class="cd-stats">' +
      '<div><span>生命</span><span>' + esc(d.hp) + '</span></div>' +
      '<div><span>速度</span><span>' + esc(d.minSpeed) + '–' + esc(d.maxSpeed) + '</span></div>' +
      '<div><span>防御修正</span><span>' + (typeof d.defCorrection === 'number' && d.defCorrection > 0 ? '+' : '') + esc(d.defCorrection) + '</span></div>' +
      '<div><span>斩 / 突 / 打抗</span><span>' + esc(d.slashTaken) + ' / ' + esc(d.pierceTaken) + ' / ' + esc(d.bluntTaken) + '</span></div>' +
      '</div>' +
      '<div class="cd-skills">' +
      slotted.map(skillLine).join('') +
      '</div>' +
      '</div></div>';
    el.hidden = false;
    $('.cd-close', el).addEventListener('click', function () { el.hidden = true; });
    el.addEventListener('click', function (ev) { if (ev.target === el) el.hidden = true; });
  }

  // ---------- 提示 ----------
  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 1800);
  }

  // ---------- 标签页 ----------
  function switchTab(name) {
    $$('.tab').forEach(function (t) {
      var on = t.dataset.tab === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.panel').forEach(function (p) {
      p.classList.toggle('active', p.id === 'panel-' + name);
    });
    if (name === 'codex' && !$('#codex-grid').childElementCount) renderCodex('');
  }

  // ---------- 启动 ----------
  function init() {
    if (!DATA.length) {
      document.body.innerHTML = '<p style="padding:40px;color:#fff">题库加载失败：请确认 data/identities.data.js 存在。</p>';
      return;
    }
    $('#dataset-count').textContent = DATA.length;

    $$('.tab').forEach(function (t) {
      t.addEventListener('click', function () { switchTab(t.dataset.tab); });
    });

    $('#btn-new').addEventListener('click', newGame);
    $('#btn-submit').addEventListener('click', submitFromInput);
    var input = $('#guess-input');
    input.addEventListener('input', onInput);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var active = $('.suggest li.active');
        if (! $('#suggest').hidden && active && suggestItems.length && suggestNavigated) {
          var idx = $$('#suggest li').indexOf(active);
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
      if (!ev.target.closest('.guess-box')) hideSuggest();
    });

    $('#codex-filter').addEventListener('input', function (e) { renderCodex(e.target.value); });

    // 恢复对局
    var saved = loadGame();
    if (saved) {
      state = saved;
      var answer = byId[state.answerId];
      state.guesses.forEach(function (gid) {
        var g = byId[gid];
        if (!g) return;
        var tbody = $('#feedback-body');
        tbody.appendChild(renderRow(g, feedbackRow(g, answer)));
      });
      $('#table-wrap').hidden = state.guesses.length === 0;
      updateAttempts();
      if (state.ended) {
        $('#guess-input').disabled = true;
        $('#btn-submit').disabled = true;
        var msg = $('#status-msg');
        if (state.solved) {
          msg.className = 'status-msg ok';
          msg.textContent = '上一局已猜中：' + displayName(answer);
        } else {
          msg.className = 'status-msg bad';
          msg.textContent = '上一局机会用完了，答案是：' + displayName(answer);
        }
      } else {
        $('#status-msg').textContent = '继续上一局，还剩 ' + (MAX_ATTEMPTS - state.guesses.length) + ' 次机会。';
      }
    } else {
      newGame();
    }
    renderStats();
    renderCodex('');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
