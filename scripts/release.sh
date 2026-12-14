#!/usr/bin/env bash
# Bump VERSION (SSOT), sync __VERSION__ placeholder in index.html,
# batch-replace old version in all files listed in .release-sync, commit, push.
set -euo pipefail

OLD=$(tr -d '[:space:]' < VERSION)
NEW=$(awk -F. '{printf "%d.%d.%03d", $1, $2, $3 + 1}' VERSION)   # PATCH zero-padded to 3 digits (0.1.023)

echo "$NEW" > VERSION

# Restore canonical placeholder in index.html (a previous bump may have left a
# literal version there). Literal replace is idempotent-safe this way.
sed -i 's|<p><strong>Version [^<]*</strong></p>|<p><strong>Version __VERSION__</strong></p>|' index.html
sed -i "s/__VERSION__/$NEW/g" index.html

# Sync all files listed in .release-sync (literal replacement, dots escaped for sed).
if [ -f .release-sync ]; then
  ESC_OLD=$(printf '%s' "$OLD" | sed 's/\./\\./g')
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    if ! grep -qF "$OLD" "$f"; then echo "WARN: $OLD not found in $f"; continue; fi
    sed -i "s|$ESC_OLD|$NEW|g" "$f"
  done < .release-sync
fi

git add VERSION index.html $( [ -f .release-sync ] && cat .release-sync ) || true
git commit -m "v$NEW: Version Bump (Release)" || true
git push origin main

echo "Released v$OLD -> v$NEW"