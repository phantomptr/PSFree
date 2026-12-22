import hashlib
import os

# Configuration
EXCLUDED_DIRS = {'.venv', '.git', 'noneed', '__pycache__', 'output'}
EXCLUDED_EXTENSIONS = {
    '.bat', '.txt', '.exe', '.mp4', '.py', '.bak', '.zip',
    '.mp3', '.sh', '.h', '.c', '.o', '.ld', '.md', '.d', '.license'
}
EXCLUDED_FILES = {'.gitignore', '.keepgithub', 'COPYING', 'LICENSE', 'MAKEFILE', 'Makefile', 'README.md', '.dockerignore',  'dockerfile', '.gitinclude', 'CNAME'}
OUTPUT_FILE = 'PSFree.manifest'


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
    with open(manifest_path, 'w', encoding='utf-8', newline='\n') as f:
        # Write header. Keep the file deterministic so regenerating it without
        # changes does not force browsers to re-download the cache.
        f.write("CACHE MANIFEST\n")
        f.write(f"# v2\n")
        f.write(f"# hash: {digest.hexdigest()}\n")
        f.write("\n")
        f.write("CACHE:\n")
        for entry in entries:
            f.write(f"{entry}\n")
        # Write network section
        f.write("\nNETWORK:\n")
        f.write("*\n")

    print(f"Successfully created {OUTPUT_FILE}")
    print(f"Cached files: {len(entries)}")
    print(f"Excluded folders: {', '.join(sorted(EXCLUDED_DIRS))}")


if __name__ == "__main__":
    create_manifest()
