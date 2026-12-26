import { renderSimulatorView } from "./simulator.js";
import { renderWorkbenchView } from "./workbench.js";

const STORAGE_KEY = "v1_field_ops_state_v2";
const UNLOCK_KEY = "v1_field_ops_unlocked_v6";

let DATA = null;

function loadSavedState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveState(partial) {
  try {
    const next = { ...loadSavedState(), ...partial };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function decryptEnvelope(envelope, rawPin) {
  const normalized = rawPin.trim().toUpperCase();
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(normalized),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );
  const aesKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: b64ToBytes(envelope.salt),
      iterations: envelope.iter,
      hash: "SHA-256"
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b64ToBytes(envelope.iv) },
    aesKey,
    b64ToBytes(envelope.ct)
  );
  return JSON.parse(new TextDecoder().decode(plainBuf));
}

const saved = loadSavedState();

const appState = {
  tab: "overview",
  resolvedAlerts: saved.resolvedAlerts || {},
  checkedTasks: saved.checkedTasks || {},
  sim: {
    camFilter: "all",
    selectedCamShow: "2",
    showCones: true,
    showSkyCam: true,
    showFiber: true,
    scenarioId: "closed-led",
    irisOffset: 0,
    blackOffset: 0
  },
  txQuery: "",
  txFilter: "all",
  smpteFilter: "all",
  jbtNotes: saved.jbtNotes || {},
  workbench: {
    group: "all",
    query: "",
    expandedId: undefined,
    expandAll: false,
    showAddForm: false,
    entries: saved.wbEntries || {},
    customChains: saved.wbCustomChains || [],
    photos: saved.wbPhotos || []
  },
  scheduleDay: "wed",
  scheduleTz: "MT",
  scheduleVideoOnly: false,
  contactQuery: ""
};

const TABS = [
  { id: "overview", icon: "◉", label: "Overview & Alerts" },
  { id: "workbench", icon: "⟁", label: "I/O & Signal Flow" },
  { id: "simulator", icon: "◎", label: "Venue & Shading Sim" },
  { id: "truck", icon: "▣", label: "Truck & Gear" },
  { id: "venue", icon: "◈", label: "Venue Infrastructure" },
  { id: "signals", icon: "⇄", label: "TX / RX & Reference" },
  { id: "playbook", icon: "✓", label: "V1 HDR Playbook" },
  { id: "schedule", icon: "◷", label: "Ops Schedule" },
  { id: "contacts", icon: "☎", label: "Crew, Comms & EAP" }
];

function openLightbox(src, caption) {
  const lb = document.getElementById("lightbox");
  document.getElementById("lightboxImg").src = src;
  document.getElementById("lightboxCaption").textContent = caption;
  lb.classList.add("open");
}

window.openLightbox = openLightbox;

function hydrateShellMeta() {
  const { EVENT_META } = DATA;
  document.title = `${EVENT_META.title} · V1 Field Ops`;
  const bt = document.getElementById("brandTitle");
  const bs = document.getElementById("brandSub");
  const sf = document.getElementById("sidebarMeta");
  const tm = document.getElementById("topbarMeta");
  if (bt) bt.textContent = EVENT_META.title.toUpperCase();
  if (bs) bs.textContent = "GCV PEACOCK · REMI PRO";
  if (sf) {
    sf.innerHTML = `${EVENT_META.venue.name}<br/>Air: Dec 30 · ${EVENT_META.airtimeMT} / ${EVENT_META.airtimeET}<br/>PCR: ${DATA.VENUE_HIGHLIGHTS.pcrRoom}`;
  }
  if (tm) {
    tm.innerHTML = `
      <span class="chip red"><span class="pulse-dot red"></span> MIAMI @ UTAH</span>
      <span class="chip cyan">PEACOCK A/B + B2</span>
      <span class="chip amber">1080p59.94 HDR</span>
    `;
  }
}

