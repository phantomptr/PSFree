const ckbaj = document.getElementById('ckbaj');
const ckbdc = document.getElementById('ckbdc');
const visibleDiv = localStorage.getItem('visibleDiv') || 'jailbreak-page';
const savedaj = localStorage.getItem('autojbstate');
const savedc = localStorage.getItem('dbugc');
const menuBtns = document.querySelectorAll('.menu-btn');
const psBtns = document.querySelectorAll('.ps-btn');
const plsbtn = document.querySelectorAll('.button-container button');
const consoleDev = document.getElementById("console");


var ps4fw

window.addEventListener('DOMContentLoaded', loadsettings);

document.getElementById('jailbreak').addEventListener('click', () => {
  jailbreak();
});

document.getElementById('binloader').addEventListener('click', () => {
  binloader();
});

document.querySelectorAll('button[data-func]').forEach(button => {
  button.addEventListener('click', () => {
    const payload = button.getAttribute('data-func');
    Loadpayloads(payload);
  });
});

document.querySelectorAll('button[data-elf]').forEach(button => {
  button.addEventListener('click', () => {
    sendElf(button);
  });
});

document.getElementById('elf-binloader-check').addEventListener('click', () => {
  checkBinLoaderStatus();
});

document.getElementById('generate-cache-btn').addEventListener('click', () => {
  if (window.__psfreeJailbreakRunning || window.__psfreeCacheUpdating) {
    alert("A jailbreak or cache update is in progress. Please wait until it finishes.");
    return;
  }
  fetch('./generate_manifest', { method: 'POST' })
    .then(response => response.json())
    .then(data => {
      alert(data.message);
    })
    .catch(error => {
      alert('Error: ' + error + "\nThis option only work on local server !\nPlease make sure you'r server is up.");
    });
});

document.getElementById('update-cache-btn').addEventListener('click', () => {
  if (window.__psfreeJailbreakRunning) {
    alert("Jailbreak is in progress. Please wait until it finishes.");
    return;
  }
  if (window.__psfreeCacheUpdating) {
    return;
  }
  updateSiteCache();
});

document.getElementById('update-exploit').addEventListener('click', () => {
  if (window.__psfreeJailbreakRunning || window.__psfreeCacheUpdating) {
    alert("A jailbreak or cache update is in progress. Please wait until it finishes.");
    return;
  }
  if (!confirm("Update the exploit files from upstream?\nThis overwrites the local exploit modules.")) {
    return;
  }
  fetch('./update_exploit', { method: 'POST' })
    .then(res => res.json())
    .then(data => {
      document.getElementById('console').textContent = data.results.join('\n') + "\nUse Update Cache to apply the new files.";
    })
    .catch(err => {
      alert('Error: ' + err + "\nThis option only work on local server !\nPlease make sure you'r server is up.");
    });
});

function updateAppCache() {
  return new Promise((resolve) => {
    const appCache = window.applicationCache;
    if (!appCache) {
      resolve({ supported: false, updated: false, error: false });
      return;
    }

    let settled = false;
    const finish = (updated, error) => {
      if (settled) return;
      settled = true;
      resolve({ supported: true, updated, error: !!error });
    };

    appCache.addEventListener('updateready', () => {
      try {
        appCache.swapCache();
      } catch (e) {
        console.error("cache swap failed:", e);
      }
      finish(true, false);
    });
    appCache.addEventListener('cached', () => finish(true, false));
    appCache.addEventListener('noupdate', () => finish(false, false));
    appCache.addEventListener('obsolete', () => finish(false, true));
    appCache.addEventListener('error', () => finish(false, true));

    try {
      if (appCache.status !== appCache.CHECKING && appCache.status !== appCache.DOWNLOADING) {
        appCache.update();
      }
    } catch (e) {
      console.error("cache update failed:", e);
      finish(false, true);
    }

    // Do not leave the button stuck if the server never answers.
    setTimeout(() => finish(false, true), 120000);
  });
}

async function refreshServiceWorkerCache() {
  if (!('serviceWorker' in navigator)) {
    return false;
  }

  let registration;
  try {
    registration = await navigator.serviceWorker.getRegistration();
  } catch (e) {
    return false;
  }
  if (!registration) {
    return false;
  }

  const worker = navigator.serviceWorker.controller || registration.active;
  if (!worker) {
    return false;
  }

  return await new Promise((resolve) => {
    const channel = new MessageChannel();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };

    channel.port1.onmessage = (event) => {
      finish(event.data && event.data.type === 'cache-refreshed');
    };
    worker.postMessage({ type: 'refresh-cache' }, [channel.port2]);
    setTimeout(() => finish(false), 120000);
  });
}

