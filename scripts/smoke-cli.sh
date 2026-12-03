#!/bin/sh
# 命令行冒烟（Linux）：对解包后的应用目录（linux-unpacked 或 AppImage 解出的 squashfs-root）检查
#   1. resources/bin/huhu --version 输出与应用版本一致
#   2. 没有运行中的 Engine 时，huhu call vault.info 能自动启动 Engine（走 app.asar 里的 engine.js）并返回 ok
set -u
APPDIR="$1"
EXPECT="${2:-}"
HUHU="$APPDIR/resources/bin/huhu"
[ -x "$HUHU" ] || { echo "找不到可执行的 $HUHU" >&2; exit 1; }
VER=$("$HUHU" --version) || { echo "huhu --version 失败" >&2; exit 1; }
[ -z "$EXPECT" ] || [ "$VER" = "$EXPECT" ] || { echo "版本不一致：huhu 输出 $VER，期望 $EXPECT" >&2; exit 1; }
MANUAL=$("$HUHU" --skill) || { echo "无法读取随包操作指南" >&2; exit 1; }
case "$MANUAL" in *huhu-guide/SKILL.md*huhu-guide/references/cli.md*huhu-guide/references/mcp.md*) ;; *) echo "随包操作指南不完整" >&2; exit 1 ;; esac
RUN=$(mktemp -d /tmp/huhu-cli.XXXXXX) || exit 1
V="$RUN/vault"
PID=
stop_desktop() {
  [ -n "$PID" ] || return 0
  kill "$PID" 2>/dev/null || :
  wait "$PID" 2>/dev/null || :
  PID=
}
stop_engine() {
  [ ! -f "$V/.huhu/vault.json" ] || "$HUHU" engine stop --vault "$V" >/dev/null
}
cleanup() {
  result=$?
  stop_desktop
  if stop_engine; then
    rm -rf -- "$RUN" || result=1
  else
    echo "无法停止临时 Vault 的 Engine，保留 $RUN" >&2
    result=1
  fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
# Chromium 的单实例锁和 Unix 套接字使用本次独立且路径较短的目录。
TMPDIR="$RUN/tmp"
HUHU_DESKTOP_USER_DATA="$RUN/profile"
export TMPDIR HUHU_DESKTOP_USER_DATA
mkdir -p "$V" "$TMPDIR" "$HUHU_DESKTOP_USER_DATA" || exit 1
# 先让应用建好 Vault，再结束它，确保接下来是 CLI 自己拉起 Engine
APP="$APPDIR/huhu"
[ -x "$APP" ] || APP="$APPDIR/HUHU"
STARTUP_TIMEOUT=25
HUHU_VAULT="$V" timeout -k 5 "$STARTUP_TIMEOUT" xvfb-run -a "$APP" --no-sandbox --ozone-platform=x11 "--user-data-dir=$HUHU_DESKTOP_USER_DATA" >"$RUN/startup.log" 2>&1 &
PID=$!
while [ ! -f "$V/.huhu/vault.json" ] && kill -0 "$PID" 2>/dev/null; do sleep 1; done
if [ ! -f "$V/.huhu/vault.json" ]; then
  status=0
  wait "$PID" || status=$?
  PID=
  case "$status" in
    124|137) echo "应用没有在 $STARTUP_TIMEOUT 秒内创建 Vault" >&2 ;;
    *) echo "应用在创建 Vault 前退出（退出码 $status）" >&2 ;;
  esac
  cat "$RUN/startup.log" >&2
  exit 1
fi
stop_desktop
stop_engine || exit 1
# 只为这个临时 Vault 开放 CLI 冒烟所需的能力。
node --input-type=module - "$V" <<'NODE' || exit 1
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const dir = path.join(process.argv[2], ".huhu", "gateway");
const file = path.join(dir, "tool-access.json");
let policy;
try {
  policy = JSON.parse(readFileSync(file, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  policy = { formatVersion: 1, revision: 0, choices: {} };
}
policy.choices["vault.info"] = true;
mkdirSync(dir, { recursive: true });
writeFileSync(file, JSON.stringify(policy), { mode: 0o600 });
NODE
OUT=$("$HUHU" call vault.info --vault "$V" --json) || { echo "huhu call vault.info 失败：$OUT" >&2; exit 1; }
case "$OUT" in *'"ok": true'*|*'"ok":true'*) echo "命令行冒烟通过：$VER" ;; *) echo "huhu call 返回异常：$OUT" >&2; exit 1 ;; esac
exit 0
