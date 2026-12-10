#!/usr/bin/env bash
set -euo pipefail
umask 077

cd "$(dirname "$0")/../../../.."
fixture="$PWD/tests/e2e/helpers/ui09-ime"
node_binary=$(node -p 'process.execPath')
playwright="$PWD/node_modules/@playwright/test/cli.js"
[[ -x "$node_binary" && -r "$playwright" ]] || { echo "Build and install the candidate workspace first" >&2; exit 1; }
session=$(mktemp -d /tmp/huhu-ui09-ime.XXXXXXXX)
cleanup() {
  # dbus-run-session and xvfb-run have returned, but FUSE can finish asynchronously.
  if /usr/bin/python3 "$fixture/wait-for-session.py" "$session"; then
    rm -rf --one-file-system -- "$session"
  else
    echo "Fixture retained at $session; session shutdown could not be confirmed" >&2
    exit 1
  fi
}
trap cleanup EXIT
mkdir "$session"/{home,config,data,cache,state,runtime,tmp}
touch "$session/Xauthority"
cc -std=c11 -Wall -Wextra -Werror "$fixture/keys.c" -o "$session/keys" -lX11 -lXtst

env -i PATH="$(dirname "$node_binary"):$PATH" GIO_USE_VFS=local LANG=C.UTF-8 HOME="$session/home" TMPDIR="$session/tmp" \
  XDG_CONFIG_HOME="$session/config" XDG_DATA_HOME="$session/data" XDG_CACHE_HOME="$session/cache" \
  XDG_STATE_HOME="$session/state" XDG_RUNTIME_DIR="$session/runtime" HUHU_UI09_IME="$session" \
  GTK_IM_MODULE=ibus XMODIFIERS=@im=ibus GDK_BACKEND=x11 IBUS_ADDRESS="unix:path=$session/runtime/ibus.sock" \
  xvfb-run -a -f "$session/Xauthority" -s '-screen 0 1280x800x24 -nolisten tcp' \
  dbus-run-session -- bash -seu -o pipefail -- "$node_binary" "$playwright" "$@" <<'SESSION'
ibus-daemon --xim --address="$IBUS_ADDRESS" &
daemon=$!
trap 'kill "$daemon" 2>/dev/null || true; wait "$daemon" 2>/dev/null || true' EXIT
for ((i=0; i<100; i++)); do
  if ibus list-engine 2>/dev/null | grep -F "libpinyin" >/dev/null; then break; fi
  kill -0 "$daemon"
  sleep 0.1
done
ibus list-engine | grep -F "libpinyin" >/dev/null
# libpinyin uses the default layout. Keep the private Xvfb keymap when selecting it.
gsettings set org.freedesktop.ibus.general use-system-keyboard-layout true
gsettings set org.freedesktop.ibus.general preload-engines "['libpinyin']"
gsettings set com.github.libpinyin.ibus-libpinyin.libpinyin init-chinese true
"$1" "$2" test tests/e2e/workflows/ui09-native-ime.spec.ts --workers=1 "${@:3}"
SESSION
