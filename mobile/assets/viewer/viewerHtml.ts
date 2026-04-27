export const VIEWER_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #EDEAE4; }
    #c { display: block; width: 100%; height: 100%; touch-action: none; }
    #labels {
      position: absolute; top: 0; left: 0; width: 100%; height: 100%;
      pointer-events: none; overflow: hidden;
    }
    .room-label {
      position: absolute; transform: translate(-50%, -50%);
      color: rgba(30,18,8,0.82);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 10px; font-weight: 700; text-align: center;
      pointer-events: none; text-shadow: 0 1px 4px rgba(255,255,255,0.85);
      white-space: nowrap; letter-spacing: 0.2px;
    }
    .floor-label {
      position: absolute; transform: translate(-50%, -50%);
      color: rgba(30,18,8,0.35);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 9px; font-weight: 700; text-align: center;
      pointer-events: none; letter-spacing: 1.2px; text-transform: uppercase;
    }
    #status {
      position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%);
      color: rgba(30,18,8,0.3);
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
    renderer.setClearColor(0xEDEAE4, 1);
    renderer.toneMapping         = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;
    renderer.outputColorSpace    = THREE.SRGBColorSpace;

    const scene  = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
    camera.position.set(10, 14, 18);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance   = 2;
    controls.maxDistance   = 120;
    controls.maxPolarAngle = Math.PI / 2 - 0.005;
    controls.touches.ONE   = THREE.TOUCH.ROTATE;
    controls.touches.TWO   = THREE.TOUCH.DOLLY_PAN;

    // ── Lighting — architectural viz: bright, neutral, clean shadows ──────────
    scene.add(new THREE.AmbientLight(0xFFFFFF, 1.6));
    scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xD8E4EC, 0.55));

    const sun = new THREE.DirectionalLight(0xFFFDF8, 2.4);
    sun.position.set(22, 42, 26);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near   = 0.5; sun.shadow.camera.far    = 200;
    sun.shadow.camera.left   = -80; sun.shadow.camera.right  =  80;
    sun.shadow.camera.top    =  80; sun.shadow.camera.bottom = -80;
    sun.shadow.bias = -0.001;
    scene.add(sun);

    const fill = new THREE.DirectionalLight(0xDDEBFF, 0.75);
    fill.position.set(-18, 16, -16);
    scene.add(fill);

    const backFill = new THREE.DirectionalLight(0xFFFFFF, 0.35);
    backFill.position.set(0, 22, -24);
    scene.add(backFill);

    // ── State ─────────────────────────────────────────────────────────────────
    const modelGroup = new THREE.Group();
    modelGroup.scale.z = -1;
    scene.add(modelGroup);

    let floorGroups  = [];
    let showCeiling  = false;
    let wireframe    = false;
    let floorOpacity = 0.35;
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
    function mWallMat(ext)  { return mStd(ext ? 0xF0EDE8 : 0xF7F4F0, 0.42, 0.00); }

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

    // ── STAIRS ────────────────────────────────────────────────────────────────
    // goingDown=true  → tallest block at start of run (steps descend along run)
    // goingDown=false → shortest block at start of run (steps ascend along run)
    function furnishStairs(group, minX, maxX, minZ, maxZ, yOff, ceilH, goingDown) {
      var rw = maxX - minX, rd = maxZ - minZ;
      var cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;

      // Run along longer axis; width is the shorter dimension
      var goZ  = rd >= rw;
      var stW  = Math.max(0.7, goZ ? Math.min(rw - 0.06, 1.1) : Math.min(rd - 0.06, 1.1));
      var run  = Math.max(0.8, (goZ ? rd : rw) - 0.1);
      var nSt  = Math.max(8, Math.round(ceilH / 0.19));
      var rH   = ceilH / nSt;
      var tD   = run / nSt;

      var bodyMat  = mStd(0xEDEAE4, 0.52, 0.00);
      var treadMat = mWood(0x8B6520);
      var railMat  = mWood(0x5C3D14);

      // Cumulative stair blocks — direction controlled by goingDown
      for (var s = 0; s < nSt; s++) {
        // Up: block s+1 is tallest at end. Down: block nSt-s is tallest at start.
        var stepNum = goingDown ? (nSt - s) : (s + 1);
        var bH  = stepNum * rH;
        var off = 0.05 + (s + 0.5) * tD;

        if (goZ) {
          var body = new THREE.Mesh(gBox(stW, bH, tD - 0.01), bodyMat);
          body.position.set(cx, yOff + bH / 2, minZ + off);
          body.castShadow = true; body.receiveShadow = true;
          body.userData = { type: 'furniture' }; group.add(body);

          var tCap = new THREE.Mesh(gBox(stW + 0.022, 0.028, tD + 0.008), treadMat);
          tCap.position.set(cx, yOff + bH + 0.014, minZ + off);
          tCap.castShadow = true; tCap.receiveShadow = true;
          tCap.userData = { type: 'furniture' }; group.add(tCap);
        } else {
          var body2 = new THREE.Mesh(gBox(tD - 0.01, bH, stW), bodyMat);
          body2.position.set(minX + off, yOff + bH / 2, cz);
          body2.castShadow = true; body2.receiveShadow = true;
          body2.userData = { type: 'furniture' }; group.add(body2);

          var tCap2 = new THREE.Mesh(gBox(tD + 0.008, 0.028, stW + 0.022), treadMat);
          tCap2.position.set(minX + off, yOff + bH + 0.014, cz);
          tCap2.castShadow = true; tCap2.receiveShadow = true;
          tCap2.userData = { type: 'furniture' }; group.add(tCap2);
        }
      }

      // Handrail: posts at correct height per step, then angled bar
      var railH  = 0.90;
      var pDim   = 0.042;
      var railX  = goZ ? (cx + stW / 2 + 0.05) : cx;
      var railZ  = goZ ? cz : (cz + stW / 2 + 0.05);
      var nPosts = Math.min(nSt, 6);

      for (var p = 0; p < nPosts; p++) {
        var t    = (p + 0.5) / nPosts;
        var pRun = t * run;
        // Post base sits on the tread at that point along the run
        var pAsc = goingDown ? ((1 - t) * ceilH) : (t * ceilH);
        var post = new THREE.Mesh(gBox(pDim, railH, pDim), railMat);
        if (goZ) {
          post.position.set(railX, yOff + pAsc + railH / 2, minZ + 0.05 + pRun);
        } else {
          post.position.set(minX + 0.05 + pRun, yOff + pAsc + railH / 2, railZ);
        }
        post.userData = { type: 'furniture' }; group.add(post);
      }

      // Angled rail bar — pitch flips for going down
      var railDiag = Math.sqrt(run * run + ceilH * ceilH);
      var railAng  = Math.atan2(ceilH, run) * (goingDown ? 1 : -1);
      var rBar = new THREE.Mesh(
        goZ ? gBox(pDim, pDim, railDiag) : gBox(railDiag, pDim, pDim),
        railMat
      );
      rBar.position.set(
        goZ ? railX : (minX + 0.05 + run / 2),
        yOff + ceilH / 2 + railH,
        goZ ? (minZ + 0.05 + run / 2) : railZ
      );
      if (goZ) rBar.rotation.x = railAng; else rBar.rotation.z = -railAng;
      rBar.userData = { type: 'furniture' }; group.add(rBar);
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
      var nm = (room.name || '').toLowerCase();

      // Stairs: before size filter (rooms are often narrow).
      // Match: "Stairs", "Staircase", "Steps", "Up", "Dn", "Down", "Up/Dn", "Stair Up", etc.
      var isStairs = nm.includes('stair') || nm.includes('steps') ||
                     /\bup\b/.test(nm) || /\bdn\b/.test(nm) || /\bdown\b/.test(nm);
      if (isStairs) {
        var goingDown = /\bdn\b/.test(nm) || /\bdown\b/.test(nm);
        furnishStairs(group, minX, maxX, minZ, maxZ, yOff, ceilH, goingDown);
        return;
      }

      if (maxX - minX < 1.0 || maxZ - minZ < 1.0) return;
      var cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
      var rw = maxX - minX, rd = maxZ - minZ;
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

    // ── Wood floor texture (lazy-initialised, cloned per floor) ──────────────
    var _woodTexBase = null;
    function getWoodTexture() {
      if (_woodTexBase) return _woodTexBase;
      var cv  = document.createElement('canvas');
      cv.width = 512; cv.height = 512;
      var ctx = cv.getContext('2d');

      var plankColors = ['#C8935A','#BE8A52','#CC9660','#C49058','#D09A62','#C08A50'];
      var plankH = 128; // 4 planks per tile
      var rows   = Math.ceil(512 / plankH);

      for (var row = 0; row < rows; row++) {
        var py = row * plankH;
        ctx.fillStyle = plankColors[row % plankColors.length];
        ctx.fillRect(0, py, 512, plankH - 2);

        // Grain lines
        var g = 6;
        while (g < plankH - 8) {
          var alpha = 0.05 + Math.random() * 0.09;
          ctx.strokeStyle = 'rgba(80,42,12,' + alpha + ')';
          ctx.lineWidth   = Math.random() < 0.3 ? 1.4 : 0.7;
          ctx.beginPath();
          ctx.moveTo(0, py + g);
          ctx.bezierCurveTo(
            160, py + g + (Math.random() - 0.5) * 6,
            352, py + g + (Math.random() - 0.5) * 6,
            512, py + g + (Math.random() - 0.5) * 4
          );
          ctx.stroke();
          g += 8 + Math.floor(Math.random() * 8);
        }

        // Plank gap
        ctx.fillStyle = 'rgba(48,24,8,0.6)';
        ctx.fillRect(0, py + plankH - 2, 512, 2);
      }

      _woodTexBase = new THREE.CanvasTexture(cv);
      _woodTexBase.wrapS = _woodTexBase.wrapT = THREE.RepeatWrapping;
      return _woodTexBase;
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

      // Base wood floor — covers the full building footprint, fills gaps between rooms
      if (hasBounds) {
        var wt = getWoodTexture().clone();
        var tileSz = 0.55; // each texture tile ≈ 55 cm (4 planks → ~14 cm plank width)
        wt.repeat.set(bW / tileSz, bD / tileSz);
        wt.needsUpdate = true;
        var baseFl = new THREE.Mesh(
          new THREE.PlaneGeometry(bW, bD),
          new THREE.MeshStandardMaterial({ map: wt, roughness: 0.78, metalness: 0.0 })
        );
        baseFl.rotation.x = -Math.PI / 2;
        baseFl.position.set(bCx, yOffset + 0.001, bCz);
        baseFl.receiveShadow = true;
        baseFl.userData = { type: 'basefloor' };
        group.add(baseFl);
      }

      // ── Room-type flooring texture ─────────────────────────────────────────
      function getTileTexture(dark) {
        var cv = document.createElement('canvas');
        cv.width = 256; cv.height = 256;
        var ctx = cv.getContext('2d');
        ctx.fillStyle = dark ? '#3E3C3A' : '#D2CEC8';
        ctx.fillRect(0, 0, 256, 256);
        var ts = dark ? 64 : 80; // tile size px
        ctx.strokeStyle = dark ? 'rgba(20,18,16,0.55)' : 'rgba(180,174,166,0.7)';
        ctx.lineWidth = dark ? 2 : 1.5;
        for (var tx = 0; tx <= 256; tx += ts) { ctx.beginPath(); ctx.moveTo(tx, 0); ctx.lineTo(tx, 256); ctx.stroke(); }
        for (var ty = 0; ty <= 256; ty += ts) { ctx.beginPath(); ctx.moveTo(0, ty); ctx.lineTo(256, ty); ctx.stroke(); }
        var tex = new THREE.CanvasTexture(cv);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        return tex;
      }

      // Rooms
      (fp_data.rooms || []).forEach(function(room) {
        var pts = room.polygon;
        if (!pts || pts.length < 3) return;
        var roomH = room.ceilingHeight || ceilH;
        var nm    = (room.name || '').toLowerCase();

        var shape = new THREE.Shape();
        shape.moveTo(pts[0].x, pts[0].y);
        for (var i = 1; i < pts.length; i++) shape.lineTo(pts[i].x, pts[i].y);
        shape.closePath();

        var shapeGeo = new THREE.ShapeGeometry(shape);

        // Wet rooms get a tile floor overlay; dry rooms show the wood base through
        var isWet   = nm.includes('bath') || nm.includes('kitchen') || nm.includes('laundry') || nm.includes('utility') || nm.includes('mud') || nm.includes('wc') || nm.includes('powder') || nm.includes('garage');
        var isDark  = nm.includes('kitchen') || nm.includes('garage');

        if (isWet) {
          var tileSz2 = isDark ? 0.32 : 0.40;
          var tTex = getTileTexture(isDark);
          // Compute room extents for repeat scaling
          var rxMin = Infinity, rxMax = -Infinity, ryMin = Infinity, ryMax = -Infinity;
          pts.forEach(function(p) { if(p.x<rxMin)rxMin=p.x; if(p.x>rxMax)rxMax=p.x; if(p.y<ryMin)ryMin=p.y; if(p.y>ryMax)ryMax=p.y; });
          tTex.repeat.set((rxMax-rxMin)/tileSz2, (ryMax-ryMin)/tileSz2);
          tTex.needsUpdate = true;
          var tileMesh = new THREE.Mesh(
            shapeGeo,
            new THREE.MeshStandardMaterial({ map: tTex, roughness: isDark ? 0.28 : 0.35, metalness: isDark ? 0.08 : 0.04, side: THREE.DoubleSide })
          );
          tileMesh.rotation.x = Math.PI / 2;
          tileMesh.position.y = yOffset + 0.003;
          tileMesh.receiveShadow = true;
          tileMesh.userData = { type: 'floor', roomId: room.id };
          group.add(tileMesh);
        }

        // Ceiling panel (shown only when ceiling toggle is on)
        var ceilMesh = new THREE.Mesh(
          new THREE.ShapeGeometry(shape),
          mStd(0xF8F5F1, 0.45, 0, { side: THREE.DoubleSide, transparent: true, opacity: 0.28 })
        );
        ceilMesh.rotation.x = Math.PI / 2;
        ceilMesh.position.y = yOffset + roomH;
        ceilMesh.visible    = showCeiling;
        ceilMesh.userData   = { type: 'ceiling', roomId: room.id };
        group.add(ceilMesh);

        // Room label
        var cx2 = pts.reduce(function(s,p){return s+p.x;}, 0) / pts.length;
        var cz2 = pts.reduce(function(s,p){return s+p.y;}, 0) / pts.length;
        labelData.push({ worldX: cx2, worldZ: -cz2, worldY: yOffset + 0.1, text: room.name, type: 'room', floorIdx: floorIdx });

        // Furniture
        placeFurniture(group, room, yOffset, ceilH);
      });

      // Floor name label
      if (hasBounds) {
        labelData.push({ worldX: bCx, worldZ: -bCz, worldY: yOffset + ceilH * 0.5, text: floorLabel, type: 'floor', floorIdx: floorIdx });
      }

      // ── False-wall filter ─────────────────────────────────────────────────────
      // Interior walls whose start/end exactly match a room polygon edge are AI
      // hallucinations from the room boundary — skip them.
      var allRooms = fp_data.rooms || [];
      function isFalseWall(wall) {
        if (wall.isExterior) return false;
        var sx = wall.start.x, sy = wall.start.y, ex = wall.end.x, ey = wall.end.y;
        var EPS = 0.18;
        function near(ax, ay, bx, by) {
          var ddx = ax - bx, ddy = ay - by;
          return Math.sqrt(ddx * ddx + ddy * ddy) < EPS;
        }
        for (var ri = 0; ri < allRooms.length; ri++) {
          var pts2 = allRooms[ri].polygon || [];
          for (var pi = 0; pi < pts2.length; pi++) {
            var pa = pts2[pi], pb = pts2[(pi + 1) % pts2.length];
            if ((near(sx, sy, pa.x, pa.y) && near(ex, ey, pb.x, pb.y)) ||
                (near(sx, sy, pb.x, pb.y) && near(ex, ey, pa.x, pa.y))) {
              return true;
            }
          }
        }
        return false;
      }

      // Walls (AI-defined physical walls only)
      (fp_data.walls || []).forEach(function(wall) {
        if (isFalseWall(wall)) return;
        var wH    = wall.height || ceilH;
        var thick = wall.thickness || (wall.isExterior ? 0.25 : 0.15);
        var dx    = wall.end.x - wall.start.x;
        var dz    = wall.end.y - wall.start.y;
        var length = Math.sqrt(dx * dx + dz * dz);
        if (length < 0.08) return;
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

      // Doors — frame + panel open ~90° (pre-computed, no pivot group)
      // Panel is re-oriented: X=depth, Y=height, Z=width, hinged at left jamb, extending into +Z local
      // This avoids pivot-group interaction with modelGroup.scale.z=-1 that caused diagonal artefacts.
      (fp_data.doors || []).forEach(function(door) {
        var dW  = door.width || 0.9;
        var dH  = Math.min(ceilH * 0.86, 2.15);
        var ry  = -(door.rotation || 0) * Math.PI / 180;
        var fT  = 0.07;  // frame piece cross-section
        var fD  = 0.15;  // frame depth (matches wall)
        var pD  = 0.04;  // panel depth

        var frameMat = mWood(0x6B4A18);
        var panelMat = mStd(0xA07840, 0.58, 0.04);
        var knobMat  = mMetal(0xC8A830);

        var dg = new THREE.Group();
        dg.position.set(door.position.x, yOffset, door.position.y);
        dg.rotation.y = ry;
        group.add(dg);

        // Left jamb
        var lj = new THREE.Mesh(gBox(fT, dH, fD), frameMat);
        lj.position.set(-dW / 2 - fT / 2, dH / 2, 0);
        lj.castShadow = true; lj.userData = { type: 'door' }; dg.add(lj);

        // Right jamb
        var rj = new THREE.Mesh(gBox(fT, dH, fD), frameMat);
        rj.position.set(dW / 2 + fT / 2, dH / 2, 0);
        rj.castShadow = true; rj.userData = { type: 'door' }; dg.add(rj);

        // Lintel
        var ln = new THREE.Mesh(gBox(dW + fT * 2, fT, fD), frameMat);
        ln.position.set(0, dH + fT / 2, 0);
        ln.castShadow = true; ln.userData = { type: 'door' }; dg.add(ln);

        // Panel: gBox(pD, dH, dW) — X=thin, Z=door-width going into room (+Z)
        // Hinge at left edge (-dW/2 in local X), panel centre at (-dW/2, dH/2, dW/2)
        var pan = new THREE.Mesh(gBox(pD, dH - 0.02, dW - 0.015), panelMat);
        pan.position.set(-dW / 2, dH / 2, dW / 2);
        pan.castShadow = true;
        pan.receiveShadow = true;
        pan.userData = { type: 'door' };
        dg.add(pan);

        // Knob: on latch-end face (pan local Z = +(dW-0.015)/2), 9cm from end, 1.05m up
        var kn = new THREE.Mesh(gSph(0.030, 8), knobMat);
        kn.position.set(pD / 2 + 0.018, 1.05 - dH / 2, (dW - 0.015) / 2 - 0.09);
        kn.userData = { type: 'furniture' };
        pan.add(kn);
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
        el.style.color = ld.color || '';
        el.textContent = ld.text;
        labels.appendChild(el);
      });
    }

    // ── Apply settings ────────────────────────────────────────────────────────
    function applySettings() {
      modelGroup.traverse(function(obj) {
        var t = obj.userData.type;
        if (t === 'ceiling') { obj.visible = showCeiling && (obj.parent ? obj.parent.visible !== false : true); return; }
        if (!obj.isMesh) return;
        if (obj.material) {
          var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(function(m) {
            if ('wireframe' in m) m.wireframe = (t === 'furniture') ? false : wireframe;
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