let serviceWorkerCacheChecked = false;

async function checkServiceWorkerCache() {
  if (serviceWorkerCacheChecked || !navigator.serviceWorker.controller || !navigator.onLine) {
    return;
  }
  serviceWorkerCacheChecked = true;

  try {
    const response = await fetch('./PSFree.manifest', { cache: 'no-cache' });
    if (!response.ok) {
      return;
    }
    const text = await response.text();
    const hash = (text.match(/^# hash: ([0-9a-f]+)/m) || [])[1];
    if (!hash) {
      return;
    }
    const names = await caches.keys();
    if (!names.includes('phantomptr-psfree-' + hash)) {
      navigator.serviceWorker.controller.postMessage({ type: 'refresh-cache' });
    }
  } catch (e) {
    // Offline or CacheStorage unavailable; nothing to do.
  }
}

function registerServiceWorker() {
  // Application Cache is the offline mechanism on the PS4 browser.
  if (window.applicationCache || !('serviceWorker' in navigator)) {
    return;
  }
  if (location.protocol !== 'https:' &&
      !['localhost', '127.0.0.1'].includes(location.hostname)) {
    return;
  }

  navigator.serviceWorker.register('./sw.js').then(() => {
    navigator.serviceWorker.addEventListener('controllerchange', checkServiceWorkerCache);
    navigator.serviceWorker.ready.then(checkServiceWorkerCache).catch(() => {});
  }).catch((e) => {
    console.warn("Service worker registration failed:", e);
  });
}

async function updateSiteCache() {
  const btn = document.getElementById('update-cache-btn');
  const originalTitle = document.title;
  btn.disabled = true;
  document.title = "Updating cache...";
  window.__psfreeCacheUpdating = true;

  try {
    // A local server can rebuild the manifest; static hosting uses the
    // manifest that is already deployed.
    if (location.protocol === 'http:') {
      try {
        await fetch('./generate_manifest', { method: 'POST' });
      } catch (e) {
        // Ignore: not running on the local server.
      }
    }

    const result = await updateAppCache();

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

    // No Application Cache: refresh the service-worker cache when available.
    if ('serviceWorker' in navigator) {
      let registration = null;
      try {
        registration = await navigator.serviceWorker.getRegistration();
      } catch (e) {
        registration = null;
      }
      if (registration) {
        const refreshed = await refreshServiceWorkerCache();
        if (refreshed) {
          alert("Cache updated. The page will reload.");
          window.location.reload();
        } else {
          alert("Could not update the cache.\nCheck that the server is running and try again.");
        }
        return;
      }
    }

    // No cache API: clear CacheStorage and force a fresh load.
    if (window.caches) {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map(key => caches.delete(key)));
      } catch (e) {
        console.error("failed to clear CacheStorage:", e);
      }
    }
    alert("Cache cleared. The page will reload.");
    window.location.reload(true);
  } finally {
    btn.disabled = false;
    document.title = originalTitle;
    window.__psfreeCacheUpdating = false;
  }
}

ckbaj.addEventListener('change', (e) => {
  localStorage.setItem('autojbstate', e.target.checked);
});

ckbdc.addEventListener('change', (e) => {
  localStorage.setItem('dbugc', e.target.checked);
  if (ckbdc.checked) {
    document.getElementById('DebugConsole').style.display  = 'flex';
  } else {
    document.getElementById('DebugConsole').style.display = 'none';
  }
});

function isHttps() {
  return window.location.protocol === 'https:';
}

function updateCacheStatus() {
  const el = document.getElementById('cache-status');
  if (!el) return;

  if (window.applicationCache) {
    const states = {
      0: 'Not cached',
      1: 'Up to date',
      2: 'Checking...',
      3: 'Downloading...',
      4: 'Update ready',
      5: 'Obsolete'
    };
    el.textContent = 'Offline cache: ' + (states[window.applicationCache.status] || 'Unknown');
    return;
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistration().then((registration) => {
      el.textContent = 'Offline cache: ' + (registration ? 'Ready' : 'Not cached');
    }).catch(() => {
      el.textContent = 'Offline cache: unavailable';
    });
    return;
  }

  el.textContent = 'Offline cache: unavailable';
}