function renderOverview(el) {
  const { EVENT_META, V1_ALERTS, VIDEO_SEAT_SPLIT } = DATA;
  const openCount = V1_ALERTS.filter((a) => !appState.resolvedAlerts[a.id]).length;
  el.innerHTML = `
    <div class="hero">
      <img class="hero-bg" src="assets/stadium-interior.jpg" alt="Stadium broadcast view" />
      <span class="hero-caption">AI-Generated Broadcast Visual Reference · West 50 YL Loft Perspective</span>
      <div class="hero-inner">
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
          <span class="chip red"><span class="pulse-dot red"></span> CFP QUARTERFINAL</span>
          <span class="chip cyan">GCV PEACOCKONE A/B + B2</span>
          <span class="chip amber">1080p 59.94 HDR (TX) · SDR (RX)</span>
        </div>
        <h1>${EVENT_META.title} — Video Engineer Field Guide</h1>
        <p class="hero-sub">${EVENT_META.subtitle} · ${EVENT_META.dateDisplay} · ${EVENT_META.airtimeMT} (${EVENT_META.airtimeET}) · ${EVENT_META.network}</p>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Mobile Production Unit</div>
        <div class="kpi-value" style="color:var(--signal-cyan);">Peacock A/B + B2</div>
        <div class="kpi-note">Game Creek Video · 4 Video Seats (V1 + 3× V2)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Camera Complement</div>
        <div class="kpi-value">11× 4300 · 6× 5500</div>
        <div class="kpi-note">+ SkyCam, SDF, Robos, Pylons, Aerial, BMR</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">REMI Transport</div>
        <div class="kpi-value" style="color:var(--signal-amber);">30 TX · 5 RX</div>
        <div class="kpi-note">AppearTV HEVC (Switch/Lumen) + 10 C-Band B/U</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Compound Partner</div>
        <div class="kpi-value" style="color:#fca5a5;">TNT · SS22/ST22</div>
        <div class="kpi-note">18 Cams + Cam 5 SSMO Phases + Live Cam Swing</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Venue &amp; Lighting</div>
        <div class="kpi-value" style="color:#86efac;">5600K Ephesus</div>
        <div class="kpi-note">Retractable Roof &amp; Grass Tray · FX &amp; Pyro: YES</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Critical Survey Discrepancies &amp; V1 Pre-ESU Action Items</h2>
          <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">
            Cross-checked across the full 21-page survey. Check off items as you verify them on site (saved offline on this device).
          </div>
        </div>
        <span class="chip ${openCount > 0 ? "red" : "green"}">${openCount} / ${V1_ALERTS.length} OPEN</span>
      </div>
      <div class="alert-list">
        ${V1_ALERTS.map((a) => {
          const done = Boolean(appState.resolvedAlerts[a.id]);
          return `
            <div class="alert-item ${a.severity} ${done ? "resolved" : ""}">
              <input type="checkbox" data-alert="${a.id}" ${done ? "checked" : ""} aria-label="Mark resolved" />
              <div>
                <div class="alert-head">
                  <span class="chip ${a.severity === "critical" ? "red" : a.severity === "high" ? "amber" : "cyan"}" style="font-size:10px;padding:2px 7px;">${a.severity.toUpperCase()}</span>
                  <span class="alert-title">${a.title}</span>
                  <span class="mono" style="font-size:11px;color:var(--text-muted);margin-left:auto;">${a.source}</span>
                </div>
                <div class="alert-detail">${a.detail}</div>
                <div class="alert-action"><strong>V1 Action:</strong> ${a.action}</div>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Recommended 4-Seat Video Room Split (Peacock A: V1, V2, V2, V2)</h2>
          <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">
            Mapped to the Peacock A Seating Chart (p.19) and the 30-path HDR REMI workload.
          </div>
        </div>
      </div>
      <div class="grid-2">
        ${VIDEO_SEAT_SPLIT.map(
          (s, idx) => `
          <div style="background:var(--bg-elev);border:1px solid var(--border);border-radius:var(--radius-sm);padding:14px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
              <strong style="font-size:14.5px;color:${idx === 0 ? "var(--signal-cyan)" : idx === 1 ? "var(--signal-amber)" : idx === 2 ? "var(--tally-green)" : "#f9a8d4"};">${s.seat}</strong>
              <span class="mono" style="font-size:11px;color:var(--text-muted);">${s.role}</span>
            </div>
            <div class="mono" style="font-size:11.5px;background:#090d14;padding:6px 9px;border-radius:6px;border:1px solid var(--border);margin-bottom:8px;color:#e2e8f0;">
              ${s.cameras}
            </div>
            <div style="font-size:12.5px;color:#cbd5e1;">${s.focus}</div>
          </div>
        `
        ).join("")}
      </div>
    </div>
  `;

  el.querySelectorAll("[data-alert]").forEach((cb) => {
    cb.addEventListener("change", (e) => {
      appState.resolvedAlerts[e.target.dataset.alert] = e.target.checked;
      saveState({ resolvedAlerts: appState.resolvedAlerts });
      render();
    });
  });
}

function renderTruck(el) {
  const { TRUCK_UNITS, POWER_LOADS, BOOTH_MONITORS, VENUE_HIGHLIGHTS, TRUCK_IO_BAYS } = DATA;
  el.innerHTML = `
    <div class="hero" style="min-height:220px;">
      <img class="hero-bg" src="assets/truck-shading-bay.jpg" alt="4-seat video shading bay" />
      <span class="hero-caption">AI-Generated Visual Reference · 4-Seat HDR Video Shading Bay (V1 + 3× V2)</span>
      <div class="hero-inner">
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
          <span class="chip cyan">GAME CREEK VIDEO · PEACOCKONE</span>
          <span class="chip amber">A-UNIT (64'×24') · B-UNIT (72'×19') · B2 (72'×19')</span>
        </div>
        <h1>Mobile Production Units &amp; Hardware Manifest</h1>
        <p class="hero-sub">GCV Peacock A/B + B2 Support Unit · Powered via CES Power 400A UPS · Compound Partner: NEP Supershooter 22 (TNT)</p>
      </div>
    </div>

    <div class="grid-2">
      ${TRUCK_UNITS.map(
        (u) => `
        <div class="card" style="margin-bottom:0;">
          <div class="card-header" style="margin-bottom:10px;">
            <div>
              <h3 class="card-title">${u.unit}</h3>
              <div style="font-size:12px;color:var(--text-muted);">${u.owner} · ${u.dimensions}</div>
            </div>
            <span class="chip cyan" style="font-size:10.5px;">${u.verifiedStatus}</span>
          </div>
          <p style="font-size:12.5px;color:#cbd5e1;margin:0 0 10px;">${u.role}</p>
          <div class="mono" style="font-size:11.5px;background:var(--bg-elev);padding:7px 10px;border-radius:6px;border:1px solid var(--border);margin-bottom:12px;color:#fcd34d;">
            ⚡ ${u.power}
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${u.equipment
              .map(
                (eq) => `
              <div style="background:var(--bg-elev);border:1px solid var(--border);border-radius:6px;padding:9px 11px;">
                <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:3px;">
                  <strong style="font-size:12.5px;color:#e2e8f0;">${eq.system}</strong>
                  <span class="mono" style="font-size:10px;color:var(--signal-cyan);">${eq.tag}</span>
                </div>
                <div style="font-size:12px;color:var(--text-muted);">${eq.spec}</div>
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      `
      ).join("")}
    </div>

    <!-- Official Side-of-Truck Exterior I/O Bays & Router Crosspoints -->
    <div class="card" style="margin-top:16px;">
      <div class="card-header">
        <div>
          <h2 class="card-title">Side-of-Truck Exterior I/O Panels &amp; EQX Router Tailgate Map</h2>
          <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">${TRUCK_IO_BAYS.sourceNote}</div>
        </div>
        <span class="chip cyan">OFFICIAL GCV SPECS + SURVEY</span>
      </div>

      <!-- Exterior Side-of-Truck Visual Bay Diagram -->
      <div class="stadium-svg-wrap" style="margin-bottom:14px;">
        <div class="pan-hint">← Swipe diagram sideways to pan · Full text breakdown below →</div>
        <div class="mono" style="font-size:11px;color:#7dd3fc;padding:2px 6px 6px;">PEACOCK A-UNIT &amp; GCV B2 — EXTERIOR I/O SYSTEM SUMMARY</div>
        <svg class="pan-wide" viewBox="0 0 920 190" style="width:100%;height:auto;">
          <rect x="8" y="10" width="625" height="170" rx="8" fill="#0d1524" stroke="#38bdf8" stroke-width="2" />
          <text x="320" y="29" text-anchor="middle" fill="#7dd3fc" font-size="11.5" font-family="monospace" font-weight="800">PEACOCKONE A-UNIT EXTERIOR I/O BELLY / TAILGATE BAYS (53' EXPANDO)</text>

          <rect x="20" y="40" width="114" height="126" rx="5" fill="rgba(245,158,11,0.12)" stroke="#f59e0b" />
          <text x="77" y="59" text-anchor="middle" fill="#fcd34d" font-size="10" font-family="monospace" font-weight="700">SMPTE / CAM</text>
          <text x="77" y="78" text-anchor="middle" fill="#e2e8f0" font-size="9.5" font-family="monospace">23× LEMO 3K</text>
          <text x="77" y="95" text-anchor="middle" fill="#e2e8f0" font-size="9.5" font-family="monospace">23× SHEDs</text>
          <text x="77" y="114" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-family="monospace">18 Show SMPTE</text>
          <text x="77" y="128" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-family="monospace">+ 7a/8a Jumpers</text>
          <text x="77" y="152" text-anchor="middle" fill="#fcd34d" font-size="8.5" font-family="monospace">FRONT / ENG</text>

          <rect x="142" y="40" width="136" height="126" rx="5" fill="rgba(56,189,248,0.12)" stroke="#38bdf8" />
          <text x="210" y="59" text-anchor="middle" fill="#7dd3fc" font-size="10" font-family="monospace" font-weight="700">HD-SDI COAX (BNC)</text>
          <text x="210" y="79" text-anchor="middle" fill="#ffffff" font-size="9.5" font-family="monospace">IN: 187–222 (36)</text>
          <text x="210" y="97" text-anchor="middle" fill="#ffffff" font-size="9.5" font-family="monospace">OUT: 199–288 (90)</text>
          <text x="210" y="115" text-anchor="middle" fill="#bae6fd" font-size="9" font-family="monospace">HD/ANA: 291–342</text>
          <text x="210" y="135" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-family="monospace">Direct -> EQX 3G</text>
          <text x="210" y="152" text-anchor="middle" fill="#7dd3fc" font-size="8.5" font-family="monospace">TX / TNT / DVSPORT</text>

          <rect x="286" y="40" width="114" height="126" rx="5" fill="rgba(34,197,94,0.12)" stroke="#22c55e" />
          <text x="343" y="59" text-anchor="middle" fill="#86efac" font-size="10" font-family="monospace" font-weight="700">GCV T2T &amp; SM</text>
          <text x="343" y="79" text-anchor="middle" fill="#e2e8f0" font-size="9.5" font-family="monospace">T2T A↔B↔B2</text>
          <text x="343" y="97" text-anchor="middle" fill="#e2e8f0" font-size="9.5" font-family="monospace">TAC / ST / LC</text>
          <text x="343" y="115" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-family="monospace">Switch 1G EPL</text>
          <text x="343" y="129" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-family="monospace">Lumen 1G B/U</text>
          <text x="343" y="152" text-anchor="middle" fill="#86efac" font-size="8.5" font-family="monospace">SKY / SDF / ROBO</text>

          <rect x="408" y="40" width="118" height="126" rx="5" fill="rgba(239,68,68,0.12)" stroke="#ef4444" />
          <text x="467" y="59" text-anchor="middle" fill="#fca5a5" font-size="10" font-family="monospace" font-weight="700">AUDIO / COMMS</text>
          <text x="467" y="78" text-anchor="middle" fill="#e2e8f0" font-size="9" font-family="monospace">Hydra2 Fiber (3)</text>
          <text x="467" y="95" text-anchor="middle" fill="#e2e8f0" font-size="9" font-family="monospace">DT-12 · 128 I/O</text>
          <text x="467" y="112" text-anchor="middle" fill="#e2e8f0" font-size="9" font-family="monospace">AES / MADI</text>
          <text x="467" y="129" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-family="monospace">ADAM 368 · RVON</text>
          <text x="467" y="152" text-anchor="middle" fill="#fca5a5" font-size="8.5" font-family="monospace">TIF / POTS / VoIP</text>

          <rect x="534" y="40" width="88" height="126" rx="5" fill="rgba(245,158,11,0.18)" stroke="#f59e0b" />
          <text x="578" y="60" text-anchor="middle" fill="#fcd34d" font-size="10" font-family="monospace" font-weight="700">POWER</text>
          <text x="578" y="84" text-anchor="middle" fill="#ffffff" font-size="10" font-family="monospace" font-weight="700">3Φ 208V</text>
          <text x="578" y="102" text-anchor="middle" fill="#fcd34d" font-size="10.5" font-family="monospace" font-weight="800">400A</text>
          <text x="578" y="120" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-family="monospace">(or 2×200A)</text>
          <text x="578" y="138" text-anchor="middle" fill="#e2e8f0" font-size="8.5" font-family="monospace">Cam-Lok 150'</text>
          <text x="578" y="154" text-anchor="middle" fill="#fcd34d" font-size="8.5" font-family="monospace">VIA CES UPS</text>

          <!-- GCV B2 Curbside 14RU I/O -->
          <rect x="646" y="10" width="266" height="170" rx="8" fill="#0d1524" stroke="#f59e0b" stroke-width="2" />
          <text x="779" y="29" text-anchor="middle" fill="#fcd34d" font-size="11.5" font-family="monospace" font-weight="800">GCV B2 CURBSIDE I/O (2025)</text>
          <rect x="660" y="40" width="144" height="126" rx="5" fill="rgba(56,189,248,0.1)" stroke="#38bdf8" />
          <text x="732" y="60" text-anchor="middle" fill="#7dd3fc" font-size="10.5" font-family="monospace" font-weight="800">14RU I/O PANEL</text>
          <text x="732" y="80" text-anchor="middle" fill="#e2e8f0" font-size="9" font-family="monospace">Curbside Front Stairs</text>
          <text x="732" y="96" text-anchor="middle" fill="#e2e8f0" font-size="9" font-family="monospace">Adjacent to EIC Desk</text>
          <text x="732" y="114" text-anchor="middle" fill="#bae6fd" font-size="9" font-family="monospace">Xenon 64×64 + 96 Xlink</text>
          <text x="732" y="131" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-family="monospace">64×64 AES / Analog</text>
          <text x="732" y="152" text-anchor="middle" fill="#86efac" font-size="9" font-family="monospace">GCV T2T Fiber Link</text>

          <rect x="812" y="40" width="88" height="126" rx="5" fill="rgba(245,158,11,0.15)" stroke="#f59e0b" />
          <text x="856" y="62" text-anchor="middle" fill="#fcd34d" font-size="9.5" font-family="monospace" font-weight="700">B2 POWER</text>
          <text x="856" y="86" text-anchor="middle" fill="#ffffff" font-size="10" font-family="monospace" font-weight="700">3Φ 208V</text>
          <text x="856" y="105" text-anchor="middle" fill="#fcd34d" font-size="10.5" font-family="monospace" font-weight="800">200A</text>
          <text x="856" y="126" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-family="monospace">Under EIC Bay</text>
          <text x="856" y="144" text-anchor="middle" fill="#e2e8f0" font-size="8.5" font-family="monospace">VIA CES UPS</text>
        </svg>
      </div>

      <div class="grid-2" style="margin-bottom:14px;">
        ${TRUCK_IO_BAYS.bays
          .map(
            (b) => `
          <div style="background:var(--bg-elev);border:1px solid var(--border);border-radius:8px;padding:12px;">
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:5px;">
              <strong style="font-size:13px;color:var(--text);">${b.unit}</strong>
              <span class="chip ${b.badge}" style="font-size:10px;padding:2px 7px;">${b.connector}</span>
            </div>
            <div class="mono" style="font-size:11px;color:#bae6fd;margin-bottom:6px;">${b.capacity}</div>
            <div style="font-size:12px;color:#cbd5e1;">${b.showUsage}</div>
          </div>
        `
          )
          .join("")}
      </div>

      <div class="mono" style="font-size:11.5px;color:var(--text-muted);margin-bottom:8px;">OFFICIAL PEACOCKONE EXTERNAL ROUTER I/O RANGES (PEACOCK-ROUTER.PDF)</div>
      <div class="table-wrap mobile-stack-table" style="margin-bottom:16px;">
        <table>
          <thead><tr><th>Router I/O Block</th><th>Ports</th><th>Direction / Type</th><th>Fiesta Bowl Show Assignment</th></tr></thead>
          <tbody>
            ${TRUCK_IO_BAYS.routerIoRanges
              .map(
                (r) => `
              <tr>
                <td class="mono" data-label="I/O Block"><strong>${r.block}</strong></td>
                <td class="mono" data-label="Ports">${r.count}</td>
                <td class="mono" data-label="Type" style="color:var(--signal-cyan);">${r.type}</td>
                <td class="m-full" data-label="Show Assignment" style="color:#cbd5e1;">${r.typicalUse}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>

      <div class="mono" style="font-size:11.5px;color:var(--text-muted);margin-bottom:8px;">OFFICIAL PEACOCKONE VIDEO SHADING MONITOR WALL (8 COLS × 3 ROWS)</div>
      <div class="table-wrap mobile-stack-table">
        <table>
          <thead><tr><th>Col</th><th>Row A (4-Way Quads)</th><th>Row B (8-Way Splits)</th><th>Row C (Dedicated Shading Mon)</th><th>Recommended Seat</th></tr></thead>
          <tbody class="mono">
            ${TRUCK_IO_BAYS.videoMonitorWall
              .map(
                (w) => `
              <tr>
                <td data-label="Col"><strong>${w.col}</strong></td>
                <td data-label="Row A">${w.rowA}</td>
                <td data-label="Row B">${w.rowB}</td>
                <td data-label="Row C" style="color:#86efac;"><strong>${w.rowC}</strong></td>
                <td data-label="Seat" style="color:#fcd34d;">${w.seat}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
      <div class="mono" style="font-size:11px;color:var(--text-muted);margin:16px 0 8px;">OFFICIAL GAME CREEK VIDEO CAD FLOORPLANS (CLICK TO ZOOM FULL-SCREEN)</div>
      <div class="grid-2">
        <div class="media-card" onclick="openLightbox('assets/peacock-cad.png', 'Official Game Creek Video PeacockOne A-Unit (64×24) & B-Unit (72×19) CAD Schematic')">
          <img src="assets/peacock-cad.png" alt="PeacockOne Official CAD Schematic" style="background:#ffffff;object-fit:contain;padding:6px;" />
          <div class="media-caption">
            <strong>PeacockOne A &amp; B — Official CAD</strong>
            <div style="color:var(--text-muted);font-size:12px;margin-top:3px;">Shows Video shading bench, Engineering rack bay &amp; exterior access doors, Production, Audio, and B-Unit Replay/Graphics.</div>
          </div>
        </div>
        <div class="media-card" onclick="openLightbox('assets/b2-cad.png', 'Official Game Creek Video GCV B2 (Sept 2025) CAD Schematic — Note curbside 14RU I/O & Power Panel by Front Stairs / EIC')">
          <img src="assets/b2-cad.png" alt="GCV B2 2025 Official CAD Schematic" style="background:#ffffff;object-fit:contain;padding:6px;" />
          <div class="media-caption">
            <strong>GCV B2 (2025) — Official CAD w/ 14RU I/O</strong>
            <div style="color:var(--text-muted);font-size:12px;margin-top:3px;">Bottom-right curbside by front stairs: explicit <code>14RU I/O</code> bay, <code>POWER PANEL</code>, EIC desk &amp; Racks 1101–1104.</div>
          </div>
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:16px;">
      <div class="card-header">
        <div>
          <h2 class="card-title">Peacock A &amp; B Floorplan &amp; Video Room Layout (Survey p.19)</h2>
          <div style="font-size:12.5px;color:var(--text-muted);">Digital schematic reconstructed from the Game Creek Video seating chart (${VENUE_HIGHLIGHTS.gcvMainPhone}).</div>
        </div>
        <span class="chip green">V1 · V2 · V2 · V2 in Peacock A Front</span>
      </div>
      <div class="grid-2">
        <div class="stadium-svg-wrap">
          <div class="pan-hint">← Swipe sideways to pan floorplan →</div>
          <div class="mono" style="font-size:11.5px;color:var(--signal-cyan);padding:4px 8px;">PEACOCK A-UNIT · 64' × 24' EXPANDO</div>
          <svg class="pan-wide" viewBox="0 0 560 220" style="width:100%;height:auto;">
            <rect x="10" y="16" width="540" height="186" rx="10" fill="#0d1524" stroke="#38bdf8" stroke-width="2" />
            <rect x="20" y="26" width="112" height="166" rx="6" fill="#131e32" stroke="#334155" />
            <text x="76" y="50" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="monospace" font-weight="700">AUDIO</text>
            <text x="76" y="74" text-anchor="middle" fill="#cbd5e1" font-size="10" font-family="monospace">Calrec Apollo</text>
            <rect x="30" y="138" width="92" height="42" rx="4" fill="rgba(239,68,68,0.16)" stroke="#ef4444" />
            <text x="76" y="163" text-anchor="middle" fill="#fca5a5" font-size="10.5" font-family="monospace" font-weight="700">COMMS</text>

            <rect x="140" y="26" width="176" height="166" rx="6" fill="#131e32" stroke="#334155" />
            <text x="228" y="48" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="monospace" font-weight="700">PRODUCTION (REMI)</text>
            <rect x="150" y="58" width="156" height="18" rx="3" fill="#090d14" stroke="#475569" />
            <text x="228" y="70" text-anchor="middle" fill="#64748b" font-size="9" font-family="monospace">MONITOR WALL</text>
            <rect x="156" y="96" width="58" height="32" rx="4" fill="rgba(245,158,11,0.16)" stroke="#f59e0b" />
            <text x="185" y="116" text-anchor="middle" fill="#fcd34d" font-size="10.5" font-family="monospace" font-weight="700">OPS</text>
            <rect x="242" y="96" width="60" height="32" rx="4" fill="rgba(245,158,11,0.16)" stroke="#f59e0b" />
            <text x="272" y="116" text-anchor="middle" fill="#fcd34d" font-size="10.5" font-family="monospace" font-weight="700">CORD</text>
            <rect x="156" y="142" width="84" height="36" rx="4" fill="rgba(239,68,68,0.16)" stroke="#ef4444" />
            <text x="198" y="164" text-anchor="middle" fill="#fca5a5" font-size="10.5" font-family="monospace" font-weight="700">ENCODE</text>

            <rect x="324" y="26" width="216" height="166" rx="6" fill="rgba(56,189,248,0.09)" stroke="#38bdf8" stroke-width="2" />
            <text x="432" y="48" text-anchor="middle" fill="#7dd3fc" font-size="11" font-family="monospace" font-weight="700">ENGINEERING &amp; VIDEO BAY</text>
            <rect x="336" y="60" width="88" height="118" rx="4" fill="#0d1524" stroke="#475569" />
            <text x="380" y="114" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="monospace">RACKS / EQX</text>
            <text x="380" y="129" text-anchor="middle" fill="#94a3b8" font-size="9" font-family="monospace">BPUs · BMR</text>

            <rect x="434" y="60" width="94" height="118" rx="5" fill="rgba(34,197,94,0.12)" stroke="#22c55e" stroke-width="1.8" />
            <text x="481" y="77" text-anchor="middle" fill="#86efac" font-size="10" font-family="monospace" font-weight="800">VIDEO BENCH</text>
            <rect x="444" y="85" width="74" height="20" rx="3" fill="#090d14" stroke="#38bdf8" />
            <text x="481" y="99" text-anchor="middle" fill="#7dd3fc" font-size="10" font-family="monospace" font-weight="700">V1 (LEAD)</text>
            <rect x="444" y="109" width="74" height="18" rx="3" fill="#090d14" stroke="#f59e0b" />
            <text x="481" y="122" text-anchor="middle" fill="#fcd34d" font-size="9.5" font-family="monospace">V2 · SSMO</text>
            <rect x="444" y="131" width="74" height="18" rx="3" fill="#090d14" stroke="#22c55e" />
            <text x="481" y="144" text-anchor="middle" fill="#86efac" font-size="9.5" font-family="monospace">V2 · FIELD</text>
            <rect x="444" y="153" width="74" height="18" rx="3" fill="#090d14" stroke="#f472b6" />
            <text x="481" y="166" text-anchor="middle" fill="#f9a8d4" font-size="9.5" font-family="monospace">V2 · SPEC</text>
          </svg>
        </div>

        <div class="stadium-svg-wrap">
          <div class="pan-hint">← Swipe sideways to pan floorplan →</div>
          <div class="mono" style="font-size:11.5px;color:var(--signal-amber);padding:4px 8px;">PEACOCK B-UNIT · 72' × 19' (W/ LIFTGATE)</div>
          <svg class="pan-wide" viewBox="0 0 560 220" style="width:100%;height:auto;">
            <rect x="10" y="16" width="540" height="186" rx="10" fill="#0d1524" stroke="#f59e0b" stroke-width="2" />
            <rect x="20" y="26" width="125" height="166" rx="6" fill="#131e32" stroke="#334155" />
            <text x="82" y="75" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="monospace" font-weight="700">MAINT &amp;</text>
            <text x="82" y="92" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="monospace" font-weight="700">STORAGE</text>
            <text x="82" y="125" text-anchor="middle" fill="#64748b" font-size="9.5" font-family="monospace">Lenses / Heads</text>
            <text x="82" y="140" text-anchor="middle" fill="#64748b" font-size="9.5" font-family="monospace">Liftgate Rear</text>

            <rect x="155" y="26" width="180" height="166" rx="6" fill="#131e32" stroke="#334155" />
            <text x="245" y="48" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="monospace" font-weight="700">GRAPHICS</text>
            <rect x="168" y="64" width="74" height="44" rx="4" fill="rgba(239,68,68,0.16)" stroke="#ef4444" />
            <text x="205" y="90" text-anchor="middle" fill="#fca5a5" font-size="10.5" font-family="monospace" font-weight="700">AR GFX</text>
            <rect x="250" y="64" width="74" height="44" rx="4" fill="rgba(56,189,248,0.14)" stroke="#38bdf8" />
            <text x="287" y="90" text-anchor="middle" fill="#7dd3fc" font-size="10.5" font-family="monospace" font-weight="700">C/S BUG</text>
            <rect x="168" y="124" width="156" height="44" rx="4" fill="rgba(245,158,11,0.15)" stroke="#f59e0b" />
            <text x="246" y="150" text-anchor="middle" fill="#fcd34d" font-size="10.5" font-family="monospace" font-weight="700">CMSI (Switch Port 8:5)</text>

            <rect x="345" y="26" width="195" height="166" rx="6" fill="rgba(245,158,11,0.08)" stroke="#f59e0b" stroke-width="1.8" />
            <text x="442" y="48" text-anchor="middle" fill="#fcd34d" font-size="11" font-family="monospace" font-weight="700">REPLAY (EVS / ROBO)</text>
            <rect x="358" y="62" width="168" height="34" rx="4" fill="#090d14" stroke="#ef4444" />
            <text x="442" y="83" text-anchor="middle" fill="#fca5a5" font-size="10.5" font-family="monospace" font-weight="700">LTG REPLAY (BSI)</text>
            <rect x="358" y="104" width="168" height="34" rx="4" fill="#090d14" stroke="#38bdf8" />
            <text x="442" y="125" text-anchor="middle" fill="#7dd3fc" font-size="10.5" font-family="monospace" font-weight="700">EZ ROBO (NEP)</text>
            <rect x="358" y="146" width="168" height="34" rx="4" fill="#090d14" stroke="#22c55e" />
            <text x="442" y="167" text-anchor="middle" fill="#86efac" font-size="10.5" font-family="monospace" font-weight="700">SONY ROBO / EVS</text>
          </svg>
        </div>
      </div>
    </div>

    <div class="grid-2" style="margin-top:16px;">
      <div class="card" style="margin-bottom:0;">
        <div class="card-header">
          <h2 class="card-title">South TV Compound Layout (Survey p.20)</h2>
          <span class="chip cyan">${VENUE_HIGHLIGHTS.compoundEnter}</span>
        </div>
        <div class="stadium-svg-wrap">
          <div class="pan-hint">← Swipe compound map sideways to pan →</div>
          <svg class="pan-wide" viewBox="0 0 640 310" style="width:100%;height:auto;">
            <rect x="8" y="8" width="624" height="294" rx="8" fill="#0b111c" stroke="#334155" />
            <rect x="210" y="110" width="95" height="65" rx="5" fill="rgba(239,68,68,0.08)" stroke="#ef4444" stroke-dasharray="4 3" />
            <text x="257" y="138" text-anchor="middle" fill="#fca5a5" font-size="10" font-family="monospace" font-weight="700">FUEL DEPOT</text>
            <text x="257" y="153" text-anchor="middle" fill="#f87171" font-size="9" font-family="monospace">DO NOT BLOCK</text>

            <rect x="322" y="34" width="44" height="150" rx="4" fill="rgba(239,68,68,0.18)" stroke="#ef4444" stroke-width="1.8" />
            <text x="344" y="115" text-anchor="middle" transform="rotate(-90 344 115)" fill="#fecaca" font-size="12" font-family="monospace" font-weight="700">ST22 (TNT)</text>
            <rect x="376" y="28" width="52" height="156" rx="4" fill="rgba(239,68,68,0.22)" stroke="#ef4444" stroke-width="2" />
            <text x="402" y="115" text-anchor="middle" transform="rotate(-90 402 115)" fill="#ffffff" font-size="12" font-family="monospace" font-weight="700">SS22 (TNT)</text>

            <rect x="440" y="54" width="38" height="130" rx="4" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" stroke-width="1.8" />
            <text x="459" y="122" text-anchor="middle" transform="rotate(-90 459 122)" fill="#bae6fd" font-size="12" font-family="monospace" font-weight="700">B2 (GCV)</text>
            <rect x="488" y="34" width="52" height="150" rx="4" fill="rgba(56,189,248,0.22)" stroke="#38bdf8" stroke-width="2" />
            <text x="514" y="112" text-anchor="middle" transform="rotate(-90 514 112)" fill="#ffffff" font-size="12" font-family="monospace" font-weight="700">PEACOCK B</text>
            <rect x="550" y="24" width="60" height="160" rx="4" fill="rgba(56,189,248,0.32)" stroke="#38bdf8" stroke-width="2.4" />
            <text x="580" y="108" text-anchor="middle" transform="rotate(-90 580 108)" fill="#ffffff" font-size="12.5" font-family="monospace" font-weight="800">PEACOCK A</text>

            <rect x="18" y="198" width="110" height="32" rx="4" fill="#1e293b" stroke="#64748b" />
            <text x="73" y="218" text-anchor="middle" fill="#cbd5e1" font-size="10.5" font-family="monospace">DREAM</text>
            <rect x="136" y="198" width="118" height="32" rx="4" fill="#1e293b" stroke="#64748b" />
            <text x="195" y="218" text-anchor="middle" fill="#cbd5e1" font-size="10.5" font-family="monospace">LUNCHBOX</text>
            <rect x="308" y="244" width="84" height="32" rx="4" fill="rgba(239,68,68,0.2)" stroke="#ef4444" />
            <text x="350" y="264" text-anchor="middle" fill="#fecaca" font-size="9.5" font-family="monospace" font-weight="700">TURNER UPLINK</text>
            <rect x="404" y="244" width="84" height="32" rx="4" fill="rgba(56,189,248,0.2)" stroke="#38bdf8" />
            <text x="446" y="264" text-anchor="middle" fill="#bae6fd" font-size="9.5" font-family="monospace" font-weight="700">ESPN UPLINK</text>
            <rect x="498" y="200" width="110" height="28" rx="4" fill="rgba(245,158,11,0.22)" stroke="#f59e0b" />
            <text x="553" y="218" text-anchor="middle" fill="#fcd34d" font-size="10" font-family="monospace" font-weight="700">CES POWER UPS</text>
            <rect x="498" y="244" width="110" height="32" rx="4" fill="rgba(34,197,94,0.18)" stroke="#22c55e" />
            <text x="553" y="264" text-anchor="middle" fill="#86efac" font-size="10" font-family="monospace" font-weight="700">FOLLOW TRUCK</text>
            <line x1="428" y1="110" x2="488" y2="110" stroke="#f59e0b" stroke-width="2" stroke-dasharray="4 3" />
            <text x="458" y="22" text-anchor="middle" fill="#fcd34d" font-size="9.5" font-family="monospace">TNT RUNS TIE-CABLE TO ESPN</text>
          </svg>
        </div>
      </div>

      <div class="card" style="margin-bottom:0;">
        <div class="card-header">
          <h2 class="card-title">Power Distribution &amp; Announce Booth Monitors</h2>
        </div>
        <div class="table-wrap mobile-stack-table" style="margin-bottom:14px;">
          <table>
            <thead><tr><th>Unit</th><th>Phase / V</th><th>Amps/Leg</th><th>Cable / Conn</th><th>Source</th></tr></thead>
            <tbody class="mono">
              ${POWER_LOADS.map((p) => `<tr><td data-label="Unit"><strong>${p.unit}</strong></td><td data-label="Phase / V">${p.phase}</td><td data-label="Amps">${p.amps}</td><td data-label="Cable">${p.cable}</td><td data-label="Source">${p.source}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>
        <div class="mono" style="font-size:11px;color:var(--text-muted);margin-bottom:8px;">ANNOUNCE BOOTH MONITOR WALL (LEFT -> RIGHT · BEXEL · SURVEY p.13)</div>
        <div class="booth-wall">
          ${BOOTH_MONITORS.slice(0, 6)
            .map(
              (m, i) => `
            <div class="booth-mon ${i === 2 ? "hero-mon" : ""}">
              <span class="booth-mon-size">${m.size}</span>
              <span class="booth-mon-feed">${m.feed}</span>
              <span class="booth-mon-pos">${m.pos}</span>
            </div>
          `
            )
            .join("")}
        </div>
        <div style="font-size:12px;color:var(--text-muted);margin-top:8px;">
          + 1× 17" Turnaround PGM (only if needed) · + 2× 24" GCV Field PGM (Near/Farside tables) · + 2× 17" OPS RF Roving Monitors.
        </div>
      </div>
    </div>
  `;
}

function renderVenue(el) {
  const { EVENT_META, DATA_SERVICES, VENUE_ROOMS, VENUE_HIGHLIGHTS } = DATA;
  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">${EVENT_META.venue.name} — Venue Visuals &amp; Broadcast Infrastructure</h2>
          <div style="font-size:12.5px;color:var(--text-muted);">${EVENT_META.venue.address} · Click any image to inspect full-screen.</div>
        </div>
        <span class="chip green">Retractable Roof + Movable Natural Grass</span>
      </div>
      <div class="grid-3">
        <div class="media-card" onclick="openLightbox('assets/venue-exterior.jpg', 'State Farm Stadium Twilight Exterior & South Broadcast TV Compound (AI-Generated Architectural Simulation)')">
          <img src="assets/venue-exterior.jpg" alt="Venue Exterior and South TV Compound" />
          <div class="media-caption">
            <strong>Exterior &amp; South TV Compound</strong>
            <div style="color:var(--text-muted);font-size:12px;margin-top:3px;">Metallic ribbed facade, translucent Bird-Air roof, and South TV compound (${EVENT_META.venue.compound}). (AI Simulation)</div>
          </div>
        </div>
        <div class="media-card" onclick="openLightbox('assets/stadium-interior.jpg', 'State Farm Stadium West 50-Yard Line Loft Perspective — Night Bowl (AI-Generated Broadcast Simulation)')">
          <img src="assets/stadium-interior.jpg" alt="Stadium Interior Broadcast View" />
          <div class="media-caption">
            <strong>West 50 YL Broadcast Perspective</strong>
            <div style="color:var(--text-muted);font-size:12px;margin-top:3px;">Cam 2 view: 5600K Ephesus LEDs, natural grass tray, 30'×117' North Daktronics HDR board &amp; fascia ribbons. (AI Simulation)</div>
          </div>
        </div>
        <div class="media-card" onclick="openLightbox('assets/truck-shading-bay.jpg', 'Mobile OB Truck 4-Seat Video Shading Bay Reference (AI-Generated Control Room Simulation)')">
          <img src="assets/truck-shading-bay.jpg" alt="Video Shading Control Room" />
          <div class="media-caption">
            <strong>Peacock A Video Shading Bay</strong>
            <div style="color:var(--text-muted);font-size:12px;margin-top:3px;">4-position bench (V1 + 3× V2) with Sony RCPs, central MSU, HDR OLEDs, scopes &amp; 18-feed multiviewer. (AI Simulation)</div>
          </div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card" style="margin-bottom:0;">
        <h3 class="card-title" style="margin-bottom:12px;">Core Venue Architectural &amp; Optical Engineering</h3>
        <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;">
          <div style="background:var(--bg-elev);padding:12px;border-radius:8px;border:1px solid var(--border);">
            <strong style="color:var(--signal-amber);">1. Movable Natural Grass Field Tray (South End Zone Portal)</strong>
            <p style="margin:5px 0 0;color:#cbd5e1;">A single 19-million-pound steel tray (234' × 403' × 40" deep) powered by 76× 1-HP motors on 542 wheels &amp; 13 tracks rolls 740' outdoors through the South wall (~70 min). <strong>Broadcast impact:</strong> Zero under-field cable conduits! Every sideline/end-zone SMPTE &amp; SM fiber line must route around perimeter walls and tunnels. Verify tray lock-in before final cable dress.</p>
          </div>
          <div style="background:var(--bg-elev);padding:12px;border-radius:8px;border:1px solid var(--border);">
            <strong style="color:var(--signal-cyan);">2. Ephesus 100% LED Sports Lighting (RGBW Dynamic Effects)</strong>
            <p style="margin:5px 0 0;color:#cbd5e1;">312 Ephesus LED fixtures (~310 kW load) delivering ~250+ fc uniform vertical/horizontal illumination at crisp 5000K–5700K daylight balance, engineered flicker-free for HFR/SSMO. Survey p.4 confirms <strong>Lighting Effects: YES</strong> &amp; <strong>Pyro: Runout &amp; Scoring</strong> — instant blackouts and RGBW color washes require disciplined iris/gamut control.</p>
          </div>
          <div style="background:var(--bg-elev);padding:12px;border-radius:8px;border:1px solid var(--border);">
            <strong style="color:#86efac;">3. Translucent Bird-Air Retractable Roof</strong>
            <p style="margin:5px 0 0;color:#cbd5e1;">Opens or closes in 12–15 minutes. Even when closed, the translucent PTFE membrane diffuses strong Arizona winter sun during afternoon ESU/rehearsals (1:00–5:00 PM MT) before dropping to dark night sky at 5:30 PM MT kickoff — expect subtle ambient WB/exposure shifts between afternoon FAX and live kickoff!</p>
          </div>
          <div style="background:var(--bg-elev);padding:12px;border-radius:8px;border:1px solid var(--border);">
            <strong style="color:#f9a8d4;">4. Daktronics 2022 HDR Video &amp; Fascia Ribbon Boards</strong>
            <p style="margin:5px 0 0;color:#cbd5e1;">19 LED displays totaling 20,700+ sq ft, headlined by the 30' × 117' 10mm HDR North End Zone board directly in the sightline of Cam 4 (High R EZ, 100x) and Cam 16 (Hi R Far Slash SSMO). Confirm clean 3x/6x SSMO shutter sync on Set Day!</p>
          </div>
        </div>
      </div>

      <div class="card" style="margin-bottom:0;">
        <h3 class="card-title" style="margin-bottom:12px;">Broadcast Fiber, Data Services &amp; Key Stadium Rooms</h3>
        <div style="font-size:12.5px;color:#cbd5e1;margin-bottom:12px;background:rgba(56,189,248,0.08);border:1px solid rgba(56,189,248,0.22);padding:10px 12px;border-radius:8px;">
          <strong>Legacy Fiber Caveat:</strong> Permanent 2006-era house cable paths are heavily augmented with temporary SMPTE hybrid &amp; tactical single-mode fiber runs for multi-truck broadcasts. Coordinate permanent JBT/I/O patch points early with In-House Broadcast Eng <strong>${VENUE_HIGHLIGHTS.inHouseEng}</strong>.
        </div>

        <div class="table-wrap mobile-stack-table" style="margin-bottom:14px;">
          <table>
            <thead><tr><th>Data / Fiber Service</th><th>Provider</th><th>BW</th><th>Port / Notes</th></tr></thead>
            <tbody class="mono">
              ${DATA_SERVICES.map((d) => `<tr><td data-label="Service"><strong>${d.service}</strong></td><td data-label="Provider">${d.provider}</td><td data-label="BW">${d.bw}</td><td data-label="Port / Notes">${d.port}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>

        <div class="table-wrap mobile-stack-table">
          <table>
            <thead><tr><th>Venue Space / Room</th><th>Exact Location (Survey p.4)</th></tr></thead>
            <tbody>
              ${VENUE_ROOMS.map((r) => `<tr><td data-label="Space"><strong>${r.room}</strong></td><td class="m-full" data-label="Location">${r.loc}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderSignals(el) {
  const { TX_PATHS, RX_RETURNS, SSMO_ENCODERS, BMR_ROUTERS, FEED_OBLIGATIONS, VENUE_HIGHLIGHTS, VENUE_JBT_NOTES, SMPTE_CABLING_SHEET } = DATA;
  const q = appState.txQuery.trim().toLowerCase();
  const filteredTx = TX_PATHS.filter((row) => {
    if (appState.txFilter === "gpo" && row.tally === "NO") return false;
    if (appState.txFilter === "uplink" && row.uplink === "—") return false;
    if (!q) return true;
    return `${row.tx} ${row.path} ${row.tally} ${row.notes} ${row.audioSummary}`.toLowerCase().includes(q);
  });

  const filteredSmpte = SMPTE_CABLING_SHEET.filter((row) => {
    if (appState.smpteFilter === "smpte") return row.cableGroup === "smpte";
    if (appState.smpteFilter === "sm") return row.cableGroup === "sm";
    if (appState.smpteFilter === "special") return Boolean(row.arrival || row.platform);
    return true;
  });
  const verifiedRuns = SMPTE_CABLING_SHEET.filter((r) => appState.jbtNotes[r.id]?.ok).length;

  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">ESPN REMI Pro 29-Path Signal Flow Architecture</h2>
          <div style="font-size:12.5px;color:var(--text-muted);">1080p 59.94 HDR contribution to ${VENUE_HIGHLIGHTS.pcrRoom} (AppearTV HEVC Primary + C-Band Uplink Backup) · 1080p 59.94 SDR Returns</div>
        </div>
        <span class="chip amber">GAL19 23C · 2.4m C-Band Backup</span>
      </div>
      <div class="stadium-svg-wrap">
        <div class="pan-hint">← Swipe signal flow diagram sideways to pan →</div>
        <svg class="pan-wide" viewBox="0 0 980 245" style="width:100%;height:auto;">
          <defs>
            <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
            </marker>
            <marker id="arrRed" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#ef4444" />
            </marker>
          </defs>
          <rect x="14" y="16" width="185" height="96" rx="8" fill="#131e32" stroke="#38bdf8" stroke-width="1.6" />
          <text x="106" y="37" text-anchor="middle" fill="#7dd3fc" font-size="11" font-family="monospace" font-weight="700">STADIUM CAMERAS</text>
          <text x="106" y="56" text-anchor="middle" fill="#e2e8f0" font-size="10.5">11× Sony HDC-4300</text>
          <text x="106" y="73" text-anchor="middle" fill="#fcd34d" font-size="10.5">5–6× Sony HDC-5500 (SSMO)</text>
          <text x="106" y="90" text-anchor="middle" fill="#f9a8d4" font-size="10">SkyCam · SDF · Robos · Pylons</text>

          <rect x="14" y="132" width="185" height="94" rx="8" fill="rgba(239,68,68,0.1)" stroke="#ef4444" stroke-width="1.6" />
          <text x="106" y="153" text-anchor="middle" fill="#fca5a5" font-size="11" font-family="monospace" font-weight="700">BMR 23 &amp; BMR 24</text>
          <text x="106" y="172" text-anchor="middle" fill="#e2e8f0" font-size="10">Kit 23 -> Booth PTZ, COSM, Tunnels</text>
          <text x="106" y="188" text-anchor="middle" fill="#e2e8f0" font-size="10">Kit 24 -> 6× TNT Inbound Cams</text>
          <text x="106" y="209" text-anchor="middle" fill="#f87171" font-size="9.5" font-family="monospace" font-weight="700">⚠ IN 1 = REF (NO DROP!)</text>

          <rect x="242" y="26" width="215" height="190" rx="8" fill="#0f1d33" stroke="#22c55e" stroke-width="2" />
          <text x="349" y="48" text-anchor="middle" fill="#86efac" font-size="11.5" font-family="monospace" font-weight="800">GCV PEACOCKONE CORE</text>
          <text x="349" y="70" text-anchor="middle" fill="#e2e8f0" font-size="10.5">Sony BPUs/HDCUs + 4-Seat Shading</text>
          <text x="349" y="88" text-anchor="middle" fill="#7dd3fc" font-size="10.5">Evertz EQX 3G Router (576×1172)</text>
          <text x="349" y="106" text-anchor="middle" fill="#cbd5e1" font-size="10">Audio Embed (Calrec / EMR) + F/S</text>
          <rect x="258" y="122" width="183" height="36" rx="5" fill="#090d14" stroke="#f59e0b" />
          <text x="349" y="138" text-anchor="middle" fill="#fcd34d" font-size="10" font-family="monospace" font-weight="700">AWS SSMO (8-2, 8-3, 8-4, 8-10)</text>
          <text x="349" y="151" text-anchor="middle" fill="#94a3b8" font-size="9" font-family="monospace">Cams 5, 12, 15, 16, 17 + All 22</text>
          <rect x="258" y="168" width="183" height="34" rx="5" fill="#090d14" stroke="#38bdf8" />
          <text x="349" y="183" text-anchor="middle" fill="#bae6fd" font-size="10" font-family="monospace" font-weight="700">GPO 1–18 TALLY + CAM SWING</text>
          <text x="349" y="196" text-anchor="middle" fill="#94a3b8" font-size="9" font-family="monospace">${VENUE_HIGHLIGHTS.pcrRoom} <-> TNT SS22</text>

          <rect x="504" y="16" width="215" height="92" rx="8" fill="#131e32" stroke="#38bdf8" stroke-width="1.8" />
          <text x="611" y="36" text-anchor="middle" fill="#7dd3fc" font-size="11" font-family="monospace" font-weight="700">PRIMARY FIBER TX 1–30</text>
          <text x="611" y="55" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="700">AppearTV HEVC · 1080p59.94 HDR</text>
          <text x="611" y="72" text-anchor="middle" fill="#cbd5e1" font-size="10">Switch 1Gbps + Lumen 1Gbps B/U</text>
          <text x="611" y="89" text-anchor="middle" fill="#94a3b8" font-size="9.5">+ Haivision #39033 (Deportes TX 41)</text>

          <rect x="504" y="118" width="215" height="52" rx="8" fill="rgba(245,158,11,0.12)" stroke="#f59e0b" stroke-width="1.5" />
          <text x="611" y="138" text-anchor="middle" fill="#fcd34d" font-size="10.5" font-family="monospace" font-weight="700">C-BAND UPLINK TX 31–40</text>
          <text x="611" y="156" text-anchor="middle" fill="#e2e8f0" font-size="10">Peak Uplink 2.4m · GAL19 23C</text>

          <rect x="504" y="180" width="215" height="52" rx="8" fill="rgba(239,68,68,0.12)" stroke="#ef4444" stroke-width="1.5" />
          <text x="611" y="199" text-anchor="middle" fill="#fca5a5" font-size="10.5" font-family="monospace" font-weight="700">LOCAL COMPOUND SPLITS</text>
          <text x="611" y="216" text-anchor="middle" fill="#e2e8f0" font-size="9.8">TNT SS22 (18 Cams + C5 Phases) · DVSport (10)</text>

          <rect x="764" y="16" width="202" height="154" rx="8" fill="#182336" stroke="#22c55e" stroke-width="2" />
          <text x="865" y="40" text-anchor="middle" fill="#86efac" font-size="12" font-family="monospace" font-weight="800">${VENUE_HIGHLIGHTS.pcrRoom.toUpperCase()}</text>
          <text x="865" y="60" text-anchor="middle" fill="#e2e8f0" font-size="10.5">Live Switching · Replay · GFX</text>
          <text x="865" y="78" text-anchor="middle" fill="#cbd5e1" font-size="10">Director: ${VENUE_HIGHLIGHTS.bristolDirector}</text>
          <text x="865" y="95" text-anchor="middle" fill="#cbd5e1" font-size="10">Producer: ${VENUE_HIGHLIGHTS.bristolProducer}</text>
          <rect x="778" y="110" width="174" height="48" rx="5" fill="#090d14" stroke="#f59e0b" />
          <text x="865" y="128" text-anchor="middle" fill="#fcd34d" font-size="10" font-family="monospace" font-weight="700">RX 1–5 RETURNS (SDR!)</text>
          <text x="865" y="144" text-anchor="middle" fill="#94a3b8" font-size="9.2" font-family="monospace">1080p59.94 SDR via Appear</text>

          <line x1="199" y1="64" x2="240" y2="90" stroke="#38bdf8" stroke-width="2" marker-end="url(#arr)" />
          <line x1="199" y1="176" x2="240" y2="155" stroke="#ef4444" stroke-width="2" marker-end="url(#arrRed)" />
          <line x1="457" y1="70" x2="502" y2="62" stroke="#38bdf8" stroke-width="2" marker-end="url(#arr)" />
          <line x1="457" y1="138" x2="502" y2="144" stroke="#38bdf8" stroke-width="2" marker-end="url(#arr)" />
          <line x1="457" y1="188" x2="502" y2="204" stroke="#ef4444" stroke-width="2" marker-end="url(#arrRed)" />
          <line x1="719" y1="62" x2="762" y2="62" stroke="#38bdf8" stroke-width="2" marker-end="url(#arr)" />
          <line x1="719" y1="144" x2="762" y2="112" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#arr)" />
          <path d="M 865 170 L 865 235 L 349 235 L 349 218" fill="none" stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="5 3" marker-end="url(#arr)" />
        </svg>
      </div>
    </div>

    <div class="grid-2">
      <div class="card" style="margin-bottom:0;">
        <div class="card-header">
          <h3 class="card-title">${BMR_ROUTERS.kit23.name}</h3>
          <span class="chip red">Ref In: BARS</span>
        </div>
        <div class="alert-action" style="background:var(--tally-red-bg);border-color:rgba(239,68,68,0.4);color:#fecaca;margin-bottom:10px;">
          ⚠ ${BMR_ROUTERS.kit23.warning}
        </div>
        <div class="table-wrap mobile-stack-table">
          <table>
            <thead><tr><th>In</th><th>Source</th><th>Output Mapping</th></tr></thead>
            <tbody class="mono">
              ${BMR_ROUTERS.kit23.inputs
                .map((r) => `<tr ${r.port === 1 ? 'style="background:rgba(239,68,68,0.1);"' : ""}><td data-label="Input"><strong>In ${r.port}</strong></td><td data-label="Source">${r.label}</td><td data-label="Output">${r.out}</td></tr>`)
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card" style="margin-bottom:0;">
        <div class="card-header">
          <h3 class="card-title">${BMR_ROUTERS.kit24.name}</h3>
          <span class="chip red">IP: ${BMR_ROUTERS.kit24.network.bmr}</span>
        </div>
        <div class="alert-action" style="background:var(--tally-red-bg);border-color:rgba(239,68,68,0.4);color:#fecaca;margin-bottom:10px;">
          ⚠ ${BMR_ROUTERS.kit24.warning}
        </div>
        <div class="table-wrap mobile-stack-table" style="margin-bottom:10px;">
          <table>
            <thead><tr><th>In</th><th>Source (TNT Inbound)</th><th>Output Mapping</th></tr></thead>
            <tbody class="mono">
              ${BMR_ROUTERS.kit24.inputs
                .map((r) => `<tr ${r.port === 1 ? 'style="background:rgba(239,68,68,0.14);"' : ""}><td data-label="Input"><strong>In ${r.port}</strong></td><td data-label="Source">${r.label}</td><td data-label="Output">${r.out}</td></tr>`)
                .join("")}
            </tbody>
          </table>
        </div>
        <div class="mono" style="font-size:12px;background:var(--bg-elev);padding:10px;border-radius:8px;border:1px solid var(--border);color:#bae6fd;word-break:break-word;">
          REMI KIT 24 IP · GW ${BMR_ROUTERS.kit24.network.gw} (/28) · DNF ${BMR_ROUTERS.kit24.network.dnf} · RVON ${BMR_ROUTERS.kit24.network.rvon} · BMR ${BMR_ROUTERS.kit24.network.bmr} · VPN ${BMR_ROUTERS.kit24.network.vpn}
        </div>
      </div>
    </div>

    <div class="grid-2" style="margin-top:16px;">
      <div class="card" style="margin-bottom:0;">
        <h3 class="card-title" style="margin-bottom:10px;">AWS SSMO Encoders (1 Gbps Switch)</h3>
        <div class="table-wrap mobile-stack-table">
          <table>
            <thead><tr><th>Enc</th><th>Input 1</th><th>Input 2</th><th>Status</th></tr></thead>
            <tbody class="mono">
              ${SSMO_ENCODERS.map((s) => `<tr><td data-label="Enc"><strong>${s.encoder}</strong></td><td data-label="In 1">${s.input1}</td><td data-label="In 2">${s.input2}</td><td data-label="Status"><span class="chip ${s.status.includes("Standby") ? "amber" : "green"}" style="padding:2px 7px;font-size:11px;">${s.status}</span></td></tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card" style="margin-bottom:0;">
        <h3 class="card-title" style="margin-bottom:10px;">Appear Kit Video/Audio Returns (SDR!)</h3>
        <div class="table-wrap mobile-stack-table">
          <table>
            <thead><tr><th>RX</th><th>Path</th><th>Format</th><th>Audio</th></tr></thead>
            <tbody class="mono">
              ${RX_RETURNS.map((r) => `<tr><td data-label="RX"><strong>${r.rx}</strong></td><td data-label="Path">${r.path}</td><td data-label="Format" style="color:#fcd34d;">${r.format}</td><td data-label="Audio">${r.audio}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:16px;">
      <h2 class="card-title" style="margin-bottom:12px;">Feed Obligations (TNT, DVSport, Team Video, Radio, Postgame Sat)</h2>
      <div class="grid-3">
        <div style="background:var(--bg-elev);padding:12px;border-radius:8px;border:1px solid rgba(239,68,68,0.35);">
          <strong style="color:#fca5a5;">TNT Feeds (NEP SS22/ST22)</strong>
          <div style="font-size:12px;color:#cbd5e1;margin-top:6px;">
            <strong>TO TNT:</strong> ${FEED_OBLIGATIONS.tntTo}<br/>
            <strong>FROM TNT:</strong> ${FEED_OBLIGATIONS.tntFrom}
          </div>
        </div>
        <div style="background:var(--bg-elev);padding:12px;border-radius:8px;border:1px solid rgba(56,189,248,0.35);">
          <strong style="color:#7dd3fc;">DVSport Instant Replay (Booth B)</strong>
          <div style="font-size:12px;color:#cbd5e1;margin-top:6px;">
            <strong>TO DVSPORT:</strong> ${FEED_OBLIGATIONS.dvTo}<br/>
            <strong>FROM DVSPORT:</strong> ${FEED_OBLIGATIONS.dvFrom}
          </div>
        </div>
        <div style="background:var(--bg-elev);padding:12px;border-radius:8px;border:1px solid rgba(34,197,94,0.35);">
          <strong style="color:#86efac;">Teams, House I/O &amp; Postgame Ku Sat</strong>
          <div style="font-size:12px;color:#cbd5e1;margin-top:6px;">
            <strong>Team Video:</strong> ${FEED_OBLIGATIONS.teamVideo}<br/>
            <strong>House I/O:</strong> ${FEED_OBLIGATIONS.houseIo}<br/>
            <strong>Postgame Pressers:</strong> ${FEED_OBLIGATIONS.postgameSat}
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">SMPTE, Fiber &amp; State Farm Stadium Venue JBT Patch Matrix</h2>
          <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">
            Complete Page 12 cabling breakdown (18 SMPTE drops incl. 7a/8a arrivals + 11 SM/SHED/Mux fiber runs) with editable House JBT &amp; Truck Port walkthrough fields saved locally on your device.
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <span class="chip ${verifiedRuns === SMPTE_CABLING_SHEET.length ? "green" : "cyan"}">${verifiedRuns} / ${SMPTE_CABLING_SHEET.length} VERIFIED</span>
          <button class="btn" id="exportJbtBtn">↗ Copy JBT Patch Log</button>
        </div>
      </div>

      <div style="background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.3);border-radius:8px;padding:12px 14px;margin-bottom:14px;">
        <div class="mono" style="font-size:11px;color:#fcd34d;font-weight:700;margin-bottom:5px;">STATE FARM STADIUM — VENUE JBT &amp; FIBER FIELD NOTES (VERIFIED INDUSTRY INTEL)</div>
        <p style="margin:0 0 10px;font-size:12.5px;color:#fef3c7;">${VENUE_JBT_NOTES.summary}</p>
        <div class="grid-2" style="gap:10px;">
          ${VENUE_JBT_NOTES.bullets
            .map(
              (b) => `
            <div style="background:rgba(9,13,20,0.65);border:1px solid var(--border);border-radius:6px;padding:9px 11px;">
              <strong style="font-size:12px;color:#7dd3fc;display:block;margin-bottom:3px;">${b.title}</strong>
              <span style="font-size:12px;color:#cbd5e1;">${b.text}</span>
            </div>
          `
            )
            .join("")}
        </div>
      </div>

      <div class="sim-toolbar">
        <button class="filter-pill ${appState.smpteFilter === "all" ? "active" : ""}" data-smptefilter="all">All Runs (${SMPTE_CABLING_SHEET.length})</button>
        <button class="filter-pill ${appState.smpteFilter === "smpte" ? "active" : ""}" data-smptefilter="smpte">SMPTE Hybrid (${SMPTE_CABLING_SHEET.filter((r) => r.cableGroup === "smpte").length})</button>
        <button class="filter-pill ${appState.smpteFilter === "sm" ? "active" : ""}" data-smptefilter="sm">SM / SHED / Fiber (${SMPTE_CABLING_SHEET.filter((r) => r.cableGroup === "sm").length})</button>
        <button class="filter-pill ${appState.smpteFilter === "special" ? "active" : ""}" data-smptefilter="special">Arrivals &amp; Platforms (7a/8a/16/17)</button>
      </div>

      <div class="table-wrap mobile-stack-table">
        <table>
          <thead>
            <tr>
              <th>OK</th>
              <th>Show / Svc</th>
              <th>Position &amp; Op</th>
              <th>Cable</th>
              <th>House JBT / Box #</th>
              <th>Truck Port / CCU</th>
              <th>Walkthrough Notes</th>
            </tr>
          </thead>
          <tbody>
            ${filteredSmpte
              .map((r) => {
                const entry = appState.jbtNotes[r.id] || {};
                const badgeCls = r.cableGroup === "smpte" ? "amber" : "cyan";
                return `
                  <tr style="${entry.ok ? "opacity:0.65;" : ""}">
                    <td data-label="Verified"><input type="checkbox" data-jbt-ok="${r.id}" ${entry.ok ? "checked" : ""} style="width:20px;height:20px;accent-color:#22c55e;cursor:pointer;" /></td>
                    <td class="mono" data-label="Show / Svc"><strong>#${r.show}</strong> · Svc ${r.svc}</td>
                    <td class="m-full" data-label="Position"><strong>${r.pos}</strong><div style="font-size:12.5px;color:var(--text-muted);">${r.model} · ${r.op}</div></td>
                    <td class="mono" data-label="Cable"><span class="chip ${badgeCls}" style="padding:2px 8px;font-size:11px;">${r.cable}</span></td>
                    <td class="m-full" data-label="House JBT / Box"><input type="text" class="jbt-input mono" data-jbt-box="${r.id}" placeholder="e.g. JBT-W50 / Temp" value="${(entry.box || "").replace(/"/g, "&quot;")}" /></td>
                    <td class="m-full" data-label="Truck Port / CCU"><input type="text" class="jbt-input mono" data-jbt-port="${r.id}" placeholder="e.g. CCU-1 / IO-4" value="${(entry.port || "").replace(/"/g, "&quot;")}" /></td>
                    <td class="m-full" data-label="Notes" style="color:#cbd5e1;">${r.defaultNote}</td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Complete REMI Transmission Matrix (TX 1–30 · All 1080p 59.94 HDR)</h2>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;width:100%;">
          <input id="txSearch" class="search-input" type="search" placeholder="Search TX, cam, operator, GPO..." value="${appState.txQuery}" />
          <button class="filter-pill ${appState.txFilter === "all" ? "active" : ""}" data-txfilter="all">All (30)</button>
          <button class="filter-pill ${appState.txFilter === "gpo" ? "active" : ""}" data-txfilter="gpo">GPO Tally (18)</button>
          <button class="filter-pill ${appState.txFilter === "uplink" ? "active" : ""}" data-txfilter="uplink">Backed Up (11)</button>
        </div>
      </div>
      <div class="table-wrap mobile-stack-table">
        <table>
          <thead><tr><th>TX</th><th>Path / Camera</th><th>Tally</th><th>Audio</th><th>Backup</th><th>Audio Routing / Notes</th></tr></thead>
          <tbody>
            ${filteredTx
              .map(
                (r) => `
              <tr>
                <td class="mono" data-label="TX Path"><strong>TX ${r.tx}</strong></td>
                <td class="m-full" data-label="Camera"><strong>${r.path}</strong></td>
                <td class="mono" data-label="Tally">${r.tally !== "NO" ? `<span class="chip red" style="padding:2px 7px;font-size:11px;">${r.tally}</span>` : "—"}</td>
                <td class="mono" data-label="Audio">${r.audioCh}</td>
                <td class="mono" data-label="Backup" style="color:${r.uplink !== "—" ? "#fcd34d" : "var(--text-dim)"};">${r.uplink}</td>
                <td class="m-full" data-label="Notes / Audio" style="color:#cbd5e1;">${r.notes}<div style="color:var(--text-muted);font-size:12.5px;margin-top:3px;">${r.audioSummary}</div></td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const txInput = el.querySelector("#txSearch");
  if (txInput) {
    txInput.addEventListener("input", (e) => {
      appState.txQuery = e.target.value;
      render();
      const ref = document.getElementById("txSearch");
      if (ref) {
        ref.focus();
        ref.setSelectionRange(ref.value.length, ref.value.length);
      }
    });
  }
  el.querySelectorAll("[data-txfilter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      appState.txFilter = btn.dataset.txfilter;
      render();
    });
  });

  el.querySelectorAll("[data-smptefilter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      appState.smpteFilter = btn.dataset.smptefilter;
      render();
    });
  });

  const updateJbt = (id, patch, shouldRender = false) => {
    appState.jbtNotes[id] = { ...(appState.jbtNotes[id] || {}), ...patch };
    saveState({ jbtNotes: appState.jbtNotes });
    if (shouldRender) render();
  };

  el.querySelectorAll("[data-jbt-ok]").forEach((cb) => {
    cb.addEventListener("change", (e) => updateJbt(e.target.dataset.jbtOk, { ok: e.target.checked }, true));
  });
  el.querySelectorAll("[data-jbt-box]").forEach((inp) => {
    inp.addEventListener("input", (e) => updateJbt(e.target.dataset.jbtBox, { box: e.target.value }, false));
  });
  el.querySelectorAll("[data-jbt-port]").forEach((inp) => {
    inp.addEventListener("input", (e) => updateJbt(e.target.dataset.jbtPort, { port: e.target.value }, false));
  });

  const exportJbtBtn = el.querySelector("#exportJbtBtn");
  if (exportJbtBtn) {
    exportJbtBtn.addEventListener("click", async () => {
      const lines = [
        "STATE FARM STADIUM — SMPTE / FIBER & JBT PATCH LOG",
        ...SMPTE_CABLING_SHEET.map((r) => {
          const e = appState.jbtNotes[r.id] || {};
          return `${e.ok ? "[OK]" : "[  ]"} Cam #${r.show} (Svc ${r.svc}) | ${r.pos} | ${r.cable} | JBT: ${e.box || "TBD"} | Truck: ${e.port || "TBD"}`;
        })
      ].join("\n");
      try {
        await navigator.clipboard.writeText(lines);
        const orig = exportJbtBtn.textContent;
        exportJbtBtn.textContent = "✓ Copied Patch Log";
        setTimeout(() => (exportJbtBtn.textContent = orig), 2200);
      } catch {
        alert(lines);
      }
    });
  }
}

