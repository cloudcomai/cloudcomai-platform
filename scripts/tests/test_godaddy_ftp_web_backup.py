#!/usr/bin/env python3
"""Unit checks for GoDaddy web backup manifest and restore validation."""
import importlib.util
import json
import os
import pathlib
import tempfile
import unittest
from unittest.mock import patch

SCRIPT = pathlib.Path(__file__).resolve().parents[1] / "godaddy_ftp_web_backup.py"


class WebBackupValidationTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {
            "FTP_SERVER": "ftp.invalid",
            "FTP_USERNAME": "test",
            "FTP_PASSWORD": "test",
            "GODADDY_WEB_DIR": "/public_html/texttora",
        })
        self.env.start()
        spec = importlib.util.spec_from_file_location("godaddy_ftp_web_backup_tested", SCRIPT)
        self.module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.module)
        self.temp = tempfile.TemporaryDirectory()
        self.module.LOCAL_ROOT = pathlib.Path(self.temp.name) / "backup"
        self.module.LOCAL_ROOT.mkdir()

    def tearDown(self):
        self.temp.cleanup()
        self.env.stop()

    def write_backup(self):
        (self.module.LOCAL_ROOT / "index.html").write_text("<html></html>", encoding="utf-8")
        assets = self.module.LOCAL_ROOT / "assets"
        assets.mkdir(exist_ok=True)
        (assets / "app.js").write_text("console.log('ok')", encoding="utf-8")
        self.module.create_manifest()

    def test_requires_index_and_nonempty_backup(self):
        with self.assertRaisesRegex(RuntimeError, "index.html"):
            self.module.create_manifest()

    def test_accepts_valid_manifest_and_backup(self):
        self.write_backup()
        self.module.verify_backup()

    def test_detects_modified_backup_file(self):
        self.write_backup()
        (self.module.LOCAL_ROOT / "assets" / "app.js").write_text("tampered", encoding="utf-8")
        with self.assertRaisesRegex(RuntimeError, "SHA-256 manifest"):
            self.module.verify_backup()

    def test_rejects_path_traversal_in_manifest(self):
        self.write_backup()
        path = self.module.LOCAL_ROOT / self.module.MANIFEST_NAME
        manifest = json.loads(path.read_text(encoding="utf-8"))
        manifest["files"][0]["path"] = "../outside.txt"
        path.write_text(json.dumps(manifest), encoding="utf-8")
        with self.assertRaisesRegex(RuntimeError, "unsafe path"):
            self.module.read_manifest()

    def test_verifies_restored_remote_files_and_preserves_excluded_paths(self):
        self.write_backup()
        class FakeFTP:
            files = {
                "/public_html/texttora/index.html": b"<html></html>",
                "/public_html/texttora/assets/app.js": b"console.log('ok')",
            }
            def mlsd(self, path):
                if path == "/public_html/texttora":
                    return iter([("index.html", {"type": "file"}), ("assets", {"type": "dir"}), ("apiapp", {"type": "dir"}), (".well-known", {"type": "dir"})])
                if path.endswith("/assets"):
                    return iter([("app.js", {"type": "file"})])
                return iter([])
            def retrbinary(self, command, callback):
                callback(self.files[command[5:]])
        self.module.verify_remote_tree(FakeFTP())

    def test_detects_corrupt_restored_remote_file(self):
        self.write_backup()
        class FakeFTP:
            def mlsd(self, path):
                if path == "/public_html/texttora":
                    return iter([("index.html", {"type": "file"}), ("assets", {"type": "dir"})])
                if path.endswith("/assets"):
                    return iter([("app.js", {"type": "file"})])
                return iter([])
            def retrbinary(self, command, callback):
                path = command[5:]
                callback(b"corrupt" if path.endswith("app.js") else b"<html></html>")
        with self.assertRaisesRegex(RuntimeError, "verification failed"):
            self.module.verify_remote_tree(FakeFTP())

    def test_preserves_api_and_well_known_directories(self):
        self.assertEqual(self.module.EXCLUDED_TOP_LEVEL, {"apiapp", ".well-known"})
        self.assertNotEqual(self.module.REMOTE_ROOT, "/")


if __name__ == "__main__":
    unittest.main()