async function loadMultipleModules(files) {
  try {
    // Dynamically import all modules
    const modules = await Promise.all(files.map(file => import(file)));
    return modules; // array of imported modules
  } catch (error) {
    console.error("Error loading modules:", error);
    throw error;
  }
}

function showabout() {
  document.getElementById('about-popup').style.display = 'flex'; // Show popup
  document.getElementById('overlay-popup').style.display = 'block'; // Show overlay
}

function closeabout() {
  document.getElementById('about-popup').style.display = 'none'; // Hide popup
  document.getElementById('overlay-popup').style.display = 'none'; // Hide overlay
}

function showsettings() {
  document.getElementById('settings-popup').style.display = 'flex'; // Show popup
  document.getElementById('overlay-popup').style.display = 'block'; // Show overlay
  updateCacheStatus();
}

function closesettings() {
  document.getElementById('settings-popup').style.display = 'none'; // Hide popup
  document.getElementById('overlay-popup').style.display = 'none'; // Hide overlay
}

function CheckFW() {
  const userAgent = navigator.userAgent;
  const ps4Regex = /PlayStation(?:;\s*PlayStation)?(?: 4\/| 4 )?(\d+\.\d+)/;
  const elementsToHide = [
    'jailbreak-page', 'jailbreak', 'payloads-page',
    'payloadsbtn', 'generate-cache-btn', 'update-exploit', 'settings-btn'
  ];
  
  if (ps4Regex.test(userAgent)) {
    // Extract firmware version using regex
    const match = userAgent.match(ps4Regex);
    const fwVersion = match ? match[1] : "Unknown"; // Get the firmware version or default to "Unknown"

    if (fwVersion === '9.00') {
      document.getElementById('PS4FW').textContent = `PS4 FW: ${fwVersion} | Compatible`;
      document.getElementById('PS4FW').style.color = 'green';
      ps4fw = fwVersion.replace('.', '');
      document.getElementById('install-psfrf').style.display = 'flex';
      document.getElementById('linuxb').style.display = 'flex';
    } else {
      document.getElementById('PS4FW').textContent = `PS4 FW: ${fwVersion || 'Unknown'} | Incompatible`;
      document.getElementById('PS4FW').style.color = 'red';

      elementsToHide.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
    }

    document.title = "PhantomPtr PSFree | " + fwVersion;
  } else {
    let platform = 'Unknown platform';

    if (/Android/.test(userAgent)) platform = 'Android';
    else if (/iPhone|iPad|iPod/.test(userAgent)) platform = 'iOS';
    else if (/Macintosh/.test(userAgent)) platform = 'MacOS';
    else if (/Windows/.test(userAgent)) platform = 'Windows';
    else if (/Linux/.test(userAgent)) platform = 'Linux';

    document.getElementById('PS4FW').textContent = `You're not on a PS4, platform: ${platform}`;
    document.getElementById('PS4FW').style.color = 'red';

    elementsToHide.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });
  }
}

