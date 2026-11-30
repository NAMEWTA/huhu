#!/usr/bin/env bash
# Run under the batch verification lock with the installed Electron 44.9.1 archive.
set -euo pipefail

upstream_dir=${1:?expected sqlite-vec Git checkout}
electron_zip=${2:?expected Electron Linux x64 zip}
source_revision=04d28bd21773981e2d266bbf6aa4efbd011eb4f6
probe_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
unzip -q "$electron_zip" -d "$scratch/electron"
test "$(cat "$scratch/electron/version")" = "44.9.1"

git -C "$upstream_dir" archive "$source_revision" sqlite-vec.c sqlite-vec-diskann.c sqlite-vec-ivf.c sqlite-vec-ivf-kmeans.c sqlite-vec-rescore.c sqlite-vec.h.tmpl VERSION | tar -x -C "$scratch"
export VERSION=$(cat "$scratch/VERSION")
export DATE=$(git -C "$upstream_dir" show -s --format=%cI "$source_revision")
export SOURCE="$source_revision"
IFS=. read -r VERSION_MAJOR VERSION_MINOR VERSION_PATCH <<< "${VERSION%%-*}"
export VERSION_MAJOR VERSION_MINOR VERSION_PATCH
envsubst < "$scratch/sqlite-vec.h.tmpl" > "$scratch/sqlite-vec.h"

resources="$scratch/electron/resources/knowledge-vector/linux-x64"
mkdir -p "$resources" "$scratch/user-data"
cc -O2 -fPIC -shared "$scratch/sqlite-vec.c" -lm -o "$resources/vec0.so"
xvfb-run -a "$scratch/electron/electron" --no-sandbox --disable-gpu --user-data-dir="$scratch/user-data" "$probe_dir/knowledge-vector-main.cjs"
