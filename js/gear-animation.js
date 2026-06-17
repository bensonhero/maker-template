/**
 * gear-animation.js
 * 行星齒輪組動畫
 */

const GearAnimation = (() => {

  let _playing  = false;
  let _meshes   = null;
  let _params   = null;
  let _omegas   = null;
  let _lastTime = null;
  let _t = 0;  // 累積時間（秒）

  function setup(meshes, params) {
    _meshes  = meshes;
    _params  = params;
    _omegas  = GearMath.angularVelocities(
      params.Zs, params.Zp, params.Zr,
      params.fixed,
      params.speed
    );
    _lastTime = null;
  }

  function reset() {
    _t = 0;
    _lastTime = null;
    if (_meshes) _applyState(0);
  }

  function play()      { _playing = true;  _lastTime = null; }
  function pause()     { _playing = false; }
  function isPlaying() { return _playing; }

  function step() {
    if (!_playing || !_meshes || !_omegas) return;
    const now = performance.now();
    if (_lastTime === null) { _lastTime = now; return; }
    const dt = Math.min((now - _lastTime) / 1000, 0.05);
    _lastTime = now;
    _t += dt;
    _applyState(_t);
  }

  function _applyState(t) {
    if (!_meshes || !_omegas || !_params) return;
    const { omega_sun, omega_ring, omega_carrier, omega_planet_spin } = _omegas;

    // ── 3D 旋轉 ────────────────────────────────────────────────────
    _meshes.sunMesh.rotation.z      = (_meshes.sunMesh.userData.meshingAngle || 0) + omega_sun     * t;
    _meshes.ringMesh.rotation.z     = omega_ring    * t;
    _meshes.carrierGroup.rotation.z = omega_carrier * t;
    _meshes.planetMeshes.forEach(pm => {
      pm.rotation.z = pm.userData.meshingAngle + omega_planet_spin * t;
    });

    // ── 2D 旋轉（與3D完全對應） ────────────────────────────────────
    const refs2D = GearScene.get2DRefs();
    if (refs2D) {
      refs2D.sunGroup.rotation.z       = (refs2D.sunGroup.userData.meshingAngle || 0) + omega_sun     * t;
      refs2D.ringGroup.rotation.z      = omega_ring    * t;
      refs2D.carrierGroup2D.rotation.z = omega_carrier * t;
      refs2D.carrierGroup2D.children.forEach(pg => {
        pg.rotation.z = pg.userData.meshingAngle + omega_planet_spin * t;
      });
    }
  }

  return { setup, reset, play, pause, step, isPlaying };
})();