function checksettings() {
  if (localStorage.getItem('HEN')) {
    menuBtns.forEach(el => {
      el.onmouseover = () => el.style.backgroundColor = '#00F0FF';
      el.onmouseout = () => el.style.backgroundColor = '';
    });

    psBtns.forEach(el => {
      el.onmouseover = () => {
      el.style.boxShadow = '0 0px 48px #00F0FF, 0 0px 10px #000c';
        const svg = el.querySelector('svg');
        if (svg) svg.style.fill = '#00F0FF';
      };
      el.onmouseout = () => {
        el.style.boxShadow = '';
        const svg = el.querySelector('svg');
        if (svg) svg.style.fill = '';
      };
    });

    plsbtn.forEach(btn => {
      btn.style.borderColor = '#00F0FF';
      btn.addEventListener('mouseenter', () => {
        btn.style.backgroundColor = '#00F0FF';
      });

      btn.addEventListener('mouseleave', () => {
        btn.style.backgroundColor = ''; 
      });
    });

    document.getElementById('console').style.borderColor = '#00F0FF';
    document.getElementById('header-title').style.borderColor = '#00F0FF';
    document.getElementById('header-title').style.textShadow = '0px 0px 15px #00F0FF';
    
    const containers = document.querySelectorAll('.button-container');
    containers.forEach(container => {
      container.style.borderColor = '#00F0FF';
    });
  } else {
    menuBtns.forEach(el => {
      el.onmouseover = () => el.style.backgroundColor = '#FFB84D';
      el.onmouseout = () => el.style.backgroundColor = '';
    });

    psBtns.forEach(el => {
      el.onmouseover = () => {
        el.style.boxShadow = '0 0px 48px #FFB84D, 0 0px 10px #000c';
        const svg = el.querySelector('svg');
        if (svg) svg.style.fill = '#FFB84D';
      };
      el.onmouseout = () => {
        el.style.boxShadow = '';
        const svg = el.querySelector('svg');
        if (svg) svg.style.fill = '';
      };
    });

    plsbtn.forEach(btn => {
      btn.style.borderColor = '#FFB84D';
      btn.addEventListener('mouseenter', () => {
        btn.style.backgroundColor = '#FFB84D';
      });

      btn.addEventListener('mouseleave', () => {
        btn.style.backgroundColor = '';
      });
    });

    document.getElementById('console').style.borderColor = '#FFB84D';
    document.getElementById('header-title').style.borderColor = '#FFB84D';
    document.getElementById('header-title').style.textShadow = '0px 0px 15px #FFB84D';

    const containers = document.querySelectorAll('.button-container');
    containers.forEach(container => {
      container.style.borderColor = '#FFB84D';
    });
  }
}

function choosejb(hen) {
  localStorage.removeItem('GoldHEN');
  localStorage.removeItem('HEN');
  localStorage.removeItem('nexHEN');
  if (hen === 'nexHEN' || hen === 'GoldHEN' || hen === 'HEN') {
    localStorage.setItem(hen, 1);
  }
  checksettings();
}

function showpayloads() {
  if (document.getElementById('payloadsbtn').textContent == 'Payloads') {
  document.getElementById('jailbreak-page').style.display = 'none';
  document.getElementById('PS4FW').style.display = 'none';
  document.getElementById('payloads-page').style.display = 'block';
  document.getElementById('payloadsbtn').textContent = 'Jailbreak';
  localStorage.setItem('visibleDiv', 'payloads-page');
  }else{
  document.getElementById('jailbreak-page').style.display = 'block';
  document.getElementById('PS4FW').style.display = 'flex';
  document.getElementById('payloads-page').style.display = 'none';
  document.getElementById('payloadsbtn').textContent = 'Payloads';
  localStorage.setItem('visibleDiv', 'jailbreak-page');

  };
  CheckFW();
}

function showtoolspayloads() {
  document.getElementById('payloads-linux').style.display = 'none';
  document.getElementById('payloads-elf').style.display = 'none';
  document.getElementById('payloads-tools').style.display = 'block';
}

function showelfpayloads() {
  document.getElementById('payloads-linux').style.display = 'none';
  document.getElementById('payloads-tools').style.display = 'none';
  document.getElementById('payloads-elf').style.display = 'block';
  checkBinLoaderStatus();
}

function showlinuxpayloads() {
  document.getElementById('payloads-linux').style.display = 'block';
  document.getElementById('payloads-elf').style.display = 'none';
  document.getElementById('payloads-tools').style.display = 'none';
}

function setElfPill(text, cls) {
  const el = document.getElementById('elf-binloader-status');
  if (!el) return;
  el.textContent = text;
  el.className = 'elf-pill' + (cls ? ' ' + cls : '');
}

function setElfStatus(el, text, cls) {
  if (!el) return;
  el.textContent = text;
  el.className = 'elf-status' + (cls ? ' ' + cls : '');
}

function checkBinLoaderStatus() {
  const statusEl = document.getElementById('elf-binloader-status');
  if (!statusEl) return;

  setElfPill('Checking...', '');

  const req = new XMLHttpRequest();
  req.open('POST', 'http://127.0.0.1:9090/status');
  req.timeout = 5000;
  req.onload = function () {
    let responseJson = null;
    try {
      responseJson = JSON.parse(req.responseText);
    } catch (e) {
      responseJson = null;
    }

    if (responseJson && responseJson.status === 'ready') {
      setElfPill('Ready', 'ok');
    } else if (responseJson && responseJson.status === 'busy') {
      setElfPill('Busy', 'warn');
    } else {
      setElfPill('Not running', 'err');
    }
  };
  req.onerror = function () {
    setElfPill('Not running', 'err');
  };
  req.ontimeout = function () {
    setElfPill('Not running', 'err');
  };
  req.send();
}

