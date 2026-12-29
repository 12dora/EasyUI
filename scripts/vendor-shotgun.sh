#!/usr/bin/env bash
# 把霰弹门禁独立版(dist-tools/shotgun-check.mjs)复制进宿主仓库。
#
#   bash scripts/vendor-shotgun.sh <宿主里的目标文件>      例:… ./scripts/vendor/shotgun-check.mjs
#
# - 源文件取本脚本旁边的 ../dist-tools/shotgun-check.mjs(本仓或解开的 tgz 都一样),先核对头部 sha 与正文一致;
# - 目标文件已存在时,只有头部第一行是本工具的才覆盖,否则拒绝(不会盖掉宿主自己的同名文件);
# - 打印版本与 sha,宿主把它提交即可;宿主测试怎么核对「没被手改」见 docs/GATES.md。
set -euo pipefail

if [ "$#" -ne 1 ]; then
  echo "用法:bash scripts/vendor-shotgun.sh <宿主里的目标文件>" >&2
  exit 2
fi

target="$1"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source_file="$here/../dist-tools/shotgun-check.mjs"
first_line='// shotgun-check.mjs (EasyUI 霰弹门禁独立版)'

if [ ! -f "$source_file" ]; then
  echo "找不到 $source_file:先在 EasyUI 仓库里跑 pnpm build:shotgun。" >&2
  exit 2
fi

# 核对头部 sha 与正文;通过时打印 "<版本> <sha>"。
verify='
const { createHash } = require("node:crypto");
const text = require("node:fs").readFileSync(process.argv[1], "utf8");
const [head, body] = text.split(/^\/\/ ==== body ====\n/m);
const sha = /^\/\/ body-sha256: ([0-9a-f]{64})$/m.exec(head)?.[1];
const version = /^\/\/ easyui-version: (.+)$/m.exec(head)?.[1];
if (body === undefined || !sha || createHash("sha256").update(body).digest("hex") !== sha) process.exit(1);
console.log(version + " " + sha);
'

if ! info="$(node -e "$verify" "$source_file")"; then
  echo "$source_file 的头部 sha 与正文不一致(被改过?),请重新 pnpm build:shotgun。" >&2
  exit 1
fi

if [ -e "$target" ] && [ "$(head -n 1 "$target")" != "$first_line" ]; then
  echo "拒绝覆盖 $target:它的第一行不是「$first_line」,不是本工具生成的文件。" >&2
  exit 1
fi

mkdir -p "$(dirname "$target")"
cp "$source_file" "$target"
echo "已复制到 $target:EasyUI ${info% *},body sha256 ${info#* }"