function renderPlaybook(el) {
  const { V1_CHECKLIST, VENUE_HIGHLIGHTS } = DATA;
  const doneCount = V1_CHECKLIST.filter((c) => appState.checkedTasks[c.id]).length;
  el.innerHTML = `
    <div class="grid-2">
      <div class="card" style="margin-bottom:0;">
        <h2 class="card-title" style="margin-bottom:12px;">HDR (1080p 59.94 HLG) Shading Architecture</h2>
        <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;color:#cbd5e1;">
          <div style="background:var(--bg-elev);padding:12px;border-radius:8px;border:1px solid var(--border);">
            <strong style="color:var(--signal-cyan);">1. Anchor Everything to Cam 2 (50 YL, HDC-4300)</strong>
            <p style="margin:5px 0 0;">Set Sony SR Live HLG workflow consistently across all HDC-4300 and HDC-5500 chains. Place diffuse white uniform highlights at <strong>72–75% HLG (~203 nits)</strong>, reserving 76–98% for helmet glints, Ephesus speculars, Daktronics LEDs, and scoring pyro. Always cross-check SDR downconvert appearance since RX 1–5 returns and SDR viewers see mapped SDR.</p>
          </div>
          <div style="background:var(--bg-elev);padding:12px;border-radius:8px;border:1px solid var(--border);">
            <strong style="color:var(--signal-amber);">2. Matching HDC-5500 SSMOs (Cams 5, 12, 15, 16, 17) to HDC-4300s</strong>
            <p style="margin:5px 0 0;">All 5 SSMO chains run on global-shutter HDC-5500s. At 3x/6x frame rates you lose ~1–1.5+ stops of light relative to 1x HDC-4300s. Compensate cleanly with faster iris (f/2.8–f/3.5) and clean +3/+6 dB gain rather than crushing shadows. Verify multi-matrix grass green and confirm zero PWM banding on the North Daktronics HDR board.</p>
          </div>
          <div style="background:var(--bg-elev);padding:12px;border-radius:8px;border:1px solid var(--border);">
            <strong style="color:#f9a8d4;">3. Taming Specialty &amp; Cinema Feeds (SDF, SkyCam, Pylons, Robos)</strong>
            <p style="margin:5px 0 0;"><strong>Cam 13 (Faction SDF Gimbal):</strong> Align skin tones and green turf matrix with ${VENUE_HIGHLIGHTS.sdfOp} during Tuesday FAX.<br/>
            <strong>Cam 10 (SkyCam):</strong> Rides from dark upper rafters straight down to bright 260 fc grass — maintain smooth iris tracking without pumping.<br/>
            <strong>BSI Pylons (21, 23, 26, 27) &amp; NEP Goal Line Robos (25):</strong> Coordinate HLG black floor with BSI Pylon V3s (${VENUE_HIGHLIGHTS.pylonV3s}) so low-angle shots looking into bright stadium fixtures don't haze out.</p>
          </div>
          <div style="background:var(--bg-elev);padding:12px;border-radius:8px;border:1px solid var(--border);">
            <strong style="color:#86efac;">4. Glendale Venue Playbook: Arrivals, Roof, Blackouts &amp; Pyro</strong>
            <p style="margin:5px 0 0;">• <strong>3:10 / 3:30 PM Arrivals (7a &amp; 8a):</strong> Pre-save RCP Scene 1 (Desert Sun, ND 1/16–1/64) and Scene 2 (Bowl Ephesus LED, Clear ND) for instantaneous swap on indoor re-patch.<br/>
            • <strong>Translucent Roof &amp; Sunset (~5:30 PM MT):</strong> Re-check white balance and black levels right after the 5:05 PM Rehearse Open as desert daylight fades completely.<br/>
            • <strong>Ephesus RGBW Blackouts &amp; Pyro:</strong> Cap gain during blackouts; pull Master Black -2% to -4% during lingering indoor pyro haze, then restore zero pedestal once smoke clears.</p>
          </div>
        </div>
      </div>

      <div class="card" style="margin-bottom:0;">
        <div class="card-header">
          <div>
            <h2 class="card-title">Interactive V1 Field Checklist (Set -> FAX -> Air)</h2>
            <div style="font-size:12px;color:var(--text-muted);">Saved locally on your device for offline truck use.</div>
          </div>
          <span class="chip ${doneCount === V1_CHECKLIST.length ? "green" : "cyan"}">${doneCount} / ${V1_CHECKLIST.length} DONE</span>
        </div>
        <div>
          ${V1_CHECKLIST.map((item) => {
            const done = Boolean(appState.checkedTasks[item.id]);
            return `
              <label class="check-item ${done ? "done" : ""}">
                <input type="checkbox" data-task="${item.id}" ${done ? "checked" : ""} />
                <div>
                  <span class="mono" style="font-size:10.5px;color:var(--signal-cyan);display:block;margin-bottom:2px;">${item.phase}</span>
                  <span style="font-size:13px;">${item.text}</span>
                </div>
              </label>
            `;
          }).join("")}
        </div>
        <div style="margin-top:10px;display:flex;justify-content:flex-end;">
          <button class="btn" id="resetChecklistBtn">Reset Checklist</button>
        </div>
      </div>
    </div>
  `;

  el.querySelectorAll("[data-task]").forEach((cb) => {
    cb.addEventListener("change", (e) => {
      appState.checkedTasks[e.target.dataset.task] = e.target.checked;
      saveState({ checkedTasks: appState.checkedTasks });
      render();
    });
  });

  const resetBtn = el.querySelector("#resetChecklistBtn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      appState.checkedTasks = {};
      saveState({ checkedTasks: {} });
      render();
    });
  }
}

