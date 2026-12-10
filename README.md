# PhantomPtr PSFree

Personal PS4 9.00 jailbreak site for PhantomPtr. This is a self-use build only;
it is not a public, supported, or redistributed release.

The site is based on PSFree and hosts the kernel exploit plus the selected HEN
payload. Supported firmware is **PS4 9.00 only**.

## Links

- **Official URL:** https://psfree.phantomptr.com/
- **GitHub Pages:** https://phantomptr.github.io/PSFree/
- **Repository:** https://github.com/phantomptr/PSFree
- **PSFree upstream:** https://github.com/Nazky/PSFree
- **PSFree (kmeps4):** https://github.com/kmeps4/PSFree
- **PSFree (Al-Azif):** https://github.com/Al-Azif/psfree-lapse
- **GoldHEN:** https://github.com/GoldHEN/GoldHEN
- **Scene-Collective ps4-hen:** https://github.com/Scene-Collective/ps4-hen
- **nexHEN:** https://github.com/ItsJokerZz/nexHEN

## Payload flavors

Choose the payload in **Settings → Choose your flavor**:

| Flavor | Payload | Source |
|:------ |:------- |:------ |
| `nexHEN` (default) | `payloads/nexHEN/nexHEN-PS4.bin` | [ItsJokerZz/nexHEN](https://github.com/ItsJokerZz/nexHEN/releases) |
| `GoldHEN` | `payloads/GoldHEN/goldhen.bin` | [GoldHEN v2.4b18.14](https://ko-fi.com/sistro/shop) |
| `HEN` | `payloads/HEN/hen.bin` | [Scene-Collective/ps4-hen](https://github.com/Scene-Collective/ps4-hen/releases) |

The selection is stored in the browser. **A jailbreak always runs the payload
selected for the current flavor.**

## ELF payloads

The **Payloads → ELF** tab sends `.elf` payloads through the ELF-capable
BinLoader on port 9090. Enable BinLoader in GoldHEN/nexHEN settings first; the
tab shows BinLoader's status. The raw **Bin-Loader** button under Tools loads
`.bin` shellcode only and is not used for ELF files.

- **ELF Loader** (`elfldr.elf`) — loads ELF payloads on 9.00
- **FTP Server** (`ftpsrv-ps4.elf`) — FTP file transfer server
- **nanoDNS** (`nanodns-ps4.elf`) — lightweight DNS server for redirects
- **NP Fake Signin** (`np-fake-signin-ps4.elf`) — sets the PSN sign-in state
- **nexHEN** (`nexHEN-PS4.elf`) — nexHEN v1.05 in ELF form

ELF files are sent as-is to BinLoader; they are not loaded as raw shellcode.
BinLoader must support ELF (GoldHEN 2.4 and nexHEN do).

## How to run

### Website

Personal deployment: https://psfree.phantomptr.com/ (GitHub Pages). The site is
publicly reachable there, but it is maintained for self use only.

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

`serve.py` serves `.mjs`, `.manifest`, `.bin` and `.elf` with the correct MIME
types, which the PS4 browser needs to run modules and use the offline cache.
The server has no authentication; keep it on your own trusted network.

### Static hosting

The site can be hosted statically (for example GitHub Pages). The endpoints
behind **Rebuild Manifest** and **Update Exploit** only work on the local
server; everything else, including the offline cache, works when hosted
statically.

GitHub Pages serves `PSFree.manifest` as `text/cache-manifest` and `.mjs` as
JavaScript, so the PS4 offline cache works there. Sending payloads through
BinLoader still accesses `http://127.0.0.1:9090`; if your browser blocks that
from an HTTPS page, use the local HTTP server for BinLoader and ELF payloads.

## Offline cache

The whole site and every payload are listed in `PSFree.manifest`. On the PS4
browser (and other browsers with Application Cache) the manifest caches them
directly. On browsers without Application Cache, `sw.js` caches the same
manifest through a service worker.

1. Load the site once with a network connection.
2. Wait until the browser title shows `Cache Success !` (the page reloads
   automatically).
3. The site and its payloads now work offline.

The **Update Cache** button refreshes the cache:

- On a local server it rebuilds `PSFree.manifest`, downloads any changed files
  and reloads.
- On static hosting it updates from the deployed manifest.

**Rebuild Manifest** only regenerates `PSFree.manifest` on the local server.
Use it after replacing a payload binary, then press **Update Cache**.

The manifest contains a content hash of every cached file, so replacing a
payload binary changes the manifest and triggers a cache refresh. If you add
or remove files, regenerate the manifest:

```bash
python3 CacheMaker.py
```

## Updating

- **Payloads:** replace the `.bin` file under `payloads/`, then click
  **Rebuild Manifest** (local server) or run `python3 CacheMaker.py`, then
  **Update Cache**.
- **Exploit:** **Update Exploit** downloads the upstream PSFree modules and
  rebuilds the manifest.

`psfree/lapse.mjs` is intentionally not overwritten by **Update Exploit**. It
contains the local payload-loading flow and the 9.00-only firmware selection;
the upstream copy imports firmware configs for 7.x/8.x/9.03/9.50, which this
build does not include. To take an upstream `lapse.mjs`, copy it in manually
and re-apply the 9.00-only changes.

## Layout

```text
index.html                 UI
js/index.js                UI logic, jailbreak flow, cache controls
css/index.css              styles
sw.js                      service-worker offline cache (modern browsers)
payloads/                  HEN, ELF and tool payloads
psfree/                    PSFree WebKit + kernel exploit (9.00 configs only)
PSFree.manifest            Application Cache manifest (generated)
CacheMaker.py              standalone manifest generator
serve.py                   local web server and manifest/exploit endpoints
```

## Notes

- **Update Exploit** overwrites the local exploit modules. It is a convenience
  for a self-hosted build, not a supported update path.
- The PS4 browser must support Application Cache for offline use. The site
  clears CacheStorage and reloads on browsers without Application Cache.
- The `psfree/lapse.mjs` exclusion from Update Exploit is deliberate; see
  "Updating" above.

## Credits

- [PSFree by Nazky](https://github.com/Nazky/PSFree)
- [PSFree by kmeps4](https://github.com/kmeps4/PSFree)
- [PSFree by Al-Azif](https://github.com/Al-Azif/psfree-lapse)
- [GoldHEN](https://github.com/GoldHEN)
- [Scene-Collective ps4-hen](https://github.com/Scene-Collective/ps4-hen)
- [ItsJokerZz nexHEN](https://github.com/ItsJokerZz/nexHEN)
- earthonion (NP Fake Signin)
- SiSTR0, ps4boot, EchoStretch and the PS4 scene

Please do not report issues from this personal build to the upstream projects.
