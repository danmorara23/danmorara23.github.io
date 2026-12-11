/* 허니스트스튜디오 · 2027 월급·자산 배분 & 저축 목표 계산기 */
(function () {
  'use strict';

  var STORE_KEY = 'honeist-studio-2027-calc-v1';
  var MAX_INPUT = 9999999999;
  var nf = new Intl.NumberFormat('ko-KR');
  var KEY_ORDER = ['spend', 'save', 'invest'];

  var DEFAULTS = {
    salary: 3000000,
    spend: 50,
    save: 30,
    invest: 20,
    months: 6,
    goal: null,
    saved: null
  };

  var state = clone(DEFAULTS);

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function $(id) { return document.getElementById(id); }
  function digits(str) { return String(str == null ? '' : str).replace(/[^0-9]/g, ''); }
  function fmt(n) { return nf.format(Math.round(n || 0)); }
  function won(n) { return fmt(n) + '원'; }
  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  var salaryInput = $('salary');
  var goalInput = $('goal');
  var savedInput = $('saved');
  var sumBadge = $('sum-badge');
  var copyBtn = $('copy-btn');
  var resetBtn = $('reset-btn');
  var saveNote = $('save-note');
  var form = $('calc-form');
  var sliders = {};
  Array.prototype.forEach.call(document.querySelectorAll('input[type="range"][data-key]'), function (el) {
    sliders[el.dataset.key] = el;
  });
  var monthButtons = Array.prototype.slice.call(document.querySelectorAll('[data-months]'));
  var salaryChips = Array.prototype.slice.call(document.querySelectorAll('[data-salary]'));
  var presetChips = Array.prototype.slice.call(document.querySelectorAll('[data-preset]'));

  /* ---------- state load ---------- */
  function load() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (typeof saved !== 'object' || saved === null) return;
      state.salary = clamp(toInt(saved.salary, DEFAULTS.salary), 0, MAX_INPUT);
      var s = clamp(toInt(saved.spend, DEFAULTS.spend), 0, 100);
      var sv = clamp(toInt(saved.save, DEFAULTS.save), 0, 100);
      var iv = clamp(toInt(saved.invest, DEFAULTS.invest), 0, 100);
      if (s + sv + iv !== 100) { s = DEFAULTS.spend; sv = DEFAULTS.save; iv = DEFAULTS.invest; }
      state.spend = s; state.save = sv; state.invest = iv;
      state.months = [3, 6, 12].indexOf(toInt(saved.months, 6)) >= 0 ? toInt(saved.months, 6) : 6;
      state.goal = saved.goal == null ? null : clamp(toInt(saved.goal, 0), 0, MAX_INPUT);
      state.saved = saved.saved == null ? null : clamp(toInt(saved.saved, 0), 0, MAX_INPUT);
    } catch (e) { /* 저장값이 깨졌으면 기본값으로 시작 */ }
  }

  function toInt(v, fallback) {
    var n = parseInt(v, 10);
    return isNaN(n) ? fallback : n;
  }

  function persist() {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify({
        salary: state.salary,
        spend: state.spend,
        save: state.save,
        invest: state.invest,
        months: state.months,
        goal: state.goal,
        saved: state.saved
      }));
    } catch (e) { /* 저장이 막힌 브라우저에서는 조용히 넘어감 */ }
  }

  /* ---------- ratio math ---------- */
  function setRatio(key, value) {
    value = clamp(Math.round(value), 0, 100);
    state[key] = value;
    var others = KEY_ORDER.filter(function (k) { return k !== key; });
    var rest = 100 - value;
    var sumOthers = state[others[0]] + state[others[1]];
    var first;
    if (sumOthers === 0) {
      first = Math.round(rest / 2);
    } else {
      first = Math.round((rest * state[others[0]]) / sumOthers);
    }
    first = clamp(first, 0, rest);
    state[others[0]] = first;
    state[others[1]] = rest - first;
  }

  function setPreset(spend, save, invest) {
    state.spend = spend;
    state.save = save;
    state.invest = invest;
  }

  /* ---------- rendering ---------- */
  function render() {
    var salary = state.salary || 0;
    var aSpend = Math.round((salary * state.spend) / 100);
    var aSave = Math.round((salary * state.save) / 100);
    var aInvest = Math.round((salary * state.invest) / 100);
    var monthly = aSave + aInvest;
    var yearly = monthly * 12;
    var emergency = aSpend * state.months;

    ['spend', 'save', 'invest'].forEach(function (k) {
      var pct = state[k];
      var amount = k === 'spend' ? aSpend : k === 'save' ? aSave : aInvest;
      $(k + '-pct').textContent = pct + '%';
      $(k + '-amount').textContent = fmt(amount);
      if (sliders[k]) {
        sliders[k].value = String(pct);
        sliders[k].setAttribute('aria-valuetext', pct + '퍼센트, 월 ' + won(amount));
      }
      var bar = $('bar-' + k);
      if (bar) bar.style.width = pct + '%';
    });

    sumBadge.textContent = '합계 ' + (state.spend + state.save + state.invest) + '%';

    $('r-monthly').textContent = fmt(monthly);
    $('r-monthly-note').textContent = '실수령액의 ' + (state.save + state.invest) + '% · 월 ' + fmt(aSave) +
      '원 저축 + ' + fmt(aInvest) + '원 투자';

    $('r-yearly').textContent = fmt(yearly);
    $('r-emergency-label').textContent = '비상금 목표 · ' + state.months + '개월';
    $('r-emergency').textContent = fmt(emergency);
    $('r-emergency-note').textContent = '월 소비 ' + won(aSpend) + ' × ' + state.months + '개월';

    renderGoal(monthly);

    salaryChips.forEach(function (chip) {
      var v = toInt(chip.dataset.salary, -1);
      chip.classList.toggle('is-active', v === state.salary);
      chip.setAttribute('aria-pressed', v === state.salary ? 'true' : 'false');
    });

    presetChips.forEach(function (chip) {
      var parts = chip.dataset.preset.split(',').map(function (x) { return toInt(x, -1); });
      var on = parts[0] === state.spend && parts[1] === state.save && parts[2] === state.invest;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    monthButtons.forEach(function (btn) {
      var on = toInt(btn.dataset.months, 0) === state.months;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
    });
  }

  function renderGoal(monthly) {
    var valueEl = $('r-goal');
    var noteEl = $('r-goal-note');

    if (!state.goal || state.goal <= 0) {
      valueEl.textContent = '—';
      valueEl.classList.remove('is-done');
      noteEl.textContent = '목표 금액을 입력하면 달성 시점을 계산해 드려요.';
      return;
    }

    var have = state.saved || 0;
    var need = state.goal - have;

    if (need <= 0) {
      valueEl.textContent = '이미 달성 🎉';
      valueEl.classList.add('is-done');
      noteEl.textContent = '목표 ' + won(state.goal) + ' · 현재 ' + won(have) + '으로 이미 채웠어요.';
      return;
    }

    if (monthly <= 0) {
      valueEl.textContent = '계산 불가';
      valueEl.classList.remove('is-done');
      noteEl.textContent = '저축·투자 비중이 0%입니다. 비율을 올리면 기간이 계산됩니다.';
      return;
    }

    valueEl.classList.remove('is-done');
    var months = Math.ceil(need / monthly);

    if (months > 1200) {
      valueEl.textContent = '100년 이상';
      noteEl.textContent = '월 ' + won(monthly) + '씩 모아도 목표까지 100년이 넘습니다. 목표액이나 비율을 조정해 보세요.';
      return;
    }

    if (months >= 24) {
      var y = Math.floor(months / 12);
      var m = months % 12;
      valueEl.textContent = y + '년' + (m ? ' ' + m + '개월' : '');
    } else {
      valueEl.textContent = months + '개월';
    }

    var when = new Date();
    when.setDate(1);
    when.setMonth(when.getMonth() + months);
    var whenText = when.getFullYear() + '년 ' + (when.getMonth() + 1) + '월';

    noteEl.textContent = '부족한 ' + won(need) + ' ÷ 월 ' + won(monthly) +
      ' → ' + whenText + '쯤 (수익률 미반영)';
  }

  /* ---------- money inputs ---------- */
  function handleMoneyInput(event) {
    var input = event.target;
    var raw = digits(input.value).replace(/^0+(?=\d)/, '');
    var num = raw ? Math.min(parseInt(raw, 10), MAX_INPUT) : 0;

    if (input === salaryInput) {
      state.salary = num;
      input.value = raw ? fmt(num) : '';
    } else if (input === goalInput) {
      state.goal = raw ? num : null;
      input.value = raw ? fmt(num) : '';
    } else {
      state.saved = raw ? num : null;
      input.value = raw ? fmt(num) : '';
    }

    render();
    persist();
  }

  /* ---------- events ---------- */
  salaryInput.addEventListener('input', handleMoneyInput);
  goalInput.addEventListener('input', handleMoneyInput);
  savedInput.addEventListener('input', handleMoneyInput);

  Object.keys(sliders).forEach(function (key) {
    sliders[key].addEventListener('input', function (event) {
      setRatio(key, event.target.value);
      render();
      persist();
    });
  });

  salaryChips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      state.salary = toInt(chip.dataset.salary, DEFAULTS.salary);
      salaryInput.value = fmt(state.salary);
      render();
      persist();
    });
  });

  presetChips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var parts = chip.dataset.preset.split(',').map(function (x) { return toInt(x, 0); });
      setPreset(parts[0], parts[1], parts[2]);
      render();
      persist();
    });
  });

  monthButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.months = toInt(btn.dataset.months, 6);
      render();
      persist();
    });
    btn.addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      var order = [3, 6, 12];
      var idx = order.indexOf(state.months);
      var next = event.key === 'ArrowRight' ? (idx + 1) % order.length : (idx + order.length - 1) % order.length;
      state.months = order[next];
      render();
      persist();
      var active = monthButtons[next];
      if (active) active.focus();
    });
  });

  form.addEventListener('submit', function (event) { event.preventDefault(); });

  resetBtn.addEventListener('click', function () {
    state = clone(DEFAULTS);
    salaryInput.value = fmt(state.salary);
    goalInput.value = '';
    savedInput.value = '';
    try { window.localStorage.removeItem(STORE_KEY); } catch (e) {}
    render();
    flash('기본값으로 초기화했습니다.');
  });

  copyBtn.addEventListener('click', function () {
    var salary = state.salary || 0;
    var aSpend = Math.round((salary * state.spend) / 100);
    var aSave = Math.round((salary * state.save) / 100);
    var aInvest = Math.round((salary * state.invest) / 100);
    var monthly = aSave + aInvest;
    var lines = [
      '[허니스트스튜디오] 2027 월급·자산 배분 계산 결과',
      '월 실수령액: ' + won(salary),
      '소비 ' + state.spend + '% (' + won(aSpend) + ') · 저축 ' + state.save + '% (' + won(aSave) + ') · 투자 ' + state.invest + '% (' + won(aInvest) + ')',
      '월 저축+투자: ' + won(monthly),
      '연간 예상 저축액: ' + won(monthly * 12),
      '비상금 목표(' + state.months + '개월): ' + won(aSpend * state.months)
    ];
    if (state.goal && state.goal > 0) {
      lines.push('목표 금액: ' + won(state.goal) + (state.saved ? ' (현재 ' + won(state.saved) + ')' : ''));
      lines.push('목표 달성 예상: ' + $('r-goal').textContent);
    }
    lines.push('https://honeist0-collab.github.io/');

    copyText(lines.join('\n')).then(function () {
      flash('결과를 복사했습니다.');
      var original = copyBtn.textContent;
      copyBtn.textContent = '복사 완료 ✓';
      window.setTimeout(function () { copyBtn.textContent = original; }, 1600);
    }).catch(function () {
      flash('복사가 막혔습니다. 화면의 숫자를 직접 선택해 주세요.');
    });
  });

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      if (ok) resolve(); else reject(new Error('copy failed'));
    });
  }

  var flashTimer = null;
  function flash(message) {
    if (!saveNote) return;
    saveNote.textContent = message;
    saveNote.classList.add('is-flash');
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(function () {
      saveNote.classList.remove('is-flash');
      saveNote.textContent = '입력값은 이 브라우저에 자동 저장됩니다.';
    }, 2400);
  }

  /* ---------- init ---------- */
  load();
  salaryInput.value = fmt(state.salary);
  goalInput.value = state.goal ? fmt(state.goal) : '';
  savedInput.value = state.saved ? fmt(state.saved) : '';
  render();
})();
