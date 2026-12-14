#!/usr/bin/env bash
# Bump VERSION (SSOT), sync __VERSION__ placeholder in index.html, commit, push.
set -euo pipefail

OLD=$(tr -d '[:space:]' < VERSION)
NEW=$(awk -F. '{printf "%d.%d.%03d", $1, $2, $3 + 1}' VERSION)

echo "$NEW" > VERSION

# Replace placeholder in index.html (static replacement for client-side use)
sed -i "s|__VERSION__|$NEW|" index.html

git add VERSION index.html
git commit -m "v$NEW: Version Bump (Release)" || true
git push origin main

echo "Released v$OLD -> v$NEW"