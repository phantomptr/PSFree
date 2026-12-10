import sys
import socket
import os
from http.server import SimpleHTTPRequestHandler
from socketserver import ThreadingTCPServer
from rich.console import Console
from rich.panel import Panel
from rich.text import Text
import json
from datetime import datetime
import hashlib
import urllib.request

console = Console()

# MIME types that Python's mimetypes table does not always provide. Without
# these the browser refuses to run ES modules and Application Cache fails.
SimpleHTTPRequestHandler.extensions_map.update({
    '.mjs': 'application/javascript',
    '.js': 'application/javascript',
    '.manifest': 'text/cache-manifest',
    '.bin': 'application/octet-stream',
    '.elf': 'application/octet-stream',
})

# Configuration for manifest generation
EXCLUDED_DIRS = {'.venv', '.git', 'noneed', '__pycache__'}
EXCLUDED_EXTENSIONS = {
    '.bat', '.txt', '.exe', '.mp4', '.py', '.bak', '.zip',
    '.mp3', '.sh', '.h', '.c', '.o', '.ld', '.md', '.d', '.license'
}
EXCLUDED_FILES = {'.gitignore', 'COPYING', 'LICENSE', 'MAKEFILE', 'dockerfile', 'CNAME'}
OUTPUT_FILE = 'PSFree.manifest'

def get_machine_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        # doesn't have to be reachable
        s.connect(('8.8.8.8', 80))
        ip = s.getsockname()[0]
    except Exception:
        ip = '127.0.0.1'
    finally:
        s.close()
    return ip

def is_docker():
    # Check for .dockerenv file
    if os.path.exists('/.dockerenv'):
        return True
    # Check cgroup info for docker
    try:
        with open('/proc/1/cgroup', 'rt') as f:
            return 'docker' in f.read() or 'kubepods' in f.read()
    except Exception:
        return False

def get_host_ip():
    try:
        # Try resolving Docker internal host (works on Docker Desktop and configured Linux setups)
        host_ip = socket.gethostbyname('host.docker.internal')
        return host_ip
    except socket.error:
        # Fallback if not resolved, may use default gateway IP (requires extra code) or local IP
        return 'Could not determine host IP'

def get_ipv4():
    if is_docker():
        ip = get_host_ip()
        if ip:
            print(f"Running inside Docker. Host IPv4: {ip}")
        else:
            print("Running inside Docker, but could not resolve host.docker.internal.")
    else:
        ip = get_machine_ip()
        print(f"Not in Docker. Machine IPv4: {ip}")
    return ip

def iter_manifest_files(root_dir):
    for dirpath, dirnames, filenames in os.walk(root_dir):
        # Skip hidden folders and excluded folders.
        dirnames[:] = sorted(
            d for d in dirnames
            if d not in EXCLUDED_DIRS and not d.startswith('.')
        )
        for filename in sorted(filenames):
            if filename.startswith('.'):
                continue
            filepath = os.path.join(dirpath, filename)
            relpath = os.path.relpath(filepath, root_dir).replace(os.sep, '/')
            ext = os.path.splitext(filename)[1].lower()
            if (ext in EXCLUDED_EXTENSIONS or
                filename in EXCLUDED_FILES or
                filename == OUTPUT_FILE):
                continue
            yield filepath, relpath

def create_manifest():
    root_dir = os.path.dirname(os.path.abspath(__file__))

    # Hash the cached file list and contents so that changing a binary (for
    # example a HEN payload) also changes the manifest and triggers an
    # application cache refresh.
    entries = []
    digest = hashlib.sha256()
    for filepath, relpath in iter_manifest_files(root_dir):
        entries.append(relpath)
        digest.update(bytes(relpath, 'utf-8'))
        with open(filepath, 'rb') as f:
            while chunk := f.read(1024 * 1024):
                digest.update(chunk)

    manifest_path = os.path.join(root_dir, OUTPUT_FILE)
    with open(manifest_path, 'w', encoding='utf-8') as f:
        # Write header
        f.write("CACHE MANIFEST\n")
        f.write(f"# v2\n")
        f.write(f"# hash: {digest.hexdigest()}\n")
        f.write(f"# Generated on {datetime.now()}\n\n")
        f.write("CACHE:\n")
        for entry in entries:
            f.write(f"{entry}\n")
        # Write network section
        f.write("\nNETWORK:\n")
        f.write("*\n")