function renderSchedule(el) {
  const { SCHEDULE_DAYS } = DATA;
  const day = SCHEDULE_DAYS.find((d) => d.dayId === appState.scheduleDay) || SCHEDULE_DAYS[3];
  const events = day.events.filter((ev) => (!appState.scheduleVideoOnly ? true : ev.videoCritical));

  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Operations Schedule (Dec 27–30, 2026)</h2>
          <div style="font-size:12.5px;color:var(--text-muted);">${day.subtitle}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button class="filter-pill ${appState.scheduleTz === "MT" ? "active" : ""}" data-tz="MT">Local MT</button>
          <button class="filter-pill ${appState.scheduleTz === "ET" ? "active" : ""}" data-tz="ET">Bristol ET (+2h)</button>
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--text-muted);cursor:pointer;margin-left:6px;">
            <input type="checkbox" id="videoOnlyToggle" ${appState.scheduleVideoOnly ? "checked" : ""} /> Video-Critical Only
          </label>
        </div>
      </div>

      <div class="sim-toolbar">
        ${SCHEDULE_DAYS.map(
          (d) => `<button class="filter-pill ${d.dayId === day.dayId ? "active" : ""}" data-day="${d.dayId}">${d.label}</button>`
        ).join("")}
      </div>

      <div class="timeline">
        ${events
          .map((ev) => {
            const time = appState.scheduleTz === "MT" ? ev.timeMT : ev.timeET;
            const isAir = ev.tag === "AIR";
            const badgeClass =
              ev.tag === "AIR" || ev.tag === "HOLD" || ev.tag === "TNT"
                ? "red"
                : ev.tag === "FAX" || ev.tag === "TX" || ev.tag === "ARRIVAL"
                  ? "amber"
                  : "cyan";
            return `
              <div class="tl-row ${ev.videoCritical ? "critical" : ""} ${isAir ? "air" : ""}">
                <div class="tl-time">${time} <span style="font-size:10px;color:var(--text-muted);">${appState.scheduleTz}</span></div>
                <div><span class="chip ${badgeClass}" style="font-size:10px;padding:2px 7px;">${ev.tag}</span></div>
                <div style="font-size:13px;font-weight:${ev.videoCritical ? 600 : 400};">${ev.item}</div>
              </div>
            `;
          })
          .join("")}
      </div>
    </div>
  `;

  el.querySelectorAll("[data-day]").forEach((b) =>
    b.addEventListener("click", () => {
      appState.scheduleDay = b.dataset.day;
      render();
    })
  );
  el.querySelectorAll("[data-tz]").forEach((b) =>
    b.addEventListener("click", () => {
      appState.scheduleTz = b.dataset.tz;
      render();
    })
  );
  const vToggle = el.querySelector("#videoOnlyToggle");
  if (vToggle) {
    vToggle.addEventListener("change", (e) => {
      appState.scheduleVideoOnly = e.target.checked;
      render();
    });
  }
}

function renderContacts(el) {
  const { CONTACTS, UNITY_COMMS, REMOTE_PHONES, EAP_DATA } = DATA;
  const q = appState.contactQuery.trim().toLowerCase();
  const filtered = CONTACTS.filter((c) => !q || `${c.group} ${c.name} ${c.role} ${c.phone} ${c.email}`.toLowerCase().includes(q));
  const groups = [...new Set(filtered.map((c) => c.group))];

  el.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Crew, Engineering &amp; Vendor Directory (One-Tap Dial)</h2>
          <div style="font-size:12.5px;color:var(--text-muted);">Protected directory unlocked locally via AES-256 crew passcode.</div>
        </div>
        <input id="contactSearch" class="search-input" type="search" placeholder="Search name, role, BSI, TNT, SkyCam..." value="${appState.contactQuery}" />
      </div>

      ${groups
        .map(
          (g) => `
        <div style="margin-bottom:18px;">
          <div class="mono" style="font-size:12px;color:var(--signal-cyan);margin-bottom:8px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;">${g}</div>
          <div class="table-wrap mobile-stack-table">
            <table>
              <thead><tr><th>Name</th><th>Role</th><th>Phone</th><th>Email</th></tr></thead>
              <tbody>
                ${filtered
                  .filter((c) => c.group === g)
                  .map(
                    (c) => `
                  <tr>
                    <td data-label="Name"><strong>${c.name}</strong></td>
                    <td data-label="Role" style="color:#cbd5e1;">${c.role}</td>
                    <td data-label="Call"><a class="call-pill" href="tel:${c.phone.replace(/[^0-9+]/g, "")}">☎ ${c.phone}</a></td>
                    <td class="mono" data-label="Email" style="font-size:12.5px;word-break:break-all;">${c.email ? `<a href="mailto:${c.email}">${c.email}</a>` : "—"}</td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      `
        )
        .join("")}
    </div>

    <div class="grid-2">
      <div class="card" style="margin-bottom:0;">
        <h2 class="card-title" style="margin-bottom:10px;">Unity / RVON Comms Matrix (REMI Kit 24)</h2>
        <div class="table-wrap mobile-stack-table" style="margin-bottom:12px;">
          <table>
            <thead><tr><th>Ch</th><th>Alpha</th><th>Description</th></tr></thead>
            <tbody class="mono">
              ${UNITY_COMMS.map((u) => `<tr><td data-label="Ch"><strong>${u.ch}</strong></td><td data-label="Alpha" style="color:var(--signal-cyan);">${u.alpha}</td><td data-label="Channel" style="font-family:var(--font-sans);">${u.desc}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>
        <div class="mono" style="font-size:11.5px;background:var(--bg-elev);padding:10px;border-radius:8px;border:1px solid var(--border);color:#cbd5e1;">
          <strong>Remote Phone / TIF / POTS Backup (p.8):</strong><br/>
          TIF 1–4 (VoIP): ${REMOTE_PHONES.tifs}<br/>
          Couplers (VoIP): ${REMOTE_PHONES.couplers}<br/>
          Ops/Eng POTS: ${REMOTE_PHONES.pots}
        </div>
      </div>

      <div class="card" style="margin-bottom:0;border-color:rgba(239,68,68,0.4);">
        <div class="card-header">
          <h2 class="card-title" style="color:#fca5a5;">OSHA Emergency Action Plan (Survey p.1 &amp; p.21)</h2>
          <span class="chip red">DO NOT USE VOIP FOR 911</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;font-size:12.5px;">
          <div style="background:var(--bg-elev);padding:11px;border-radius:8px;border:1px solid var(--border);">
            <strong style="color:#fca5a5;">Evacuation Rally Points:</strong><br/>
            • <strong>Rally A:</strong> ${EAP_DATA.rallyA}<br/>
            • <strong>Rally B:</strong> ${EAP_DATA.rallyB}<br/>
            • <strong>Rally C:</strong> ${EAP_DATA.rallyC}
          </div>
          <div style="background:var(--bg-elev);padding:11px;border-radius:8px;border:1px solid var(--border);">
            <strong style="color:#fcd34d;">Shelter in Place (Areas of Refuge):</strong><br/>
            • <strong>Primary Refuge:</strong> ${EAP_DATA.refugePrimary}<br/>
            • <strong>Rally A:</strong> ${EAP_DATA.refugeA} · <strong>Rally B:</strong> ${EAP_DATA.refugeB}<br/>
            • <strong>Rally C:</strong> ${EAP_DATA.refugeC}
          </div>
          <div style="background:var(--bg-elev);padding:11px;border-radius:8px;border:1px solid var(--border);" class="mono">
            <strong>Emergency Services (Dial 911 via Cell / Landline Only):</strong><br/>
            Hospital: ${EAP_DATA.hospital}<br/>
            Police: ${EAP_DATA.police}<br/>
            Fire: ${EAP_DATA.fire}<br/>
            24/7 Security Control: <a href="tel:${EAP_DATA.securityPhone.replace(/[^0-9]/g, "")}">${EAP_DATA.securityPhone}</a> · Safety Rep: ${EAP_DATA.safetyRep} <a href="tel:${EAP_DATA.safetyPhone.replace(/[^0-9]/g, "")}">${EAP_DATA.safetyPhone}</a>
          </div>
          <div style="background:rgba(239,68,68,0.1);padding:10px 12px;border-radius:8px;border:1px solid rgba(239,68,68,0.3);color:#fecaca;">
            <strong>Active Assailant Protocol (DHS · p.21):</strong> <strong>RUN</strong> (evacuate, leave gear) -> <strong>HIDE</strong> (lock/barricade, silence phones) -> <strong>FIGHT</strong> (absolute last resort).
          </div>
        </div>
      </div>
    </div>
  `;

  const cInput = el.querySelector("#contactSearch");
  if (cInput) {
    cInput.addEventListener("input", (e) => {
      appState.contactQuery = e.target.value;
      render();
      const ref = document.getElementById("contactSearch");
      if (ref) {
        ref.focus();
        ref.setSelectionRange(ref.value.length, ref.value.length);
      }
    });
  }
}

function setDrawerOpen(open) {
  const dr = document.getElementById("mobileDrawer");
  if (!dr) return;
  dr.classList.toggle("open", open);
  dr.setAttribute("aria-hidden", open ? "false" : "true");
}

function renderNav() {
  if (!DATA) return;
  const openAlerts = DATA.V1_ALERTS.filter((a) => !appState.resolvedAlerts[a.id]).length;
  const sideNav = document.getElementById("sidebarNav");
  const mobileNav = document.getElementById("mobileNav");
  const drawerGrid = document.getElementById("drawerGrid");
  const mTitle = document.getElementById("mobilePageTitle");

  const activeTabObj = TABS.find((t) => t.id === appState.tab) || TABS[0];
  if (mTitle) mTitle.textContent = activeTabObj.label;

  // Full desktop sidebar
  sideNav.innerHTML = TABS.map(
    (t) => `
    <button class="nav-btn ${appState.tab === t.id ? "active" : ""}" data-tab="${t.id}">
      <span class="nav-icon">${t.icon}</span>
      <span>${t.label}</span>
      ${t.id === "overview" && openAlerts > 0 ? `<span class="nav-badge">${openAlerts}</span>` : ""}
    </button>
  `
  ).join("");

  // Clean 5-button mobile bottom bar (no horizontal scroll!)
  const PRIMARY_MOBILE = [
    { id: "overview", icon: "◉", label: "Home" },
    { id: "workbench", icon: "⟁", label: "I/O Flow" },
    { id: "simulator", icon: "◎", label: "Stadium" },
    { id: "truck", icon: "▣", label: "Truck" }
  ];
  const isMoreActive = !PRIMARY_MOBILE.some((p) => p.id === appState.tab);
  mobileNav.innerHTML =
    PRIMARY_MOBILE.map(
      (t) => `
      <button class="nav-btn ${appState.tab === t.id ? "active" : ""}" data-tab="${t.id}">
        <span class="nav-icon">${t.icon}</span>
        <span>${t.label}</span>
      </button>
    `
    ).join("") +
    `<button class="nav-btn ${isMoreActive ? "active" : ""}" id="mobileMoreBtn">
      <span class="nav-icon">☰</span>
      <span>More</span>
    </button>`;

  // Slide-up All-Sections Drawer
  if (drawerGrid) {
    drawerGrid.innerHTML = TABS.map(
      (t) => `
      <button class="drawer-item ${appState.tab === t.id ? "active" : ""}" data-tab="${t.id}">
        <span class="drawer-item-icon">${t.icon}</span>
        <span class="drawer-item-title">${t.label}</span>
      </button>
    `
    ).join("");
  }

  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      appState.tab = btn.dataset.tab;
      setDrawerOpen(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
      render();
    });
  });

  const moreBtn = document.getElementById("mobileMoreBtn");
  if (moreBtn) moreBtn.addEventListener("click", () => setDrawerOpen(true));
}

