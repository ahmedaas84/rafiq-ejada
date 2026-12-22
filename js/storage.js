/* ==========================================================================
   رفيق إجادة — طبقة التخزين المزدوجة (حفظ مباشر على القرص عبر الخادم المحلي
   + احتياطي تلقائي عبر IndexedDB / LocalStorage عند التشغيل المباشر)
   ========================================================================== */

(function (global) {
  "use strict";

  const LS_KEY = "ejada_desk_teachers_edition_v1";
  const IDB_NAME = "EjadaDeskTeachersDB";
  const IDB_STORE = "files";

  let desktopMode = false;
  let desktopInfo = null;
  let idbPromise = null;

  function openIDB() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve) => {
      if (!global.indexedDB) return resolve(null);
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE, { keyPath: "id" });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return idbPromise;
  }

  async function idbPut(id, dataUrl) {
    const db = await openIDB();
    if (!db) return false;
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put({ id, dataUrl });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  }

  async function idbGet(id) {
    const db = await openIDB();
    if (!db) return null;
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => resolve(req.result ? req.result.dataUrl : null);
      req.onerror = () => resolve(null);
    });
  }

  async function idbDelete(id) {
    const db = await openIDB();
    if (!db) return;
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async function init() {
    if (location.protocol.startsWith("http")) {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        if (res.ok) {
          const info = await res.json();
          if (info && info.ok) {
            desktopMode = true;
            desktopInfo = info;
          }
        }
      } catch {
        desktopMode = false;
      }
    }
    return { desktopMode, desktopInfo };
  }

  async function loadState() {
    if (desktopMode) {
      try {
        const res = await fetch("/api/state", { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          if (json.exists && json.data && Array.isArray(json.data.profiles)) {
            return json.data;
          }
        }
      } catch {}
    }

    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.profiles)) {
          return parsed;
        }
      }
    } catch {}

    return global.EjadaDefaults.createInitialState();
  }

  let saveTimer = null;
  async function saveState(state) {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch {}

    if (desktopMode) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        try {
          await fetch("/api/state", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(state)
          });
        } catch {}
      }, 150);
    }
  }

  async function saveEvidenceFile({ profileName, goalIndex, kpiIndex, evidenceId, filename, mimeType, dataUrl }) {
    if (desktopMode) {
      const res = await fetch("/api/evidence/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileName,
          goalIndex,
          kpiIndex,
          evidenceId,
          filename,
          mimeType,
          dataBase64: dataUrl
        })
      });
      if (res.ok) {
        const out = await res.json();
        if (out.ok) {
          return { storage: "disk", relPath: out.relPath, size: out.size };
        }
      }
    }

    // Fallback: IndexedDB (or inline for small files if IDB unavailable)
    const ok = await idbPut(evidenceId, dataUrl);
    return {
      storage: ok ? "idb" : "inline",
      inlineData: ok ? null : dataUrl,
      size: Math.round((dataUrl.length * 3) / 4)
    };
  }

  async function getEvidenceUrl(ev) {
    if (!ev) return null;
    if (ev.storage === "disk" && ev.relPath && desktopMode) {
      return `/api/evidence/file?path=${encodeURIComponent(ev.relPath)}`;
    }
    if (ev.storage === "idb") {
      return await idbGet(ev.id);
    }
    if (ev.inlineData) return ev.inlineData;
    return null;
  }

  async function getEvidenceBlob(ev) {
    const url = await getEvidenceUrl(ev);
    if (!url) return null;
    try {
      const res = await fetch(url);
      return await res.blob();
    } catch {
      return null;
    }
  }

  async function deleteEvidenceFile(ev) {
    if (!ev) return;
    if (ev.storage === "disk" && ev.relPath && desktopMode) {
      try {
        await fetch("/api/evidence/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ relPath: ev.relPath })
        });
      } catch {}
    } else if (ev.storage === "idb") {
      await idbDelete(ev.id);
    }
  }

  async function openDiskFolder(sub = "evidence") {
    if (!desktopMode) return false;
    try {
      const res = await fetch("/api/open-folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sub })
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function startMobileBridge() {
    if (!desktopMode) return { ok: false, error: "ميزة ربط QR تعمل في نسخة سطح المكتب فقط." };
    try {
      const res = await fetch("/api/mobile-bridge/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      return await res.json();
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  async function getMobileBridgeStatus() {
    if (!desktopMode) return { ok: false, active: false };
    try {
      const res = await fetch("/api/mobile-bridge/status", { cache: "no-store" });
      return await res.json();
    } catch {
      return { ok: false, active: false };
    }
  }

  async function stopMobileBridge() {
    if (!desktopMode) return;
    try {
      await fetch("/api/mobile-bridge/stop", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    } catch {}
  }

  async function clearAllData() {
    try { localStorage.removeItem(LS_KEY); } catch {}
    const db = await openIDB();
    if (db) {
      await new Promise((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE, "readwrite");
          tx.objectStore(IDB_STORE).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch { resolve(); }
      });
    }
    const fresh = global.EjadaDefaults.createInitialState();
    if (desktopMode) {
      try {
        await fetch("/api/state", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(fresh)
        });
      } catch {}
    }
    return fresh;
  }

  global.EjadaStorage = {
    init,
    isDesktopMode: () => desktopMode,
    getDesktopInfo: () => desktopInfo,
    loadState,
    saveState,
    saveEvidenceFile,
    getEvidenceUrl,
    getEvidenceBlob,
    deleteEvidenceFile,
    openDiskFolder,
    startMobileBridge,
    getMobileBridgeStatus,
    stopMobileBridge,
    clearAllData
  };
})(window);
