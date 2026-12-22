import sys
import socket
import os
import json
import hashlib
from datetime import datetime
from http.server import SimpleHTTPRequestHandler
from socketserver import ThreadingTCPServer

try:
    from rich.console import Console
    from rich.panel import Panel
    from rich.text import Text

    console = Console()

    def print_banner():
        console.print(Panel(Text("Simple Python HTTP Server", style="bold white on blue"),
                            subtitle="Press [bold yellow]Ctrl+C[/] to stop the server", expand=False))

    def print_listening(ip, port):
        console.print(
            f"[green]Server is running![/]\n"
            f"Listening on [bold magenta]http://{ip}:{port}[/]\n",
            style="bold",
        )

    def print_error(message):
        console.print(f"[bold red]{message}[/]")

except ImportError:
    # Keep the local server usable without optional dependencies.
    def print_banner():
        print("Simple Python HTTP Server\nPress Ctrl+C to stop the server")

    def print_listening(ip, port):
        print(f"Server is running!\nListening on http://{ip}:{port}\n")

    def print_error(message):
        print(message)


# MIME types that Python's mimetypes table does not always provide. Without
# these the browser refuses to run ES modules and Application Cache fails.
SimpleHTTPRequestHandler.extensions_map.update({
    '.mjs': 'application/javascript',
    '.js': 'application/javascript',
    '.manifest': 'text/cache-manifest',
    '.bin': 'application/octet-stream',
})

# Configuration for manifest generation (keep in sync with CacheMaker.py)
EXCLUDED_DIRS = {'.venv', '.git', 'noneed', '__pycache__', 'output'}
EXCLUDED_EXTENSIONS = {
    '.bat', '.txt', '.exe', '.mp4', '.py', '.bak', '.zip',
    '.mp3', '.sh', '.h', '.c', '.o', '.ld', '.md', '.d', '.license'
}
EXCLUDED_FILES = {
    '.gitignore', '.keepgithub', 'COPYING', 'LICENSE', 'MAKEFILE', 'Makefile',
    'README.md', '.dockerignore', 'dockerfile', '.gitinclude', 'CNAME'
}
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
    # application cache refresh. The output is deterministic so re-running it
    # without changes does not force browsers to re-download the cache.
    entries = []
    digest = hashlib.sha256()
    for filepath, relpath in iter_manifest_files(root_dir):
        entries.append(relpath)
        digest.update(bytes(relpath, 'utf-8'))
        with open(filepath, 'rb') as f:
            while chunk := f.read(1024 * 1024):
                digest.update(chunk)

    manifest_path = os.path.join(root_dir, OUTPUT_FILE)
    with open(manifest_path, 'w', encoding='utf-8', newline='\n') as f:
        f.write("CACHE MANIFEST\n")
        f.write("# v2\n")
        f.write(f"# hash: {digest.hexdigest()}\n")
        f.write("\n")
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
        else:
            self.send_response(404)
            self.end_headers()
            self.wfile.write(b'Not Found')


def main():
    port = 52721
    ip = get_ipv4()

    if len(sys.argv) > 1:
        try:
            port = int(sys.argv[1])
        except ValueError:
            print_error("Usage: python serve.py [port]")
            sys.exit(1)

    print_banner()
    print_listening(ip, port)

    class ThreadingServer(ThreadingTCPServer):
        daemon_threads = True
        allow_reuse_address = True

    try:
        with ThreadingServer(("0.0.0.0", port), CustomHandler) as httpd:
            httpd.serve_forever()
    except KeyboardInterrupt:
        print_error("\nServer stopped by user.")
    except OSError as e:
        print_error(f"Error: {e}")


if __name__ == '__main__':
    main()
