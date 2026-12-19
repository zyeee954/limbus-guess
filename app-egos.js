/* E.G.O 图鉴：列表 + 详情（名称 / 罪属性 / 消耗 / 威力 / 罪人 / 异想体 / 效果 / 关键词） */
(function () {
  'use strict';

  var DATA = Array.isArray(window.LIMBUS_EGOS) ? window.LIMBUS_EGOS : [];
  var SIN_ZH = {
    Wrath: '暴怒', Lust: '色欲', Sloth: '怠惰', Gluttony: '暴食',
    Gloom: '忧郁', Pride: '傲慢', Envy: '嫉妒'
  };
  var DMG_ZH = { Slash: '斩击', Pierce: '突刺', Blunt: '打击' };
  var KIND_ZH = { awakening: '觉醒', corrosion: '侵蚀' };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function sinZh(s) { return SIN_ZH[s] || s || '—'; }
  function dmgZh(s) { return DMG_ZH[s] || s || '—'; }

  function keywordsOf(ego) {
    var out = [];
    (ego.skills || []).forEach(function (s) {
      (s.effectKeywords || []).forEach(function (k) { if (out.indexOf(k) === -1) out.push(k); });
      (s.comboKeywords || []).forEach(function (k) { if (out.indexOf(k) === -1) out.push(k); });
      (s.timingKeywords || []).forEach(function (k) { if (out.indexOf(k) === -1) out.push(k); });
    });
    return out;
  }

  function haystack(e) {
    return [e.nameZh, e.nameEn, e.nameKr, e.sinnerZh, e.sinner, e.abnormality, e.grade,
      e.costZh, (e.aliases || []).join(' '), (e.skills || []).map(function (s) {
        return [s.name, s.effect, s.effectKeywords, s.comboKeywords, s.timingKeywords].join(' ');
      }).join(' ')].filter(Boolean).join(' ').toLowerCase();
  }

  function renderList(filter) {
    var q = String(filter || '').trim().toLowerCase();
    var list = DATA.filter(function (e) { return !q || haystack(e).indexOf(q) !== -1; });
    $('#ego-count').textContent = '共 ' + list.length + ' 件 E.G.O';
    var grid = $('#ego-grid');
    grid.innerHTML = '';
    list.forEach(function (e) {
      var card = document.createElement('div');
      card.className = 'ego-card';
      card.innerHTML =
        '<div class="ego-art"><img src="assets/ego/' + e.id + '.webp" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'ego-ph\',textContent:\'' + esc(e.grade || 'EGO') + '\'}))"></div>' +
        '<div class="ego-body">' +
        '<div class="ego-name">' + esc(e.nameZh || e.nameEn) + '</div>' +
        '<div class="ego-sub">' + esc(e.sinnerZh) + ' · ' + esc(e.grade) + '</div>' +
        '<div class="ego-sin" data-sin="' + esc(e.skills && e.skills[0] ? e.skills[0].sin : '') + '">' +
        esc(sinZh(e.skills && e.skills[0] ? e.skills[0].sin : '')) + ' · ' + esc(e.costZh) + '</div>' +
        '</div>';
      card.addEventListener('click', function () { openDetail(e); });
      grid.appendChild(card);
    });
  }

  function skillBlock(s) {
    var head = '<div class="ego-skill"><div class="ego-skill-head"><b>' +
      esc(KIND_ZH[s.kind] || s.kind) + '</b>' +
      '<span>' + esc(sinZh(s.sin)) + ' · ' + esc(dmgZh(s.dmgType)) + '</span></div>' +
      '<div class="ego-skill-nums">SP ' + esc(s.sp == null ? '—' : s.sp) +
      ' · 基础威力 ' + esc(s.basePower == null ? '—' : s.basePower) +
      ' · ' + esc(s.coins == null ? '—' : s.coins) + ' 币 × ' +
      esc(s.coinPower == null ? '—' : (s.coinPower > 0 ? '+' : '') + s.coinPower) + '</div>';
    var chips = '';
    var all = [].concat(
      (s.effectKeywords || []).map(function (k) { return ['kw-effect', k]; }),
      (s.comboKeywords || []).map(function (k) { return ['kw-combo', k]; }),
      (s.timingKeywords || []).map(function (k) { return ['kw-timing', k]; })
    );
    if (all.length) {
      chips = '<div class="cd-kw">' + all.map(function (p) {
        return '<span class="cd-kw-chip ' + p[0] + '">' + esc(p[1]) + '</span>';
      }).join('') + '</div>';
    }
    var eff = s.effect
      ? '<div class="cd-effect">' + esc(s.effect) +
        (s.effectLevel && s.effectLevel < 6 ? '<span class="cd-eff-lvl">（同步 ' + s.effectLevel + ' 起文字未再改动）</span>' : '') +
        '</div>'
      : '<div class="cd-effect cd-effect-empty">无特殊效果</div>';
    return head + chips + eff + '</div>';
  }

  function openDetail(e) {
    var el = $('#ego-detail');
    var skills = e.skills || [];
    var first = skills[0] || {};
    el.innerHTML =
      '<div class="cd-panel ego-detail-panel">' +
      '<button class="cd-close" type="button" aria-label="关闭">✕</button>' +
      '<div class="ego-detail-art"><img src="assets/ego/' + e.id + '.webp" alt="" onerror="this.remove()"></div>' +
      '<div class="cd-info">' +
      '<h3>' + esc(e.nameZh || e.nameEn) + '</h3>' +
      '<div class="cd-en">' + esc(e.nameEn) + (e.nameKr ? ' · ' + esc(e.nameKr) : '') + '</div>' +
      '<div class="cd-tags">' +
      '<span class="cd-tag">' + esc(e.sinnerZh) + '</span>' +
      '<span class="cd-tag">' + esc(e.grade) + '</span>' +
      '<span class="cd-tag">' + esc(sinZh(first.sin)) + '</span>' +
      '</div>' +
      '<div class="cd-stats ego-stats">' +
      '<div><span>消耗资源</span><span>' + esc(e.costZh || '—') + '</span></div>' +
      '<div><span>对应异想体</span><span>' + esc(e.abnormality || '—（基础 E.G.O）') + '</span></div>' +
      '<div><span>攻击容量</span><span>' + esc(e.atkWeight == null ? '—' : e.atkWeight) + '</span></div>' +
      '<div><span>伤害类型</span><span>' + esc(dmgZh(first.dmgType)) + '</span></div>' +
      '<div><span>基础威力</span><span>' + esc(first.basePower == null ? '—' : first.basePower) + '</span></div>' +
      '<div><span>硬币</span><span>' + esc(first.coins == null ? '—' : first.coins) + ' × ' +
      esc(first.coinPower == null ? '—' : (first.coinPower > 0 ? '+' : '') + first.coinPower) + '</span></div>' +
      '</div>' +
      '<div class="ego-skill-list">' + skills.map(skillBlock).join('') + '</div>' +
      '</div></div>';
    el.hidden = false;
    $('.cd-close', el).addEventListener('click', function () { el.hidden = true; });
    el.addEventListener('click', function (ev) { if (ev.target === el) el.hidden = true; });
  }

  function init() {
    if (!DATA.length) {
      var panel = $('#panel-ego');
      if (panel) panel.innerHTML = '<p style="color:#9b93ad;padding:20px">没有找到 data/egos.data.js。</p>';
      return;
    }
    renderList('');
    var f = $('#ego-filter');
    if (f) f.addEventListener('input', function (ev) { renderList(ev.target.value); });
  }

  document.addEventListener('DOMContentLoaded', init);
})();