function render() {
  if (!DATA) return;
  renderNav();
  const root = document.getElementById("viewRoot");

  if (appState.tab === "overview") renderOverview(root);
  else if (appState.tab === "workbench") {
    renderWorkbenchView(root, DATA, appState.workbench, (patch, shouldRender) => {
      appState.workbench = { ...appState.workbench, ...patch };
      if (patch.entries !== undefined || patch.customChains !== undefined || patch.photos !== undefined) {
        saveState({
          wbEntries: appState.workbench.entries,
          wbCustomChains: appState.workbench.customChains,
          wbPhotos: appState.workbench.photos
        });
      }
      if (shouldRender) render();
    });
  } else if (appState.tab === "simulator") {
    renderSimulatorView(root, DATA, appState.sim, (patch) => {
      appState.sim = { ...appState.sim, ...patch };
      render();
    });
  } else if (appState.tab === "truck") renderTruck(root);
  else if (appState.tab === "venue") renderVenue(root);
  else if (appState.tab === "signals") renderSignals(root);
  else if (appState.tab === "playbook") renderPlaybook(root);
  else if (appState.tab === "schedule") renderSchedule(root);
  else if (appState.tab === "contacts") renderContacts(root);
}

function showUnlockedApp(decryptedData) {
  DATA = decryptedData;
  const gate = document.getElementById("lockGate");
  const shell = document.getElementById("appShell");
  const mNav = document.getElementById("mobileNav");
  if (gate) gate.style.display = "none";
  if (shell) shell.style.display = "";
  if (mNav) mNav.style.display = "";
  hydrateShellMeta();
  render();
}

