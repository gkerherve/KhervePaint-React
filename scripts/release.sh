#!/bin/sh
# KhervePaint-React — GPL-3.0-or-later. See LICENSE.
# scripts/release.sh NOTES.md — publishes the pushed HEAD as release v<N>:
# the Mac DMG (Apple Silicon) built here, the Windows installer from the
# "Windows installer" run of the same commit.
set -eu
NOTES=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
[ -s "$NOTES" ]
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || { echo "commit first" >&2; exit 1; }
SHA=$(git rev-parse HEAD)
git fetch -q origin
[ "$SHA" = "$(git rev-parse origin/dev)" ] || { echo "push first" >&2; exit 1; }
V=v$(node -p "require('./package.json').version.split('.')[0]")
RUN=$(gh run list --workflow windows.yml --commit "$SHA" --status success -L 1 --json databaseId -q '.[0].databaseId')
[ -n "$RUN" ] || { echo "no finished Windows run for $V: gh workflow run windows.yml --ref dev" >&2; exit 1; }
OUT=$(mktemp -d)
gh run download "$RUN" -n windows -D "$OUT"
# Not target/release: a kPaint may be running from there. CI=1: no Finder scripting.
export CARGO_TARGET_DIR="${KPAINT_RELEASE_TARGET:-$PWD/src-tauri/target/dmg}"
rm -rf "$CARGO_TARGET_DIR/release/bundle"
CI=true npx tauri build --bundles app,dmg
cp "$CARGO_TARGET_DIR"/release/bundle/dmg/*.dmg "$OUT/"
# The website links to this name, in the latest release.
cp "$OUT"/*-setup.exe "$OUT/KhervePaint-Setup.exe"
ls -l "$OUT"
gh release create "$V" "$OUT"/* --target "$SHA" --title "kPaint $V" --notes-file "$NOTES"
