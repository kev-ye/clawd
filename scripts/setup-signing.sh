#!/bin/bash
# 一次性：在「登录」钥匙串里生成一个自签名的代码签名证书「Clawd Local Signing」。
# 之后 build.sh 会自动用它签名。签名身份固定不变，macOS 就会把每次编译出来的 Clawd
# 当成同一个 app，辅助功能权限授权一次就一直有效（不用每次编译都重新授权）。
#
# 证书只存在本机钥匙串里，不需要 Apple 开发者账号，也不会让别人的 Mac 信任这个 app。
set -euo pipefail
# 固定用系统自带的 LibreSSL：Homebrew 的 OpenSSL 3+ 导出的 .p12 用新加密算法，macOS 钥匙串导入不了

NAME="Clawd Local Signing"
KEYCHAIN="$HOME/Library/Keychains/login.keychain-db"

if security find-certificate -c "$NAME" "$KEYCHAIN" >/dev/null 2>&1; then
  echo "✓ 钥匙串里已经有「${NAME}」，不用重复生成"
  exit 0
fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT   # 私钥只在临时目录里待几秒，导入钥匙串后立刻删掉
PASS=$(/usr/bin/openssl rand -hex 16)

cat > "$TMP/cert.cnf" <<EOF
[req]
distinguished_name = dn
x509_extensions = ext
prompt = no
[dn]
CN = $NAME
[ext]
basicConstraints = critical, CA:false
keyUsage = critical, digitalSignature
extendedKeyUsage = critical, codeSigning
EOF

/usr/bin/openssl req -x509 -newkey rsa:2048 -nodes -days 3650 \
  -config "$TMP/cert.cnf" -keyout "$TMP/key.pem" -out "$TMP/cert.pem" 2>/dev/null
/usr/bin/openssl pkcs12 -export -inkey "$TMP/key.pem" -in "$TMP/cert.pem" \
  -name "$NAME" -out "$TMP/id.p12" -passout "pass:$PASS" 2>/dev/null

# -T /usr/bin/codesign：允许 codesign 使用这个私钥
security import "$TMP/id.p12" -k "$KEYCHAIN" -P "$PASS" -T /usr/bin/codesign >/dev/null

echo "✓ 已在登录钥匙串里生成「${NAME}」"
echo "  第一次用它签名时，系统可能弹窗询问是否允许 codesign 使用这个钥匙，请点「始终允许」。"
