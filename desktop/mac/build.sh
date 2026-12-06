#!/bin/sh
# Monta desktop/mac/build/PALO.app: a build web do PALO numa app do Mac.
#
#   npm run build:mac            # gera a web e a app
#   sh desktop/mac/build.sh      # só a app, com o dist/ que já existir
#
# Precisa só das ferramentas de linha de comandos do Xcode (swiftc, iconutil,
# codesign). A assinatura é local (ad hoc): chega para usar neste Mac; para
# distribuir é preciso um Developer ID e notarização.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
dist="$root/dist"
out="$here/build"
app="$out/PALO.app"

if [ ! -f "$dist/index.html" ]; then
  echo "Falta a build web em dist/. Corre primeiro: npm run build:web" >&2
  exit 1
fi

version=$(node -p "require('$root/package.json').version")
build=$(git -C "$root" rev-list --count HEAD 2>/dev/null || echo 1)

rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"

echo "› A compilar a app"
swiftc -O \
  -target "$(uname -m)-apple-macos13.0" \
  -framework AppKit -framework WebKit -framework Network \
  "$here/PALO.swift" \
  -o "$app/Contents/MacOS/PALO"

echo "› A juntar a web, o ícone e o Info.plist"
cp -R "$dist" "$app/Contents/Resources/web"
iconutil -c icns "$here/AppIcon.iconset" -o "$app/Contents/Resources/AppIcon.icns"
sed -e "s/__VERSION__/$version/" -e "s/__BUILD__/$build/" "$here/Info.plist" > "$app/Contents/Info.plist"
printf 'APPL????' > "$app/Contents/PkgInfo"

echo "› A assinar"
codesign --force --deep --sign - "$app"

echo "✓ $app"
