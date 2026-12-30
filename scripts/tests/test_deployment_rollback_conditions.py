#!/usr/bin/env python3
"""Regression tests for the user's backup-only deployment policy."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = ROOT / ".github" / "workflows" / "deploy-godaddy.yml"


class DeploymentBackupPolicyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.workflow = WORKFLOW.read_text(encoding="utf-8")
        cls.backup_endpoint = (ROOT / "backend" / "api" / "deploy-backup.php").read_text(encoding="utf-8")
        cls.database_backup_endpoint = (ROOT / "backend" / "api" / "deploy-database-backup.php").read_text(encoding="utf-8")

    def test_database_and_backend_source_backups_remain_required(self):
        self.assertIn("Create verified backend source backup", self.workflow)
        self.assertIn("Create and verify shared MySQL database backup", self.workflow)
        self.assertIn("deploy-backup.php", self.workflow)
        self.assertIn("deploy-database-backup.php", self.workflow)

    def test_restore_and_rollback_are_not_part_of_deployment(self):
        for fragment in (
            "Restore shared MySQL database after a failed release",
            "Restore previous backend after a failed release deployment",
            "/backup/restore-backup.php",
            "/backup/restore-database-backup.php",
            "godaddy_ftp_backup.py restore",
        ):
            self.assertNotIn(fragment, self.workflow)

    def test_web_filesystem_backup_and_rollback_are_not_required(self):
        self.assertNotIn("production web filesystem backup", self.workflow.lower())
        self.assertNotIn("Restore previous web application", self.workflow)
        self.assertNotIn("id: web_backup", self.workflow)

    def test_texttora_http_domain_and_api_urls_are_explicitly_allowed(self):
        self.assertIn('http://www.texttora.com', self.workflow)
        self.assertIn('http://www.texttora.com/apiapp/api', self.workflow)
        self.assertIn('https://www.cloudcomai.com', self.workflow)

    def test_backend_source_backup_excludes_server_config_and_user_data(self):
        self.assertIn("--exclude=apiapp/config", self.backup_endpoint)
        self.assertIn("--exclude=apiapp/storage", self.backup_endpoint)
        self.assertIn("--exclude=apiapp/deploy-migrations", self.backup_endpoint)

    def test_backup_package_contains_brand_context_before_backend_deployment(self):
        self.assertIn("cp backend/lib/brand_context.php .deploy/backup/", self.workflow)
        self.assertIn("require_once __DIR__ . '/brand_context.php';", self.backup_endpoint)
        self.assertIn("require_once __DIR__ . '/brand_context.php';", self.database_backup_endpoint)
        self.assertNotIn("require_once $applicationDirectory . '/lib/brand_context.php';", self.backup_endpoint)
        self.assertNotIn("require_once dirname(__DIR__, 2) . '/lib/brand_context.php';", self.database_backup_endpoint)

    def test_backend_source_backup_uses_verified_ftp_fallback_for_server_errors(self):
        self.assertIn('elif [[ "${http_code}" =~ ^5[0-9]{2}$ ]]; then', self.workflow)
        self.assertIn("godaddy_ftp_backup.py backup", self.workflow)
        self.assertIn("checksum-verified FTP filesystem backup", self.workflow)
        self.assertIn("Only the known Imunify360 block or an HTTP 5xx server error", self.workflow)


if __name__ == "__main__":
    unittest.main()
