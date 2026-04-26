export const VIEWER_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #1A1612; }
    #c { display: block; width: 100%; height: 100%; touch-action: none; }
    #labels {
      position: absolute; top: 0; left: 0; width: 100%; height: 100%;
      pointer-events: none; overflow: hidden;
    }
    .room-label {
      position: absolute; transform: translate(-50%, -50%);
      color: rgba(255,255,255,0.92);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 10px; font-weight: 700; text-align: center;
      pointer-events: none; text-shadow: 0 1px 5px rgba(0,0,0,0.9);
      white-space: nowrap; letter-spacing: 0.2px;
    }
    .floor-label {
      position: absolute; transform: translate(-50%, -50%);
      color: rgba(255,255,255,0.4);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 9px; font-weight: 700; text-align: center;
      pointer-events: none; letter-spacing: 1.2px; text-transform: uppercase;
    }
    #status {
      position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%);
      color: rgba(255,255,255,0.35);
      font-family: -apple-system, sans-serif; font-size: 11px; pointer-events: none;
    }
  </style>
  <script type="importmap">
  {
    "imports": {
      "three": "https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.min.js",
      "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/"
    }
  }
  <\/script>
</head>
<body>
  <canvas id="c"></canvas>
  <div id="labels"></div>
  <div id="status">Waiting for floor plan…</div>

  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

    const canvas  = document.getElementById('c');
    const labels  = document.getElementById('labels');
    const status  = document.getElementById('status');

    // ── Renderer ──────────────────────────────────────────────────────────────
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type    = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x1A1612, 1);
    renderer.toneMapping         = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace    = THREE.SRGBColorSpace;

    const scene  = new THREE.Scene();
    scene.fog    = new THREE.FogExp2(0x1A1612, 0.009);

    const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 500);
    camera.position.set(10, 14, 18);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance   = 2;
    controls.maxDistance   = 120;
    controls.maxPolarAngle = Math.PI / 2 - 0.005;
    controls.touches.ONE   = THREE.TOUCH.ROTATE;
    controls.touches.TWO   = THREE.TOUCH.DOLLY_PAN;

    // ── Lighting ──────────────────────────────────────────────────────────────
    scene.add(new THREE.AmbientLight(0xFFF8F0, 0.6));
    scene.add(new THREE.HemisphereLight(0xFFF5E4, 0xC8D4E0, 0.35));

    const sun = new THREE.DirectionalLight(0xFFF4E0, 1.5);
    sun.position.set(14, 32, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near   = 0.5; sun.shadow.camera.far    = 180;
    sun.shadow.camera.left   = -70; sun.shadow.camera.right  =  70;
    sun.shadow.camera.top    =  70; sun.shadow.camera.bottom = -70;
    sun.shadow.bias = -0.001;
    scene.add(sun);

    const fill = new THREE.DirectionalLight(0xD0E8FF, 0.4);
    fill.position.set(-14, 10, -12);
    scene.add(fill);

    const grid = new THREE.GridHelper(120, 120, 0x1E1A14, 0x181410);
    grid.position.y = -0.02;
    scene.add(grid);

    // ── State ─────────────────────────────────────────────────────────────────
    const modelGroup = new THREE.Group();
    modelGroup.scale.z = -1;
    scene.add(modelGroup);

    let floorGroups  = [];
    let showCeiling  = false;
    let wireframe    = false;
    let floorOpacity = 0.9;
    let labelData    = [];

    // ── Furniture material helpers ────────────────────────────────────────────
    function mStd(color, rough, metal, opts) {
      return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, opts || {}));
    }
    function mWood(c)       { return mStd(c || 0xA07850, 0.75, 0.02); }
    function mFabric(c)     { return mStd(c || 0x607D8B, 0.95, 0.00); }
    function mCeramic()     { return mStd(0xEEECE8, 0.25, 0.05); }
    function mMetal(c)      { return mStd(c || 0xB0B8C1, 0.25, 0.85); }
    function mGlass()       { return mStd(0x90CAF9, 0.05, 0.10, { transparent: true, opacity: 0.35 }); }
    function mMattress()    { return mStd(0xF0ECE6, 0.90, 0.00); }
    function mCountertop()  { return mStd(0xCCC8C0, 0.30, 0.05); }
    function mAppliance()   { return mStd(0xD4D4D4, 0.30, 0.50); }
    function mRug(c)        { return mStd(c || 0x795548, 1.00, 0.00); }
    function mScreen()      { return mStd(0x111111, 0.10, 0.40); }
    function mPillow()      { return mStd(0xFCF8F3, 0.90, 0.00); }
    function mCabinet()     { return mStd(0xF0EBE3, 0.55, 0.02); }
    function mWallMat(ext)  { return mStd(ext ? 0xE8E4DE : 0xF0EDE8, 0.70, 0.00); }

    // ── Geometry shortcuts ────────────────────────────────────────────────────
    function gBox(w, h, d)       { return new THREE.BoxGeometry(w, h, d); }
    function gCyl(r, h, s)       { return new THREE.CylinderGeometry(r, r, h, s || 12); }
    function gSph(r, s)          { return new THREE.SphereGeometry(r, s || 10, s || 8); }

    // ── Place a mesh in a group ───────────────────────────────────────────────
    function fp(group, geo, mat, x, y, z, ry) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (ry) m.rotation.y = ry;
      m.castShadow    = true;
      m.receiveShadow = true;
      m.userData      = { type: 'furniture' };
      group.add(m);
      return m;
    }

    // ── BEDROOM ───────────────────────────────────────────────────────────────
    function furnishBedroom(g, minX, maxX, minZ, maxZ, y, isPrimary) {
      const cx = (minX + maxX) / 2;
      const rw = maxX - minX, rd = maxZ - minZ;
      const bw = isPrimary ? Math.min(1.93, rw * 0.62) : Math.min(1.52, rw * 0.58);
      const bd = 2.05, fh = 0.30, mh = 0.22;
      const bz = maxZ - bd / 2 - 0.12;

      // Rug
      fp(g, gBox(bw + 0.9, 0.015, bd + 0.8), mRug(0x8D6E63), cx, y + 0.008, bz);
      // Bed frame
      fp(g, gBox(bw, fh, bd), mWood(0x5D4037), cx, y + fh / 2, bz);
      // Headboard
      fp(g, gBox(bw, 0.78, 0.1), mFabric(0x37474F), cx, y + 0.52, maxZ - 0.16);
      // Mattress
      fp(g, gBox(bw - 0.04, mh, bd - 0.42), mMattress(), cx, y + fh + mh / 2, bz + 0.18);
      // Duvet
      fp(g, gBox(bw - 0.06, 0.07, bd * 0.62), mFabric(0x90A4AE), cx, y + fh + mh + 0.035, bz + 0.28);
      // Pillows
      const pw = bw * 0.35;
      fp(g, gBox(pw, 0.09, 0.5), mPillow(), cx - bw * 0.23, y + fh + mh + 0.045, maxZ - bd * 0.13);
      fp(g, gBox(pw, 0.09, 0.5), mPillow(), cx + bw * 0.23, y + fh + mh + 0.045, maxZ - bd * 0.13);

      // Nightstands
      const nw = 0.48, nh = 0.56, nd = 0.38, nsz = bz - 0.08;
      if (cx - bw / 2 - nw / 2 - 0.08 > minX + 0.1) {
        const nx = cx - bw / 2 - nw / 2 - 0.08;
        fp(g, gBox(nw, nh, nd), mWood(0x6D4C41), nx, y + nh / 2, nsz);
        fp(g, gCyl(0.04, 0.32, 8),  mMetal(),     nx, y + nh + 0.16, nsz);
        fp(g, gCyl(0.10, 0.04, 12), mMetal(0xFFECB3), nx, y + nh + 0.34, nsz);
      }
      if (cx + bw / 2 + nw / 2 + 0.08 < maxX - 0.1) {
        const nx = cx + bw / 2 + nw / 2 + 0.08;
        fp(g, gBox(nw, nh, nd), mWood(0x6D4C41), nx, y + nh / 2, nsz);
        fp(g, gCyl(0.04, 0.32, 8),  mMetal(),     nx, y + nh + 0.16, nsz);
        fp(g, gCyl(0.10, 0.04, 12), mMetal(0xFFECB3), nx, y + nh + 0.34, nsz);
      }

      // Dresser on opposite (front) wall
      const dw = Math.min(1.1, rw * 0.4), dh = 0.88, dd = 0.48;
      if (rw > 2.2) {
        fp(g, gBox(dw, dh, dd), mWood(0x6D4C41), minX + dw / 2 + 0.06, y + dh / 2, minZ + dd / 2 + 0.08);
        // Mirror above dresser
        fp(g, gBox(dw * 0.7, 0.78, 0.04), mMetal(0xD0C8B8), minX + dw / 2 + 0.06, y + dh + 0.44, minZ + 0.07);
      }
    }

    // ── LIVING ROOM ───────────────────────────────────────────────────────────
    function furnishLiving(g, minX, maxX, minZ, maxZ, y) {
      const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
      const rw = maxX - minX, rd = maxZ - minZ;
      const sw = Math.min(2.6, rw * 0.65), sd = 0.95, sh = 0.85;
      const sofaZ = maxZ - sd / 2 - 0.18;

      // Rug
      fp(g, gBox(Math.min(rw * 0.72, 3.2), 0.018, Math.min(rd * 0.6, 2.6)), mRug(0x6D4C41), cx, y + 0.009, cz - 0.2);

      // Sofa seat
      fp(g, gBox(sw, 0.43, sd), mFabric(0x546E7A), cx, y + 0.215, sofaZ);
      // Sofa back
      fp(g, gBox(sw, 0.48, 0.18), mFabric(0x4A6572), cx, y + 0.655, sofaZ + sd / 2 - 0.09);
      // Left arm
      fp(g, gBox(0.18, sh * 0.78, sd), mFabric(0x546E7A), cx - sw / 2 - 0.09, y + sh * 0.39, sofaZ);
      // Right arm
      fp(g, gBox(0.18, sh * 0.78, sd), mFabric(0x546E7A), cx + sw / 2 + 0.09, y + sh * 0.39, sofaZ);
      // Sofa legs
      const legH = 0.1;
      [[-sw/2+0.14, -sd/2+0.08], [sw/2-0.14, -sd/2+0.08], [-sw/2+0.14, sd/2-0.08], [sw/2-0.14, sd/2-0.08]].forEach(function(o) {
        fp(g, gCyl(0.035, legH, 6), mMetal(0x37474F), cx + o[0], y + legH / 2, sofaZ + o[1]);
      });

      // Coffee table
      const ctW = Math.min(1.2, sw * 0.55), ctD = 0.62, ctH = 0.44;
      const ctZ = sofaZ - sd / 2 - ctD / 2 - 0.32;
      fp(g, gBox(ctW, 0.06, ctD), mCountertop(), cx, y + ctH, ctZ);
      [[-ctW/2+0.08, -ctD/2+0.07], [ctW/2-0.08, -ctD/2+0.07], [-ctW/2+0.08, ctD/2-0.07], [ctW/2-0.08, ctD/2-0.07]].forEach(function(o) {
        fp(g, gBox(0.05, ctH, 0.05), mWood(0x5D4037), cx + o[0], y + ctH / 2, ctZ + o[1]);
      });
      // Books/decor on coffee table
      fp(g, gBox(0.22, 0.04, 0.3), mStd(0xEF9A9A, 0.9, 0), cx - 0.2, y + ctH + 0.03, ctZ);

      // TV console
      const tvW = Math.min(1.8, rw * 0.55), tvH = 0.45, tvD = 0.42;
      const tvZ = minZ + tvD / 2 + 0.06;
      fp(g, gBox(tvW, tvH, tvD), mWood(0x4E342E), cx, y + tvH / 2, tvZ);
      // TV screen
      const scrW = Math.min(tvW * 0.85, 1.55), scrH = 0.66;
      fp(g, gBox(scrW, scrH, 0.04), mScreen(), cx, y + tvH + scrH / 2 + 0.06, tvZ + 0.02);
      fp(g, gBox(scrW - 0.03, scrH - 0.03, 0.02), mStd(0x1A237E, 0.05, 0.2), cx, y + tvH + scrH / 2 + 0.06, tvZ + 0.04);
      // TV stand base
      fp(g, gBox(0.22, 0.06, 0.08), mMetal(0x424242), cx, y + tvH + 0.03, tvZ + 0.02);

      // Side lamp
      if (cx - sw / 2 - 0.5 > minX + 0.3) {
        const lx = cx - sw / 2 - 0.42;
        fp(g, gCyl(0.22, 0.52, 16), mWood(0x8D6E63), lx, y + 0.26, sofaZ - 0.15);
        fp(g, gCyl(0.18, 0.28, 12), mMetal(0xFFF9E7), lx, y + 0.66, sofaZ - 0.15);
      }

      // Plant in corner
      const plx = maxX - 0.3, plz = maxZ - 0.3;
      fp(g, gCyl(0.15, 0.3, 10), mStd(0x795548, 0.9, 0.05), plx, y + 0.15, plz);
      fp(g, gSph(0.28, 8), mStd(0x388E3C, 0.9, 0), plx, y + 0.55, plz);
    }

    // ── KITCHEN ───────────────────────────────────────────────────────────────
    function furnishKitchen(g, minX, maxX, minZ, maxZ, y, ceilH) {
      const rw = maxX - minX, rd = maxZ - minZ;
      const cd = 0.62, ch = 0.90;

      // Lower cabinets — back wall (maxZ)
      fp(g, gBox(rw, ch, cd), mCabinet(), minX + rw / 2, y + ch / 2, maxZ - cd / 2);
      fp(g, gBox(rw, 0.04, cd + 0.04), mCountertop(), minX + rw / 2, y + ch + 0.02, maxZ - cd / 2);

      // Sink
      fp(g, gBox(0.58, 0.05, 0.42), mCeramic(), minX + rw / 2, y + ch + 0.025, maxZ - cd / 2);
      fp(g, gBox(0.48, 0.08, 0.32), mMetal(0xB0BEC5), minX + rw / 2, y + ch - 0.02, maxZ - cd / 2);
      fp(g, gBox(0.02, 0.18, 0.02), mMetal(), minX + rw / 2, y + ch + 0.11, maxZ - cd - 0.02);

      // Side cabinets (maxX wall, partial)
      const scd = Math.min(rd * 0.55, 1.6);
      fp(g, gBox(cd, ch, scd), mCabinet(), maxX - cd / 2, y + ch / 2, maxZ - scd / 2);
      fp(g, gBox(cd, 0.04, scd), mCountertop(), maxX - cd / 2, y + ch + 0.02, maxZ - scd / 2);

      // Cooktop on side counter
      fp(g, gBox(cd - 0.04, 0.04, 0.58), mAppliance(), maxX - cd / 2, y + ch + 0.02, maxZ - scd * 0.32);
      [[-0.16, -0.12],[0.16, -0.12],[-0.16, 0.12],[0.16, 0.12]].forEach(function(o) {
        fp(g, gCyl(0.07, 0.02, 10), mMetal(0x212121), maxX - cd / 2 + o[0], y + ch + 0.04, maxZ - scd * 0.32 + o[1]);
      });

      // Refrigerator
      fp(g, gBox(0.76, 1.82, 0.72), mAppliance(), minX + 0.38, y + 0.91, maxZ - 0.36);
      fp(g, gBox(0.72, 0.88, 0.04), mAppliance(), minX + 0.38, y + 1.37, maxZ - 0.72);
      fp(g, gBox(0.72, 0.88, 0.04), mAppliance(), minX + 0.38, y + 0.46, maxZ - 0.72);
      fp(g, gBox(0.04, 0.12, 0.04), mMetal(), minX + 0.67, y + 1.38, maxZ - 0.74);

      // Upper cabinets (back wall)
      const upH = 0.72, upStart = 1.48;
      fp(g, gBox(rw * 0.68, upH, 0.34), mCabinet(), minX + rw / 2 + rw * 0.08, y + upStart + upH / 2, maxZ - 0.17);

      // Kitchen island (if wide enough)
      if (rw > 3.5 && rd > 2.8) {
        const isW = Math.min(rw * 0.38, 1.4), isD = 0.75, isH = 0.92;
        const isx = minX + rw * 0.38, isz = minZ + rd * 0.42;
        fp(g, gBox(isW, isH, isD), mCabinet(), isx, y + isH / 2, isz);
        fp(g, gBox(isW + 0.04, 0.05, isD + 0.04), mCountertop(), isx, y + isH + 0.025, isz);
        // Bar stools
        const stoolH = 0.72;
        [[-isW/2+0.18, isD/2+0.18],[0, isD/2+0.18],[isW/2-0.18, isD/2+0.18]].forEach(function(o) {
          fp(g, gCyl(0.14, stoolH, 8), mMetal(0x5D4037), isx + o[0], y + stoolH / 2, isz + o[1]);
          fp(g, gCyl(0.16, 0.05, 10), mFabric(0x546E7A), isx + o[0], y + stoolH, isz + o[1]);
        });
      }
    }

    // ── DINING ────────────────────────────────────────────────────────────────
    function furnishDining(g, cx, cz, rw, rd, y) {
      const tw = Math.min(1.8, rw * 0.6), td = Math.min(0.95, rd * 0.45), th = 0.76;
      const seats = tw > 1.4 ? 6 : 4;

      // Rug
      fp(g, gBox(tw + 0.85, 0.015, td + 1.0), mRug(0x6D4C41), cx, y + 0.007, cz);
      // Table top
      fp(g, gBox(tw, 0.05, td), mWood(0x8D6E63), cx, y + th, cz);
      // Table legs
      [[tw/2-0.09, td/2-0.09],[-(tw/2-0.09), td/2-0.09],[tw/2-0.09, -(td/2-0.09)],[-(tw/2-0.09), -(td/2-0.09)]].forEach(function(o) {
        fp(g, gBox(0.07, th, 0.07), mWood(0x6D4C41), cx + o[0], y + th / 2, cz + o[1]);
      });
      // Centerpiece
      fp(g, gCyl(0.06, 0.28, 10), mMetal(0xC4A35A), cx, y + th + 0.14, cz);
      fp(g, gSph(0.1, 8), mStd(0x66BB6A, 0.9, 0), cx, y + th + 0.3, cz);

      // Chairs
      const cw = 0.46, csh = 0.46, cbh = 0.44, cd = 0.46;
      const chairMat = mFabric(0x78909C);
      const n = seats > 4 ? 3 : 2;
      for (var i = 0; i < n; i++) {
        const ox = (tw / (n + 1)) * (i + 1) - tw / 2;
        // Front row
        fp(g, gBox(cw, csh, cd), chairMat, cx + ox, y + csh / 2, cz + td / 2 + cd / 2 + 0.06);
        fp(g, gBox(cw, cbh, 0.06), chairMat, cx + ox, y + csh + cbh / 2, cz + td / 2 + cd + 0.06);
        // Back row
        fp(g, gBox(cw, csh, cd), chairMat, cx + ox, y + csh / 2, cz - td / 2 - cd / 2 - 0.06);
        fp(g, gBox(cw, cbh, 0.06), chairMat, cx + ox, y + csh + cbh / 2, cz - td / 2 - cd - 0.06);
      }
      if (seats >= 6) {
        fp(g, gBox(cd, csh, cw), chairMat, cx + tw / 2 + cd / 2 + 0.06, y + csh / 2, cz);
        fp(g, gBox(0.06, cbh, cw), chairMat, cx + tw / 2 + cd + 0.06, y + csh + cbh / 2, cz);
        fp(g, gBox(cd, csh, cw), chairMat, cx - tw / 2 - cd / 2 - 0.06, y + csh / 2, cz);
        fp(g, gBox(0.06, cbh, cw), chairMat, cx - tw / 2 - cd - 0.06, y + csh + cbh / 2, cz);
      }

      // Pendant light above table
      fp(g, gCyl(0.16, 0.14, 12), mMetal(0xC4A35A), cx, y + 2.12, cz);
      fp(g, gBox(0.01, 0.38, 0.01), mMetal(), cx, y + 2.32, cz);
    }

    // ── BATHROOM ─────────────────────────────────────────────────────────────
    function furnishBath(g, minX, maxX, minZ, maxZ, y, ceilH, isHalf) {
      const rw = maxX - minX, rd = maxZ - minZ;

      // Toilet (back-right corner)
      const tx = maxX - 0.37, tz = maxZ - 0.52;
      fp(g, gBox(0.36, 0.42, 0.22), mCeramic(), tx, y + 0.21, tz + 0.22); // tank
      fp(g, gBox(0.36, 0.10, 0.52), mCeramic(), tx, y + 0.42, tz);         // seat
      fp(g, gBox(0.34, 0.38, 0.46), mCeramic(), tx, y + 0.19, tz + 0.04);  // bowl

      if (!isHalf) {
        // Bathtub or shower stall
        if (rd > rw) {
          // Shower stall along side wall (narrow room)
          fp(g, gBox(0.90, 0.018, 0.90), mMetal(0xE0E0E0), minX + 0.45, y + 0.009, minZ + 0.45);
          fp(g, gBox(0.90, ceilH * 0.78, 0.04), mGlass(), minX + 0.45, y + ceilH * 0.39, minZ + 0.04);
          fp(g, gBox(0.04, ceilH * 0.78, 0.90), mGlass(), minX + 0.04, y + ceilH * 0.39, minZ + 0.45);
          fp(g, gCyl(0.02, 0.6, 8), mMetal(), minX + 0.45, y + ceilH * 0.55, minZ + 0.45);
        } else {
          // Bathtub along back wall
          const tbW = Math.min(1.65, rw * 0.62), tbD = Math.min(0.78, rd * 0.38);
          fp(g, gBox(tbW, 0.52, tbD), mCeramic(), minX + tbW / 2 + 0.06, y + 0.26, minZ + tbD / 2 + 0.06);
          fp(g, gBox(tbW - 0.1, 0.07, tbD - 0.1), mStd(0xD0E8F0, 0.15, 0.05), minX + tbW / 2 + 0.06, y + 0.52, minZ + tbD / 2 + 0.06);
          fp(g, gCyl(0.025, 0.14, 8), mMetal(), minX + tbW / 2 + 0.06, y + 0.62, minZ + 0.14);
        }
      }

      // Vanity + sink
      const vw = Math.min(0.85, rw * 0.48), vh = 0.86, vd = 0.48;
      const vx = minX + vw / 2 + 0.06;
      const vz = isHalf ? (minZ + vd / 2 + 0.06) : (maxZ - vd / 2 - 0.06);
      fp(g, gBox(vw, vh, vd), mCabinet(), vx, y + vh / 2, vz);
      fp(g, gBox(vw - 0.06, 0.06, vd - 0.08), mCeramic(), vx, y + vh + 0.03, vz);
      fp(g, gCyl(0.04, 0.14, 8), mMetal(), vx, y + vh + 0.08, vz - vd * 0.18);
      // Mirror
      fp(g, gBox(vw - 0.04, 0.72, 0.04), mMetal(0xD0C8B8), vx, y + vh + 0.41, vz + vd / 2 - 0.02);
      // Towel bar
      fp(g, gBox(0.5, 0.02, 0.02), mMetal(), maxX - 0.26, y + 1.1, maxZ - 0.04);
    }

    // ── CLOSET ────────────────────────────────────────────────────────────────
    function furnishCloset(g, minX, maxX, minZ, maxZ, y, ceilH) {
      const cx = (minX + maxX) / 2;
      const rw = maxX - minX, rd = maxZ - minZ;
      const rodH = Math.min(ceilH * 0.68, 1.75);

      // Hanging rod + clothes along back wall
      fp(g, gCyl(0.022, rw - 0.12, 8), mMetal(), cx, y + rodH, maxZ - 0.16);
      // Shelf above rod
      fp(g, gBox(rw - 0.1, 0.04, 0.32), mWood(0xA0785A), cx, y + rodH + 0.28, maxZ - 0.16);
      // Hanging clothes (coloured slabs)
      var n = Math.min(Math.floor((rw - 0.2) / 0.22), 9);
      for (var i = 0; i < n; i++) {
        var ox = minX + 0.12 + (rw - 0.24) / Math.max(n - 1, 1) * i;
        var clr = [0x5C6BC0, 0xEF5350, 0x66BB6A, 0xFFA726, 0xAB47BC][i % 5];
        fp(g, gBox(0.018, 0.38, 0.22), mFabric(clr), ox, y + rodH - 0.22, maxZ - 0.16);
      }

      // Shelving unit on side wall if room wide enough
      if (rw > 1.6) {
        fp(g, gBox(0.32, ceilH * 0.62, rd - 0.12), mWood(0xA0785A), minX + 0.16, y + ceilH * 0.31, (minZ + maxZ) / 2);
        [0.38, 0.72, 1.05, 1.38].forEach(function(sh) {
          if (sh < ceilH * 0.62) fp(g, gBox(0.3, 0.03, rd - 0.14), mWood(0xBCAAA4), minX + 0.16, y + sh, (minZ + maxZ) / 2);
        });
      }
    }

    // ── LAUNDRY ───────────────────────────────────────────────────────────────
    function furnishLaundry(g, minX, maxX, minZ, maxZ, y) {
      const cx = (minX + maxX) / 2;
      const rw = maxX - minX;
      const aw = Math.min(0.66, rw * 0.38);
      const wz = minZ + aw / 2 + 0.06;

      // Washer
      fp(g, gBox(aw, 0.92, aw), mAppliance(), cx - aw / 2 - 0.04, y + 0.46, wz);
      fp(g, gCyl(aw * 0.32, 0.02, 16), mMetal(0x424242), cx - aw / 2 - 0.04, y + 0.93, wz);
      // Dryer
      fp(g, gBox(aw, 0.92, aw), mAppliance(), cx + aw / 2 + 0.04, y + 0.46, wz);
      fp(g, gCyl(aw * 0.32, 0.02, 16), mMetal(0x424242), cx + aw / 2 + 0.04, y + 0.93, wz);
      // Counter above
      fp(g, gBox(aw * 2 + 0.12, 0.04, aw), mCountertop(), cx, y + 0.95, wz);
      // Shelf
      fp(g, gBox(rw * 0.7, 0.04, 0.28), mWood(0xA0785A), cx, y + 1.52, minZ + 0.14);
    }

    // ── OFFICE ────────────────────────────────────────────────────────────────
    function furnishOffice(g, minX, maxX, minZ, maxZ, y) {
      const cx = (minX + maxX) / 2;
      const rw = maxX - minX;
      const dw = Math.min(1.55, rw * 0.68), dh = 0.76, dd = 0.62;

      // Desk
      fp(g, gBox(dw, dh, dd), mWood(0x795548), cx, y + dh / 2, maxZ - dd / 2 - 0.06);
      fp(g, gBox(dw, 0.04, dd + 0.02), mWood(0x6D4C41), cx, y + dh + 0.02, maxZ - dd / 2 - 0.06);
      // Monitor
      fp(g, gBox(0.56, 0.36, 0.04), mScreen(), cx, y + dh + 0.22, maxZ - dd + 0.04);
      fp(g, gBox(0.52, 0.32, 0.02), mStd(0x1565C0, 0.05, 0.2), cx, y + dh + 0.22, maxZ - dd + 0.06);
      fp(g, gBox(0.1, 0.12, 0.1), mMetal(), cx, y + dh + 0.06, maxZ - dd + 0.04);
      // Keyboard
      fp(g, gBox(0.38, 0.02, 0.14), mMetal(0x424242), cx, y + dh + 0.01, maxZ - dd / 2 - 0.06);
      // Chair
      const cs = 0.50, chh = 0.44, cbh = 0.48;
      const chz = maxZ - dd - 0.06 - cs / 2 - 0.18;
      fp(g, gBox(cs, chh, cs), mFabric(0x37474F), cx, y + chh / 2, chz);
      fp(g, gBox(cs, cbh, 0.06), mFabric(0x37474F), cx, y + chh + cbh / 2, chz + cs / 2 - 0.03);
      fp(g, gCyl(0.06, 0.48, 8), mMetal(), cx, y + 0.24, chz);
      fp(g, gBox(0.44, 0.03, 0.44), mMetal(0x424242), cx, y + 0.03, chz);
      // Bookshelf on side wall
      if (rw > 2.2) {
        const bsh = 1.8, bsw = 0.28, bsd = Math.min(0.7, (maxZ - minZ) * 0.45);
        fp(g, gBox(bsw, bsh, bsd), mWood(0x6D4C41), maxX - bsw / 2 - 0.04, y + bsh / 2, (minZ + maxZ) / 2);
        [0.35, 0.72, 1.08, 1.44].forEach(function(sh) {
          fp(g, gBox(bsw, 0.03, bsd - 0.04), mWood(0xBCAAA4), maxX - bsw / 2 - 0.04, y + sh, (minZ + maxZ) / 2);
          fp(g, gBox(0.07, sh * 0.6 + 0.1, bsd * 0.7), mStd([0xEF5350,0x42A5F5,0x66BB6A,0xFFA726][Math.floor(sh)%4], 0.8, 0), maxX - bsw / 2 - 0.04, y + sh + 0.08, (minZ + maxZ) / 2);
        });
      }
    }

    // ── GARAGE ────────────────────────────────────────────────────────────────
    function furnishGarage(g, minX, maxX, minZ, maxZ, y) {
      const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
      const rw = maxX - minX, rd = maxZ - minZ;
      // Car body
      const cw = Math.min(rw * 0.7, 2.0), cl = Math.min(rd * 0.55, 4.5);
      fp(g, gBox(cw, 0.55, cl), mStd(0x78909C, 0.4, 0.6), cx, y + 0.28, cz);
      fp(g, gBox(cw - 0.1, 0.42, cl * 0.55), mStd(0x78909C, 0.4, 0.6), cx, y + 0.76, cz - cl * 0.1);
      // Wheels
      [[cw/2-0.1, 0.18, cl/2-0.3],[-(cw/2-0.1), 0.18, cl/2-0.3],[cw/2-0.1, 0.18, -(cl/2-0.3)],[-(cw/2-0.1), 0.18, -(cl/2-0.3)]].forEach(function(o) {
        fp(g, gCyl(0.3, 0.22, 12), mMetal(0x212121), cx + o[0], y + o[1], cz + o[2], Math.PI / 2);
      });
    }

    // ── FURNITURE DISPATCHER ──────────────────────────────────────────────────
    function placeFurniture(group, room, yOff, ceilH) {
      var pts = room.polygon;
      if (!pts || pts.length < 3) return;
      var minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      pts.forEach(function(p) {
        if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
        if (p.y < minZ) minZ = p.y; if (p.y > maxZ) maxZ = p.y;
      });
      if (maxX - minX < 1.0 || maxZ - minZ < 1.0) return;
      var cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
      var rw = maxX - minX, rd = maxZ - minZ;
      var nm = (room.name || '').toLowerCase();
      if (nm.includes('bedroom') || nm.includes('master') || nm.includes('primary') || (nm.includes('bed') && !nm.includes('bath'))) {
        furnishBedroom(group, minX, maxX, minZ, maxZ, yOff, nm.includes('primary') || nm.includes('master'));
      } else if (nm.includes('living') || nm.includes('great') || nm.includes('lounge') || nm.includes('family')) {
        furnishLiving(group, minX, maxX, minZ, maxZ, yOff);
      } else if (nm.includes('kitchen')) {
        furnishKitchen(group, minX, maxX, minZ, maxZ, yOff, ceilH);
      } else if (nm.includes('dining') || nm.includes('breakfast') || nm.includes('nook')) {
        furnishDining(group, cx, cz, rw, rd, yOff);
      } else if (nm.includes('bath') || nm.includes('wc') || nm.includes('powder') || nm.includes('lavatory') || nm.includes('toilet')) {
        furnishBath(group, minX, maxX, minZ, maxZ, yOff, ceilH, nm.includes('half') || nm.includes('powder') || nm.includes('lavatory'));
      } else if (nm.includes('closet') || nm.includes('w.i.c') || nm.includes('wic') || nm.includes('walk-in')) {
        furnishCloset(group, minX, maxX, minZ, maxZ, yOff, ceilH);
      } else if (nm.includes('laundry') || nm.includes('utility') || nm.includes('mud')) {
        furnishLaundry(group, minX, maxX, minZ, maxZ, yOff);
      } else if (nm.includes('office') || nm.includes('study') || nm.includes('den')) {
        furnishOffice(group, minX, maxX, minZ, maxZ, yOff);
      } else if (nm.includes('garage')) {
        furnishGarage(group, minX, maxX, minZ, maxZ, yOff);
      }
    }

    // ── Build one floor ───────────────────────────────────────────────────────
    function buildFloor(fp_data, yOffset, floorLabel, floorIdx) {
      const group = new THREE.Group();
      group.userData = { floorIdx, yOffset };

      const ceilH = fp_data.defaultCeilingHeight || 2.7;
      const SLAB  = 0.28;

      // Bounding box of room polygons
      var minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      (fp_data.rooms || []).forEach(function(room) {
        (room.polygon || []).forEach(function(p) {
          if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
          if (p.y < minZ) minZ = p.y; if (p.y > maxZ) maxZ = p.y;
        });
      });
      var hasBounds = isFinite(minX);
      var bCx = hasBounds ? (minX + maxX) / 2 : 0;
      var bCz = hasBounds ? (minZ + maxZ) / 2 : 0;
      var bW  = hasBounds ? (maxX - minX) + 0.6 : 10;
      var bD  = hasBounds ? (maxZ - minZ) + 0.6 : 10;

      // Concrete slab for upper floors
      if (yOffset > 0.01 && hasBounds) {
        const slabMesh = new THREE.Mesh(
          new THREE.BoxGeometry(bW, SLAB, bD),
          mStd(0xA8A8A8, 0.8, 0)
        );
        slabMesh.position.set(bCx, yOffset - SLAB / 2, bCz);
        slabMesh.castShadow = slabMesh.receiveShadow = true;
        slabMesh.userData = { type: 'slab' };
        group.add(slabMesh);
      }

      // Rooms
      (fp_data.rooms || []).forEach(function(room) {
        var pts = room.polygon;
        if (!pts || pts.length < 3) return;
        var roomH = room.ceilingHeight || ceilH;

        // Blend room color toward warm cream for a refined look
        var baseColor = new THREE.Color(room.color || '#4ECDC4');
        var creamColor = new THREE.Color(0xF2EDE5);
        baseColor.lerp(creamColor, 0.55);

        var shape = new THREE.Shape();
        shape.moveTo(pts[0].x, pts[0].y);
        for (var i = 1; i < pts.length; i++) shape.lineTo(pts[i].x, pts[i].y);
        shape.closePath();

        var shapeGeo = new THREE.ShapeGeometry(shape);

        // Floor surface
        var floorMesh = new THREE.Mesh(
          shapeGeo,
          mStd(baseColor.getHex(), 0.85, 0, { side: THREE.DoubleSide, transparent: true, opacity: floorOpacity })
        );
        floorMesh.rotation.x = Math.PI / 2;
        floorMesh.position.y = yOffset + 0.005;
        floorMesh.receiveShadow = true;
        floorMesh.userData = { type: 'floor', roomId: room.id };
        group.add(floorMesh);

        // Coloured edge outline using original room color
        var edgeGeo  = new THREE.EdgesGeometry(shapeGeo);
        var edgeLine = new THREE.LineSegments(
          edgeGeo,
          new THREE.LineBasicMaterial({ color: new THREE.Color(room.color || '#4ECDC4'), opacity: 0.65, transparent: true })
        );
        edgeLine.rotation.x = Math.PI / 2;
        edgeLine.position.y = yOffset + 0.012;
        edgeLine.userData = { type: 'edge' };
        group.add(edgeLine);

        // Ceiling panel
        var ceilMesh = new THREE.Mesh(
          new THREE.ShapeGeometry(shape),
          mStd(0xF5F2EE, 0.5, 0, { side: THREE.DoubleSide, transparent: true, opacity: 0.3 })
        );
        ceilMesh.rotation.x = Math.PI / 2;
        ceilMesh.position.y = yOffset + roomH;
        ceilMesh.visible    = showCeiling;
        ceilMesh.userData   = { type: 'ceiling', roomId: room.id };
        group.add(ceilMesh);

        // Labels
        var cx2 = pts.reduce(function(s,p){return s+p.x;}, 0) / pts.length;
        var cz2 = pts.reduce(function(s,p){return s+p.y;}, 0) / pts.length;
        labelData.push({ worldX: cx2, worldZ: -cz2, worldY: yOffset + 0.1, text: room.name, color: room.color, type: 'room', floorIdx: floorIdx });

        // Furniture
        placeFurniture(group, room, yOffset, ceilH);
      });

      // Floor name label
      if (hasBounds) {
        labelData.push({ worldX: bCx, worldZ: -bCz, worldY: yOffset + ceilH * 0.5, text: floorLabel, color: '#aaa', type: 'floor', floorIdx: floorIdx });
      }

      // Walls (AI-defined physical walls only)
      (fp_data.walls || []).forEach(function(wall) {
        var wH    = wall.height || ceilH;
        var thick = wall.thickness || (wall.isExterior ? 0.25 : 0.10);
        var dx    = wall.end.x - wall.start.x;
        var dz    = wall.end.y - wall.start.y;
        var length = Math.sqrt(dx * dx + dz * dz);
        if (length < 0.05) return;
        var wallMesh = new THREE.Mesh(
          new THREE.BoxGeometry(length, wH, thick),
          mWallMat(wall.isExterior)
        );
        wallMesh.position.set((wall.start.x + wall.end.x) / 2, yOffset + wH / 2, (wall.start.y + wall.end.y) / 2);
        wallMesh.rotation.y    = -Math.atan2(dz, dx);
        wallMesh.castShadow    = true;
        wallMesh.receiveShadow = true;
        wallMesh.userData = { type: 'wall' };
        group.add(wallMesh);
      });

      // Doors
      (fp_data.doors || []).forEach(function(door) {
        var dH = ceilH * 0.86;
        var doorMesh = new THREE.Mesh(
          new THREE.BoxGeometry(door.width || 0.9, dH, 0.06),
          mStd(0xA07850, 0.7, 0.05)
        );
        doorMesh.position.set(door.position.x, yOffset + dH / 2, door.position.y);
        doorMesh.rotation.y = -(door.rotation || 0) * Math.PI / 180;
        doorMesh.userData = { type: 'door' };
        group.add(doorMesh);
      });

      // Windows
      (fp_data.windows || []).forEach(function(win) {
        var sill = win.sillHeight || 0.9;
        var wH2 = 1.1;
        var winMesh = new THREE.Mesh(
          new THREE.BoxGeometry(win.width || 1.2, wH2, 0.05),
          mGlass()
        );
        winMesh.position.set(win.position.x, yOffset + sill + wH2 / 2, win.position.y);
        winMesh.rotation.y = -(win.rotation || 0) * Math.PI / 180;
        winMesh.userData = { type: 'window' };
        group.add(winMesh);
      });

      return group;
    }

    // ── Camera fit ────────────────────────────────────────────────────────────
    function fitCamera(bbox) {
      var center   = bbox.getCenter(new THREE.Vector3());
      var size     = bbox.getSize(new THREE.Vector3());
      var footprint = Math.max(size.x, size.z, 1);
      var bldgH    = Math.max(size.y, 1);
      var multi    = bldgH > footprint * 0.25;
      var dist     = footprint * (multi ? 1.1 : 0.9);
      var ht       = multi
        ? center.y + Math.max(bldgH * 0.9, footprint * 0.35)
        : center.y + footprint * 0.65;
      controls.target.set(center.x, center.y, center.z);
      camera.position.set(center.x + dist * 0.7, ht, center.z + dist);
      controls.update();
    }

    // ── Build all floors ──────────────────────────────────────────────────────
    function buildModel(floors) {
      while (modelGroup.children.length) {
        var obj = modelGroup.children[0];
        obj.traverse(function(o) {
          if (o.geometry) o.geometry.dispose();
          if (o.material) {
            if (Array.isArray(o.material)) o.material.forEach(function(m){m.dispose();});
            else o.material.dispose();
          }
        });
        modelGroup.remove(obj);
      }
      floorGroups = [];
      clearLabels();

      floors.forEach(function(f, idx) {
        var g = buildFloor(f.floorplan, f.yOffset, f.label, idx);
        floorGroups.push(g);
        modelGroup.add(g);
      });

      var bbox = new THREE.Box3().setFromObject(modelGroup);
      if (!bbox.isEmpty()) fitCamera(bbox);
      status.textContent = '';
    }

    // ── Show/hide floors ──────────────────────────────────────────────────────
    function setActiveFloors(indices) {
      floorGroups.forEach(function(g, i) { g.visible = indices.includes(i); });
      applySettings();
      var bbox = new THREE.Box3();
      floorGroups.forEach(function(g, i) { if (indices.includes(i)) bbox.expandByObject(g); });
      if (!bbox.isEmpty()) fitCamera(bbox);
    }

    // ── Labels ────────────────────────────────────────────────────────────────
    function clearLabels() { labels.innerHTML = ''; labelData = []; }
    var _proj = new THREE.Vector3();

    function updateLabels() {
      var W = renderer.domElement.clientWidth;
      var H = renderer.domElement.clientHeight;
      labels.innerHTML = '';
      labelData.forEach(function(ld) {
        var grp = floorGroups[ld.floorIdx];
        if (grp && !grp.visible) return;
        _proj.set(ld.worldX, ld.worldY, ld.worldZ);
        _proj.project(camera);
        if (_proj.z > 1) return;
        var sx = ( _proj.x * 0.5 + 0.5) * W;
        var sy = (-_proj.y * 0.5 + 0.5) * H;
        if (sx < 0 || sx > W || sy < 0 || sy > H) return;
        var el = document.createElement('div');
        el.className  = ld.type === 'floor' ? 'floor-label' : 'room-label';
        el.style.left = sx + 'px';
        el.style.top  = sy + 'px';
        el.style.color = ld.color || '#fff';
        el.textContent = ld.text;
        labels.appendChild(el);
      });
    }

    // ── Apply settings ────────────────────────────────────────────────────────
    function applySettings() {
      modelGroup.traverse(function(obj) {
        var t = obj.userData.type;
        if (t === 'ceiling') { obj.visible = showCeiling && (obj.parent ? obj.parent.visible !== false : true); return; }
        if (t === 'edge')    { obj.visible = !wireframe; return; }
        if (!obj.isMesh) return;
        if (obj.material) {
          var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(function(m) {
            if ('wireframe' in m) m.wireframe = (t === 'furniture') ? false : wireframe;
            if (t === 'floor' && 'opacity' in m) m.opacity = floorOpacity;
          });
        }
      });
    }

    // ── Resize ────────────────────────────────────────────────────────────────
    function onResize() {
      var w = canvas.parentElement ? canvas.parentElement.clientWidth  : window.innerWidth;
      var h = canvas.parentElement ? canvas.parentElement.clientHeight : window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', onResize);
    onResize();

    // ── Animation loop ────────────────────────────────────────────────────────
    function animate() {
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
      updateLabels();
    }
    animate();

    // ── Message bridge ────────────────────────────────────────────────────────
    function handleMessage(raw) {
      var msg;
      try { msg = JSON.parse(raw); } catch(e) { return; }
      switch (msg.type) {
        case 'UPDATE_MODEL':
          status.textContent = 'Building 3D model…';
          buildModel(msg.floors);
          break;
        case 'SET_ACTIVE_FLOORS':
          setActiveFloors(msg.indices);
          break;
        case 'SET_CEILING':
          showCeiling = msg.visible;
          applySettings();
          break;
        case 'SET_WIREFRAME':
          wireframe = msg.enabled;
          applySettings();
          break;
        case 'SET_FLOOR_OPACITY':
          floorOpacity = msg.value;
          applySettings();
          break;
        case 'RESET_CAMERA': {
          var bbox2 = new THREE.Box3();
          floorGroups.forEach(function(g) { if (g.visible) bbox2.expandByObject(g); });
          if (!bbox2.isEmpty()) fitCamera(bbox2);
          break;
        }
      }
    }

    window.addEventListener('message',   function(e) { handleMessage(e.data); });
    document.addEventListener('message', function(e) { handleMessage(e.data); });

    function postToRN(obj) {
      var msg = JSON.stringify(obj);
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(msg);
      else if (window.parent) window.parent.postMessage(msg, '*');
    }
    postToRN({ type: 'READY' });
  <\/script>
</body>
</html>`;
