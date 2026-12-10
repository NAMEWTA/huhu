#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${HUHU_SQLITE_SCAN_CLI:?Set to the matching SQLite shell built with ENABLE_STMT_SCANSTATUS}"
export HUHU_PLAN_SCALE=full
exec pnpm exec vitest run plugins/automations/test/plan-scale.test.ts