let elfSending = false;

async function sendElf(button) {
  if (window.__psfreeCacheUpdating) {
    alert("Cache update is in progress. Please wait until it finishes.");
    return;
  }
  if (window.__psfreeJailbreakRunning) {
    alert("Jailbreak is in progress. Please wait until it finishes.");
    return;
  }
  if (elfSending) {
    alert("An ELF payload is already being sent. Please wait.");
    return;
  }

  const file = button.getAttribute('data-elf');
  const statusEl = document.querySelector(`[data-elf-status="${file}"]`);
  elfSending = true;
  window.__psfreeJailbreakRunning = true;
  button.disabled = true;
  setElfStatus(statusEl, 'Sending...', '');

  const finish = (ok, reason) => {
    elfSending = false;
    window.__psfreeJailbreakRunning = false;
    button.disabled = false;
    setElfStatus(statusEl, ok ? 'Sent to BinLoader' : (reason || 'Send failed'), ok ? 'ok' : 'err');
    checkBinLoaderStatus();
  };

  try {
    const payloadModule = await import('../payloads/payloads.js');
    payloadModule.sendElfPayload('./payloads/ELF/' + file, finish);
  } catch (e) {
    console.error(`Failed to send ${file}:`, e);
    finish(false, 'Could not load sender');
  }
}

function loadjbflavor() {
  const savedValue = localStorage.getItem('selectedHEN');
  if (savedValue) {
    const radio = document.querySelector(`input[name="hen"][value="${savedValue}"]`);
    if (radio) {
      radio.checked = true;
    }
  }
}

function savejbflavor() {
  const radios = document.querySelectorAll('input[name="hen"]');
  radios.forEach(radio => {
    if (radio.checked) {
      localStorage.setItem('selectedHEN', radio.value);
    }
  });
}

function loadajbsettings(){
  if (savedaj !== null) {
    ckbaj.checked = savedaj === 'true';
  }

  if (savedc !== null){
    ckbdc.checked = savedc === 'true';
  }

  if (ckbaj.checked && ps4fw === '900') {
    if (sessionStorage.getItem('jbsuccess')) {
      consoleDev.append(`Already jailbroken !\n`);
      consoleDev.scrollTop = consoleDev.scrollHeight;
    } else if (sessionStorage.getItem('jbfailed')) {
      sessionStorage.removeItem('jbfailed');
      consoleDev.append(`Auto jailbreak paused after a failure. Press PlayStation to try again.\n`);
      consoleDev.scrollTop = consoleDev.scrollHeight;
    } else {
      document.getElementById('jailbreak').style.display = 'none';
      consoleDev.append(`Auto jailbreaking... Please wait for a few seconds.\n`);
      consoleDev.scrollTop = consoleDev.scrollHeight;
      setTimeout(() => {
        jailbreak();
      }, 3000);
    }
  }

  if (ckbdc.checked) {
    document.getElementById('DebugConsole').style.display  = 'flex';
  } else {
    document.getElementById('DebugConsole').style.display = 'none';
  }

  if (isHttps()) {
    const btn1 = document.getElementById('generate-cache-btn');
    const btn2 = document.getElementById('update-exploit');
    if (btn1) btn1.style.display = 'none';
    if (btn2) btn2.style.display = 'none';
  }

  if (ps4fw === '900') {
    if (visibleDiv === 'jailbreak-page') {
      document.getElementById('jailbreak-page').style.display = 'block';
      document.getElementById('PS4FW').style.display = 'flex';
      document.getElementById('payloads-page').style.display = 'none';
      document.getElementById('payloadsbtn').textContent = 'Payloads';
    } else {
      document.getElementById('jailbreak-page').style.display = 'none';
      document.getElementById('PS4FW').style.display = 'none';
      document.getElementById('payloads-page').style.display = 'block';
      document.getElementById('payloadsbtn').textContent = 'Jailbreak';
      localStorage.setItem('visibleDiv', 'payloads-page');
    }
  }
}

let jailbreakRunning = false;

