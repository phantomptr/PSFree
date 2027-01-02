# PhantomPtr PSFree

Personal PS4 9.00 one-tap jailbreak page for PhantomPtr. This is a self-use
build only; it is not a public, supported, or redistributed release.

The page runs the PSFree WebKit exploit and the Lapse kernel exploit, then
loads a homebrew enabler payload. Supported firmware is **PS4 9.00 only**.

## Links

- **Official URL:** https://psfree.phantomptr.com/
- **GitHub Pages:** https://phantomptr.github.io/PSFree/
- **Repository:** https://github.com/phantomptr/PSFree
- **PSFree upstream:** https://github.com/Nazky/PSFree
- **PSFree (kmeps4):** https://github.com/kmeps4/PSFree
- **PSFree (Al-Azif):** https://github.com/Al-Azif/psfree-lapse
- **GoldHEN:** https://github.com/GoldHEN/GoldHEN
- **nexHEN:** https://github.com/ItsJokerZz/nexHEN

## Payloads

Choose the payload on the main screen and press the PlayStation button:

| Payload | File | Payload version |
|:------ |:---- |:--------------- |
| `nexHEN` (default) | `payloads/nexHEN/nexHEN-PS4.bin` | [ItsJokerZz/nexHEN](https://github.com/ItsJokerZz/nexHEN/releases) v2.00 (build 66) |
| `GoldHEN` | `payloads/GoldHEN/goldhen.bin` | [GoldHEN](https://github.com/GoldHEN/GoldHEN) latest build |

Payload SHA-256 checksums:

```text
355779ca15af403c5d34f31f79a21c741267d49cca45dea7f8f5e620808c93b8  payloads/nexHEN/nexHEN-PS4.bin
490516bbc1fae8faffd3c7b923041dba15e6838829d3339592fc71348e773142  payloads/GoldHEN/goldhen.bin
```

The selected payload is remembered in the browser.

## How it works

1. Open the page on the PS4 9.00 browser.
2. Press the big PlayStation button (or enable **Auto-Jailbreak** in Settings).
3. The page runs the browser exploit, then the kernel exploit, then downloads
   and starts the selected payload on its own thread.
4. The page reloads to a clean **"loaded"** state when the payload was started.

If an exploit attempt fails, **Auto-Retry** (on by default) reloads the page
and tries again, up to 3 attempts. A payload download/start failure is retried
up to 3 times in the same page without re-running the kernel exploit. The
**Debug log** button shows the full exploit log.

## How to run

### Website

Personal deployment: https://psfree.phantomptr.com/ (GitHub Pages).

### Local server (recommended)

Linux / macOS:

```bash
./start_server.sh
```

Windows: double-click `start_server.bat`.

Or run the server directly:

```bash
python3 serve.py [port]
```

The default port is `52721`. Open the printed address on the PS4 browser.

`serve.py` serves `.mjs`, `.manifest` and `.bin` with the correct MIME types,
which the PS4 browser needs to run modules and use the offline cache. The
server has no authentication; keep it on your own trusted network.

### Static hosting

The site can be hosted statically (for example GitHub Pages). Everything,
including the offline cache, works when hosted statically.

## Offline cache

The whole site and both payloads are listed in `PSFree.manifest`. On the PS4
browser (and other browsers with Application Cache) the manifest caches them
directly. On browsers without Application Cache, `sw.js` caches the same
manifest through a service worker.

1. Load the site once with a network connection.
2. Wait until the browser title shows `Cache ready` (the page reloads
   automatically).
3. The site and payloads now work offline.

The **Update Cache** button in Settings refreshes the cache. On a local server
it rebuilds `PSFree.manifest` first.

The manifest contains a content hash of every cached file, so replacing a
payload binary changes the manifest and triggers a cache refresh. The manifest
itself is deterministic, so rebuilding it without changes does not force a
re-download. If you add or remove files, regenerate the manifest:

```bash
python3 CacheMaker.py
```

## Updating payloads

Replace the `.bin` file under `payloads/`, then either:

- run the local server and press **Settings → Update Cache**, or
- run `python3 CacheMaker.py` and redeploy, then press **Update Cache**.

## Layout

```text
index.html                 UI
js/index.js                UI state machine, jailbreak flow, cache controls
css/index.css              styles
sw.js                      service-worker offline cache (modern browsers)
payloads/                  nexHEN and GoldHEN payloads only
psfree/                    PSFree WebKit + Lapse exploit (9.00 configs only)
PSFree.manifest            Application Cache manifest (generated)
CacheMaker.py              standalone manifest generator
serve.py                   local web server and manifest endpoint
```

## Notes

- `psfree/lapse.mjs` and `psfree/alert.mjs` carry the local payload-loading
  and UI error-handling flow; `psfree/psfree.mjs` only adds stage reporting.
- A failed exploit attempt reloads the page before retrying so the ES module
  state stays clean.
- The PS4 browser must support Application Cache for offline use.

## Credits

- [PSFree by Nazky](https://github.com/Nazky/PSFree)
- [PSFree by kmeps4](https://github.com/kmeps4/PSFree)
- [PSFree by Al-Azif](https://github.com/Al-Azif/psfree-lapse)
- [GoldHEN](https://github.com/GoldHEN)
- [nexHEN](https://github.com/ItsJokerZz/nexHEN)

Please do not report issues from this personal build to the upstream projects.
