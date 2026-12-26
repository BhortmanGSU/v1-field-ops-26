const CAT_COLORS = {
  hard: "#38bdf8",
  ssmo: "#f59e0b",
  field: "#22c55e",
  specialty: "#f472b6"
};

function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

function buildConePath(cam) {
  const half = cam.fov / 2;
  const r = cam.range;
  const a1 = degToRad(cam.angle - half);
  const a2 = degToRad(cam.angle + half);
  const x1 = cam.x + r * Math.cos(a1);
  const y1 = cam.y + r * Math.sin(a1);
  const x2 = cam.x + r * Math.cos(a2);
  const y2 = cam.y + r * Math.sin(a2);
  return `M ${cam.x} ${cam.y} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
}

export function renderSimulatorView(container, data, state, onStateChange) {
  const { CAMERAS, SKYCAM_REELS, SHADING_SCENARIOS } = data;
  const {
    camFilter = "all",
    selectedCamShow = "2",
    showCones = true,
    showSkyCam = true,
    showFiber = true,
    scenarioId = "closed-led",
    irisOffset = 0,
    blackOffset = 0
  } = state;

  const filteredCams = CAMERAS.filter((c) => {
    if (camFilter === "all") return true;
    if (camFilter === "tnt") return c.tntShare;
    if (camFilter === "dvsport") return Boolean(c.dvSport);
    return c.category === camFilter;
  });

  const activeCam = CAMERAS.find((c) => c.show === selectedCamShow) || CAMERAS[1];
  const scenario = SHADING_SCENARIOS.find((s) => s.id === scenarioId) || SHADING_SCENARIOS[0];

  // Calculate live simulated waveform IRE values with user's interactive Iris & Black trim!
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const ireToY = (ire) => (145 - (ire / 100) * 125).toFixed(1);
  const buildScopeData = (irisVal, blkVal) => {
    const simBlack = clamp(scenario.scopeProfile.noiseFloor + blkVal, 0, 18);
    const simTurf = clamp(scenario.scopeProfile.turfIRE + irisVal * 6 + blkVal * 0.6, 5, 95);
    const simSkin = clamp(scenario.scopeProfile.skinIRE + irisVal * 7 + blkVal * 0.4, 10, 98);
    const simWhite = clamp(scenario.scopeProfile.whiteJerseyIRE + irisVal * 8, 20, 100);
    const simPeak = clamp(scenario.scopeProfile.highlightIRE + irisVal * 6, 35, 100);

    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const x = 44 + i * 8.6;
      let baseIRE = simTurf;
      if (i < 5 || i > 35) baseIRE = simBlack + 12 + (i % 3) * 4;
      else if (i >= 14 && i <= 20) baseIRE = simSkin + Math.sin(i * 1.4) * 6;
      else if (i >= 24 && i <= 29) baseIRE = simWhite + Math.cos(i * 1.7) * 5;
      else if (i === 10 || i === 32) baseIRE = simPeak;
      else baseIRE = simTurf + Math.sin(i * 0.9) * 5;
      pts.push(`${x.toFixed(1)},${ireToY(clamp(baseIRE, 0, 100))}`);
    }

    const brightness = clamp(
      1 + irisVal * 0.14 + (scenario.id === "rgbw-blackout" ? -0.38 : 0) + (scenario.id === "arrivals-ext" ? 0.15 : 0),
      0.35,
      1.65
    );
    const contrast = clamp(
      1.02 - blkVal * 0.04 + (scenario.id === "pyro-haze" ? -0.18 : 0) + (scenario.id === "open-sunset" ? 0.18 : 0),
      0.65,
      1.55
    );
    const saturate =
      scenario.id === "rgbw-blackout" ? 1.55 : scenario.id === "open-sunset" ? 1.25 : scenario.id === "pyro-haze" ? 0.85 : 1.05;
    const hueRot = scenario.id === "rgbw-blackout" ? -18 : scenario.id === "open-sunset" ? -6 : 0;

    return {
      simBlack,
      simTurf,
      simSkin,
      simWhite,
      simPeak,
      pointsStr: pts.join(" "),
      filterCss: `brightness(${brightness}) contrast(${contrast}) saturate(${saturate}) hue-rotate(${hueRot}deg)`
    };
  };

  const initialScope = buildScopeData(irisOffset, blackOffset);
  const { simBlack, simTurf, simSkin, simWhite, simPeak, pointsStr, filterCss } = initialScope;

  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Interactive State Farm Stadium Camera, Sightline &amp; Fiber Simulator</h2>
          <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">
            Oriented from the West Press Box / Loft Level looking East across the retractable natural grass field · Click any camera pin to inspect TX, GPO, Lens, SSMO &amp; V1 shading notes.
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <span class="chip cyan">● Hard (HDC-4300)</span>
          <span class="chip amber">● SSMO (HDC-5500)</span>
          <span class="chip green">● Field / HH / RF / Jib</span>
          <span class="chip" style="border-color:rgba(244,114,182,0.5);color:#f9a8d4;background:rgba(244,114,182,0.12);">● Specialty / Robo / Sky</span>
        </div>
      </div>

      <div class="sim-toolbar">
        ${[
          ["all", "All Cameras (24)"],
          ["hard", "Hard Cams"],
          ["ssmo", "SSMO (HDC-5500)"],
          ["field", "Field / HH / RF / Jib"],
          ["specialty", "Specialty / Sky / Pylons"],
          ["tnt", "Shared TO TNT (18)"],
          ["dvsport", "DVSport Inputs (10)"]
        ]
          .map(
            ([key, label]) =>
              `<button class="filter-pill ${camFilter === key ? "active" : ""}" data-filter="${key}">${label}</button>`
          )
          .join("")}
        <label style="margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--text-muted);cursor:pointer;">
          <input type="checkbox" id="toggleCones" ${showCones ? "checked" : ""} /> FOV Cones
        </label>
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--text-muted);cursor:pointer;">
          <input type="checkbox" id="toggleSkyCam" ${showSkyCam ? "checked" : ""} /> SkyCam Reels
        </label>
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--text-muted);cursor:pointer;">
          <input type="checkbox" id="toggleFiber" ${showFiber ? "checked" : ""} /> Perimeter Fiber Trunk
        </label>
      </div>

      <div style="margin-bottom:12px;">
        <label class="mono" style="font-size:11.5px;color:var(--text-muted);display:block;margin-bottom:5px;">JUMP TO ANY CAMERA (EASY MOBILE PICKER):</label>
        <select id="camQuickSelectTop" class="search-input" style="max-width:100%;">
          ${CAMERAS.map(
            (c) => `<option value="${c.show}" ${c.show === activeCam.show ? "selected" : ""}>Show #${c.show} — ${c.name} (${c.tx} · ${c.cabling})</option>`
          ).join("")}
        </select>
      </div>

      <div class="sim-layout">
        <div class="stadium-svg-wrap">
          <div class="pan-hint">← Swipe stadium map sideways to pan · Tap any pin →</div>
          <svg class="stadium-svg pan-wide" viewBox="0 0 1000 620" role="img" aria-label="Interactive State Farm Stadium broadcast camera layout">
            <defs>
              <linearGradient id="turfGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#14532d" />
                <stop offset="50%" stop-color="#166534" />
                <stop offset="100%" stop-color="#14532d" />
              </linearGradient>
              <pattern id="yardStripes" width="46.66" height="250" patternUnits="userSpaceOnUse">
                <rect width="23.33" height="250" fill="rgba(255,255,255,0.035)" />
              </pattern>
            </defs>

            <!-- Stadium Outer Shell (Barrel Cactus Oval) -->
            <rect x="35" y="24" width="930" height="572" rx="185" fill="#0d1524" stroke="#2a3c58" stroke-width="2.5" />
            <rect x="78" y="60" width="844" height="500" rx="145" fill="#111b2e" stroke="#22324a" stroke-width="1.5" />
            <rect x="148" y="128" width="704" height="364" rx="75" fill="#0b1320" stroke="#1e2d44" stroke-width="1.5" />

            <!-- Retractable Field Tray Rail Indicator (South / Right Portal) -->
            <g opacity="0.85">
              <rect x="784" y="220" width="170" height="180" rx="8" fill="rgba(245,158,11,0.06)" stroke="rgba(245,158,11,0.35)" stroke-dasharray="5 4" />
              <line x1="785" y1="255" x2="948" y2="255" stroke="rgba(245,158,11,0.3)" stroke-width="1.5" />
              <line x1="785" y1="310" x2="948" y2="310" stroke="rgba(245,158,11,0.3)" stroke-width="1.5" />
              <line x1="785" y1="365" x2="948" y2="365" stroke="rgba(245,158,11,0.3)" stroke-width="1.5" />
              <text x="875" y="420" text-anchor="middle" fill="#fcd34d" font-size="10" font-family="monospace">SOUTH FIELD TRAY PORTAL</text>
              <text x="875" y="433" text-anchor="middle" fill="#94a3b8" font-size="9" font-family="monospace">-> TV COMPOUND (N 95th St)</text>
            </g>

            <!-- North End Zone Daktronics 30'x117' HDR Board -->
            <rect x="52" y="210" width="22" height="200" rx="4" fill="#0ea5e9" opacity="0.85" />
            <text x="44" y="310" text-anchor="middle" transform="rotate(-90 44 310)" fill="#bae6fd" font-size="10" font-family="monospace" font-weight="700">NORTH DAKTRONICS 30'×117' HDR BOARD</text>

            <!-- Compass & Seating Labels -->
            <text x="500" y="46" text-anchor="middle" fill="#f87171" font-size="11.5" font-family="monospace" font-weight="700">EAST / FARSIDE · UTAH HOME BENCH &amp; STUDENTS (Sec 437 / 450)</text>
            <text x="500" y="588" text-anchor="middle" fill="#fb923c" font-size="11.5" font-family="monospace" font-weight="700">WEST / NEARSIDE · PRESS BOX / LOFT BOOTH · MIAMI VISITOR BENCH (Top of Sec 412)</text>

            <!-- Band & Tunnel Markers -->
            <rect x="752" y="128" width="84" height="20" rx="4" fill="rgba(204,0,0,0.28)" stroke="#ef4444" />
            <text x="794" y="142" text-anchor="middle" fill="#fecaca" font-size="9.5" font-family="monospace">UT BAND 138</text>

            <rect x="752" y="472" width="88" height="20" rx="4" fill="rgba(244,115,33,0.28)" stroke="#f97316" />
            <text x="796" y="486" text-anchor="middle" fill="#fed7aa" font-size="9.5" font-family="monospace">MIA BAND 142</text>

            <rect x="195" y="444" width="96" height="18" rx="4" fill="rgba(204,0,0,0.22)" stroke="rgba(239,68,68,0.6)" />
            <text x="243" y="456" text-anchor="middle" fill="#fca5a5" font-size="9" font-family="monospace">UTAH NEAR L TUN</text>

            <rect x="690" y="444" width="98" height="18" rx="4" fill="rgba(244,115,33,0.22)" stroke="rgba(249,115,22,0.6)" />
            <text x="739" y="456" text-anchor="middle" fill="#fdba74" font-size="9" font-family="monospace">MIA NEAR R TUN</text>

            <!-- Playing Field -->
            <rect x="220" y="185" width="560" height="250" fill="url(#turfGrad)" stroke="#e2e8f0" stroke-width="2" />
            <rect x="267" y="185" width="466" height="250" fill="url(#yardStripes)" />
            <!-- End Zones -->
            <rect x="220" y="185" width="47" height="250" fill="rgba(244,115,33,0.72)" stroke="#e2e8f0" stroke-width="1.5" />
            <text x="244" y="310" text-anchor="middle" transform="rotate(-90 244 310)" fill="#ffffff" font-size="16" font-weight="800" letter-spacing="4">MIAMI</text>
            <rect x="733" y="185" width="47" height="250" fill="rgba(185,28,28,0.78)" stroke="#e2e8f0" stroke-width="1.5" />
            <text x="757" y="310" text-anchor="middle" transform="rotate(90 757 310)" fill="#ffffff" font-size="16" font-weight="800" letter-spacing="4">UTAH</text>

            <!-- Yard Lines (every 10 yds = 46.66px) -->
            ${[10, 20, 30, 40, 50, 40, 30, 20, 10]
              .map((yd, idx) => {
                const lx = (267 + (idx + 1) * 46.66).toFixed(1);
                return `
                  <line x1="${lx}" y1="185" x2="${lx}" y2="435" stroke="rgba(255,255,255,0.42)" stroke-width="${yd === 50 ? 2 : 1}" />
                  <text x="${lx}" y="205" text-anchor="middle" fill="rgba(255,255,255,0.68)" font-size="10" font-family="monospace">${yd}</text>
                  <text x="${lx}" y="426" text-anchor="middle" fill="rgba(255,255,255,0.68)" font-size="10" font-family="monospace">${yd}</text>
                `;
              })
              .join("")}
            <circle cx="500" cy="310" r="24" fill="rgba(245,158,11,0.18)" stroke="rgba(255,255,255,0.45)" stroke-width="1.2" />
            <text x="500" y="313" text-anchor="middle" fill="#fef3c7" font-size="9" font-family="monospace" font-weight="700">FIESTA</text>

            <!-- Perimeter Fiber / SMPTE Trunk Overlay (No under-field conduit due to tray!) -->
            ${
              showFiber
                ? `<g opacity="0.72">
                    <path d="M 920 465 L 800 465 L 800 452 L 200 452 L 200 166 L 800 166 L 800 220" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="6 4" />
                    <path d="M 800 465 L 800 545 L 250 545" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="4 4" />
                    <text x="500" y="159" text-anchor="middle" fill="#7dd3fc" font-size="9.5" font-family="monospace">PERIMETER SMPTE / SM FIBER PATH (NO UNDER-FIELD CONDUIT — MOVABLE FIELD TRAY)</text>
                   </g>`
                : ""
            }

            <!-- SkyCam 4-Point Winch Reels & Cables -->
            ${
              showSkyCam
                ? `<g>
                    ${SKYCAM_REELS.map(
                      (r) => `
                        <line x1="${r.x}" y1="${r.y}" x2="470" y2="310" stroke="rgba(244,114,182,0.45)" stroke-width="1.3" stroke-dasharray="4 3" />
                        <rect x="${r.x - 28}" y="${r.y - 10}" width="56" height="20" rx="4" fill="#291224" stroke="#f472b6" stroke-width="1.2" />
                        <text x="${r.x}" y="${r.y + 3}" text-anchor="middle" fill="#fbcfe8" font-size="9" font-family="monospace" font-weight="700">${r.id}</text>
                        <text x="${r.x}" y="${r.y + 21}" text-anchor="middle" fill="#f9a8d4" font-size="8.5" font-family="monospace">${r.section}</text>
                      `
                    ).join("")}
                   </g>`
                : ""
            }

            <!-- Camera FOV Cones -->
            ${
              showCones
                ? filteredCams
                    .map((cam) => {
                      const col = CAT_COLORS[cam.category] || "#38bdf8";
                      const isSel = cam.show === activeCam.show;
                      return `<path d="${buildConePath(cam)}" fill="${col}" fill-opacity="${isSel ? 0.28 : 0.08}" stroke="${col}" stroke-opacity="${isSel ? 0.7 : 0.2}" stroke-width="${isSel ? 1.5 : 0.8}" pointer-events="none" />`;
                    })
                    .join("")
                : ""
            }

            <!-- Interactive Camera Pins -->
            ${filteredCams
              .map((cam) => {
                const col = CAT_COLORS[cam.category] || "#38bdf8";
                const isSel = cam.show === activeCam.show;
                const label = cam.show.length > 3 ? cam.show.slice(0, 4) : cam.show;
                return `
                  <g class="cam-pin ${isSel ? "selected" : ""}" data-cam="${cam.show}">
                    <circle class="pin-ring" cx="${cam.x}" cy="${cam.y}" r="${isSel ? 19 : 15}" fill="none" stroke="${col}" stroke-opacity="${isSel ? 1 : 0.35}" stroke-width="${isSel ? 2.5 : 1}" />
                    <circle class="pin-circle" cx="${cam.x}" cy="${cam.y}" r="13" fill="#090d14" stroke="${col}" stroke-width="2.2" />
                    <text x="${cam.x}" y="${cam.y + 3.5}" text-anchor="middle" fill="#ffffff" font-size="${label.length > 2 ? 8.5 : 10}" font-family="monospace" font-weight="800">${label}</text>
                    ${cam.tntShare ? `<circle cx="${cam.x + 10}" cy="${cam.y - 10}" r="4" fill="#ef4444" stroke="#090d14" stroke-width="1" />` : ""}
                  </g>
                `;
              })
              .join("")}
          </svg>
          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:8px 6px 2px;font-size:11px;color:var(--text-muted);font-family:var(--font-mono);">
            <span>Red dot on pin = Shared TO TNT (SS22)</span>
            <span>SkyCam Ops: Near High 50 (Top of Sec 412) · Field Tray Rolls Out South</span>
          </div>
        </div>

        <div class="inspector-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span class="chip ${activeCam.category === "ssmo" ? "amber" : activeCam.category === "field" ? "green" : activeCam.category === "hard" ? "cyan" : ""}">
              SHOW #${activeCam.show} · ${activeCam.tx}
            </span>
            <span class="mono" style="font-size:11.5px;color:var(--text-muted);">Shader: <strong style="color:var(--text);">${activeCam.shader}</strong></span>
          </div>
          <h3 style="margin:10px 0 4px;font-size:17px;">${activeCam.name}</h3>
          <div style="font-size:12.5px;color:var(--text-muted);">${activeCam.location}</div>

          <div class="spec-kv">
            <div class="spec-k">Camera Model</div><div class="spec-v">${activeCam.model}</div>
            <div class="spec-k">Lens / Mount</div><div class="spec-v">${activeCam.lens} · ${activeCam.mount}</div>
            <div class="spec-k">Operator</div><div class="spec-v">${activeCam.operator}</div>
            <div class="spec-k">Cabling</div><div class="spec-v mono">${activeCam.cabling}</div>
            <div class="spec-k">Svc / GPO</div><div class="spec-v mono">Svc ${activeCam.svc} · ${activeCam.gpo || "No Tally"}</div>
            <div class="spec-k">Uplink B/U</div><div class="spec-v mono">${activeCam.uplink || "Fiber Only"}</div>
            <div class="spec-k">SSMO Enc</div><div class="spec-v mono">${activeCam.ssmoEncoder || "—"}</div>
            <div class="spec-k">TNT Share</div><div class="spec-v">${activeCam.tntShare ? '<span class="chip red" style="padding:2px 7px;">YES -> TNT SS22</span>' : "ESPN Only"}</div>
            <div class="spec-k">DVSport</div><div class="spec-v mono">${activeCam.dvSport || "—"}</div>
          </div>

          <div class="alert-action" style="margin-top:8px;">
            <strong style="display:block;margin-bottom:3px;font-size:11.5px;font-family:var(--font-mono);color:#7dd3fc;">V1 / V2 SHADING &amp; OPS NOTE</strong>
            ${activeCam.notes}
          </div>

          <div style="margin-top:12px;">
            <label style="font-size:11px;font-family:var(--font-mono);color:var(--text-muted);display:block;margin-bottom:5px;">QUICK JUMP CAMERA:</label>
            <select id="camQuickSelect" class="search-input" style="max-width:100%;">
              ${CAMERAS.map(
                (c) => `<option value="${c.show}" ${c.show === activeCam.show ? "selected" : ""}>Show #${c.show} — ${c.name} (${c.tx})</option>`
              ).join("")}
            </select>
          </div>
        </div>
      </div>
    </div>

    <!-- Interactive HDR Lighting & Waveform Scope Simulator -->
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">State Farm Stadium HDR Shading &amp; Lighting Scenario Simulator</h2>
          <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">
            Simulate real Dec 30 bowl lighting transitions (5600K Ephesus LEDs, sunset roof split, 7a/8a exterior bus arrivals, RGBW blackouts &amp; pyro smoke) and test RCP Iris / Master Black trims on a live HLG waveform.
          </div>
        </div>
        <span class="chip amber">${scenario.badge}</span>
      </div>

      <div class="scenario-tabs">
        ${SHADING_SCENARIOS.map(
          (s) => `<button class="filter-pill ${s.id === scenario.id ? "active" : ""}" data-scenario="${s.id}">${s.name}</button>`
        ).join("")}
      </div>

      <div class="scenario-grid">
        <div class="scope-box">
          <div class="preview-frame" style="background:${scenario.bgGradient};">
            <img id="simPreviewImg" src="assets/stadium-interior.jpg" alt="Simulated State Farm Stadium camera monitor view"
                 style="filter:${filterCss};" />
            <div style="position:absolute;inset:0;background:${scenario.overlayColor};pointer-events:none;"></div>
            <div class="preview-hud">
              <div style="display:flex;justify-content:space-between;">
                <span style="background:rgba(0,0,0,0.65);padding:2px 6px;border-radius:4px;">CAM 2 · 1080p59.94 HLG</span>
                <span style="background:rgba(239,68,68,0.85);padding:2px 6px;border-radius:4px;">PGM TALLY</span>
              </div>
              <div style="display:flex;justify-content:space-between;color:#e2e8f0;">
                <span style="background:rgba(0,0,0,0.65);padding:2px 6px;border-radius:4px;">${scenario.kelvin}</span>
                <span id="simHudTrim" style="background:rgba(0,0,0,0.65);padding:2px 6px;border-radius:4px;">IRIS TRIM: ${irisOffset >= 0 ? "+" : ""}${irisOffset.toFixed(1)} st · BLK: ${blackOffset >= 0 ? "+" : ""}${blackOffset.toFixed(1)}%</span>
              </div>
            </div>
          </div>

          <!-- Interactive RCP Sliders -->
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
            <div>
              <div style="display:flex;justify-content:space-between;font-size:11.5px;font-family:var(--font-mono);color:var(--text-muted);margin-bottom:4px;">
                <span>RCP IRIS TRIM</span><strong id="irisValLabel" style="color:var(--signal-cyan);">${irisOffset >= 0 ? "+" : ""}${irisOffset.toFixed(1)} stops</strong>
              </div>
              <input type="range" id="irisSlider" min="-2" max="2" step="0.2" value="${irisOffset}" style="width:100%;accent-color:#38bdf8;" />
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;font-size:11.5px;font-family:var(--font-mono);color:var(--text-muted);margin-bottom:4px;">
                <span>MASTER BLACK</span><strong id="blackValLabel" style="color:var(--signal-amber);">${blackOffset >= 0 ? "+" : ""}${blackOffset.toFixed(1)}%</strong>
              </div>
              <input type="range" id="blackSlider" min="-6" max="6" step="0.5" value="${blackOffset}" style="width:100%;accent-color:#f59e0b;" />
            </div>
          </div>

          <!-- Simulated HLG Waveform Monitor -->
          <svg viewBox="0 0 410 165" style="width:100%;height:auto;background:#03060c;border-radius:8px;border:1px solid #1e293b;">
            ${[100, 75, 50, 25, 0]
              .map((ire) => {
                const y = ireToY(ire);
                const isRef = ire === 75;
                return `
                  <line x1="40" y1="${y}" x2="395" y2="${y}" stroke="${isRef ? "#f59e0b" : "#1e293b"}" stroke-width="${isRef ? 1.2 : 1}" stroke-dasharray="${isRef ? "4 3" : ""}" />
                  <text x="34" y="${Number(y) + 3}" text-anchor="end" fill="${isRef ? "#fcd34d" : "#64748b"}" font-size="9" font-family="monospace">${ire}%</text>
                `;
              })
              .join("")}
            <text x="394" y="${Number(ireToY(75)) - 4}" text-anchor="end" fill="#fcd34d" font-size="8.5" font-family="monospace">75% HLG REF WHITE (~203 nits)</text>
            <polyline id="wfMain" points="${pointsStr}" fill="none" stroke="#22c55e" stroke-width="2.2" />
            <polyline id="wfGlow" points="${pointsStr}" fill="none" stroke="#86efac" stroke-width="0.9" opacity="0.7" />
            <!-- Floor indicator -->
            <line id="wfFloor" x1="40" y1="${ireToY(simBlack)}" x2="395" y2="${ireToY(simBlack)}" stroke="#38bdf8" stroke-width="1" stroke-dasharray="2 3" opacity="0.75" />
            <text id="wfTelemetry" x="46" y="159" fill="#94a3b8" font-size="9" font-family="monospace">BLK ${simBlack.toFixed(0)}% · TURF ${simTurf.toFixed(0)}% · SKIN ${simSkin.toFixed(0)}% · WHT ${simWhite.toFixed(0)}% · PEAK ${simPeak.toFixed(0)}%</text>
          </svg>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="background:var(--bg-elev);border:1px solid var(--border);border-radius:var(--radius-sm);padding:13px;">
            <div class="mono" style="font-size:11px;color:var(--signal-cyan);margin-bottom:6px;">ENVIRONMENT TELEMETRY · ${scenario.timeWindow}</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12.5px;">
              <div><span style="color:var(--text-muted);display:block;font-size:11px;">Color Temp</span><strong>${scenario.kelvin}</strong></div>
              <div><span style="color:var(--text-muted);display:block;font-size:11px;">Illuminance</span><strong>${scenario.footcandles}</strong></div>
              <div><span style="color:var(--text-muted);display:block;font-size:11px;">Scene Dynamic Range</span><strong>${scenario.dynamicRange}</strong></div>
              <div><span style="color:var(--text-muted);display:block;font-size:11px;">HDR Clip Status</span><strong id="hdrClipStatus" style="color:${simPeak >= 98 ? "#f87171" : "#86efac"};">${simPeak >= 98 ? "SPECULAR PEAK NEAR CLIP" : "CLEAN HEADROOM"}</strong></div>
            </div>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>Parameter</th><th>Sony HDC-4300 (1x)</th><th>Sony HDC-5500 (SSMO)</th></tr>
              </thead>
              <tbody class="mono">
                <tr><td>Iris Target</td><td>${scenario.hdc4300.iris}</td><td>${scenario.hdc5500.iris}</td></tr>
                <tr><td>Gain</td><td>${scenario.hdc4300.gain}</td><td>${scenario.hdc5500.gain}</td></tr>
                <tr><td>ND Filter</td><td>${scenario.hdc4300.nd}</td><td>${scenario.hdc5500.nd}</td></tr>
                <tr><td>Shutter</td><td>${scenario.hdc4300.shutter}</td><td>${scenario.hdc5500.shutter}</td></tr>
                <tr><td>Master Black</td><td>${scenario.hdc4300.black}</td><td>${scenario.hdc5500.black}</td></tr>
                <tr><td>EOTF / Knee</td><td>${scenario.hdc4300.knee}</td><td>${scenario.hdc5500.knee}</td></tr>
              </tbody>
            </table>
          </div>

          <div style="background:rgba(56,189,248,0.07);border:1px solid rgba(56,189,248,0.22);border-radius:var(--radius-sm);padding:12px;">
            <div class="mono" style="font-size:11px;color:#7dd3fc;margin-bottom:6px;font-weight:700;">V1 ACTIONABLE GUIDANCE</div>
            <ul style="margin:0;padding-left:18px;font-size:12.5px;color:#dbeafe;display:flex;flex-direction:column;gap:6px;">
              ${scenario.guidance.map((g) => `<li>${g}</li>`).join("")}
            </ul>
          </div>
        </div>
      </div>
    </div>
  `;

  // Bind interactive controls
  container.querySelectorAll("[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => onStateChange({ camFilter: btn.dataset.filter }));
  });
  container.querySelectorAll(".cam-pin").forEach((pin) => {
    pin.addEventListener("click", () => onStateChange({ selectedCamShow: pin.dataset.cam }));
  });
  const selTop = container.querySelector("#camQuickSelectTop");
  if (selTop) selTop.addEventListener("change", (e) => onStateChange({ selectedCamShow: e.target.value }));
  const sel = container.querySelector("#camQuickSelect");
  if (sel) sel.addEventListener("change", (e) => onStateChange({ selectedCamShow: e.target.value }));

  const toggleCones = container.querySelector("#toggleCones");
  if (toggleCones) toggleCones.addEventListener("change", (e) => onStateChange({ showCones: e.target.checked }));
  const toggleSkyCam = container.querySelector("#toggleSkyCam");
  if (toggleSkyCam) toggleSkyCam.addEventListener("change", (e) => onStateChange({ showSkyCam: e.target.checked }));
  const toggleFiber = container.querySelector("#toggleFiber");
  if (toggleFiber) toggleFiber.addEventListener("change", (e) => onStateChange({ showFiber: e.target.checked }));

  container.querySelectorAll("[data-scenario]").forEach((btn) => {
    btn.addEventListener("click", () =>
      onStateChange({ scenarioId: btn.dataset.scenario, irisOffset: 0, blackOffset: 0 })
    );
  });

  const irisSlider = container.querySelector("#irisSlider");
  const blackSlider = container.querySelector("#blackSlider");

  const updateScopeInPlace = () => {
    const iVal = irisSlider ? parseFloat(irisSlider.value) : 0;
    const bVal = blackSlider ? parseFloat(blackSlider.value) : 0;
    state.irisOffset = iVal;
    state.blackOffset = bVal;
    const s = buildScopeData(iVal, bVal);

    const img = container.querySelector("#simPreviewImg");
    if (img) img.style.filter = s.filterCss;

    const hud = container.querySelector("#simHudTrim");
    if (hud) hud.textContent = `IRIS TRIM: ${iVal >= 0 ? "+" : ""}${iVal.toFixed(1)} st · BLK: ${bVal >= 0 ? "+" : ""}${bVal.toFixed(1)}%`;

    const iLab = container.querySelector("#irisValLabel");
    if (iLab) iLab.textContent = `${iVal >= 0 ? "+" : ""}${iVal.toFixed(1)} stops`;
    const bLab = container.querySelector("#blackValLabel");
    if (bLab) bLab.textContent = `${bVal >= 0 ? "+" : ""}${bVal.toFixed(1)}%`;

    const wfMain = container.querySelector("#wfMain");
    const wfGlow = container.querySelector("#wfGlow");
    if (wfMain) wfMain.setAttribute("points", s.pointsStr);
    if (wfGlow) wfGlow.setAttribute("points", s.pointsStr);

    const floor = container.querySelector("#wfFloor");
    if (floor) {
      const fy = ireToY(s.simBlack);
      floor.setAttribute("y1", fy);
      floor.setAttribute("y2", fy);
    }

    const tel = container.querySelector("#wfTelemetry");
    if (tel) {
      tel.textContent = `BLK ${s.simBlack.toFixed(0)}% · TURF ${s.simTurf.toFixed(0)}% · SKIN ${s.simSkin.toFixed(0)}% · WHT ${s.simWhite.toFixed(0)}% · PEAK ${s.simPeak.toFixed(0)}%`;
    }

    const clip = container.querySelector("#hdrClipStatus");
    if (clip) {
      clip.textContent = s.simPeak >= 98 ? "SPECULAR PEAK NEAR CLIP" : "CLEAN HEADROOM";
      clip.style.color = s.simPeak >= 98 ? "#f87171" : "#86efac";
    }
  };

  if (irisSlider) irisSlider.addEventListener("input", updateScopeInPlace);
  if (blackSlider) blackSlider.addEventListener("input", updateScopeInPlace);
}