class CustomHandler(SimpleHTTPRequestHandler):

    def end_headers(self):
        path = self.path.split('?', 1)[0].lower()
        if path == '/' or path.endswith(('.html', '.js', '.mjs', '.css', '.manifest')):
            # Always revalidate the app shell so code updates are picked up.
            self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def do_POST(self):
        if self.path == '/generate_manifest':
            try:
                create_manifest()
                response = {
                    'status': 'success',
                    'message': f'{OUTPUT_FILE} created successfully.\nUse Update Cache to refresh this browser.'
                }
                self.send_response(200)
            except Exception as e:
                response = {
                    'status': 'error',
                    'message': f"{str(e)}\nThis option only works on local server!\nPlease make sure your server is up."
                }
                self.send_response(500)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps(response).encode('utf-8'))

        elif self.path == '/update_exploit':
            root_dir = os.path.abspath(os.path.dirname(__file__))
            # lapse.mjs is not updated: it carries the local payload-loading
            # flow and the 9.00-only firmware selection.
            files_to_update = [
                ("psfree/psfree.mjs", "https://github.com/Nazky/PSFree/raw/refs/heads/main/psfree/psfree.mjs"),
                ("psfree/config.mjs", "https://github.com/Nazky/PSFree/raw/refs/heads/main/psfree/config.mjs"),
                ("psfree/kpatch/900.bin", "https://github.com/Nazky/PSFree/raw/refs/heads/main/psfree/kpatch/900.bin"),
                ("psfree/lapse/ps4/900.mjs", "https://github.com/Nazky/PSFree/raw/refs/heads/main/psfree/lapse/ps4/900.mjs"),
                ("psfree/rop/ps4/900.mjs", "https://github.com/Nazky/PSFree/raw/refs/heads/main/psfree/rop/ps4/900.mjs"),
                ("psfree/module/chain.mjs", "https://github.com/Nazky/PSFree/raw/refs/heads/main/psfree/module/chain.mjs"),
                ("psfree/module/int64.mjs", "https://github.com/Nazky/PSFree/raw/refs/heads/main/psfree/module/int64.mjs"),
                ("psfree/module/mem.mjs", "https://github.com/Nazky/PSFree/raw/refs/heads/main/psfree/module/mem.mjs"),
                ("psfree/module/memtools.mjs", "https://github.com/Nazky/PSFree/raw/refs/heads/main/psfree/module/memtools.mjs"),
                ("psfree/module/offset.mjs", "https://github.com/Nazky/PSFree/raw/refs/heads/main/psfree/module/offset.mjs"),
                ("psfree/module/rw.mjs", "https://github.com/Nazky/PSFree/raw/refs/heads/main/psfree/module/rw.mjs"),
                ("psfree/module/utils.mjs", "https://github.com/Nazky/PSFree/raw/refs/heads/main/psfree/module/utils.mjs"),
                ("psfree/module/view.mjs", "https://github.com/Nazky/PSFree/raw/refs/heads/main/psfree/module/view.mjs")
            ]
            results = []

            for local_rel_path, url in files_to_update:
                try:
                    abs_local_path = os.path.abspath(os.path.join(root_dir, local_rel_path))
                    if not abs_local_path.startswith(root_dir):
                        raise ValueError(f"Invalid path {local_rel_path}")

                    try:
                        with urllib.request.urlopen(url) as response:
                            new_data = response.read()
                    except Exception as download_error:
                        results.append(f"{local_rel_path}: download failed ({download_error})")
                        continue

                    os.makedirs(os.path.dirname(abs_local_path), exist_ok=True)
                    with open(abs_local_path, 'wb') as f:
                        f.write(new_data)
                    results.append(f"{local_rel_path}: updated")

                except Exception as e:
                    results.append(f"{local_rel_path}: error ({e})")

            try:
                create_manifest()
                results.append(f"{OUTPUT_FILE}: rebuilt; use Update Cache to refresh")
            except Exception as e:
                results.append(f"{OUTPUT_FILE}: rebuild failed ({e})")

            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({'results': results}).encode('utf-8'))

        else:
            # existing 404
            self.send_response(404)
            self.end_headers()
            self.wfile.write(b'Not Found')


PORT = 52721
IP = get_ipv4()

if len(sys.argv) > 1:
    try:
        PORT = int(sys.argv[1])
    except ValueError:
        console.print("[bold red]Usage:[/] python serve.py [port]", style="red")
        sys.exit(1)

console.print(Panel(Text("Simple Python HTTP Server", style="bold white on blue"),
                    subtitle="Press [bold yellow]Ctrl+C[/] to stop the server", expand=False))

console.print(
    f"[green]Server is running![/]\n"
    f"Listening on [bold magenta]http://{IP}:{PORT}[/]\n",
    style="bold",
)

class ThreadingServer(ThreadingTCPServer):
    daemon_threads = True
    allow_reuse_address = True


try:
    with ThreadingServer(("0.0.0.0", PORT), CustomHandler) as httpd:
        httpd.serve_forever()
except KeyboardInterrupt:
    console.print("\n[bold red]Server stopped by user.[/]")
except OSError as e:
    console.print(f"[bold red]Error:[/] {e}")