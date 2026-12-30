#!/usr/bin/env python3
"""Unit checks for GoDaddy backend FTP backup manifest and restore validation."""
import importlib.util
import json
import os
import pathlib
import tempfile
import unittest
from unittest.mock import patch

SCRIPT = pathlib.Path(__file__).resolve().parents[1] / "godaddy_ftp_backup.py"


class BackendBackupValidationTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {
            "FTP_SERVER": "ftp.invalid",
            "FTP_USERNAME": "test",
            "FTP_PASSWORD": "test",
            "GODADDY_API_DIR": "/public_html/apiapp",
        })
        self.env.start()
        spec = importlib.util.spec_from_file_location("godaddy_ftp_backend_backup_tested", SCRIPT)
        self.module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.module)
        self.temp = tempfile.TemporaryDirectory()
        self.module.LOCAL_ROOT = pathlib.Path(self.temp.name) / "backup"
        self.module.LOCAL_ROOT.mkdir()

    def tearDown(self):
        self.temp.cleanup()
        self.env.stop()

    def write_backup(self):
        (self.module.LOCAL_ROOT / ".htaccess").write_text("RewriteEngine On", encoding="utf-8")
        api = self.module.LOCAL_ROOT / "api"
        api.mkdir(exist_ok=True)
        (api / "index.php").write_text("<?php echo 'ok';", encoding="utf-8")
        lib = self.module.LOCAL_ROOT / "lib"
        lib.mkdir(exist_ok=True)
        (lib / "brand_context.php").write_text("<?php // brand context", encoding="utf-8")
        self.module.create_manifest()

    def test_requires_htaccess_and_api_and_lib_files(self):
        with self.assertRaisesRegex(RuntimeError, "incomplete"):
            self.module.create_manifest()

    def test_accepts_valid_manifest_and_backup(self):
        self.write_backup()
        self.module.verify_backup()

    def test_detects_modified_backup_file(self):
        self.write_backup()
        (self.module.LOCAL_ROOT / "api" / "index.php").write_text("tampered", encoding="utf-8")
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

    def test_verifies_restored_remote_files_and_ignores_protected_paths(self):
        self.write_backup()

        class FakeFTP:
            files = {
                "/public_html/apiapp/.htaccess": b"RewriteEngine On",
                "/public_html/apiapp/api/index.php": b"<?php echo 'ok';",
                "/public_html/apiapp/lib/brand_context.php": b"<?php // brand context",
                "/public_html/apiapp/config/config.php": b"server-secret",
                "/public_html/apiapp/storage/user.bin": b"uploaded-data",
                "/public_html/apiapp/deploy-migrations/backup.php": b"recovery-tool",
            }
            def mlsd(self, path):
                entries = []
                prefix = path.rstrip("/") + "/"
                names = set()
                for file_path in self.files:
                    if file_path.startswith(prefix):
                        remainder = file_path[len(prefix):]
                        name = remainder.split("/", 1)[0]
                        if name not in names:
                            names.add(name)
                            is_dir = "/" in remainder
                            entries.append((name, {"type": "dir" if is_dir else "file"}))
                return entries
            def retrbinary(self, command, callback):
                callback(self.files[command[5:]])

        self.module.verify_remote_tree(FakeFTP())

    def test_detects_corrupt_restored_remote_file(self):
        self.write_backup()

        class FakeFTP:
            def mlsd(self, path):
                if path == "/public_html/apiapp":
                    return [(".htaccess", {"type": "file"}), ("api", {"type": "dir"}), ("lib", {"type": "dir"})]
                if path.endswith("/api"):
                    return [("index.php", {"type": "file"})]
                if path.endswith("/lib"):
                    return [("brand_context.php", {"type": "file"})]
                return []
            def retrbinary(self, command, callback):
                path = command[5:]
                callback(b"corrupt" if path.endswith("index.php") else
                         (b"RewriteEngine On" if path.endswith(".htaccess") else b"<?php // brand context"))

        with self.assertRaisesRegex(RuntimeError, "verification failed"):
            self.module.verify_remote_tree(FakeFTP())

    def test_rejects_ftp_root_as_backup_target(self):
        with patch.object(self.module, "REMOTE_ROOT", "/"):
            with self.assertRaisesRegex(RuntimeError, "FTP root"):
                self.module.connect()

    def test_delete_does_not_suppress_directory_removal_errors(self):
        class FakeFTP:
            def mlsd(self, path):
                if path == "/public_html/apiapp":
                    return [("api", {"type": "dir"})]
                return []
            def rmd(self, path):
                raise RuntimeError("cannot remove")
        with self.assertRaisesRegex(RuntimeError, "cannot remove"):
            self.module.delete_remote_tree(FakeFTP(), "/public_html/apiapp")


if __name__ == "__main__":
    unittest.main()
