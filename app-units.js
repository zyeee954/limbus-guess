/* 单位图鉴：敌方单位 / 异想体 / 助战单位（列表 + 搜索 + 详情） */
(function () {
  'use strict';

  var DATA = {
    enemies: Array.isArray(window.LIMBUS_ENEMIES) ? window.LIMBUS_ENEMIES : [],
    abnormalities: Array.isArray(window.LIMBUS_ABNORMALITIES) ? window.LIMBUS_ABNORMALITIES : [],
    assists: Array.isArray(window.LIMBUS_ASSISTS) ? window.LIMBUS_ASSISTS : []
  };
  var KIND_ZH = {
    enemies: '敌方单位',
    abnormalities: '异想体',
    assists: '助战单位'
  };
  var BADGE = { enemies: '敌', abnormalities: '异', assists: '助' };
  var PLACEHOLDER = {
    enemies: '筛选：名称 / 章节 / 技能名 / 关键词',
    abnormalities: '筛选：名称 / 代码 / 章节 / 技能名 / 关键词',
    assists: '筛选：名称 / 章节 / 技能名 / 关键词'
  };
  var RES_ZH = { slash: '斩击', pierce: '突刺', blunt: '打击' };
  var SIN_ZH = {
    Wrath: '暴怒', Lust: '色欲', Sloth: '怠惰', Gluttony: '暴食',
    Gloom: '忧郁', Pride: '傲慢', Envy: '嫉妒'
  };
  var state = { kind: 'enemies' };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function val(v) { return v == null || v === '' ? '—' : v; }
  function join(list, sep) { return (list || []).filter(Boolean).join(sep); }
  function sinZh(s) { return SIN_ZH[s] || s || '—'; }

  function keywordsOf(u) {
    var out = [];
    (u.skills || []).concat(u.passives || []).forEach(function (s) {
      [s.effectKeywords, s.comboKeywords, s.timingKeywords].forEach(function (arr) {
        (arr || []).forEach(function (k) { if (out.indexOf(k) === -1) out.push(k); });
      });
    });
    return out;
  }

  function haystack(u) {
    var parts = [
      u.nameZh, u.nameEn, u.nameJa, u.code, u.risk, u.sin, u.sinZh,
      u.abnormality, u.chapter, join(u.chapters, ' '), join(u.locations, ' '),
      u.clue, u.storyZh, (u.aliases || []).join(' ')
    ];
    (u.skills || []).forEach(function (s) {
      parts.push(s.name, s.nameEn, s.effect, s.sin, s.sinZh,
        join(s.effectKeywords, ' '), join(s.comboKeywords, ' '), join(s.timingKeywords, ' '));
    });
    (u.passives || []).forEach(function (p) {
      parts.push(p.name, p.effect, join(p.effectKeywords, ' '), join(p.timingKeywords, ' '));
    });
    return parts.filter(Boolean).join(' ').toLowerCase();
  }

  function cardMeta(u, kind) {
    if (kind === 'enemies') {
      return 'Lv ' + val(u.lv) + ' · HP ' + val(u.hp) + ' · ' + (u.skills || []).length + ' 技能';
    }
    if (kind === 'abnormalities') {
      return val(u.code) + ' · ' + val(u.risk) + ' · ' + (u.skills || []).length + ' 技能';
    }
    return (u.skills || []).length + ' 技能 · ' + (u.passives || []).length + ' 被动';
  }

  function cardSub(u, kind) {
    if (kind === 'enemies') return u.nameEn;
    if (kind === 'abnormalities') return [u.nameEn, u.sinZh].filter(Boolean).join(' · ');
    return u.nameEn;
  }

  function renderList() {
    var list = DATA[state.kind] || [];
    var q = String($('#unit-filter') ? $('#unit-filter').value : '').trim().toLowerCase();
    var rows = list.filter(function (u) { return !q || haystack(u).indexOf(q) !== -1; });
    $('#unit-count').textContent = '共 ' + rows.length + ' 个' + KIND_ZH[state.kind];
    var grid = $('#unit-grid');
    grid.innerHTML = '';
    rows.forEach(function (u) {
      var card = document.createElement('div');
      card.className = 'unit-card';
      card.innerHTML =
        '<div class="unit-badge">' + BADGE[state.kind] + '</div>' +
        '<div class="unit-body">' +
        '<div class="unit-name">' + esc(u.nameZh || u.nameEn || '—') + '</div>' +
        '<div class="unit-sub">' + esc(cardSub(u, state.kind) || '—') + '</div>' +
        '<div class="unit-meta">' + esc(cardMeta(u, state.kind)) + '</div>' +
        (u.chapter ? '<div class="unit-chapter" title="' + esc(join(u.locations, ' · ')) + '">' +
          esc(u.chapter) + '</div>' : '') +
        '</div>';
      card.addEventListener('click', function () { openDetail(u, state.kind); });
      grid.appendChild(card);
    });
  }

  function chipsHtml(obj) {
    var all = [].concat(
      (obj.effectKeywords || []).map(function (k) { return ['kw-effect', k]; }),
      (obj.comboKeywords || []).map(function (k) { return ['kw-combo', k]; }),
      (obj.timingKeywords || []).map(function (k) { return ['kw-timing', k]; })
    );
    if (!all.length) return '';
    return '<div class="cd-kw">' + all.map(function (p) {
      return '<span class="cd-kw-chip ' + p[0] + '">' + esc(p[1]) + '</span>';
    }).join('') + '</div>';
  }

  function skillBlock(s) {
    var sub = s.nameEn && s.nameEn !== s.name ? s.nameEn : '';
    var head = '<div class="ego-skill"><div class="ego-skill-head"><b>' +
      esc(s.name || '—') + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>';
    var nums = [];
    if (s.sin) nums.push(sinZh(s.sin));
    if (s.basePower != null) nums.push('基础威力 ' + s.basePower);
    if (s.coins != null) {
      nums.push(s.coins + ' 币' + (s.coinPower != null
        ? ' × ' + (s.coinPower > 0 ? '+' : '') + s.coinPower : ''));
    }
    var numsHtml = nums.length ? '<div class="ego-skill-nums">' + esc(nums.join(' · ')) + '</div>' : '';
    var eff = s.effect
      ? '<div class="cd-effect">' + esc(s.effect) + '</div>'
      : '<div class="cd-effect cd-effect-empty">无特殊效果</div>';
    return head + numsHtml + chipsHtml(s) + eff + '</div>';
  }

  function passiveBlock(p) {
    var head = '<div class="ego-skill"><div class="ego-skill-head"><b>' +
      esc(p.name || '—') + '</b></div>';
    var eff = p.effect
      ? '<div class="cd-effect">' + esc(p.effect) + '</div>'
      : '<div class="cd-effect cd-effect-empty">无特殊效果</div>';
    var flavor = p.flavor ? '<div class="cd-flavor">' + esc(p.flavor) + '</div>' : '';
    return head + chipsHtml(p) + eff + flavor + '</div>';
  }

  function statRow(label, value, title) {
    return '<div' + (title ? ' title="' + esc(title) + '"' : '') + '><span>' + esc(label) +
      '</span><span>' + esc(val(value)) + '</span></div>';
  }

  function statsHtml(u, kind) {
    var rows = [];
    if (kind === 'enemies') {
      rows.push(statRow('等级', u.lv));
      rows.push(statRow('生命', u.hp));
      rows.push(statRow('生命 / 等级', u.hpPerLv));
      rows.push(statRow('速度', u.speed));
      rows.push(statRow('斩击抗性', u.resistances ? u.resistances.slash : null));
      rows.push(statRow('突刺抗性', u.resistances ? u.resistances.pierce : null));
      rows.push(statRow('打击抗性', u.resistances ? u.resistances.blunt : null));
    } else if (kind === 'abnormalities') {
      rows.push(statRow('代码', u.code));
      rows.push(statRow('风险等级', u.risk));
      rows.push(statRow('罪孽属性', u.sinZh || u.sin));
      rows.push(statRow('等级', u.lv));
      rows.push(statRow('生命', u.hp));
      rows.push(statRow('部位数', u.parts));
      if (!u.hasStats) rows.push(statRow('数值', '该条目来自异想体图鉴文本，暂无战斗数值'));
    } else {
      rows.push(statRow('数值', '暂未收录（仅文本数据）'));
    }
    rows.push(statRow('出现章节', u.chapter || '—', join(u.locations, ' · ')));
    return '<div class="cd-stats unit-stats">' + rows.join('') + '</div>';
  }

  function storyHtml(u) {
    var out = [];
    if (u.clue) {
      out.push('<div class="cd-section"><div class="cd-section-title">线索</div>' +
        '<div class="cd-clue">' + esc(u.clue) + '</div></div>');
    }
    if (u.storyList && u.storyList.length) {
      out.push('<div class="cd-section"><div class="cd-section-title">剧情记录</div>' +
        u.storyList.map(function (x) {
          return '<div class="cd-story"><div class="cd-story-level">阶段 ' + esc(val(x.level)) +
            '</div><div class="cd-story-text">' + esc(x.story || '') + '</div></div>';
        }).join('') + '</div>');
    }
    return out.join('');
  }

  function openDetail(u, kind) {
    var el = $('#unit-detail');
    var tags = ['<span class="cd-tag">' + esc(KIND_ZH[kind]) + '</span>'];
    if (kind === 'abnormalities') {
      if (u.code) tags.push('<span class="cd-tag">' + esc(u.code) + '</span>');
      if (u.risk) tags.push('<span class="cd-tag">' + esc(u.risk) + '</span>');
      if (u.sinZh || u.sin) tags.push('<span class="cd-tag">' + esc(u.sinZh || u.sin) + '</span>');
    }
    if (u.chapter) tags.push('<span class="cd-tag">' + esc(u.chapter) + '</span>');

    var skills = (u.skills || []).map(skillBlock).join('') ||
      '<div class="cd-effect cd-effect-empty">没有技能数据</div>';
    var passives = (u.passives || []).map(passiveBlock).join('') ||
      '<div class="cd-effect cd-effect-empty">没有被动数据</div>';

    el.innerHTML =
      '<div class="cd-panel unit-detail-panel">' +
      '<button class="cd-close" type="button" aria-label="关闭">✕</button>' +
      '<div class="unit-detail-head">' +
      '<div class="unit-badge unit-badge-big">' + BADGE[kind] + '</div>' +
      '<div class="unit-detail-title">' +
      '<h3>' + esc(u.nameZh || u.nameEn || '—') + '</h3>' +
      '<div class="cd-en">' + esc([u.nameEn, u.nameJa].filter(Boolean).join(' · ') || '—') + '</div>' +
      '<div class="cd-tags">' + tags.join('') + '</div>' +
      '</div></div>' +
      statsHtml(u, kind) +
      '<div class="cd-section-title">技能</div>' +
      '<div class="ego-skill-list">' + skills + '</div>' +
      '<div class="cd-section-title">被动</div>' +
      '<div class="ego-skill-list">' + passives + '</div>' +
      (kind === 'abnormalities' ? storyHtml(u) : '') +
      '</div>';
    el.hidden = false;
    el.onclick = function (ev) { if (ev.target === el) el.hidden = true; };
    var close = $('.cd-close', el);
    if (close) close.onclick = function () { el.hidden = true; };
  }

  function updateTabs() {
    $$('#unit-tabs .unit-tab').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.kind === state.kind);
    });
    var counts = {
      enemies: DATA.enemies.length,
      abnormalities: DATA.abnormalities.length,
      assists: DATA.assists.length
    };
    $$('#unit-tabs .unit-tab').forEach(function (btn) {
      var b = $('b', btn);
      if (b) b.textContent = counts[btn.dataset.kind] || 0;
    });
    var f = $('#unit-filter');
    if (f) f.placeholder = PLACEHOLDER[state.kind];
  }

  function init() {
    var panel = $('#panel-units');
    if (!panel) return;
    if (!DATA.enemies.length && !DATA.abnormalities.length && !DATA.assists.length) {
      panel.innerHTML = '<p style="color:#9b93ad;padding:20px">没有找到单位图鉴数据文件。</p>';
      return;
    }
    updateTabs();
    renderList();
    var f = $('#unit-filter');
    if (f) f.addEventListener('input', renderList);
    $$('#unit-tabs .unit-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.kind = btn.dataset.kind;
        updateTabs();
        renderList();
      });
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
