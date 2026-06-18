/**
 * gear-math.js
 * 漸開線正齒輪（Involute Spur Gear）數學模型
 * 行星齒輪組約束計算
 */

const GearMath = (() => {

  const DEG = Math.PI / 180;

  // ── 基本齒輪參數 ────────────────────────────────────────────────
  function gearParams(m, Z, alpha_deg) {
    const alpha = alpha_deg * DEG;
    const r  = m * Z / 2;
    const rb = r * Math.cos(alpha);
    const ra = r + m;
    const rf = Math.max(r - 1.25 * m, rb * 0.85); // 不低於基圓
    const pitch = Math.PI * m;
    return { m, Z, alpha, r, rb, ra, rf, pitch };
  }

  // ── 漸開線點（t = 展開參數） ─────────────────────────────────────
  function involutePoint(rb, t) {
    return {
      x: rb * (Math.cos(t) + t * Math.sin(t)),
      y: rb * (Math.sin(t) - t * Math.cos(t))
    };
  }

  // 從基圓到半徑 r 的漸開線展開角
  function involuteAngle(rb, r) {
    if (r <= rb) return 0;
    return Math.sqrt((r / rb) ** 2 - 1);
  }

  // ── 單齒輪廓（右→頂弧→左→根弧，CCW） ───────────────────────────
  function toothProfile(gp, segments = 16, backlash = 0) {
    const { Z, rb, ra, rf, r, alpha } = gp;
    const toothAngle = 2 * Math.PI / Z;
    const inv_alpha  = Math.tan(alpha) - alpha;
    // backlash / (4*r)：每齒每側縮退量，使兩齒輪合計間隙 = backlash
    const halfTooth  = Math.PI / (2 * Z) + inv_alpha - backlash / (4 * r);

    // 漸開線參數範圍：從 max(rf,rb) 到 ra
    // 當 rf < rb 時（Z < ~42，壓力角20°），漸開線從基圓 rb 開始，
    // 在基圓以內補一段齒根圓到基圓的過渡直線（欠切區）
    const t_lo = involuteAngle(rb, Math.max(rf, rb));
    const t_hi = involuteAngle(rb, ra);

    // ── 右側漸開線（CW 側，y < 0）
    const rightFlank = [];

    // 當 rf < rb：先在齒根圓半徑加一個起始點，補齊過渡段
    if (rf < rb) {
      rightFlank.push({ x: rf * Math.cos(-halfTooth), y: rf * Math.sin(-halfTooth) });
    }

    for (let i = 0; i <= segments; i++) {
      const t = t_lo + (t_hi - t_lo) * i / segments;
      const p = involutePoint(rb, t);
      const ang = Math.atan2(p.y, p.x) - halfTooth;
      const rr  = Math.hypot(p.x, p.y);
      rightFlank.push({ x: rr * Math.cos(ang), y: rr * Math.sin(ang) });
    }

    // ── 左側漸開線（CCW 側，y > 0）= 右側鏡像，反向排列
    const leftFlank = rightFlank.map(p => ({ x: p.x, y: -p.y })).reverse();

    // ── 齒頂弧（從右側尖 → 左側尖，CCW）
    const tipSegs  = Math.max(4, Math.round(segments / 4));
    const angR_tip = Math.atan2(rightFlank[rightFlank.length - 1].y, rightFlank[rightFlank.length - 1].x);
    const angL_tip = Math.atan2(leftFlank[0].y, leftFlank[0].x);
    const tipArcPts = [];
    for (let i = 0; i <= tipSegs; i++) {
      const a = angR_tip + (angL_tip - angR_tip) * i / tipSegs;
      tipArcPts.push({ x: ra * Math.cos(a), y: ra * Math.sin(a) });
    }

    // ── 齒根弧（從左側底 → 下一齒右側底，CCW）
    // rightFlank[0] 現在固定在 rf（若欠切）或漸開線起點（無欠切），
    // leftFlank[last] 是其對稱點，兩者半徑相同，根弧在 rf 上連續無跳躍。
    const rootSegs     = Math.max(4, Math.round(segments / 4));
    const rootAngR     = Math.atan2(rightFlank[0].y, rightFlank[0].x);
    const rootAngL     = Math.atan2(leftFlank[leftFlank.length - 1].y, leftFlank[leftFlank.length - 1].x);
    const nextRootAngR = rootAngR + toothAngle;   // CCW 到下一齒右側底
    const rootR        = rf < rb ? rf : Math.hypot(rightFlank[0].x, rightFlank[0].y);
    const rootArcPts   = [];
    for (let i = 1; i <= rootSegs; i++) {
      const a = rootAngL + (nextRootAngR - rootAngL) * i / rootSegs;
      rootArcPts.push({ x: rootR * Math.cos(a), y: rootR * Math.sin(a) });
    }

    return [...rightFlank, ...tipArcPts, ...leftFlank, ...rootArcPts];
  }

  // ── 完整齒輪輪廓（所有齒旋轉拼接） ─────────────────────────────
  function buildGearProfile(gp, segments = 16, backlash = 0) {
    const { Z } = gp;
    const toothAngle = 2 * Math.PI / Z;
    const oneTooth   = toothProfile(gp, segments, backlash);
    const profile    = [];

    for (let i = 0; i < Z; i++) {
      const angle = i * toothAngle;
      const ca = Math.cos(angle), sa = Math.sin(angle);
      for (const p of oneTooth) {
        profile.push({ x: p.x * ca - p.y * sa, y: p.x * sa + p.y * ca });
      }
    }
    return profile;
  }

  // ── 環齒輪輪廓（透過徑向反射外齒輪輪廓得到） ────────────────────
  // 外齒輪在節圓 r 以外的部分 → 映射到 r 以內（齒頂向內）
  // 公式：新距離 = 2r - 原距離（透過節圓徑向反射）
  function buildRingGearProfile(m, Zr, alpha_deg, segments, backlash = 0) {
    const gp  = gearParams(m, Zr, alpha_deg);
    const ext = buildGearProfile(gp, segments, backlash);
    return ext.map(p => {
      const d = Math.hypot(p.x, p.y);
      if (d < 1e-6) return { x: p.x, y: p.y };
      const newD = 2 * gp.r - d;
      const s = newD / d;
      return { x: p.x * s, y: p.y * s };
    });
  }

  // ── 行星齒輪約束 ─────────────────────────────────────────────────
  function planetaryConstraints(Zs, Zp, N) {
    const Zr = Zs + 2 * Zp;
    const errors = [];
    if (Zs < 12) errors.push({ code: 'err_sun_min' });
    if (Zp < 12) errors.push({ code: 'err_planet_min' });
    if (Zr > 200) errors.push({ code: 'err_ring_max' });
    if ((Zs + Zr) % N !== 0) errors.push({ code: 'err_divisibility', sum: Zs + Zr, n: N });
    return { Zr, valid: errors.length === 0, errors };
  }

  // ── 行星中心位置 ─────────────────────────────────────────────────
  function planetCenters(m, Zs, Zp, N) {
    const r_sun    = m * Zs / 2;
    const r_planet = m * Zp / 2;
    const r_center = r_sun + r_planet;
    const centers  = [];
    for (let i = 0; i < N; i++) {
      const angle = (2 * Math.PI / N) * i;
      centers.push({ x: r_center * Math.cos(angle), y: r_center * Math.sin(angle), angle });
    }
    return { centers, r_center };
  }

  // ── 初始嚙合角（環 → 行星 → 太陽順序計算）─────────────────────────
  // 每次重建齒輪時呼叫，依序確定 t=0 時各齒輪的旋轉角度。
  //
  // Step 1: 環齒輪固定在 0°（基準）
  // Step 2: 各行星 → 滾動約束：行星從環齒輪接觸點 (orbit=0) 公轉到 orbit_i 後，
  //         自轉量 = orbit_i × (Zp+Zs)/Zp（環-行星內嚙合齒比）
  //         再加 π/Zp 半齒偏移，使齒槽（而非齒頂）面向接觸點
  // Step 3: 太陽 → 行星 0 的太陽側齒槽在 π 方向，
  //         對應太陽齒頂在 0° → 太陽初始角 = 0
  //
  // 此公式由環-行星嚙合推導，滿足裝配條件 (Zs+Zr)%N=0 時
  // 同時保證所有行星與環及太陽皆嚙合。
  function computeMeshingAngles(Zs, Zp, N) {
    // Step 1：環齒輪旋轉角 = 0
    const ringAngle = 0;

    // Step 2：各行星嚙合角（滾動約束，由環推導）
    const planetAngles = Array.from({ length: N }, (_, i) => {
      const orbitAngle = 2 * Math.PI * i / N;   // 行星軌道角
      // 環-行星內嚙合滾動約束：
      // 公轉 orbitAngle 帶來的自轉 = orbitAngle × (Zp+Zs)/Zp
      // π/Zp：讓齒槽（而非齒頂）朝向接觸點
      return Math.PI / Zp + orbitAngle * (Zp + Zs) / Zp;
    });

    // Step 3：太陽嚙合角
    // 行星 0 在太陽側（π 方向）的情況取決於 Zp 的奇偶性：
    //   Zp 偶數：π 方向是齒槽 → 太陽齒頂在 0° 對準齒槽 ✓ → sunAngle = 0
    //   Zp 奇數：π 方向是齒頂 → 太陽需偏移半齒距讓齒槽在 0° 對準行星齒頂 → sunAngle = π/Zs
    const sunAngle = (Zp % 2 === 1) ? Math.PI / Zs : 0;

    return { ringAngle, planetAngles, sunAngle };
  }

  // ── 齒輪比 ───────────────────────────────────────────────────────
  function gearRatio(Zs, Zr, fixed) {
    switch (fixed) {
      case 'ring':    return { key: 'ratio_ring_fixed',    ratio: ((Zs + Zr) / Zs).toFixed(3) };
      case 'sun':     return { key: 'ratio_sun_fixed',     ratio: ((Zs + Zr) / Zr).toFixed(3) };
      case 'carrier': return { key: 'ratio_carrier_fixed', ratio: (-Zr / Zs).toFixed(3) };
      default:        return { key: null, ratio: null };
    }
  }

  // ── Willis 公式：各元件角速度 ────────────────────────────────────
  // (ω_ring - ω_carrier) / (ω_sun - ω_carrier) = -Zs/Zr
  function angularVelocities(Zs, Zp, Zr, fixed, omega_input = 1) {
    const ratio = -Zs / Zr;
    let omega_sun = 0, omega_ring = 0, omega_carrier = 0;

    switch (fixed) {
      case 'ring':
        omega_ring    = 0;
        omega_sun     = omega_input;
        // ratio*(ω_s - ω_c) = -ω_c  → ω_c*(ratio-1) = ratio*ω_s
        omega_carrier = ratio * omega_sun / (ratio - 1);
        break;
      case 'sun':
        omega_sun     = 0;
        omega_ring    = omega_input;
        // ratio*(-ω_c) = ω_r - ω_c → ω_c*(1-ratio) = ω_r
        omega_carrier = omega_ring / (1 - ratio);
        break;
      case 'carrier':
        omega_carrier = 0;
        omega_sun     = omega_input;
        omega_ring    = ratio * omega_sun;
        break;
    }

    // 行星自轉（相對於行星架）
    // 外齒輪嚙合：行星與太陽反向，故用 (ω_carrier - ω_sun) * Zs/Zp
    const omega_planet_spin = (omega_carrier - omega_sun) * Zs / Zp;
    return { omega_sun, omega_ring, omega_carrier, omega_planet_spin };
  }

  return {
    computeMeshingAngles,
    gearParams,
    buildGearProfile,
    buildRingGearProfile,
    planetaryConstraints,
    planetCenters,
    gearRatio,
    angularVelocities,
    DEG
  };
})();
