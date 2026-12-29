#!/usr/bin/env python3
"""Checksum-verified FTP backup and restore for a selected backend apiapp tree."""
import ftplib
import hashlib
import json
import os
import pathlib
import posixpath
import shutil
import sys

HOST = os.environ["FTP_SERVER"]
USER = os.environ["FTP_USERNAME"]
PASSWORD = os.environ["FTP_PASSWORD"]
REMOTE_ROOT = os.environ["GODADDY_API_DIR"].rstrip("/")
LOCAL_ROOT = pathlib.Path(os.environ.get("BACKUP_DIR", ".deploy/production-backup"))
EXCLUDED_TOP_LEVEL = {"config", "storage", "deploy-migrations"}
MANIFEST_NAME = ".cloudcomai-backend-backup-manifest.json"


def connect():
    if not REMOTE_ROOT or REMOTE_ROOT == "/":
        raise RuntimeError("GODADDY_API_DIR must identify the selected apiapp directory, not the FTP root.")
    ftp = ftplib.FTP(HOST, timeout=30)
    ftp.login(USER, PASSWORD)
    ftp.set_pasv(True)
    return ftp


def _validate_entry_name(name):
    if not isinstance(name, str) or not name or name in {".", ".."} or "/" in name or "\\" in name:
        raise RuntimeError("FTP server returned an unsafe directory entry.")
    return name


def list_entries(ftp, remote_dir):
    try:
        entries = []
        for name, facts in ftp.mlsd(remote_dir):
            if name in {".", ".."}:
                continue
            name = _validate_entry_name(name)
            kind = facts.get("type", "")
            if kind not in {"file", "dir"}:
                raise RuntimeError(f"Unsupported FTP entry type for {name}: {kind or 'unknown'}")
            entries.append((name, kind))
        return entries
    except (AttributeError, ftplib.error_perm, NotImplementedError):
        result = []
        for raw in ftp.nlst(remote_dir):
            name = _validate_entry_name(posixpath.basename(raw.rstrip("/")))
            path = posixpath.join(remote_dir, name)
            current = ftp.pwd()
            try:
                ftp.cwd(path)
                kind = "dir"
            except Exception:
                kind = "file"
            finally:
                ftp.cwd(current)
            result.append((name, kind))
        return result


def download_tree(ftp, remote_dir, local_dir, top_level=True):
    local_dir.mkdir(parents=True, exist_ok=True)
    for name, kind in list_entries(ftp, remote_dir):
        if top_level and name in EXCLUDED_TOP_LEVEL:
            continue
        remote_path = posixpath.join(remote_dir, name)
        local_path = local_dir / name
        if kind == "dir":
            download_tree(ftp, remote_path, local_path, False)
        else:
            local_path.parent.mkdir(parents=True, exist_ok=True)
            with local_path.open("wb") as stream:
                ftp.retrbinary(f"RETR {remote_path}", stream.write)


def ensure_remote_dir(ftp, remote_dir):
    parts = [part for part in remote_dir.split("/") if part]
    current = "/" if remote_dir.startswith("/") else ""
    for part in parts:
        current = posixpath.join(current, part) if current else part
        try:
            ftp.mkd(current)
        except Exception:
            original = ftp.pwd()
            try:
                ftp.cwd(current)
            except Exception as error:
                raise RuntimeError(f"Unable to create or access remote directory: {current}") from error
            finally:
                ftp.cwd(original)


def delete_remote_tree(ftp, remote_dir, top_level=True):
    for name, kind in list_entries(ftp, remote_dir):
        if top_level and name in EXCLUDED_TOP_LEVEL:
            continue
        path = posixpath.join(remote_dir, name)
        if kind == "dir":
            delete_remote_tree(ftp, path, False)
            ftp.rmd(path)
        else:
            ftp.delete(path)


def upload_tree(ftp, local_dir, remote_dir):
    ensure_remote_dir(ftp, remote_dir)
    for path in sorted(local_dir.iterdir()):
        if path.name == MANIFEST_NAME:
            continue
        remote_path = posixpath.join(remote_dir, path.name)
        if path.is_dir():
            upload_tree(ftp, path, remote_path)
        else:
            with path.open("rb") as stream:
                ftp.storbinary(f"STOR {remote_path}", stream)


def file_sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def create_manifest():
    files = []
    for path in sorted(item for item in LOCAL_ROOT.rglob("*") if item.is_file() and item.name != MANIFEST_NAME):
        relative = path.relative_to(LOCAL_ROOT).as_posix()
        files.append({"path": relative, "size": path.stat().st_size, "sha256": file_sha256(path)})
    if (".htaccess" not in {item["path"] for item in files}
            or not any(item["path"].startswith("api/") for item in files)
            or not any(item["path"].startswith("lib/") for item in files)):
        raise RuntimeError("Backend FTP backup is incomplete: .htaccess plus api/ and lib/ files are required.")
    manifest = {"format": 1, "files": files}
    (LOCAL_ROOT / MANIFEST_NAME).write_text(json.dumps(manifest, sort_keys=True), encoding="utf-8")


