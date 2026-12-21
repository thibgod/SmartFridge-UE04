#!/bin/bash
# Fabrique dist/SmartFridge-xtool.ipa, à installer depuis Windows avec xtool (voir INSTALL-IPHONE-WINDOWS.md).
# À lancer sur un Mac avec Xcode. L’IPA n’est pas signé : xtool le signe avec l’Apple ID de chacun.
#
# Le widget est retiré : xtool change l’identifiant de l’app et de l’App Group, le widget ne pourrait
# donc plus lire les données. Le reste de l’app n’en dépend pas.
set -euo pipefail
cd "$(dirname "$0")/.."
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8

if grep -rq TEMPORAIRE src; then
  echo "Arrêt : un marqueur TEMPORAIRE est présent dans src (Premium forcé ?)." >&2
  exit 1
fi

[ -d ios/SmartFridge.xcworkspace ] || npx expo prebuild --platform ios

BUILD=ios/build-xtool
xcodebuild -workspace ios/SmartFridge.xcworkspace -scheme SmartFridge -configuration Release \
  -destination 'generic/platform=iOS' -derivedDataPath "$BUILD" CODE_SIGNING_ALLOWED=NO build

STAGING=$(mktemp -d)
mkdir "$STAGING/Payload"
cp -R "$BUILD/Build/Products/Release-iphoneos/SmartFridge.app" "$STAGING/Payload/"
APP="$STAGING/Payload/SmartFridge.app"
rm -rf "$APP/PlugIns/ExpoWidgetsTarget.appex"
rmdir "$APP/PlugIns" 2>/dev/null || true
[ -f "$APP/main.jsbundle" ] || { echo "Arrêt : main.jsbundle absent, l’app ne démarrerait pas." >&2; exit 1; }

mkdir -p dist
OUT="$PWD/dist/SmartFridge-xtool.ipa"
rm -f "$OUT"
(cd "$STAGING" && zip -qry "$OUT" Payload)
rm -rf "$STAGING"
echo "IPA prêt : $OUT"
shasum -a 256 "$OUT"
