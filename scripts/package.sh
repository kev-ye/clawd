#!/bin/bash
# 打包发布用的 build/Clawd.zip。
# 必须去掉扩展属性：否则 zip 里会带 ._* 文件，用命令行 unzip 解压后签名会失效。
set -euo pipefail
cd "$(dirname "$0")/.."
./scripts/build.sh
rm -f build/Clawd.zip
xattr -cr build/Clawd.app
ditto -c -k --norsrc --noextattr --noqtn --keepParent build/Clawd.app build/Clawd.zip
echo "✓ build/Clawd.zip"
