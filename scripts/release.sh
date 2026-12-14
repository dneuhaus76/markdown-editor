#!/usr/bin/env bash
# Bump VERSION (SSOT), commit, push -> CI baut Docker + APK nur bei diesem Commit.
set -euo pipefail
OLD=$(tr -d '[:space:]' < VERSION)
NEW=$(awk -F. '{printf "%d.%d.%03d", $1, $2, $3 + 1}' VERSION)
# Bei Patch-Bump ohne Nullpad: 0.1.9 -> 0.1.010 ok; Format immer MAJOR.MINOR.PATCH(3)
echo "$NEW" > VERSION
git add VERSION
git commit -m "v$NEW: Version Bump (Release)" || true
git push origin main
echo "Released v$OLD -> v$NEW"