def read_manifest():
    try:
        manifest = json.loads((LOCAL_ROOT / MANIFEST_NAME).read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise RuntimeError("Backend FTP backup manifest is missing or invalid.") from error
    if manifest.get("format") != 1 or not isinstance(manifest.get("files"), list) or not manifest["files"]:
        raise RuntimeError("Backend FTP backup manifest has an unsupported format or no files.")
    expected = {}
    for item in manifest["files"]:
        relative = item.get("path")
        if not isinstance(relative, str) or not relative or relative.startswith("/") or "\\" in relative:
            raise RuntimeError("Backend FTP backup manifest contains an unsafe path.")
        parts = pathlib.PurePosixPath(relative).parts
        if any(part in {"", ".", ".."} for part in parts) or parts[0] in EXCLUDED_TOP_LEVEL or relative == MANIFEST_NAME:
            raise RuntimeError("Backend FTP backup manifest contains an unsafe path.")
        size = item.get("size")
        digest = item.get("sha256")
        if relative in expected or not isinstance(size, int) or isinstance(size, bool) or size < 0:
            raise RuntimeError("Backend FTP backup manifest contains duplicate or invalid file metadata.")
        if not isinstance(digest, str) or len(digest) != 64 or any(char not in "0123456789abcdef" for char in digest):
            raise RuntimeError("Backend FTP backup manifest contains an invalid checksum.")
        expected[relative] = (size, digest)
    if ".htaccess" not in expected or not any(path.startswith("api/") for path in expected) or not any(path.startswith("lib/") for path in expected):
        raise RuntimeError("Backend FTP backup manifest is missing required backend files.")
    return expected


def verify_backup():
    if not LOCAL_ROOT.is_dir():
        raise RuntimeError("Backend FTP backup directory does not exist.")
    expected = read_manifest()
    actual = {
        path.relative_to(LOCAL_ROOT).as_posix(): (path.stat().st_size, file_sha256(path))
        for path in LOCAL_ROOT.rglob("*")
        if path.is_file() and path.name != MANIFEST_NAME
    }
    if actual != expected:
        raise RuntimeError("Backend FTP backup files do not match their SHA-256 manifest.")
    total = sum(size for size, _ in expected.values())
    print(f"Verified backend FTP backup: {len(expected)} files ({total} bytes) from {REMOTE_ROOT}")


def verify_remote_tree(ftp):
    expected = read_manifest()
    actual = {}

    def walk(remote_dir, relative_dir=""):
        for name, kind in list_entries(ftp, remote_dir):
            name = _validate_entry_name(name)
            relative = posixpath.join(relative_dir, name) if relative_dir else name
            if not relative_dir and name in EXCLUDED_TOP_LEVEL:
                continue
            remote_path = posixpath.join(remote_dir, name)
            if kind == "dir":
                walk(remote_path, relative)
            else:
                digest = hashlib.sha256()
                size = 0

                def consume(chunk):
                    nonlocal size
                    digest.update(chunk)
                    size += len(chunk)

                ftp.retrbinary(f"RETR {remote_path}", consume)
                actual[relative] = (size, digest.hexdigest())

    walk(REMOTE_ROOT)
    if actual != expected:
        missing = sorted(set(expected) - set(actual))
        unexpected = sorted(set(actual) - set(expected))
        changed = sorted(path for path in set(expected) & set(actual) if expected[path] != actual[path])
        raise RuntimeError(
            f"Backend FTP restore verification failed (missing={missing[:10]}, "
            f"unexpected={unexpected[:10]}, changed={changed[:10]})."
        )
    print(f"Verified restored backend FTP files: {len(actual)} files match SHA-256 manifest.")


def main():
    if len(sys.argv) != 2 or sys.argv[1] not in {"backup", "restore"}:
        raise SystemExit("Usage: godaddy_ftp_backup.py backup|restore")
    ftp = connect()
    try:
        if sys.argv[1] == "backup":
            if LOCAL_ROOT.exists():
                shutil.rmtree(LOCAL_ROOT)
            download_tree(ftp, REMOTE_ROOT, LOCAL_ROOT)
            create_manifest()
            verify_backup()
        else:
            verify_backup()
            delete_remote_tree(ftp, REMOTE_ROOT)
            upload_tree(ftp, LOCAL_ROOT, REMOTE_ROOT)
            verify_remote_tree(ftp)
            print("Backend FTP rollback completed and SHA-256 verified; config, storage, and deploy-migrations were preserved.")
    finally:
        try:
            ftp.quit()
        except Exception:
            ftp.close()


if __name__ == "__main__":
    main()
