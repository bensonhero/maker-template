/**
 * gear-geometry.js
 * 將 2D 輪廓轉換為 Three.js 3D 幾何體
 */

const GearGeometry = (() => {

  // 點陣列 → THREE.Shape
  function ptsToShape(pts) {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i].x, pts[i].y);
    shape.closePath();
    return shape;
  }

  // Shape 擠出為 3D，對齊中心
  function extrude(shape, depth, curveSegments = 64) {
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments });
    geo.translate(0, 0, -depth / 2);
    return geo;
  }

  // 在 shape 上加小圓孔作為對齊記號
  function addAlignMark(shape, cx, cy, r) {
    const mark = new THREE.Path();
    mark.absarc(cx, cy, r, 0, Math.PI * 2, true);
    shape.holes.push(mark);
  }

  // ── 外齒輪（太陽 / 行星） ────────────────────────────────────────
  function createExternalGear(m, Z, alpha_deg, height, holeR, backlash = 0, segments = 20) {
    const gp    = GearMath.gearParams(m, Z, alpha_deg);
    const pts   = GearMath.buildGearProfile(gp, segments, backlash);
    const shape = ptsToShape(pts);

    // 中心軸孔
    if (holeR > 0 && holeR < gp.rf * 0.85) {
      const hole = new THREE.Path();
      hole.absarc(0, 0, holeR, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }

    // 對齊記號：在齒根圓與軸孔之間放一個小圓孔（angle = 0）
    const markR    = Math.max(0.8, m * 0.3);
    const innerEdge = (holeR > 0 ? holeR : 0) + markR + 0.5;
    const outerEdge = gp.rf - markR - 0.5;
    if (outerEdge > innerEdge) {
      addAlignMark(shape, (innerEdge + outerEdge) / 2, 0, markR);
    }

    return extrude(shape, height);
  }

  // ── 環齒輪 ───────────────────────────────────────────────────────
  // 外圓 (outerR) - 內齒面（外齒輪輪廓反射）
  function createRingGear(m, Zs, Zp, alpha_deg, height, wallThickness, backlash = 0, segments = 20) {
    const Zr    = Zs + 2 * Zp;
    const rp    = GearMath.gearParams(m, Zr, alpha_deg);
    const rf    = rp.r + 1.25 * m;          // 環齒根（向外）
    const outerR = rf + (wallThickness > 0 ? wallThickness : m * 2.5);

    // 外圓 Shape
    const shape = new THREE.Shape();
    shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);

    // 內齒面（由外齒輪輪廓徑向反射得到）作為孔洞
    const innerPts = GearMath.buildRingGearProfile(m, Zr, alpha_deg, segments, backlash);
    const hole     = new THREE.Path();
    hole.moveTo(innerPts[0].x, innerPts[0].y);
    for (let i = 1; i < innerPts.length; i++) hole.lineTo(innerPts[i].x, innerPts[i].y);
    hole.closePath();
    shape.holes.push(hole);

    // 對齊記號：在外牆中央放一個小圓孔（angle = 0）
    const markR   = Math.max(0.8, m * 0.3);
    const wallIn  = rf + markR + 0.5;
    const wallOut = outerR - markR - 0.5;
    if (wallOut > wallIn) {
      addAlignMark(shape, (wallIn + wallOut) / 2, 0, markR);
    }

    return extrude(shape, height);
  }

  // ── 行星架 ───────────────────────────────────────────────────────
  function createCarrier(m, Zs, Zp, N, height) {
    const { centers } = GearMath.planetCenters(m, Zs, Zp, N);
    const r_orbit  = centers.length > 0 ? Math.hypot(centers[0].x, centers[0].y) : m * (Zs + Zp) / 2;
    const r_planet = m * Zp / 2;
    const outerR   = r_orbit + r_planet * 0.9;
    const innerR   = m * Zs / 2 * 0.45;

    const shape = new THREE.Shape();
    shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);

    // 行星軸孔
    centers.forEach(c => {
      const h = new THREE.Path();
      h.absarc(c.x, c.y, r_planet * 0.35, 0, Math.PI * 2, true);
      shape.holes.push(h);
    });

    // 中心孔
    const ch = new THREE.Path();
    ch.absarc(0, 0, innerR, 0, Math.PI * 2, true);
    shape.holes.push(ch);

    // 對齊記號：放在相鄰兩行星孔的正中間（angle = π/N），位於外側環帶
    const markR_c  = Math.max(0.8, m * 0.3);
    const markAng  = Math.PI / N;
    const markR_pos = (r_orbit + r_planet * 0.35 + markR_c + 1.0 + outerR) / 2;
    const markX    = markR_pos * Math.cos(markAng);
    const markY    = markR_pos * Math.sin(markAng);
    if (markR_pos + markR_c < outerR && markR_pos - markR_c > r_orbit + r_planet * 0.35 + 0.5) {
      addAlignMark(shape, markX, markY, markR_c);
    }

    return extrude(shape, height * 0.35);
  }

  // ── 完整齒輪組 ───────────────────────────────────────────────────
  function buildGearSet(params) {
    const { m, Zs, Zp, N, alpha_deg, thickness, holeSun, holePlanet, wallThickness, backlash = 0, toothSegments = 20 } = params;
    const { centers } = GearMath.planetCenters(m, Zs, Zp, N);

    const mat = {
      sun:     new THREE.MeshStandardMaterial({ color: 0xc4966a, metalness: 0.28, roughness: 0.55 }),
      planet:  new THREE.MeshStandardMaterial({ color: 0x6890a8, metalness: 0.28, roughness: 0.55 }),
      ring:    new THREE.MeshStandardMaterial({ color: 0x887ca0, metalness: 0.22, roughness: 0.62 }),
      carrier: new THREE.MeshStandardMaterial({ color: 0x6e9270, metalness: 0.18, roughness: 0.68, transparent: true, opacity: 0.80 })
    };

    // 依環→行星→太陽順序計算初始嚙合角
    const { planetAngles, sunAngle } = GearMath.computeMeshingAngles(Zs, Zp, N);

    // 太陽齒輪
    const sunMesh = new THREE.Mesh(createExternalGear(m, Zs, alpha_deg, thickness, holeSun, backlash, toothSegments), mat.sun);
    sunMesh.name = 'sun';
    sunMesh.castShadow = sunMesh.receiveShadow = true;
    sunMesh.userData.meshingAngle = sunAngle;
    sunMesh.rotation.z = sunAngle;

    // 行星齒輪
    const planetMeshes = centers.map((c, i) => {
      const mesh = new THREE.Mesh(createExternalGear(m, Zp, alpha_deg, thickness, holePlanet, backlash, toothSegments), mat.planet.clone());
      mesh.position.set(c.x, c.y, 0);
      mesh.name = `planet_${i}`;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.meshingAngle = planetAngles[i];
      mesh.rotation.z = planetAngles[i];
      return mesh;
    });

    // 環齒輪
    const ringMesh = new THREE.Mesh(createRingGear(m, Zs, Zp, alpha_deg, thickness, wallThickness || 0, backlash, toothSegments), mat.ring);
    ringMesh.name = 'ring';
    ringMesh.castShadow = ringMesh.receiveShadow = true;

    // 行星架（帶行星）
    const carrierGeo  = createCarrier(m, Zs, Zp, N, thickness);
    const carrierMesh = new THREE.Mesh(carrierGeo, mat.carrier);
    carrierMesh.position.z = thickness * 0.55;
    carrierMesh.name = 'carrier';

    const carrierGroup = new THREE.Group();
    carrierGroup.name = 'carrierGroup';
    carrierGroup.add(carrierMesh);
    planetMeshes.forEach(pm => carrierGroup.add(pm));

    return { sunMesh, planetMeshes, ringMesh, carrierGroup, carrierMesh };
  }

  // ── 2D 輪廓（用於 2D 視圖）──────────────────────────────────────
  // 回傳 { sunGroup, carrierGroup2D, ringGroup }，結構與3D完全對應，
  // 讓動畫系統可直接對各群組設定 rotation.z 驅動動畫。
  function build2DProfiles(params) {
    const { m, Zs, Zp, N, alpha_deg, backlash = 0 } = params;
    const Zr = Zs + 2 * Zp;
    const { centers } = GearMath.planetCenters(m, Zs, Zp, N);
    const segs = 14;

    // 從點陣列建立 LineSegments，包在 Group 內以便旋轉
    function makeGroup(pts, color) {
      const arr = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        arr.push(a.x, a.y, 0.1, b.x, b.y, 0.1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const g = new THREE.Group();
      g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color })));
      return g;
    }

    // 依環→行星→太陽順序重新計算嚙合角（每次參數變更都重算）
    const { ringAngle, planetAngles, sunAngle } = GearMath.computeMeshingAngles(Zs, Zp, N);

    // 環齒輪群組
    const ringGroup = makeGroup(GearMath.buildRingGearProfile(m, Zr, alpha_deg, segs, backlash), 0x9e8ec0);
    ringGroup.rotation.z = ringAngle;

    // 行星架群組：各行星子群組依嚙合角擺放
    const carrierGroup2D = new THREE.Group();
    centers.forEach((c, i) => {
      const pg = makeGroup(GearMath.buildGearProfile(GearMath.gearParams(m, Zp, alpha_deg), segs, backlash), 0x7ea8c2);
      pg.position.set(c.x, c.y, 0);
      pg.rotation.z = planetAngles[i];
      pg.userData.meshingAngle = planetAngles[i];
      carrierGroup2D.add(pg);
    });

    // 太陽齒輪群組
    const sunGroup = makeGroup(GearMath.buildGearProfile(GearMath.gearParams(m, Zs, alpha_deg), segs, backlash), 0xcca878);
    sunGroup.rotation.z = sunAngle;
    sunGroup.userData.meshingAngle = sunAngle;

    return { sunGroup, carrierGroup2D, ringGroup };
  }

  return { buildGearSet, build2DProfiles };
})();
