#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../../.."
out=$(mktemp -d "${1:?传入已存在的验收输出父目录}/a09.XXXXXXXX")
export HUHU_A09_ROOT="$(realpath "$out")"
echo "A09: $HUHU_A09_ROOT"
changes=.agents/skills-hub/dev/archive/changes/implemented
unzip -qo "$changes/process_2026-12-05-program-issues-21-24-25/recovery/huhu-previews-f250c3e65322.zip" -d "$out/frozen"
unzip -qo "$changes/architecture_2026-12-07-core-ui-plugin-contract/recovery/aceeaddf9a42.zip" -d "$out/frozen/ui"
cp -R "$changes/feature_2026-12-06-whole-project-ux-and-apple-motion/prototype" "$out/frozen/ux"
while read -r dir hash; do
  node .agents/skills/dev-prototype/scripts/fingerprint.mjs "$out/frozen/$dir" --expect "$hash"
done > "$out/fingerprints.log" <<'HASHES'
2026-12-05-issue-21-web-h5-unified-host/prototype 9ea7d6ddbf62d996b333ebaa10e55eb0df6d63277dcffbc7bed05ce6e9c693c0
2026-12-05-issue-24-automations-refactor/prototype 2bcb489c7590dd9aa84d35b144e68fef1f9fd0e70fc6e6e2a17f45c97f708d3c
2026-12-05-issue-25-plugin-default-enabled/prototype 9f6ebd0ae2d2ac3f0b9b5a49514ecd36747d2dd252b15b61a9939ae4fc37ce49
2026-12-05-issue-27-task-tree-and-detail/prototype 811a1dc4561eedfefba1f5d71d6f19e7e8883fb0e71d0b630d63ffba207e7fc3
ux 59901219851b04f2c920eb636f8f7492cb2994ab52225d5181ae904aef01f2e1
ui aceeaddf9a42bba4164acece1542432ae9584d9422b6aa741ce9cdc729049648
HASHES
git rev-parse HEAD > "$out/candidate.sha"
cp apps/desktop/out/build-info.json "$out/build-info.json"
sha256sum apps/web/dist/index.html apps/web/dist/assets/*.js > "$out/web.sha256"
status=0
pnpm exec playwright test tests/e2e/workflows/a09-screen-pairs.spec.ts tests/e2e/agents/homecli-ordinary-environment.spec.ts tests/e2e/workflows/ui09-focus-token.spec.ts --workers=1 --retries=0 --reporter=list --output="$out/results" 2>&1 | tee "$out/run.log" || status=1
node --test scripts/ui-author-fixtures.test.mjs 2>&1 | tee "$out/ui-author-fixtures.log" || status=1
if [[ ${HUHU_A09_MOTION:-0} == 1 ]]; then
  HUHU_UX12_MOTION=1 HUHU_UX12_OUTPUT="$HUHU_A09_ROOT/motion" pnpm exec playwright test tests/e2e/workflows/ux-motion-extra.spec.ts -g '三模块连续切换打断交叉渐变' --workers=1 --retries=0 --reporter=list --output="$out/motion-results" 2>&1 | tee "$out/motion.log" || status=1
fi
exit "$status"
