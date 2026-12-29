#!/usr/bin/env python3
"""Regression tests for deployment rollback step boundaries."""
from pathlib import Path
import unittest

WORKFLOW = Path(__file__).resolve().parents[2] / ".github" / "workflows" / "deploy-godaddy.yml"

class DeploymentRollbackConditionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.workflow = WORKFLOW.read_text(encoding="utf-8")

    def test_database_restore_requires_automated_migration_attempt(self):
        self.assertIn("id: migrate", self.workflow)
        self.assertIn("inputs.migration_mode == 'auto' && steps.migrate.outcome != 'skipped'", self.workflow)

    def test_backend_restore_requires_backend_deployment_attempt(self):
        self.assertIn("id: backend_deploy", self.workflow)
        self.assertIn("steps.backend_deploy.outcome != 'skipped'", self.workflow)

    def test_web_filesystem_backup_and_rollback_are_not_required(self):
        self.assertNotIn("Create verified production web filesystem backup", self.workflow)
        self.assertNotIn("Restore previous web application after a failed release deployment", self.workflow)
        self.assertNotIn("id: web_backup", self.workflow)

    def test_all_rollbacks_require_failure_and_verified_backups(self):
        self.assertEqual(self.workflow.count("failure() && inputs.deployment_mode == 'release'"), 2)
        self.assertIn("steps.db_backup.outputs.backup_name != ''", self.workflow)
        self.assertIn("steps.backup.outputs.backup_name != ''", self.workflow)
        self.assertIn("id: backend_deploy", self.workflow)
        self.assertIn("steps.backend_deploy.outcome != 'skipped'", self.workflow)

if __name__ == "__main__":
    unittest.main()
