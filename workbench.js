// Dedicated Signal Flow & I/O Patch Workbench (Mobile-First Tap-to-Expand Cards)

const STATUS_DEFS = [
  { id: "pending", label: "Pending", color: "#94a3b8", bg: "rgba(148,163,184,0.14)", border: "rgba(148,163,184,0.38)" },
  { id: "patched", label: "Patched", color: "#fcd34d", bg: "rgba(245,158,11,0.16)", border: "rgba(245,158,11,0.48)" },
  { id: "sync", label: "Sync OK", color: "#7dd3fc", bg: "rgba(56,189,248,0.16)", border: "rgba(56,189,248,0.48)" },
  { id: "faxed", label: "FAX'd", color: "#86efac", bg: "rgba(34,197,94,0.16)", border: "rgba(34,197,94,0.48)" },
  { id: "issue", label: "Issue", color: "#fca5a5", bg: "rgba(239,68,68,0.18)", border: "rgba(239,68,68,0.52)" }
];

const GROUPS = [
  { id: "all", label: "All Paths" },
  { id: "cameras", label: "Cameras & SMPTE" },
  { id: "specialty", label: "Specialty & Feeds" },
  { id: "bmr", label: "BMR 23 & 24 (Ref!)" },
  { id: "outbound", label: "TNT / DVSport / Out" },
  { id: "returns", label: "RX Returns & Booth" },
  { id: "custom", label: "Custom Paths" },
  { id: "issues", label: "Unfinished Only" }
];

