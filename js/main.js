/**
 * main.js
 * 應用程式入口
 */

(function () {

  let currentMeshes = null;
  let currentParams = null;

  async function buildGears(params) {
    UI.showLoading(true);
    await new Promise(r => setTimeout(r, 20));

    try {
      const meshes = GearGeometry.buildGearSet({
        m:             params.m,
        Zs:            params.Zs,
        Zp:            params.Zp,
        N:             params.N,
        alpha_deg:     params.alpha_deg,
        thickness:     params.thickness,
        holeSun:       params.holeSun,
        holePlanet:    params.holePlanet,
        backlash:      params.backlash,
        wallThickness: 0,
        toothSegments: 18
      });

      GearScene.rebuildGearSet(meshes);
      currentMeshes = meshes;
      currentParams = params;
      UI.setMeshes(meshes);

      // 若目前在 2D 視圖，同步重建 2D 輪廓
      if (GearScene.getCurrentView() === '2d') {
        GearScene.rebuild2D(GearGeometry.build2DProfiles(params));
      }

      const wasPlaying = GearAnimation.isPlaying();
      GearAnimation.setup(meshes, params);
      GearAnimation.reset();
      if (wasPlaying) GearAnimation.play();

    } catch (err) {
      console.error('齒輪生成失敗:', err);
    } finally {
      UI.showLoading(false);
    }
  }

  function init() {
    const canvas = document.getElementById('three-canvas');
    GearScene.init(canvas);

    I18n.applyToDOM();
    UI.init(params => buildGears(params));

    // 視圖切換按鈕
    document.querySelectorAll('.view-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const view = btn.dataset.view;
        GearScene.setView(view);
        if (view === '2d' && currentParams) {
          GearScene.rebuild2D(GearGeometry.build2DProfiles(currentParams));
        }
      });
    });

    buildGears(UI.getParams());
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