function lockApp() {
  DATA = null;
  try {
    localStorage.removeItem(UNLOCK_KEY);
  } catch {
    // ignore
  }
  const gate = document.getElementById("lockGate");
  const shell = document.getElementById("appShell");
  const mNav = document.getElementById("mobileNav");
  if (shell) shell.style.display = "none";
  if (mNav) mNav.style.display = "none";
  if (gate) gate.style.display = "grid";
  const pinInput = document.getElementById("pinInput");
  if (pinInput) {
    pinInput.value = "";
    pinInput.focus();
  }
}

let deferredPrompt = null;

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const installBtn = document.getElementById("installBtn");
  if (installBtn) installBtn.style.display = "inline-flex";
});

document.addEventListener("DOMContentLoaded", async () => {
  // Register Service Worker early so offline caching begins immediately
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  // Check if previously unlocked on this device
  try {
    const cachedPlain = localStorage.getItem(UNLOCK_KEY);
    if (cachedPlain) {
      const parsed = JSON.parse(cachedPlain);
      if (parsed && parsed.EVENT_META && parsed.CAMERAS && parsed.SMPTE_CABLING_SHEET && parsed.TRUCK_IO_BAYS && parsed.WORKBENCH_CHAINS) {
        showUnlockedApp(parsed);
      }
    }
  } catch {
    // fallback to lock gate
  }

  const form = document.getElementById("unlockForm");
  const errEl = document.getElementById("pinError");
  const unlockBtn = document.getElementById("unlockBtn");

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const pin = (document.getElementById("pinInput")?.value || "").trim();
      const remember = Boolean(document.getElementById("rememberDevice")?.checked);
      if (!pin) return;

      errEl.textContent = "";
      unlockBtn.disabled = true;
      unlockBtn.textContent = "Decrypting AES-256...";

      try {
        const resp = await fetch("./payload.enc.json");
        if (!resp.ok) throw new Error("Unable to load encrypted crew bundle.");
        const envelope = await resp.json();
        const decrypted = await decryptEnvelope(envelope, pin);
        if (remember) {
          try {
            localStorage.setItem(UNLOCK_KEY, JSON.stringify(decrypted));
          } catch {
            // ignore storage errors
          }
        }
        showUnlockedApp(decrypted);
      } catch {
        errEl.textContent = "Invalid crew passcode. Please check the PIN and try again.";
      } finally {
        unlockBtn.disabled = false;
        unlockBtn.textContent = "Unlock Field Guide";
      }
    });
  }

  const lockBtn = document.getElementById("lockBtn");
  if (lockBtn) lockBtn.addEventListener("click", lockApp);

  const drawerOpenBtn = document.getElementById("drawerOpenBtn");
  const drawerCloseBtn = document.getElementById("drawerCloseBtn");
  const drawerEl = document.getElementById("mobileDrawer");
  if (drawerOpenBtn) drawerOpenBtn.addEventListener("click", () => setDrawerOpen(true));
  if (drawerCloseBtn) drawerCloseBtn.addEventListener("click", () => setDrawerOpen(false));
  if (drawerEl) {
    drawerEl.addEventListener("click", (e) => {
      if (e.target === drawerEl) setDrawerOpen(false);
    });
  }
  const drawerLockBtn = document.getElementById("drawerLockBtn");
  if (drawerLockBtn) {
    drawerLockBtn.addEventListener("click", () => {
      setDrawerOpen(false);
      lockApp();
    });
  }
  const drawerPrintBtn = document.getElementById("drawerPrintBtn");
  if (drawerPrintBtn) {
    drawerPrintBtn.addEventListener("click", () => {
      setDrawerOpen(false);
      window.print();
    });
  }
  const drawerShareBtn = document.getElementById("drawerShareBtn");
  if (drawerShareBtn) {
    drawerShareBtn.addEventListener("click", () => {
      setDrawerOpen(false);
      document.getElementById("shareBtn")?.click();
    });
  }

  const installBtn = document.getElementById("installBtn");
  if (installBtn) {
    installBtn.addEventListener("click", async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      installBtn.style.display = "none";
    });
  }

  const shareBtn = document.getElementById("shareBtn");
  if (shareBtn) {
    shareBtn.addEventListener("click", async () => {
      const url = window.location.href;
      const summary = `V1 Video Engineer Field Guide & Stadium Simulator\nOpen link (enter crew passcode when prompted):\n${url}`;
      if (navigator.share) {
        try {
          await navigator.share({ title: "V1 Field Ops Guide", text: summary, url });
          return;
        } catch {
          // fallback to clipboard
        }
      }
      try {
        await navigator.clipboard.writeText(summary);
        const orig = shareBtn.textContent;
        shareBtn.textContent = "✓ Copied Link";
        setTimeout(() => (shareBtn.textContent = orig), 2200);
      } catch {
        alert(summary);
      }
    });
  }

  const printBtn = document.getElementById("printBtn");
  if (printBtn) printBtn.addEventListener("click", () => window.print());

  const lb = document.getElementById("lightbox");
  const closeLb = () => lb.classList.remove("open");
  document.getElementById("lightboxClose").addEventListener("click", closeLb);
  lb.addEventListener("click", (e) => {
    if (e.target === lb) closeLb();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeLb();
  });
});