function escAttr(v) {
  return String(v || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function getStatusDef(id) {
  return STATUS_DEFS.find((s) => s.id === id) || STATUS_DEFS[0];
}

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const maxW = 1100;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function renderWorkbenchView(container, data, wbState, onUpdate) {
  const baseChains = data.WORKBENCH_CHAINS || [];
  const customChains = wbState.customChains || [];
  const entries = wbState.entries || {};
  const photos = wbState.photos || [];
  const activeGroup = wbState.group || "all";
  const query = (wbState.query || "").trim().toLowerCase();
  const expandAll = Boolean(wbState.expandAll);

  const allChains = [...baseChains, ...customChains];
  const expandedId = wbState.expandedId !== undefined ? wbState.expandedId : (allChains[0] ? allChains[0].id : null);
  const activeChain = allChains.find((c) => c.id === expandedId) || allChains[0];
  const activeEntry = activeChain ? entries[activeChain.id] || {} : {};
  const activeSt = getStatusDef(activeEntry.status || "pending");

  const counts = { total: allChains.length, faxed: 0, sync: 0, patched: 0, issue: 0, pending: 0 };
  allChains.forEach((c) => {
    const st = entries[c.id]?.status || "pending";
    if (counts[st] !== undefined) counts[st]++;
  });
  const pctDone = counts.total ? Math.round(((counts.faxed + counts.sync) / counts.total) * 100) : 0;

  const filtered = allChains.filter((c) => {
    const st = entries[c.id]?.status || "pending";
    if (activeGroup === "issues" && st === "faxed") return false;
    else if (activeGroup !== "all" && activeGroup !== "issues" && c.group !== activeGroup) return false;
    if (!query) return true;
    const e = entries[c.id] || {};
    return `${c.label} ${c.model} ${c.cable} ${c.defaultDest} ${e.jbt || ""} ${e.truckIo || ""} ${e.ccu || ""} ${e.eqx || ""} ${e.note || ""}`
      .toLowerCase()
      .includes(query);
  });

  const hops = activeChain
    ? [
        { title: "1. VENUE JBT", val: activeEntry.jbt || "Not set", filled: Boolean(activeEntry.jbt) },
        { title: "2. CABLE", val: activeChain.cable, filled: true },
        { title: "3. TRUCK I/O", val: activeEntry.truckIo || "Not set", filled: Boolean(activeEntry.truckIo) },
        { title: "4. CCU / F/S", val: activeEntry.ccu || "Not set", filled: Boolean(activeEntry.ccu) },
        { title: "5. EQX PORT", val: activeEntry.eqx || "Not set", filled: Boolean(activeEntry.eqx) },
        { title: "6. DEST", val: activeChain.defaultDest, filled: true }
      ]
    : [];

  container.innerHTML = `
    <!-- Summary & Progress Card -->
    <div class="card">
      <div class="card-header" style="margin-bottom:10px;">
        <div>
          <h2 class="card-title">I/O &amp; Signal Flow Workbench</h2>
          <div style="font-size:13.5px;color:var(--text-muted);margin-top:3px;">
            Tap any signal path below to enter JBT, Truck Side I/O, CCU/F/S &amp; EQX ports. Auto-saves offline.
          </div>
        </div>
        <span class="chip cyan">${pctDone}% VERIFIED (${counts.faxed + counts.sync}/${counts.total})</span>
      </div>

      <!-- Clean Progress Bar -->
      <div style="margin-bottom:12px;">
        <div style="height:10px;border-radius:999px;background:#090d14;border:1px solid var(--border);overflow:hidden;display:flex;margin-bottom:7px;">
          <div style="width:${(counts.faxed / Math.max(1, counts.total)) * 100}%;background:#22c55e;"></div>
          <div style="width:${(counts.sync / Math.max(1, counts.total)) * 100}%;background:#38bdf8;"></div>
          <div style="width:${(counts.patched / Math.max(1, counts.total)) * 100}%;background:#f59e0b;"></div>
          <div style="width:${(counts.issue / Math.max(1, counts.total)) * 100}%;background:#ef4444;"></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;font-size:12px;" class="mono">
          <span style="color:#86efac;">● ${counts.faxed} FAX'd</span>
          <span style="color:#7dd3fc;">● ${counts.sync} Sync OK</span>
          <span style="color:#fcd34d;">● ${counts.patched} Patched</span>
          <span style="color:#fca5a5;">● ${counts.issue} Issue</span>
          <span style="color:var(--text-muted);">● ${counts.pending} Pending</span>
        </div>
      </div>

      <!-- Export / Sync Bar -->
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn primary" id="wbAddRowBtn">+ Add Path</button>
        <button class="btn" id="wbCopyTextBtn">↗ Copy Sheet</button>
        <button class="btn" id="wbExportCsvBtn">⬇ CSV</button>
        <button class="btn" id="wbExportJsonBtn">⇄ Share JSON</button>
        <label class="btn" style="cursor:pointer;">
          ⬆ Import
          <input type="file" id="wbImportJsonInput" accept=".json,application/json" style="display:none;" />
        </label>
      </div>
    </div>

    <!-- Filter & Search Controls -->
    <div class="card">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:12px;">
        <select id="wbGroupSelect" class="search-input" style="max-width:100%;">
          ${GROUPS.map((g) => {
            let cnt = 0;
            if (g.id === "all") cnt = allChains.length;
            else if (g.id === "issues") cnt = allChains.filter((c) => (entries[c.id]?.status || "pending") !== "faxed").length;
            else cnt = allChains.filter((c) => c.group === g.id).length;
            return `<option value="${g.id}" ${activeGroup === g.id ? "selected" : ""}>${g.label} (${cnt})</option>`;
          }).join("")}
        </select>
        <input id="wbSearch" class="search-input" style="max-width:100%;" type="search" placeholder="Search cam, JBT, BNC, EQX, TNT..." value="${escAttr(wbState.query || "")}" />
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
        <span class="mono" style="font-size:12px;color:var(--text-muted);">Showing ${filtered.length} paths · Tap a card to edit</span>
        <button class="btn" id="wbToggleAllBtn" style="min-height:34px;padding:5px 10px;font-size:12.5px;">${expandAll ? "Collapse All" : "Expand All"}</button>
      </div>

      <!-- Inline Add Custom Path Form -->
      <form id="wbCustomForm" style="display:${wbState.showAddForm ? "grid" : "none"};grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;background:var(--bg-elev);border:1px solid rgba(56,189,248,0.45);border-radius:10px;padding:14px;margin-bottom:14px;">
        <input id="newLabel" class="jbt-input" placeholder="Path Name (e.g. Spare RF #2)" required />
        <input id="newModel" class="jbt-input" placeholder="Source / Vendor" />
        <input id="newCable" class="jbt-input mono" placeholder="Cable (SMPTE / SM / BNC)" value="BNC" />
        <input id="newDest" class="jbt-input" placeholder="Destination (TX / TNT / Booth)" />
        <div style="display:flex;gap:8px;">
          <button type="submit" class="btn primary" style="flex:1;justify-content:center;">Add Path</button>
          <button type="button" class="btn" id="wbCancelAdd">Cancel</button>
        </div>
      </form>

      <!-- Tap-to-Expand Accordion Cards -->
      <div class="wb-list">
        ${filtered
          .map((c) => {
            const e = entries[c.id] || {};
            const st = getStatusDef(e.status || "pending");
            const isOpen = expandAll || c.id === expandedId;
            const summaryBits = [
              e.jbt ? `JBT: ${e.jbt}` : "",
              e.truckIo ? `I/O: ${e.truckIo}` : "",
              e.ccu ? `CCU: ${e.ccu}` : "",
              e.eqx ? `EQX: ${e.eqx}` : ""
            ].filter(Boolean);

            return `
            <div class="wb-row ${isOpen ? "expanded" : ""}" style="border-left:4px solid ${st.color};">
              <button type="button" class="wb-summary" data-wbtoggle="${c.id}" aria-expanded="${isOpen}">
                <div style="min-width:0;flex:1;">
                  <div class="wb-summary-title">${c.label}</div>
                  <div class="wb-summary-sub">${c.model}</div>
                  <div class="wb-summary-pills">
                    <span class="chip" style="background:${st.bg};border-color:${st.border};color:${st.color};padding:2px 8px;font-size:11px;">${st.label}</span>
                    <span class="chip ${c.cable.includes("SMPTE") ? "amber" : "cyan"}" style="padding:2px 8px;font-size:11px;">${c.cable}</span>
                    ${summaryBits.map((b) => `<span class="chip" style="padding:2px 8px;font-size:11px;color:#e2e8f0;">${b}</span>`).join("")}
                  </div>
                  ${c.hazard ? `<div style="font-size:12.5px;color:#fca5a5;margin-top:6px;">⚠ ${c.hazard}</div>` : ""}
                </div>
                <span class="wb-chev">${isOpen ? "▲" : "▼"}</span>
              </button>

              ${
                isOpen
                  ? `
                <div class="wb-body">
                  <div style="font-size:13px;color:#bae6fd;background:rgba(56,189,248,0.08);border:1px solid rgba(56,189,248,0.22);border-radius:8px;padding:8px 10px;margin-bottom:12px;">
                    <strong>Destination:</strong> ${c.defaultDest}
                  </div>
                  <div class="wb-fields">
                    <label class="wb-field">
                      <span>PATH STATUS</span>
                      <select class="wb-status-select mono" data-wb-field="status" data-wb-id="${c.id}" style="background:${st.bg};border-color:${st.border};color:${st.color};">
                        ${STATUS_DEFS.map((sd) => `<option value="${sd.id}" ${(e.status || "pending") === sd.id ? "selected" : ""}>${sd.label}</option>`).join("")}
                      </select>
                    </label>
                    <label class="wb-field">
                      <span>1. VENUE JBT / BOX</span>
                      <input type="text" class="jbt-input mono" data-wb-field="jbt" data-wb-id="${c.id}" placeholder="e.g. JBT-W50 / Temp" value="${escAttr(e.jbt)}" />
                    </label>
                    <label class="wb-field">
                      <span>2. TRUCK SIDE I/O</span>
                      <input type="text" class="jbt-input mono" data-wb-field="truckIo" data-wb-id="${c.id}" placeholder="e.g. LEMO 1 / BNC 199" value="${escAttr(e.truckIo)}" />
                    </label>
                    <label class="wb-field">
                      <span>3. CCU / BPU / F/S</span>
                      <input type="text" class="jbt-input mono" data-wb-field="ccu" data-wb-id="${c.id}" placeholder="e.g. CCU-01 / FS-4" value="${escAttr(e.ccu)}" />
                    </label>
                    <label class="wb-field">
                      <span>4. EQX ROUTER IN/OUT</span>
                      <input type="text" class="jbt-input mono" data-wb-field="eqx" data-wb-id="${c.id}" placeholder="e.g. IN 187 / OUT 201" value="${escAttr(e.eqx)}" />
                    </label>
                    <label class="wb-field wb-field-wide">
                      <span>5. SIGNAL / OPTICAL / HLG / TIMING NOTES</span>
                      <input type="text" class="jbt-input" data-wb-field="note" data-wb-id="${c.id}" placeholder="Optical level, HLG match, TNT phase sync..." value="${escAttr(e.note)}" />
                    </label>
                  </div>
                  ${
                    c.group === "custom"
                      ? `<div style="margin-top:10px;display:flex;justify-content:flex-end;">
                           <button type="button" class="btn" data-wbdel="${c.id}" style="color:#fca5a5;">✕ Delete Custom Path</button>
                         </div>`
                      : ""
                  }
                </div>
              `
                  : ""
              }
            </div>
          `;
          })
          .join("")}
      </div>
    </div>

    <!-- Active 6-Hop Visual Summary -->
    ${
      activeChain
        ? `
      <div class="card">
        <div class="card-header" style="margin-bottom:10px;">
          <div>
            <span class="mono" style="font-size:11px;color:var(--text-muted);">SELECTED 6-HOP SIGNAL TRACE</span>
            <h3 class="card-title" style="margin-top:2px;">${activeChain.label}</h3>
          </div>
          <span class="chip" style="background:${activeSt.bg};border-color:${activeSt.border};color:${activeSt.color};">${activeSt.label}</span>
        </div>
        <div class="wb-hops">
          ${hops
            .map(
              (h) => `
            <div class="wb-hop ${h.filled ? "filled" : ""}">
              <div class="wb-hop-title">${h.title}</div>
              <div class="wb-hop-val mono">${h.val}</div>
            </div>
          `
            )
            .join("")}
        </div>
      </div>
    `
        : ""
    }

    <!-- On-Site Photo Pinboard -->
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">On-Site Truck I/O &amp; JBT Photo Pinboard</h2>
          <div style="font-size:13.5px;color:var(--text-muted);margin-top:2px;">
            Snap real photos of Peacock A/B/B2 I/O bays or stadium JBT boxes. Saved privately offline on your phone.
          </div>
        </div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
        <input id="wbPhotoLabel" class="search-input" style="flex:1;min-width:180px;" placeholder="Label (e.g. Peacock A BNC Bay)" />
        <label class="btn primary" style="cursor:pointer;justify-content:center;">
          📷 Snap / Attach Photo
          <input type="file" id="wbPhotoInput" accept="image/*" style="display:none;" />
        </label>
      </div>
      ${
        photos.length === 0
          ? `<div style="background:var(--bg-elev);border:1px dashed var(--border-strong);border-radius:10px;padding:18px;text-align:center;font-size:13.5px;color:var(--text-muted);">
               No photos pinned yet. Tap <strong>📷 Snap / Attach Photo</strong> on site to keep real bulkhead &amp; JBT photos right here.
             </div>`
          : `<div class="grid-3">
              ${photos
                .map(
                  (ph) => `
                <div class="media-card">
                  <img src="${ph.dataUrl}" alt="${escAttr(ph.label)}" onclick="openLightbox('${ph.dataUrl}', '${escAttr(ph.label)}')" />
                  <div class="media-caption" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                    <div>
                      <strong>${ph.label}</strong>
                      <div class="mono" style="font-size:11px;color:var(--text-muted);">${ph.addedAt}</div>
                    </div>
                    <button class="btn" data-delphoto="${ph.id}" style="min-height:34px;padding:4px 10px;color:#fca5a5;">✕</button>
                  </div>
                </div>
              `
                )
                .join("")}
             </div>`
      }
    </div>
  `;

  // Category select
  const gSel = container.querySelector("#wbGroupSelect");
  if (gSel) gSel.addEventListener("change", (e) => onUpdate({ group: e.target.value }, true));

  // Search box
  const sInput = container.querySelector("#wbSearch");
  if (sInput) {
    sInput.addEventListener("input", (e) => {
      onUpdate({ query: e.target.value }, true);
      const ref = document.getElementById("wbSearch");
      if (ref) {
        ref.focus();
        ref.setSelectionRange(ref.value.length, ref.value.length);
      }
    });
  }

  // Expand / Collapse All
  const tAll = container.querySelector("#wbToggleAllBtn");
  if (tAll) tAll.addEventListener("click", () => onUpdate({ expandAll: !expandAll }, true));

  // Tap summary to toggle individual accordion card
  container.querySelectorAll("[data-wbtoggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.wbtoggle;
      onUpdate({ expandedId: expandedId === id && !expandAll ? null : id, expandAll: false }, true);
    });
  });

  // Auto-save fields in place
  container.querySelectorAll("[data-wb-field]").forEach((inp) => {
    const field = inp.dataset.wbField;
    const id = inp.dataset.wbId;
    const evName = inp.tagName === "SELECT" ? "change" : "input";
    inp.addEventListener(evName, (e) => {
      const nextEntries = {
        ...entries,
        [id]: { ...(entries[id] || {}), [field]: e.target.value }
      };
      onUpdate({ entries: nextEntries, expandedId: id }, field === "status");
    });
  });

  // Add / Remove Custom Path
  const addBtn = container.querySelector("#wbAddRowBtn");
  if (addBtn) addBtn.addEventListener("click", () => onUpdate({ showAddForm: !wbState.showAddForm }, true));
  const cancelBtn = container.querySelector("#wbCancelAdd");
  if (cancelBtn) cancelBtn.addEventListener("click", () => onUpdate({ showAddForm: false }, true));

  const cForm = container.querySelector("#wbCustomForm");
  if (cForm) {
    cForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const label = container.querySelector("#newLabel").value.trim();
      if (!label) return;
      const newChain = {
        id: "custom-" + Date.now(),
        group: "custom",
        label,
        model: container.querySelector("#newModel").value.trim() || "Custom / On-Site Source",
        cable: container.querySelector("#newCable").value.trim() || "BNC",
        defaultDest: container.querySelector("#newDest").value.trim() || "TBD",
        hazard: ""
      };
      onUpdate({ customChains: [...customChains, newChain], showAddForm: false, expandedId: newChain.id, group: "all" }, true);
    });
  }

  container.querySelectorAll("[data-wbdel]").forEach((btn) => {
    btn.addEventListener("click", () => {
      onUpdate({ customChains: customChains.filter((c) => c.id !== btn.dataset.wbdel) }, true);
    });
  });

  // Photo attach & delete
  const phInput = container.querySelector("#wbPhotoInput");
  if (phInput) {
    phInput.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await compressImageFile(file);
        const labelInp = container.querySelector("#wbPhotoLabel");
        const label = (labelInp?.value || "").trim() || file.name.replace(/\.[^.]+$/, "");
        const added = {
          id: "ph-" + Date.now(),
          label,
          dataUrl,
          addedAt: new Date().toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
        };
        onUpdate({ photos: [added, ...photos] }, true);
      } catch {
        alert("Could not save photo (browser storage limit may be reached).");
      }
    });
  }

  container.querySelectorAll("[data-delphoto]").forEach((btn) => {
    btn.addEventListener("click", () => {
      onUpdate({ photos: photos.filter((p) => p.id !== btn.dataset.delphoto) }, true);
    });
  });

  // Copy Text
  const copyBtn = container.querySelector("#wbCopyTextBtn");
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const lines = [
        `${data.EVENT_META.title} — SIGNAL FLOW & I/O PATCH BOOK (${counts.faxed + counts.sync}/${counts.total} Verified)`,
        ...allChains.map((c) => {
          const e = entries[c.id] || {};
          const st = getStatusDef(e.status || "pending").label.toUpperCase();
          return `[${st}] ${c.label} | ${c.cable} | JBT: ${e.jbt || "-"} | I/O: ${e.truckIo || "-"} | CCU: ${e.ccu || "-"} | EQX: ${e.eqx || "-"} | Dest: ${c.defaultDest}${e.note ? " | Note: " + e.note : ""}`;
        })
      ].join("\n");
      try {
        await navigator.clipboard.writeText(lines);
        const orig = copyBtn.textContent;
        copyBtn.textContent = "✓ Copied";
        setTimeout(() => (copyBtn.textContent = orig), 2200);
      } catch {
        alert(lines);
      }
    });
  }

  // Export CSV
  const csvBtn = container.querySelector("#wbExportCsvBtn");
  if (csvBtn) {
    csvBtn.addEventListener("click", () => {
      const escCsv = (s) => `"${String(s || "").replace(/"/g, '""')}"`;
      const header = ["Group", "Path", "Model/Vendor", "Cable", "Status", "Venue JBT/Box", "Truck Side I/O", "CCU/BPU/FS", "EQX In/Out", "Destination", "Notes"];
      const rows = allChains.map((c) => {
        const e = entries[c.id] || {};
        return [c.group, c.label, c.model, c.cable, getStatusDef(e.status || "pending").label, e.jbt, e.truckIo, e.ccu, e.eqx, c.defaultDest, e.note].map(escCsv).join(",");
      });
      const blob = new Blob([[header.map(escCsv).join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "signal-flow-io-book.csv";
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  // Export / Import JSON
  const expJsonBtn = container.querySelector("#wbExportJsonBtn");
  if (expJsonBtn) {
    expJsonBtn.addEventListener("click", () => {
      const bundle = { exportedAt: new Date().toISOString(), entries, customChains };
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "v1-signal-flow-backup.json";
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  const impInput = container.querySelector("#wbImportJsonInput");
  if (impInput) {
    impInput.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!parsed || typeof parsed !== "object") throw new Error("Invalid JSON");
        onUpdate(
          {
            entries: { ...entries, ...(parsed.entries || {}) },
            customChains: Array.isArray(parsed.customChains) ? parsed.customChains : customChains
          },
          true
        );
      } catch {
        alert("Invalid signal flow JSON file.");
      }
    });
  }
}
