/**
 * stl-export.js
 * 將 Three.js Mesh 匯出為 Binary STL 檔案
 */

const STLExport = (() => {

  // 將單一 Mesh 匯出為 STL ArrayBuffer
  function meshToSTL(mesh) {
    // 取得世界矩陣後的幾何體
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);

    // 確保 index
    const indexedGeo = geo.index ? geo.toNonIndexed() : geo;
    const positions = indexedGeo.attributes.position;
    const triCount  = positions.count / 3;

    // Binary STL: 80-byte header + 4-byte tri count + 50*triCount bytes
    const buffer = new ArrayBuffer(80 + 4 + 50 * triCount);
    const view   = new DataView(buffer);

    // Header (80 bytes)
    const header = 'Planetary Gear Generator - exported STL';
    for (let i = 0; i < 80; i++) {
      view.setUint8(i, i < header.length ? header.charCodeAt(i) : 0);
    }

    // Triangle count
    view.setUint32(80, triCount, true);

    let offset = 84;
    const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    const edge1 = new THREE.Vector3(), edge2 = new THREE.Vector3(), normal = new THREE.Vector3();

    for (let i = 0; i < triCount; i++) {
      va.fromBufferAttribute(positions, i * 3);
      vb.fromBufferAttribute(positions, i * 3 + 1);
      vc.fromBufferAttribute(positions, i * 3 + 2);

      edge1.subVectors(vb, va);
      edge2.subVectors(vc, va);
      normal.crossVectors(edge1, edge2).normalize();

      // Normal
      view.setFloat32(offset,      normal.x, true); offset += 4;
      view.setFloat32(offset,      normal.y, true); offset += 4;
      view.setFloat32(offset,      normal.z, true); offset += 4;
      // Vertex 1
      view.setFloat32(offset,      va.x, true); offset += 4;
      view.setFloat32(offset,      va.y, true); offset += 4;
      view.setFloat32(offset,      va.z, true); offset += 4;
      // Vertex 2
      view.setFloat32(offset,      vb.x, true); offset += 4;
      view.setFloat32(offset,      vb.y, true); offset += 4;
      view.setFloat32(offset,      vb.z, true); offset += 4;
      // Vertex 3
      view.setFloat32(offset,      vc.x, true); offset += 4;
      view.setFloat32(offset,      vc.y, true); offset += 4;
      view.setFloat32(offset,      vc.z, true); offset += 4;
      // Attribute byte count
      view.setUint16(offset, 0, true); offset += 2;
    }

    geo.dispose();
    indexedGeo.dispose();
    return buffer;
  }

  // 合併多個 Mesh 為單一 STL
  function mergeMeshesToSTL(meshes) {
    const geos = meshes.map(m => {
      const g = m.geometry.clone();
      g.applyMatrix4(m.matrixWorld);
      return g.index ? g.toNonIndexed() : g;
    });

    const merged = THREE.BufferGeometryUtils
      ? THREE.BufferGeometryUtils.mergeBufferGeometries(geos)
      : mergeGeosManual(geos);

    if (!merged) { geos.forEach(g => g.dispose()); return null; }

    const dummyMesh = new THREE.Mesh(merged);
    dummyMesh.matrixWorld.identity();
    const buf = meshToSTL(dummyMesh);
    merged.dispose();
    geos.forEach(g => g.dispose());
    return buf;
  }

  // 手動合併（不依賴 BufferGeometryUtils）
  function mergeGeosManual(geos) {
    let totalVerts = 0;
    geos.forEach(g => { totalVerts += g.attributes.position.count; });

    const positions = new Float32Array(totalVerts * 3);
    let offset = 0;
    geos.forEach(g => {
      const pos = g.attributes.position.array;
      positions.set(pos, offset);
      offset += pos.length;
    });

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return merged;
  }

  // 觸發下載
  function download(buffer, filename) {
    const blob = new Blob([buffer], { type: 'application/octet-stream' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // 匯出勾選的零件（單件直接下載，多件合併為一個 STL）
  function exportSelected(parts, meshes) {
    if (parts.length === 0) return;

    meshes.ringMesh.updateMatrixWorld(true);
    meshes.sunMesh.updateMatrixWorld(true);
    meshes.carrierGroup.updateMatrixWorld(true);

    const meshList = [];
    parts.forEach(part => {
      if (part === 'sun')     meshList.push(meshes.sunMesh);
      if (part === 'planet' && meshes.planetMeshes.length > 0) meshList.push(...meshes.planetMeshes);
      if (part === 'ring')    meshList.push(meshes.ringMesh);
      if (part === 'carrier') meshList.push(meshes.carrierMesh);
    });

    if (meshList.length === 0) return;

    const singleNames = { sun: 'sun_gear.stl', planet: 'planet_gear.stl', ring: 'ring_gear.stl', carrier: 'carrier.stl' };
    const filename = parts.length === 1 ? singleNames[parts[0]] : 'gear_assembly.stl';

    const buf = meshList.length === 1
      ? meshToSTL(meshList[0])
      : mergeMeshesToSTL(meshList);

    if (buf) download(buf, filename);
  }

  // 主要介面：匯出指定零件
  function exportPart(part, meshes) {
    let buf, filename;

    meshes.ringMesh.updateMatrixWorld(true);
    meshes.sunMesh.updateMatrixWorld(true);
    meshes.carrierGroup.updateMatrixWorld(true);

    switch (part) {
      case 'sun':
        buf = meshToSTL(meshes.sunMesh);
        filename = 'sun_gear.stl';
        break;
      case 'planet': {
        const planetMeshes = meshes.planetMeshes;
        if (planetMeshes.length === 0) return;
        buf = planetMeshes.length === 1
          ? meshToSTL(planetMeshes[0])
          : mergeMeshesToSTL(planetMeshes);
        filename = 'planet_gears.stl';
        break;
      }
      case 'ring':
        buf = meshToSTL(meshes.ringMesh);
        filename = 'ring_gear.stl';
        break;
      case 'carrier':
        buf = meshToSTL(meshes.carrierMesh);
        filename = 'carrier.stl';
        break;
      case 'all': {
        const all = [
          meshes.sunMesh,
          ...meshes.planetMeshes,
          meshes.ringMesh,
          meshes.carrierMesh
        ];
        buf = mergeMeshesToSTL(all);
        filename = 'planetary_gear_assembly.stl';
        break;
      }
      default: return;
    }

    if (buf) download(buf, filename);
  }

  return { exportPart, exportSelected };
})();
