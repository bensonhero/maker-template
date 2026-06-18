/**
 * ui.js
 * 參數面板邏輯：讀取輸入、驗證約束、更新顯示
 */

const UI = (() => {

  let _onChange = null;
  let _meshes   = null;
  let _lastValidParams = null;

  // ── 讀取目前 UI 參數 ─────────────────────────────────────────────
  function getParams() {
    const m         = parseFloat(document.getElementById('module').value) || 2;
    const Zs        = parseInt(document.getElementById('sun-teeth').value) || 20;
    const Zp        = parseInt(document.getElementById('planet-teeth').value) || 16;
    const N         = parseInt(document.getElementById('planet-count').value) || 3;
    const alpha_deg = parseFloat(document.getElementById('pressure-angle').value) || 20;
    const thickness = parseFloat(document.getElementById('thickness').value) || 10;
    const holeSun    = parseFloat(document.getElementById('shaft-hole-sun').value)    || 0;
    const holePlanet = parseFloat(document.getElementById('shaft-hole-planet').value) || 0;
    const backlash   = parseFloat(document.getElementById('backlash').value)  ?? 0.2;
    const fixed     = document.querySelector('input[name="fixed"]:checked')?.value || 'ring';
    const rpm       = parseFloat(document.getElementById('anim-speed').value) || 30;
    const speed     = rpm * Math.PI / 30;   // RPM → rad/s

    const { Zr, valid, errors } = GearMath.planetaryConstraints(Zs, Zp, N);
    return { m, Zs, Zp, Zr, N, alpha_deg, thickness, holeSun, holePlanet, backlash, fixed, speed, valid, errors };
  }

  // ── 速度 / 減速比表格 ────────────────────────────────────────────
  function updateSpeedInfo(params) {
    const { Zs, Zp, Zr, fixed, speed, valid } = params;

    function setCell(id, text, cls) {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = text;
      el.className   = cls;
    }

    if (!valid) {
      ['sun', 'carrier', 'ring'].forEach(k => {
        setCell(`si-${k}-rpm`,   '—', '');
        setCell(`si-${k}-ratio`, '—', '');
      });
      return;
    }

    const { omega_sun, omega_ring, omega_carrier } =
      GearMath.angularVelocities(Zs, Zp, Zr, fixed, speed);
    const toRPM = w => w * 30 / Math.PI;

    const rpms = {
      sun:     toRPM(omega_sun),
      carrier: toRPM(omega_carrier),
      ring:    toRPM(omega_ring),
    };

    const roleMap = {
      ring:    { ring: 'fixed', sun: 'input',  carrier: 'output' },
      sun:     { sun:  'fixed', ring: 'input', carrier: 'output' },
      carrier: { carrier: 'fixed', sun: 'input', ring: 'output'  },
    }[fixed];

    const inputKey = Object.keys(roleMap).find(k => roleMap[k] === 'input');
    const inputRPM = Math.abs(rpms[inputKey]);

    ['sun', 'carrier', 'ring'].forEach(k => {
      const role   = roleMap[k];
      const absRPM = Math.abs(rpms[k]);

      if (role === 'fixed') {
        setCell(`si-${k}-rpm`,   I18n.t('si_fixed'), 'si-fixed');
        setCell(`si-${k}-ratio`, '—',                'si-fixed');
      } else if (role === 'input') {
        setCell(`si-${k}-rpm`,   absRPM.toFixed(1) + ' RPM', 'si-input');
        setCell(`si-${k}-ratio`, I18n.t('si_input_tag'),     'si-input');
      } else {
        const ratioVal = absRPM > 0.001 ? inputRPM / absRPM : Infinity;
        const ratioStr = isFinite(ratioVal) ? ratioVal.toFixed(2) + ' : 1' : '∞';
        setCell(`si-${k}-rpm`,   absRPM.toFixed(1) + ' RPM', 'si-output');
        setCell(`si-${k}-ratio`, ratioStr,                    'si-output');
      }
    });
  }

  // ── 更新約束訊息 & 唯讀欄位 ─────────────────────────────────────
  function updateConstraintUI(params) {
    const { Zs, Zp, Zr, N, m, valid, errors, fixed } = params;

    document.getElementById('ring-teeth').value = Zr;

    const msgEl = document.getElementById('constraint-msg');
    if (valid) {
      msgEl.className = 'constraint-msg ok';
      msgEl.textContent = `${I18n.t('constraint_ok')}  (Zs+Zr)/N = ${(Zs + Zr) / N}`;
    } else {
      msgEl.className = 'constraint-msg error';
      msgEl.textContent = errors.map(e => {
        if (e.code === 'err_divisibility') {
          return I18n.t('err_divisibility').replace('{sum}', e.sum).replace('{n}', e.n);
        }
        return I18n.t(e.code);
      }).join(' · ');
    }

    const fmt = v => v.toFixed(2) + ' mm';
    document.getElementById('info-sun-pd').textContent    = fmt(m * Zs);
    document.getElementById('info-planet-pd').textContent = fmt(m * Zp);
    document.getElementById('info-ring-id').textContent   = fmt(m * (Zr - 2));
    document.getElementById('info-ring-od').textContent   = fmt(m * Zr + m * 2.5 * 2);

    const { key, ratio } = GearMath.gearRatio(Zs, Zr, fixed);
    document.getElementById('info-ratio').textContent = key
      ? I18n.t(key).replace('{ratio}', ratio)
      : '—';

    updateSpeedInfo(params);
  }

  // ── 顯示/隱藏 Loading ────────────────────────────────────────────
  function showLoading(visible) {
    document.getElementById('loading').classList.toggle('visible', visible);
  }

  // ── 更新播放按鈕文字 ─────────────────────────────────────────────
  function updatePlayBtn() {
    const isPlaying = GearAnimation.isPlaying();
    document.getElementById('btn-play').textContent = I18n.t(isPlaying ? 'btn_pause' : 'btn_play');
  }

  // ── 初始化事件綁定 ───────────────────────────────────────────────
  function init(onChange) {
    _onChange = onChange;

    // 語系下拉選單
    const langLabels   = { 'zh-TW': '繁中', 'en': 'EN', 'ja': '日' };
    const langToggle   = document.getElementById('lang-toggle');
    const langSwitcher = document.getElementById('lang-switcher');

    function updateLangToggle() {
      langToggle.textContent = (langLabels[I18n.getLang()] || I18n.getLang()) + ' ▾';
    }

    langToggle.addEventListener('click', e => {
      e.stopPropagation();
      langSwitcher.classList.toggle('open');
    });

    document.addEventListener('click', () => langSwitcher.classList.remove('open'));

    document.querySelectorAll('[data-lang]').forEach(btn => {
      btn.addEventListener('click', () => {
        I18n.setLang(btn.dataset.lang);
        langSwitcher.classList.remove('open');
      });
    });

    // 語系變更 → 更新動態文字
    window.addEventListener('langchange', () => {
      updateLangToggle();
      updateConstraintUI(getParams());
      updatePlayBtn();
    });

    updateLangToggle();

    // 參數輸入觸發重建
    const rebuildIds = ['module', 'sun-teeth', 'planet-teeth', 'planet-count', 'pressure-angle', 'thickness', 'shaft-hole-sun', 'shaft-hole-planet', 'backlash'];
    rebuildIds.forEach(id => {
      document.getElementById(id).addEventListener('change', () => triggerRebuild());
      document.getElementById(id).addEventListener('input', () => {
        const p = getParams();
        updateConstraintUI(p);
      });
    });

    // 固定件變更 → 重新設定動畫速比，不需要重建幾何
    document.querySelectorAll('input[name="fixed"]').forEach(r => {
      r.addEventListener('change', () => {
        const p = getParams();
        updateConstraintUI(p);
        if (_meshes && p.valid) {
          GearAnimation.setup(_meshes, { ...p, Zr: p.Zr });
        }
      });
    });

    // 速度 slider + number input 雙向同步
    const speedSlider = document.getElementById('anim-speed');
    const speedInput  = document.getElementById('anim-speed-val');

    function applySpeed() {
      const p = getParams();
      if (_meshes && p.valid) GearAnimation.setup(_meshes, p);
      updateSpeedInfo(p);
    }

    speedSlider.addEventListener('input', () => {
      speedInput.value = speedSlider.value;
      applySpeed();
    });

    speedInput.addEventListener('input', () => {
      const v = parseInt(speedInput.value);
      if (!isNaN(v) && v >= 1 && v <= 120) {
        speedSlider.value = v;
        applySpeed();
      }
    });

    speedInput.addEventListener('change', () => {
      let v = parseInt(speedInput.value) || 30;
      v = Math.max(1, Math.min(120, v));
      speedInput.value = v;
      speedSlider.value = v;
      applySpeed();
    });

    // 播放/暫停
    const btnPlay = document.getElementById('btn-play');
    btnPlay.addEventListener('click', () => {
      if (GearAnimation.isPlaying()) {
        GearAnimation.pause();
        btnPlay.textContent = I18n.t('btn_play');
      } else {
        GearAnimation.play();
        btnPlay.textContent = I18n.t('btn_pause');
      }
    });

    // 重置
    document.getElementById('btn-reset').addEventListener('click', () => {
      GearAnimation.reset();
    });

    // 零件顯示
    document.querySelectorAll('#part-toggles input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', () => {
        GearScene.setPartVisibility(cb.dataset.part, cb.checked);
      });
    });

    // STL 匯出
    document.getElementById('btn-export').addEventListener('click', () => {
      if (!_meshes) return;
      const selected = Array.from(
        document.querySelectorAll('#export-checks input[type="checkbox"]:checked')
      ).map(cb => cb.dataset.exportPart);
      STLExport.exportSelected(selected, _meshes);
    });

    // 初始更新
    const initParams = getParams();
    updateConstraintUI(initParams);
    updatePlayBtn();
  }

  // ── 觸發重建（帶 debounce）──────────────────────────────────────
  let _debounceTimer = null;
  function triggerRebuild() {
    clearTimeout(_debounceTimer);
    _debounceTimer = setTimeout(() => {
      const params = getParams();
      updateConstraintUI(params);
      if (params.valid && _onChange) {
        _onChange(params);
      }
    }, 300);
  }

  function setMeshes(meshes) {
    _meshes = meshes;
  }

  return { init, getParams, updateConstraintUI, showLoading, setMeshes, triggerRebuild };
})();
