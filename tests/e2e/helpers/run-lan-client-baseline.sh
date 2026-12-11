#!/usr/bin/env bash
# Run from a built Linux candidate after Lead's resource checks. No host networking,
# published ports, image pulls, Docker socket mounts or shared browser profile.
set -euo pipefail
cd "$(dirname "$0")/../../.."
umask 077
image=huhu-seven-jammy-qa:pw-1.65.0-desktop
node24=${HUHU_LAN_NODE:-"$HOME/.volta/tools/image/node/24.22.1/bin/node"}
hcbin=$(realpath "$(command -v hc)")
core=$(realpath node_modules/.pnpm/playwright-core@1.65.0/node_modules/playwright-core)
sha=$(git rev-parse HEAD)
mkdir -p temp
out=$(mktemp -d "$PWD/temp/lan-client-${sha:0:9}.XXXXXXXX")
echo "LAN evidence $out"
mkdir "$out"/{docker,temp,results}
export DOCKER_CONFIG="$out/docker"
local_docker() { docker --host unix:///var/run/docker.sock "$@"; }
image_id=$(local_docker image inspect --format '{{.Id}}' "$image")
net=$(local_docker network create --driver bridge --internal "$(basename "$out")")
client=
host=
cleanup_lan() {
  set +e
  if [[ -n $host ]]; then local_docker rm -f "$host" >/dev/null; fi
  if [[ -n $client ]]; then local_docker rm -f "$client" >/dev/null; fi
  local_docker network rm "$net" >/dev/null
}
trap cleanup_lan EXIT
trap 'exit 130' INT TERM
common=(--pull=never --init --user "$(id -u):$(id -g)" --network "$net" --shm-size=1g
  --mount "type=bind,src=$node24,dst=/opt/fixture/node,readonly" -e TZ=Asia/Taipei -e HOME=/tmp/huhu-home)
client=$(local_docker create "${common[@]}" --cpus=2 \
  --mount "type=bind,src=$core,dst=/opt/playwright-core,readonly" \
  "$image_id" /opt/fixture/node -e '
    const fs = require("node:fs");
    const { chromium } = require("/opt/playwright-core");
    fs.mkdirSync(process.env.HOME, { recursive: true });
    chromium.launchServer({ host: "0.0.0.0", headless: true, args: ["--enable-automation"] }).then(server => {
      const endpoint = new URL(server.wsEndpoint());
      fs.writeFileSync("/tmp/endpoint", endpoint.port + endpoint.pathname);
    });
  ')
local_docker start "$client" >/dev/null
peer=$(local_docker inspect --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$client")
namespace=$(local_docker exec "$client" readlink /proc/self/ns/net)
endpoint=$(local_docker exec "$client" bash -ceu 'for i in {1..150}; do
  if [[ -s /tmp/endpoint ]]; then cat /tmp/endpoint; exit; fi
  sleep .2
done; exit 1') || { local_docker logs "$client"; exit 1; }

host=$(local_docker create "${common[@]}" \
  --mount "type=bind,src=$PWD,dst=$PWD,readonly" \
  --mount "type=bind,src=$out/temp,dst=$PWD/temp" \
  --mount "type=bind,src=$out,dst=/evidence" \
  --mount "type=bind,src=$hcbin,dst=/opt/fixture/hc,readonly" \
  -w "$PWD" -e HUHU_HOMECLI_HC_BIN=/opt/fixture/hc \
  -e HUHU_LAN_PEER="$peer" -e HUHU_LAN_NAMESPACE="$namespace" -e HUHU_LAN_ENDPOINT="$endpoint" \
  -e HUHU_LAN_SHA="$sha" -e HUHU_LAN_IMAGE="$image_id" -e PLAYWRIGHT_JSON_OUTPUT_FILE=/evidence/journeys.json \
  "$image_id" bash -ceu '
    export PATH="/opt/fixture:$PATH" XDG_RUNTIME_DIR=/tmp/huhu-runtime
    export XDG_CONFIG_HOME="$HOME/.config" XDG_DATA_HOME="$HOME/.local/share" GIO_USE_VFS=local
    mkdir -p -m700 "$HOME" "$XDG_RUNTIME_DIR" "$XDG_CONFIG_HOME" "$XDG_DATA_HOME"
    exec xvfb-run -a dbus-run-session -- bash -ceu '\''printf %s synthetic-lan | gnome-keyring-daemon --unlock --components=secrets >/dev/null
      exec node node_modules/@playwright/test/cli.js test tests/e2e/workflows/lan-client-baseline.spec.ts --workers=1 --retries=0 --trace off --reporter=list,json --output=/evidence/results'\''
  ')
local_docker start -a "$host" 2>&1 | tee "$out/run.log"
test "$(local_docker inspect --format '{{.State.ExitCode}}' "$host")" = 0
test -s "$out/lan-client-baseline.json"
