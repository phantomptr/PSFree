(function () {
  "use strict";

  var PAYLOADS = {
    nexHEN: {
      id: "nexHEN",
      name: "nexHEN",
      path: "./payloads/nexHEN/nexHEN-PS4.bin"
    },
    GoldHEN: {
      id: "GoldHEN",
      name: "GoldHEN",
      path: "./payloads/GoldHEN/goldhen.bin"
    }
  };

  var MAX_ATTEMPTS = 3;

  var STORAGE = {
    flavor: "psfree.flavor",
    autoJailbreak: "psfree.autoJailbreak",
    autoRetry: "psfree.autoRetry",
    showLog: "psfree.showLog"
  };

  var SESSION = {
    attempt: "psfree.attempt",
    retryPending: "psfree.retryPending",
    loaded: "psfree.loaded"
  };

  var els = {
    body: document.body,
    fwStatus: document.getElementById("fw-status"),
    statusBadge: document.getElementById("status-badge"),
    headline: document.getElementById("headline"),
    subline: document.getElementById("subline"),
    button: document.getElementById("jailbreak"),
    progress: document.getElementById("progress"),
    progressFill: document.getElementById("progress-fill"),
    loaderText: document.getElementById("loader-text"),
    steps: document.querySelectorAll(".step"),
    flavorButtons: document.querySelectorAll(".flavor"),
    platformNote: document.getElementById("platform-note"),
    logPanel: document.getElementById("log-panel"),
    logToggle: document.getElementById("log-toggle"),
    logClear: document.getElementById("log-clear"),
    logConsole: document.getElementById("console"),
    settingsBtn: document.getElementById("settings-btn"),
    settingsPopup: document.getElementById("settings-popup"),
    overlay: document.getElementById("overlay-popup"),
    closeSettings: document.getElementById("close-settings"),
    ckbaj: document.getElementById("ckbaj"),
    ckbAutoRetry: document.getElementById("ckbAutoRetry"),
    ckbLog: document.getElementById("ckbLog"),
    cacheStatus: document.getElementById("cache-status"),
    updateCacheBtn: document.getElementById("update-cache-btn")
  };

  var platform = { isPS4: false, fw: null, supported: false, label: "" };
  var flavor = "nexHEN";
  var settings = { autoJailbreak: false, autoRetry: true, showLog: false };
  var busy = false;
  var errorState = false;
  var countdownTimer = null;
  var reloadTimer = null;
  var logVisible = false;

  // ---------- storage helpers ----------

  function storageGet(storage, key) {
    try {
      return storage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function storageSet(storage, key, value) {
    try {
      storage.setItem(key, value);
    } catch (e) {
      // Storage can be unavailable in private modes; ignore.
    }
  }

  function storageRemove(storage, key) {
    try {
      storage.removeItem(key);
    } catch (e) {}
  }

  function settingGet(key) {
    return storageGet(localStorage, key);
  }

  function settingSet(key, value) {
    storageSet(localStorage, key, value);
  }

  function sessionGet(key) {
    return storageGet(sessionStorage, key);
  }

  function sessionSet(key, value) {
    storageSet(sessionStorage, key, value);
  }

  function sessionRemove(key) {
    storageRemove(sessionStorage, key);
  }

  // ---------- logging ----------

  function logLine(text) {
    if (!els.logConsole) return;
    var now = new Date();
    var h = ("0" + now.getHours()).slice(-2);
    var m = ("0" + now.getMinutes()).slice(-2);
    var s = ("0" + now.getSeconds()).slice(-2);
    els.logConsole.textContent += "[" + h + ":" + m + ":" + s + "] " + text + "\n";
    els.logConsole.scrollTop = els.logConsole.scrollHeight;
  }

  function setLogVisible(show) {
    logVisible = !!show;
    if (els.logPanel) {
      if (logVisible) {
        els.logPanel.removeAttribute("hidden");
      } else {
        els.logPanel.setAttribute("hidden", "");
      }
    }
    if (els.logToggle) {
      els.logToggle.textContent = logVisible ? "Hide log" : "Show log";
      els.logToggle.setAttribute("aria-expanded", logVisible ? "true" : "false");
    }
  }

  // ---------- settings / flavor ----------

  function loadSettings() {
    var aj = settingGet(STORAGE.autoJailbreak);
    if (aj === null) {
      settings.autoJailbreak = settingGet("autojbstate") === "true";
    } else {
      settings.autoJailbreak = aj === "1";
    }

    var ar = settingGet(STORAGE.autoRetry);
    settings.autoRetry = ar === null ? true : ar === "1";

    var lg = settingGet(STORAGE.showLog);
    if (lg === null) {
      settings.showLog = settingGet("dbugc") === "true";
    } else {
      settings.showLog = lg === "1";
    }
  }

  function saveSetting(key, enabled) {
    settingSet(key, enabled ? "1" : "0");
  }

  function applySettingsToUI() {
    if (els.ckbaj) els.ckbaj.checked = settings.autoJailbreak;
    if (els.ckbAutoRetry) els.ckbAutoRetry.checked = settings.autoRetry;
    if (els.ckbLog) els.ckbLog.checked = settings.showLog;
    setLogVisible(settings.showLog);
  }

  function loadFlavor() {
    var saved = settingGet(STORAGE.flavor);
    if (saved !== "nexHEN" && saved !== "GoldHEN") {
      var legacy = settingGet("selectedHEN");
      if (legacy === "GoldHEN" || legacy === "nexHEN") {
        saved = legacy;
      } else if (settingGet("GoldHEN") && !settingGet("nexHEN")) {
        saved = "GoldHEN";
      } else {
        saved = "nexHEN";
      }
      settingSet(STORAGE.flavor, saved);
    }
    return saved;
  }

  function renderFlavor() {
    for (var i = 0; i < els.flavorButtons.length; i++) {
      var btn = els.flavorButtons[i];
      var active = btn.getAttribute("data-flavor") === flavor;
      btn.className = "flavor" + (active ? " active" : "");
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      btn.disabled = busy;
    }
  }

  function setFlavor(next) {
    if (busy || !PAYLOADS[next] || flavor === next) return;
    flavor = next;
    settingSet(STORAGE.flavor, next);
    renderFlavor();
    if (errorState) return;
    if (countdownTimer) {
      els.subline.textContent = "Press the button to start now. Selected payload: " + PAYLOADS[flavor].name + ".";
      return;
    }
    if (isLoadedSession()) {
      var loaded = null;
      try {
        loaded = JSON.parse(sessionGet(SESSION.loaded) || "null");
      } catch (e) {
        loaded = null;
      }
      var loadedName = loaded && loaded.name ? loaded.name : "Payload";
      els.subline.textContent = loadedName + " is loaded. Press the button to load " + PAYLOADS[flavor].name + ".";
      return;
    }
    els.subline.textContent = "Runs the PS4 9.00 exploit and loads " + PAYLOADS[flavor].name + ".";
  }

  function isLoadedSession() {
    return sessionGet(SESSION.loaded) !== null;
  }

  // ---------- platform ----------

  function detectPlatform() {
    var ua = navigator.userAgent || "";
    var ps4 = /PlayStation(?:;\s*PlayStation)?(?: 4\/| 4 )?(\d+\.\d+)/.exec(ua);
    if (ps4) {
      var fw = ps4[1];
      return { isPS4: true, fw: fw, supported: fw === "9.00", label: "PS4 " + fw };
    }

    var os = "Unknown";
    if (/Android/.test(ua)) os = "Android";
    else if (/iPhone|iPad|iPod/.test(ua)) os = "iOS";
    else if (/Macintosh/.test(ua)) os = "macOS";
    else if (/Windows/.test(ua)) os = "Windows";
    else if (/Linux/.test(ua)) os = "Linux";
    return { isPS4: false, fw: null, supported: false, label: os };
  }

  function renderPlatform() {
    if (platform.supported) {
      els.fwStatus.textContent = "PS4 9.00 · Compatible";
      els.fwStatus.className = "brand-sub ok";
      els.platformNote.textContent = "";
      els.platformNote.className = "platform-note";
      document.title = "PhantomPtr PSFree";
    } else if (platform.isPS4) {
      els.fwStatus.textContent = platform.label + " · Unsupported";
      els.fwStatus.className = "brand-sub err";
      els.platformNote.textContent = "This jailbreak is only for PS4 firmware 9.00. Current firmware: " + platform.fw + ".";
      els.platformNote.className = "platform-note warn";
      document.title = "PhantomPtr PSFree | " + platform.fw;
    } else {
      els.fwStatus.textContent = platform.label + " · Preview";
      els.fwStatus.className = "brand-sub warn";
      els.platformNote.textContent = "Preview mode — open this page in the PS4 9.00 browser to jailbreak.";
      els.platformNote.className = "platform-note warn";
      document.title = "PhantomPtr PSFree | Preview";
    }
  }

  // ---------- rendering state ----------

  function setProgress(percent, tone) {
    if (!els.progressFill) return;
    var p = Math.max(0, Math.min(100, percent));
    els.progressFill.style.width = p + "%";
    els.progress.className = "progress" + (tone ? " " + tone : "");
  }

  function setSteps(stepName, failed) {
    var order = ["exploit", "payload", "done"];
    var activeIndex = order.indexOf(stepName);
    for (var i = 0; i < els.steps.length; i++) {
      var step = els.steps[i];
      var idx = order.indexOf(step.getAttribute("data-step"));
      var cls = "step";
      if (failed && idx === activeIndex) {
        cls += " error";
      } else if (activeIndex === 2 && idx <= 2) {
        cls += " done";
      } else if (activeIndex > idx) {
        cls += " done";
      } else if (idx === activeIndex) {
        cls += " active";
      }
      step.className = cls;
    }
  }

  function showRunning(payload) {
    busy = true;
    errorState = false;
    els.statusBadge.textContent = "Running";
    els.statusBadge.className = "status-badge running";
    els.headline.textContent = "Jailbreaking…";
    els.subline.textContent = "Keep the console on. Loading " + payload.name + ".";
    els.loaderText.textContent = "Starting exploit…";
    els.button.className = "ps-btn busy";
    els.button.disabled = true;
    setProgress(5, "");
    setSteps("exploit");
    renderFlavor();
  }

  function showIdle() {
    busy = false;
    errorState = false;
    els.statusBadge.textContent = "Ready";
    els.statusBadge.className = "status-badge idle";
    els.headline.textContent = "Press to jailbreak";
    els.subline.textContent = "Runs the PS4 9.00 exploit and loads " + PAYLOADS[flavor].name + ".";
    els.loaderText.textContent = "Ready";
    els.button.className = "ps-btn";
    els.button.disabled = !platform.supported;
    setProgress(0, "");
    setSteps("");
    renderFlavor();
  }

  function showLoadedState(info) {
    busy = false;
    errorState = false;
    var payload = PAYLOADS[info.flavor] || PAYLOADS[flavor];
    var name = info.name || payload.name;
    els.statusBadge.textContent = "Jailbroken";
    els.statusBadge.className = "status-badge success";
    els.headline.textContent = name + " loaded";
    els.subline.textContent = "Jailbreak complete. You can close the browser and play, or press the button to load " + name + " again.";
    els.loaderText.textContent = "Ready — " + name + " is active";
    els.button.className = "ps-btn success";
    els.button.disabled = !platform.supported;
    setProgress(100, "success");
    setSteps("done");
    renderFlavor();
  }

  function showErrorState(message, stage) {
    busy = false;
    errorState = true;
    window.__psfreeJailbreakRunning = false;
    var stepName = stage === "payload" ? "payload" : "exploit";
    els.statusBadge.textContent = "Failed";
    els.statusBadge.className = "status-badge error";
    els.headline.textContent = "Jailbreak failed";
    els.subline.textContent = message;
    els.loaderText.textContent = "Press the button to try again";
    els.button.className = "ps-btn error";
    els.button.disabled = !platform.supported;
    setSteps(stepName, true);
    els.progress.className = "progress error";
    renderFlavor();
    if (!logVisible) setLogVisible(true);
  }

  // ---------- reload handling ----------

  function clearReloadTimer() {
    if (reloadTimer) {
      clearTimeout(reloadTimer);
      reloadTimer = null;
    }
  }

  function cancelCountdown() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  function startCountdown(seconds) {
    var remaining = seconds;
    cancelCountdown();
    els.statusBadge.textContent = "Auto";
    els.statusBadge.className = "status-badge warn";
    els.headline.textContent = "Auto-jailbreak in " + remaining + "…";
    els.subline.textContent = "Press the button to start now. Selected payload: " + PAYLOADS[flavor].name + ".";
    els.loaderText.textContent = "Starting automatically…";
    els.button.className = "ps-btn";
    els.button.disabled = false;
    countdownTimer = setInterval(function () {
      remaining -= 1;
      if (remaining <= 0) {
        cancelCountdown();
        startJailbreak();
        return;
      }
      els.headline.textContent = "Auto-jailbreak in " + remaining + "…";
    }, 1000);
  }

  // ---------- exploit / payload flow ----------

  function errorText(error) {
    if (!error) return "Unknown error";
    if (typeof error === "string") return error;
    if (error.message) return String(error.message);
    return String(error);
  }

  function handleStage(stage, detail, progress) {
    if (!busy && window.__psfreeJailbreakRunning !== true) return;
    if (stage === "webkit" || stage === "kernel") {
      setSteps("exploit");
    } else if (stage === "payload") {
      setSteps("payload");
    } else if (stage === "done") {
      setSteps("done");
    }
    if (typeof progress === "number") {
      setProgress(progress, "");
    }
    if (detail) {
      els.loaderText.textContent = detail;
    }
  }

  function handleSuccess(info) {
    cancelCountdown();
    clearReloadTimer();
    busy = false;
    errorState = false;
    window.__psfreeJailbreakRunning = false;

    var payload = PAYLOADS[flavor] || PAYLOADS.nexHEN;
    var loadedInfo = {
      flavor: flavor,
      name: payload.name,
      path: payload.path,
      at: Date.now()
    };
    sessionSet(SESSION.loaded, JSON.stringify(loadedInfo));
    sessionRemove(SESSION.retryPending);
    sessionRemove(SESSION.attempt);

    els.statusBadge.textContent = "Success";
    els.statusBadge.className = "status-badge success";
    els.headline.textContent = payload.name + " loaded";
    els.subline.textContent = "Jailbreak complete. Reloading to finish…";
    els.loaderText.textContent = "Payload loaded — reloading…";
    els.button.className = "ps-btn success";
    els.button.disabled = true;
    setProgress(100, "success");
    setSteps("done");
    renderFlavor();
    logLine("Success: " + payload.name + " loaded.");

    reloadTimer = setTimeout(function () {
      window.location.reload();
    }, 1500);
  }

  function handleFailure(error, stage) {
    var message = errorText(error);
    var st = stage || "webkit";
    logLine("Failure (" + st + "): " + message);

    if (!busy && window.__psfreeJailbreakRunning !== true) {
      return;
    }
    if (errorState) {
      return;
    }
    cancelCountdown();

    // Payload failed after the kernel was patched: retry the payload without
    // re-running the exploit.
    if (st === "payload" && window.__psfreeKernelPatched) {
      sessionRemove(SESSION.retryPending);
      sessionRemove(SESSION.attempt);
      showErrorState(message, "payload");
      return;
    }

    var attemptRaw = parseInt(sessionGet(SESSION.attempt) || "1", 10);
    var attempt = attemptRaw >= 1 ? attemptRaw : 1;

    if (settings.autoRetry && attempt < MAX_ATTEMPTS) {
      var next = attempt + 1;
      sessionSet(SESSION.attempt, String(next));
      sessionSet(SESSION.retryPending, "1");
      busy = true;
      errorState = false;
      window.__psfreeJailbreakRunning = true;
      els.statusBadge.textContent = "Retrying";
      els.statusBadge.className = "status-badge running";
      els.headline.textContent = "Attempt " + attempt + " failed";
      els.subline.textContent = message;
      els.loaderText.textContent = "Reloading to retry (" + next + "/" + MAX_ATTEMPTS + ")…";
      els.button.className = "ps-btn busy";
      els.button.disabled = true;
      setSteps(st === "payload" ? "payload" : "exploit", true);
      els.progress.className = "progress error";
      renderFlavor();
      logLine("Auto-retry " + next + "/" + MAX_ATTEMPTS + " after reload.");
      reloadTimer = setTimeout(function () {
        window.location.reload();
      }, 1800);
      return;
    }

    sessionRemove(SESSION.retryPending);
    sessionRemove(SESSION.attempt);
    showErrorState(message, st);
  }

  async function runExploitFlow(payload) {
    if (window.__psfreeKernelPatched) {
      var lapse = await import("../psfree/lapse.mjs");
      try {
        var loaded = await lapse.loadPayload(payload.path);
        if (!loaded) throw new Error("Payload load already in progress.");
      } catch (e) {
        handleFailure(e, e.psfreeStage || "payload");
        return;
      }
      handleSuccess({ path: payload.path });
      return;
    }

    // alert.mjs starts psfree.mjs, which reports stages through __psfreeUI.
    await import("../psfree/alert.mjs");
  }

  function startJailbreak(options) {
    options = options || {};
    if (busy) return;
    if (!platform.supported) {
      logLine("Jailbreak requires PS4 firmware 9.00.");
      return;
    }

    cancelCountdown();
    clearReloadTimer();
    if (!options.resumeAttempt) {
      sessionSet(SESSION.attempt, "1");
    }
    sessionRemove(SESSION.retryPending);
    sessionRemove(SESSION.loaded);

    busy = true;
    errorState = false;
    window.__psfreeJailbreakRunning = true;

    var payload = PAYLOADS[flavor];
    window.payload_path = payload.path;
    if (els.logConsole) els.logConsole.textContent = "";
    showRunning(payload);
    logLine("Starting jailbreak with " + payload.name + " (attempt " + (sessionGet(SESSION.attempt) || "1") + "/" + MAX_ATTEMPTS + ")");

    runExploitFlow(payload).catch(function (e) {
      handleFailure(e, "webkit");
    });
  }

  async function retryPayloadInPage() {
    if (busy) return;
    var payload = PAYLOADS[flavor];
    cancelCountdown();
    clearReloadTimer();
    busy = true;
    errorState = false;
    window.__psfreeJailbreakRunning = true;
    window.payload_path = payload.path;
    showRunning(payload);
    handleStage("payload", "Retrying payload...", 58);
    logLine("Retrying payload: " + payload.name);
    try {
      var lapse = await import("../psfree/lapse.mjs");
      var loaded = await lapse.loadPayload(payload.path);
      if (!loaded) throw new Error("Payload load already in progress.");
      handleSuccess({ path: payload.path });
    } catch (e) {
      handleFailure(e, e.psfreeStage || "payload");
    }
  }

  function startFreshRetry() {
    cancelCountdown();
    clearReloadTimer();
    sessionSet(SESSION.attempt, "1");
    sessionSet(SESSION.retryPending, "1");
    busy = true;
    errorState = false;
    window.__psfreeJailbreakRunning = true;
    els.statusBadge.textContent = "Retrying";
    els.statusBadge.className = "status-badge running";
    els.loaderText.textContent = "Reloading to retry…";
    els.button.className = "ps-btn busy";
    els.button.disabled = true;
    renderFlavor();
    reloadTimer = setTimeout(function () {
      window.location.reload();
    }, 250);
  }

  function onMainButtonClick() {
    if (busy || !platform.supported) return;
    if (countdownTimer) {
      cancelCountdown();
      startJailbreak();
      return;
    }
    if (errorState) {
      if (window.__psfreeKernelPatched) {
        retryPayloadInPage();
      } else {
        startFreshRetry();
      }
      return;
    }
    startJailbreak();
  }

  // ---------- settings popup ----------

  function openSettings() {
    if (els.settingsPopup) els.settingsPopup.className = "popup open";
    if (els.overlay) els.overlay.className = "overlay open";
    updateCacheStatus();
  }

  function closeSettings() {
    if (els.settingsPopup) els.settingsPopup.className = "popup";
    if (els.overlay) els.overlay.className = "overlay";
  }

  // ---------- offline cache ----------

  function updateAppCache() {
    return new Promise(function (resolve) {
      var appCache = window.applicationCache;
      if (!appCache) {
        resolve({ supported: false, updated: false, error: false });
        return;
      }

      var settled = false;
      function finish(updated, error) {
        if (settled) return;
        settled = true;
        resolve({ supported: true, updated: updated, error: !!error });
      }

      appCache.addEventListener("updateready", function () {
        try {
          appCache.swapCache();
        } catch (e) {}
        finish(true, false);
      });
      appCache.addEventListener("cached", function () { finish(true, false); });
      appCache.addEventListener("noupdate", function () { finish(false, false); });
      appCache.addEventListener("obsolete", function () { finish(false, true); });
      appCache.addEventListener("error", function () { finish(false, true); });

      try {
        if (appCache.status !== appCache.CHECKING && appCache.status !== appCache.DOWNLOADING) {
          appCache.update();
        }
      } catch (e) {
        finish(false, true);
      }

      setTimeout(function () { finish(false, true); }, 120000);
    });
  }

  function refreshServiceWorkerCache() {
    if (!("serviceWorker" in navigator)) {
      return Promise.resolve(false);
    }

    return navigator.serviceWorker.getRegistration().then(function (registration) {
      if (!registration) return false;
      var worker = navigator.serviceWorker.controller || registration.active;
      if (!worker) return false;

      return new Promise(function (resolve) {
        var channel = new MessageChannel();
        var settled = false;
        function finish(ok) {
          if (settled) return;
          settled = true;
          resolve(ok);
        }
        channel.port1.onmessage = function (event) {
          finish(event.data && event.data.type === "cache-refreshed");
        };
        worker.postMessage({ type: "refresh-cache" }, [channel.port2]);
        setTimeout(function () { finish(false); }, 120000);
      });
    }).catch(function () { return false; });
  }

  var serviceWorkerCacheChecked = false;

  function checkServiceWorkerCache() {
    if (serviceWorkerCacheChecked || !navigator.serviceWorker.controller || !navigator.onLine) {
      return;
    }
    serviceWorkerCacheChecked = true;

    fetch("./PSFree.manifest", { cache: "no-cache" }).then(function (response) {
      if (!response.ok) return null;
      return response.text();
    }).then(function (text) {
      if (!text) return;
      var match = text.match(/^# hash: ([0-9a-f]+)/m);
      if (!match) return;
      return caches.keys().then(function (names) {
        if (names.indexOf("phantomptr-psfree-" + match[1]) === -1) {
          navigator.serviceWorker.controller.postMessage({ type: "refresh-cache" });
        }
      });
    }).catch(function () {
      // Offline or CacheStorage unavailable; nothing to do.
    });
  }

  function registerServiceWorker() {
    if (window.applicationCache || !("serviceWorker" in navigator)) {
      return;
    }
    var isLocal = location.hostname === "localhost" || location.hostname === "127.0.0.1";
    if (location.protocol !== "https:" && !isLocal) {
      return;
    }

    try {
      navigator.serviceWorker.register("./sw.js").then(function () {
        navigator.serviceWorker.addEventListener("controllerchange", checkServiceWorkerCache);
        navigator.serviceWorker.ready.then(checkServiceWorkerCache).catch(function () {});
      }).catch(function (e) {
        console.warn("Service worker registration failed:", e);
      });
    } catch (e) {
      console.warn("Service worker registration failed:", e);
    }
  }

  function updateCacheStatus() {
    var el = els.cacheStatus;
    if (!el) return;

    if (window.applicationCache) {
      var states = {
        0: "Not cached",
        1: "Up to date",
        2: "Checking...",
        3: "Downloading...",
        4: "Update ready",
        5: "Obsolete"
      };
      el.textContent = "Offline cache: " + (states[window.applicationCache.status] || "Unknown");
      return;
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistration().then(function (registration) {
        el.textContent = "Offline cache: " + (registration ? "Ready" : "Not cached");
      }).catch(function () {
        el.textContent = "Offline cache: unavailable";
      });
      return;
    }

    el.textContent = "Offline cache: unavailable";
  }

  async function updateSiteCache() {
    if (busy) {
      alert("Jailbreak is in progress. Please wait until it finishes.");
      return;
    }
    if (window.__psfreeCacheUpdating) return;

    var btn = els.updateCacheBtn;
    window.__psfreeCacheUpdating = true;
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Updating cache...";
    }

    try {
      // On the local server, rebuild the manifest first.
      if (location.protocol === "http:") {
        try {
          await fetch("./generate_manifest", { method: "POST" });
        } catch (e) {}
      }

      var result = await updateAppCache();
      if (result.updated) {
        alert("Cache updated. The page will reload.");
        window.location.reload();
        return;
      }

      if (result.supported) {
        if (result.error) {
          alert("Could not update the cache.\nCheck that the server is running and try again.");
        } else {
          alert("Cache is already up to date.");
        }
        return;
      }

      if ("serviceWorker" in navigator) {
        var registration = null;
        try {
          registration = await navigator.serviceWorker.getRegistration();
        } catch (e) {
          registration = null;
        }
        if (registration) {
          var refreshed = await refreshServiceWorkerCache();
          if (refreshed) {
            alert("Cache updated. The page will reload.");
            window.location.reload();
          } else {
            alert("Could not update the cache.\nCheck that the server is running and try again.");
          }
          return;
        }
      }

      if (window.caches) {
        try {
          var keys = await caches.keys();
          for (var i = 0; i < keys.length; i++) {
            await caches.delete(keys[i]);
          }
        } catch (e) {}
      }
      alert("Cache cleared. The page will reload.");
      window.location.reload(true);
    } finally {
      window.__psfreeCacheUpdating = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Update Cache";
      }
    }
  }

  // ---------- wiring ----------

  window.__psfreeUI = {
    setStage: handleStage,
    success: handleSuccess,
    fail: handleFailure
  };

  function bindEvents() {
    els.button.addEventListener("click", onMainButtonClick);

    for (var i = 0; i < els.flavorButtons.length; i++) {
      (function (btn) {
        btn.addEventListener("click", function () {
          setFlavor(btn.getAttribute("data-flavor"));
        });
      })(els.flavorButtons[i]);
    }

    els.logToggle.addEventListener("click", function () {
      settings.showLog = !settings.showLog;
      saveSetting(STORAGE.showLog, settings.showLog);
      if (els.ckbLog) els.ckbLog.checked = settings.showLog;
      setLogVisible(settings.showLog);
    });

    els.logClear.addEventListener("click", function () {
      if (els.logConsole) els.logConsole.textContent = "";
    });

    els.settingsBtn.addEventListener("click", openSettings);
    els.closeSettings.addEventListener("click", closeSettings);
    els.overlay.addEventListener("click", closeSettings);

    els.ckbaj.addEventListener("change", function (e) {
      settings.autoJailbreak = e.target.checked;
      saveSetting(STORAGE.autoJailbreak, settings.autoJailbreak);
    });

    els.ckbAutoRetry.addEventListener("change", function (e) {
      settings.autoRetry = e.target.checked;
      saveSetting(STORAGE.autoRetry, settings.autoRetry);
    });

    els.ckbLog.addEventListener("change", function (e) {
      settings.showLog = e.target.checked;
      saveSetting(STORAGE.showLog, settings.showLog);
      setLogVisible(settings.showLog);
    });

    els.updateCacheBtn.addEventListener("click", function () {
      updateSiteCache();
    });
  }

  function init() {
    platform = detectPlatform();
    flavor = loadFlavor();
    loadSettings();
    applySettingsToUI();
    renderPlatform();
    renderFlavor();
    bindEvents();
    registerServiceWorker();

    var loaded = null;
    try {
      loaded = JSON.parse(sessionGet(SESSION.loaded) || "null");
    } catch (e) {
      loaded = null;
    }

    if (loaded && loaded.flavor && PAYLOADS[loaded.flavor] && platform.supported) {
      // Keep the picker in sync with the payload that is actually loaded.
      flavor = loaded.flavor;
      settingSet(STORAGE.flavor, flavor);
      renderFlavor();
      showLoadedState(loaded);
      return;
    }

    if (sessionGet(SESSION.retryPending) === "1" && platform.supported) {
      sessionRemove(SESSION.retryPending);
      showIdle();
      els.logConsole.textContent = "";
      els.statusBadge.textContent = "Retrying";
      els.statusBadge.className = "status-badge running";
      els.headline.textContent = "Retrying jailbreak…";
      els.subline.textContent = "Attempt " + (sessionGet(SESSION.attempt) || "1") + " of " + MAX_ATTEMPTS;
      els.loaderText.textContent = "Starting exploit…";
      els.button.className = "ps-btn busy";
      els.button.disabled = true;
      reloadTimer = setTimeout(function () {
        startJailbreak({ resumeAttempt: true });
      }, 500);
      return;
    }

    showIdle();
    if (platform.supported && settings.autoJailbreak) {
      startCountdown(3);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
