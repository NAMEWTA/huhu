#!/usr/bin/env bash
set -euo pipefail
umask 077

cd "$(dirname "$0")/../../../.."
fixture="$PWD/tests/e2e/helpers/ui09-ime"
playwright="$PWD/node_modules/.bin/playwright"
[[ -x "$playwright" ]] || { echo "Build and install the candidate workspace first" >&2; exit 1; }
session=$(mktemp -d /tmp/huhu-ui09-ime.XXXXXXXX)
trap 'rm -rf -- "$session"' EXIT
mkdir "$session"/{home,config,data,cache,state,runtime,tmp}
touch "$session/Xauthority"
cc -std=c11 -Wall -Wextra -Werror "$fixture/keys.c" -o "$session/keys" -lX11 -lXtst

env -i PATH="$PATH" LANG=C.UTF-8 HOME="$session/home" TMPDIR="$session/tmp" \
  XDG_CONFIG_HOME="$session/config" XDG_DATA_HOME="$session/data" XDG_CACHE_HOME="$session/cache" \
  XDG_STATE_HOME="$session/state" XDG_RUNTIME_DIR="$session/runtime" HUHU_UI09_IME="$session" \
  GTK_IM_MODULE=ibus XMODIFIERS=@im=ibus GDK_BACKEND=x11 IBUS_ADDRESS="unix:path=$session/runtime/ibus.sock" \
  xvfb-run -a -f "$session/Xauthority" -s '-screen 0 1280x800x24 -nolisten tcp' \
  dbus-run-session -- bash -seu -o pipefail -- "$playwright" "$@" <<'SESSION'
ibus-daemon --xim --address="$IBUS_ADDRESS" &
daemon=$!
trap 'kill "$daemon" 2>/dev/null || true; wait "$daemon" 2>/dev/null || true' EXIT
for ((i=0; i<100; i++)); do
  if ibus list-engine 2>/dev/null | grep -F "libpinyin" >/dev/null; then break; fi
  kill -0 "$daemon"
  sleep 0.1
done
ibus list-engine | grep -F "libpinyin" >/dev/null
gsettings set org.freedesktop.ibus.general preload-engines "['libpinyin']"
gsettings set com.github.libpinyin.ibus-libpinyin.libpinyin init-chinese true
"$1" test tests/e2e/workflows/ui09-native-ime.spec.ts --workers=1 "${@:2}"
SESSION
