/**
 * gear-scene.js
 * Three.js 場景設置、渲染迴圈、相機控制
 */

const GearScene = (() => {

  let renderer, scene, camera, controls;
  let gearGroup = null;
  let profile2DGroup = null;
  let profile2DRefs = null;   // { sunGroup, carrierGroup2D, ringGroup }
  let currentView = '3d';
  let animFrameId = null;
  let viewHalfH = 80;  // 正交相機半高（世界單位）
  let _cameraInitialized = false;

  function init(canvas) {
    // Renderer
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0xe2ddd6);
    resize();

    // Scene
    scene = new THREE.Scene();

    // Camera（正交投影）
    const aspect = (canvas.clientWidth || window.innerWidth) / (canvas.clientHeight || window.innerHeight);
    camera = new THREE.OrthographicCamera(
      -viewHalfH * aspect, viewHalfH * aspect,
       viewHalfH,         -viewHalfH,
      0.1, 2000
    );
    camera.position.set(0, 0, 500);

    // Lights（亮色系打光）
    const ambient = new THREE.AmbientLight(0xffffff, 0.65);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(60, 100, 80);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far  = 500;
    dirLight.shadow.camera.left = dirLight.shadow.camera.bottom = -120;
    dirLight.shadow.camera.right = dirLight.shadow.camera.top  = 120;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0xc7d8ff, 0.4);
    fillLight.position.set(-50, -30, 40);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight(0xffd0a0, 0.35, 400);
    rimLight.position.set(80, -60, 60);
    scene.add(rimLight);

    // Grid helper（淡色）
    const grid = new THREE.GridHelper(200, 20, 0xbfb8ae, 0xd4cfc8);
    grid.rotation.x = Math.PI / 2;
    grid.position.z = -1;
    scene.add(grid);

    // OrbitControls
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minZoom = 0.1;
    controls.maxZoom = 30;

    // Resize handler
    window.addEventListener('resize', resize);

    // Start loop
    startLoop();

    return { renderer, scene, camera, controls };
  }

  function resize() {
    if (!renderer) return;
    const canvas = renderer.domElement;
    const w = canvas.parentElement ? canvas.parentElement.clientWidth : window.innerWidth;
    const h = canvas.parentElement ? canvas.parentElement.clientHeight : window.innerHeight;
    renderer.setSize(w, h, false);
    if (camera) {
      const aspect = w / h;
      camera.left   = -viewHalfH * aspect;
      camera.right  =  viewHalfH * aspect;
      camera.top    =  viewHalfH;
      camera.bottom = -viewHalfH;
      camera.updateProjectionMatrix();
    }
  }

  function startLoop() {
    if (animFrameId) return;
    function loop() {
      animFrameId = requestAnimationFrame(loop);
      controls.update();
      if (GearAnimation && GearAnimation.isPlaying()) {
        GearAnimation.step();
      }
      renderer.render(scene, camera);
    }
    loop();
  }

  // 清除並重建齒輪組
  function rebuildGearSet(meshes) {
    if (gearGroup) {
      scene.remove(gearGroup);
      disposeGroup(gearGroup);
    }
    gearGroup = new THREE.Group();
    gearGroup.add(meshes.sunMesh);
    gearGroup.add(meshes.ringMesh);
    gearGroup.add(meshes.carrierGroup);
    gearGroup.visible = (currentView !== '2d');
    scene.add(gearGroup);

    // 首次建立時自動調整視野；後續參數變更保留使用者的縮放與位置
    if (!_cameraInitialized) {
      meshes.ringMesh.geometry.computeBoundingSphere();
      viewHalfH = (meshes.ringMesh.geometry.boundingSphere?.radius || 60) * 1.35;
      camera.zoom = 1;
      resize();
      controls.target.set(0, 0, 0);
      controls.update();
      _cameraInitialized = true;
    }
  }

  // 2D / 3D 視圖切換
  function setView(view) {
    currentView = view;
    const is2D = view === '2d';

    // 顯示/隱藏 3D 齒輪組
    if (gearGroup) gearGroup.visible = !is2D;

    if (is2D) {
      // 鎖定相機正視 XY 平面，禁止旋轉，重置縮放與平移
      camera.position.set(0, 0, 500);
      camera.up.set(0, 1, 0);
      camera.zoom = 1;
      resize();
      controls.target.set(0, 0, 0);
      controls.enableRotate = false;
      controls.minPolarAngle = Math.PI / 2;
      controls.maxPolarAngle = Math.PI / 2;
      controls.update();
    } else {
      // 恢復自由旋轉
      controls.enableRotate = true;
      controls.minPolarAngle = 0;
      controls.maxPolarAngle = Math.PI;
      // 移除 2D 輪廓
      if (profile2DGroup) {
        scene.remove(profile2DGroup);
        disposeGroup(profile2DGroup);
        profile2DGroup = null;
        profile2DRefs  = null;
      }
    }
  }

  // data = { sunGroup, carrierGroup2D, ringGroup }（來自 GearGeometry.build2DProfiles）
  function rebuild2D(data) {
    if (profile2DGroup) {
      scene.remove(profile2DGroup);
      disposeGroup(profile2DGroup);
      profile2DGroup = null;
      profile2DRefs  = null;
    }
    profile2DGroup = new THREE.Group();
    profile2DGroup.add(data.ringGroup);
    profile2DGroup.add(data.carrierGroup2D);
    profile2DGroup.add(data.sunGroup);
    scene.add(profile2DGroup);
    profile2DRefs = { sunGroup: data.sunGroup, carrierGroup2D: data.carrierGroup2D, ringGroup: data.ringGroup };
  }

  function get2DRefs()     { return profile2DRefs; }
  function getCurrentView(){ return currentView; }

  function setPartVisibility(part, visible) {
    if (!gearGroup) return;
    switch (part) {
      case 'sun':     setMeshVisible(gearGroup, 'sun', visible); break;
      case 'planet':
        for (let i = 0; i < 10; i++) setMeshVisible(gearGroup, `planet_${i}`, visible);
        break;
      case 'ring':    setMeshVisible(gearGroup, 'ring', visible); break;
      case 'carrier': setMeshVisible(gearGroup, 'carrier', visible); break;
    }
  }

  function setMeshVisible(group, name, visible) {
    group.traverse(obj => { if (obj.name === name) obj.visible = visible; });
  }

  function disposeGroup(group) {
    group.traverse(obj => {
      if (obj.isMesh || obj.isLine) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else if (obj.material) obj.material.dispose();
      }
    });
  }

  function getScene()    { return scene; }
  function getCamera()   { return camera; }
  function getRenderer() { return renderer; }

  return {
    init,
    resize,
    rebuildGearSet,
    rebuild2D,
    setView,
    setPartVisibility,
    get2DRefs,
    getCurrentView,
    getScene,
    getCamera,
    getRenderer
  };
})();
