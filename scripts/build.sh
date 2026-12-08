#!/bin/bash
# 编译并打包成 build/Clawd.app（只需要 Xcode Command Line Tools）
# 生成的是通用二进制：Apple 芯片和 Intel Mac 都能跑
set -euo pipefail
cd "$(dirname "$0")/.."

APP=build/Clawd.app
TMP=build/tmp
rm -rf "$APP" "$TMP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$TMP"

for arch in arm64 x86_64; do
  swiftc -O -swift-version 5 -target "$arch-apple-macos13.0" Sources/Clawd/*.swift \
    -framework AppKit -framework WebKit -framework Carbon \
    -o "$TMP/Clawd-$arch"
done
lipo -create "$TMP/Clawd-arm64" "$TMP/Clawd-x86_64" -output "$APP/Contents/MacOS/Clawd"
rm -rf "$TMP"

# 图标：改了 scripts/make_icon.swift 之后删掉 Resources/AppIcon.icns 就会重新生成
if [ ! -f Resources/AppIcon.icns ]; then
  swift scripts/make_icon.swift Resources/AppIcon.iconset
  iconutil -c icns Resources/AppIcon.iconset -o Resources/AppIcon.icns
fi
cp Resources/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
cp -R web "$APP/Contents/Resources/web"
cp Info.plist "$APP/Contents/Info.plist"
codesign --force --sign - "$APP" 2>/dev/null

echo "✓ $APP"
