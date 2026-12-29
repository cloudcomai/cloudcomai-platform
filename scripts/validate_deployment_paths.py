#!/usr/bin/env python3
"""Reject cross-brand GoDaddy FTP directory overlaps before deployment."""
from __future__ import annotations

import sys


def normalize_remote_dir(value: str) -> str:
    value = value.strip().replace("\\", "/")
    if not value:
        raise ValueError("A deployment directory is empty.")
    parts = [part for part in value.split("/") if part]
    if not parts or any(part in {".", ".."} for part in parts):
        raise ValueError(f"Deployment directory is invalid or contains traversal: {value!r}")
    return "/" + "/".join(parts)


def paths_overlap(left: str, right: str) -> bool:
    left = normalize_remote_dir(left)
    right = normalize_remote_dir(right)
    return (
        left == right
        or left.startswith(right.rstrip("/") + "/")
        or right.startswith(left.rstrip("/") + "/")
    )


def validate_cross_brand_paths(selected_web: str, selected_api: str, other_web: str, other_api: str) -> None:
    selected = {
        "selected web": normalize_remote_dir(selected_web),
        "selected API": normalize_remote_dir(selected_api),
    }
    other = {}
    if other_web.strip():
        other["other-brand web"] = normalize_remote_dir(other_web)
    if other_api.strip():
        other["other-brand API"] = normalize_remote_dir(other_api)
    for selected_name, selected_path in selected.items():
        for other_name, other_path in other.items():
            if paths_overlap(selected_path, other_path):
                raise ValueError(
                    f"{selected_name} directory {selected_path} overlaps "
                    f"{other_name} directory {other_path}."
                )


def main() -> int:
    if len(sys.argv) != 5:
        print(
            "Usage: validate_deployment_paths.py "
            "<selected-web> <selected-api> <other-brand-web> <other-brand-api>",
            file=sys.stderr,
        )
        return 2
    try:
        validate_cross_brand_paths(*sys.argv[1:])
    except ValueError as error:
        print(f"::error::{error}", file=sys.stderr)
        return 1
    print("Selected brand FTP directories do not overlap the other brand's web/API directories.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