async function selectJailbreakFlavor() {
  const JailbreakModule = await import('../payloads/Jailbreak.js');
  const flavor = localStorage.getItem('nexHEN') ? 'nexHEN'
    : localStorage.getItem('GoldHEN') ? 'GoldHEN'
    : localStorage.getItem('HEN') ? 'HEN'
    : 'nexHEN';

  if (!JailbreakModule || typeof JailbreakModule[flavor] !== 'function') {
    throw new Error(`${flavor} function not found in Jailbreak.js module`);
  }
  JailbreakModule[flavor]();
}

async function jailbreak() {
  if (window.__psfreeCacheUpdating) {
    consoleDev.append(`A cache update is in progress, please wait...\n`);
    consoleDev.scrollTop = consoleDev.scrollHeight;
    return;
  }
  if (jailbreakRunning || window.__psfreeJailbreakRunning) {
    consoleDev.append(`A jailbreak is already in progress, please wait...\n`);
    consoleDev.scrollTop = consoleDev.scrollHeight;
    return;
  }

  jailbreakRunning = true;
  window.__psfreeJailbreakRunning = true;
  const jailbreakBtn = document.getElementById('jailbreak');
  const loader = document.getElementById('loader');
  const loaderText = document.getElementById('loader-text');

  try {
    // Clicking PlayStation always runs the selected HEN payload.
    sessionStorage.removeItem('binloader');

    // The kernel is already patched in this page, so only resend the payload.
    if (window.__psfreeKernelPatched) {
      await selectJailbreakFlavor();
      const lapse = await import('../psfree/lapse.mjs');
      lapse.LoadPayload().catch((e) => {
        console.error("Failed to load payload:", e);
        jailbreakBtn.style.display = 'flex';
        window.__psfreeJailbreakRunning = false;
      });
      return;
    }

    jailbreakBtn.style.display = 'none';
    if (loaderText) loaderText.textContent = "Running kernel exploit...";
    if (loader) loader.style.display = 'flex';

    // Set window.payload_path before the exploit starts so the payload
    // loader always knows which payload to run.
    await selectJailbreakFlavor();
    await import('../psfree/alert.mjs');
    console.log("All modules are loaded!");
  } catch (e) {
    console.error("Failed to jailbreak:", e);
    jailbreakBtn.style.display = 'flex';
    if (loader) loader.style.display = 'none';
    window.__psfreeJailbreakRunning = false;
    consoleDev.append(`Jailbreak failed: ${e.message}\nPlease try again.\n`);
    consoleDev.scrollTop = consoleDev.scrollHeight;
  } finally {
    jailbreakRunning = false;
  }
}

async function binloader() {
  if (window.__psfreeCacheUpdating) {
    alert("Cache update is in progress. Please wait until it finishes.");
    return;
  }
  if (window.__psfreeJailbreakRunning) {
    alert("Jailbreak is in progress. Please wait until it finishes.");
    return;
  }

  window.__psfreeJailbreakRunning = true;
  try {
    sessionStorage.setItem('binloader', 1);
    if (window.__psfreeKernelPatched) {
      const lapse = await import('../psfree/lapse.mjs');
      lapse.runBinLoader();
      sessionStorage.removeItem('binloader');
      window.__psfreeJailbreakRunning = false;
      return;
    }
    await import('../psfree/alert.mjs');
    console.log("All modules are loaded!");
  } catch (e) {
    console.error("Failed to start Bin-Loader:", e);
    window.__psfreeJailbreakRunning = false;
  }
}

async function Loadpayloads(payload) {
  if (window.__psfreeCacheUpdating) {
    alert("Cache update is in progress. Please wait until it finishes.");
    return;
  }
  if (window.__psfreeJailbreakRunning) {
    alert("Jailbreak is in progress. Please wait until it finishes.");
    return;
  }

  try {
    sessionStorage.removeItem('binloader');
    const modules = await loadMultipleModules([
      '../payloads/payloads.js'
    ]);
    console.log("All modules are loaded!");

    const payloadModule = modules[0];
    if (payloadModule && typeof payloadModule[payload] === 'function') {
      payloadModule[payload]();
    } else {
      console.error(`${payload} function not found in payloads.js module`);
    }
  } catch (e) {
    console.error(`Failed to load ${payload}:`, e);
  }
}

function loadsettings() {
  CheckFW();
  loadajbsettings();
  loadjbflavor();
  checksettings();
  registerServiceWorker();
}