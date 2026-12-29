#!/usr/bin/env python3
"""Regression tests for cross-brand GoDaddy deployment directory isolation."""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from validate_deployment_paths import normalize_remote_dir, paths_overlap, validate_cross_brand_paths


class DeploymentPathIsolationTests(unittest.TestCase):
    def test_rejects_equal_directories(self):
        with self.assertRaisesRegex(ValueError, "overlaps"):
            validate_cross_brand_paths(
                "/public_html/cloudcomai/", "/public_html/cloudcomai/apiapp/",
                "public_html/cloudcomai", "/public_html/texttora/apiapp/",
            )

    def test_allows_one_shared_api_directory_for_both_brands(self):
        validate_cross_brand_paths(
            "/public_html/cloudcomai/", "/public_html/apiapp/",
            "/public_html/texttora/", "/public_html/apiapp/",
        )

    def test_rejects_different_overlapping_api_directories(self):
        with self.assertRaisesRegex(ValueError, "overlaps"):
            validate_cross_brand_paths(
                "/public_html/cloudcomai/", "/public_html/apiapp/",
                "/public_html/texttora/", "/public_html/apiapp/nested/",
            )

    def test_rejects_web_root_containing_other_brand_api(self):
        with self.assertRaisesRegex(ValueError, "overlaps"):
            validate_cross_brand_paths(
                "/public_html/", "/public_html/apiapp/",
                "/public_html/texttora/", "/public_html/apiapp/",
            )

    def test_rejects_other_brand_root_containing_selected_api(self):
        with self.assertRaisesRegex(ValueError, "overlaps"):
            validate_cross_brand_paths(
                "/public_html/cloudcomai/", "/public_html/shared/apiapp/",
                "/public_html/shared/", "/public_html/texttora/apiapp/",
            )

    def test_rejects_selected_web_nested_inside_api_directory(self):
        with self.assertRaisesRegex(ValueError, "cannot be nested inside"):
            validate_cross_brand_paths(
                "/public_html/apiapp/web/", "/public_html/apiapp/",
                "/public_html/texttora/", "/public_html/texttora/apiapp/",
            )

    def test_allows_api_nested_inside_selected_web_root(self):
        validate_cross_brand_paths(
            "/public_html/cloudcomai/", "/public_html/cloudcomai/apiapp/",
            "/public_html/texttora/", "/public_html/texttora/apiapp/",
        )

    def test_allows_sibling_brand_roots(self):
        validate_cross_brand_paths(
            "/public_html/cloudcomai/", "/public_html/cloudcomai/apiapp/",
            "/public_html/texttora/", "/public_html/texttora/apiapp/",
        )

    def test_normalizes_leading_and_trailing_slashes(self):
        self.assertEqual(normalize_remote_dir("///public_html/texttora///"), "/public_html/texttora")
        self.assertTrue(paths_overlap("public_html", "/public_html/apiapp/"))

    def test_allows_unconfigured_other_brand_directories(self):
        validate_cross_brand_paths(
            "/public_html/cloudcomai/", "/public_html/cloudcomai/apiapp/", "", ""
        )

    def test_rejects_path_traversal(self):
        with self.assertRaisesRegex(ValueError, "traversal"):
            normalize_remote_dir("/public_html/../texttora")


if __name__ == "__main__":
    unittest.main()
