#!/usr/bin/env bash
# Builds the Linux and Windows packages into dist/.
# Needs: curl, unzip, zip, tar, Node.js (for npx). Needs internet.
set -euo pipefail
cd "$(dirname "$0")"
V=6.4.0

rm -rf build dist
mkdir -p build/app build/runtime dist/linux/PomoLife dist/windows/PomoLife

curl -fL -o build/runtime.zip "https://github.com/neutralinojs/neutralinojs/releases/download/v$V/neutralinojs-v$V.zip"
unzip -q build/runtime.zip -d build/runtime

cp -r neutralino.config.json resources build/app/
npx --yes @electron/asar pack build/app build/resources.neu

L=dist/linux/PomoLife
cp build/runtime/neutralino-linux_x64 "$L/pomolife-x64"
cp build/runtime/neutralino-linux_arm64 "$L/pomolife-arm64"
cp build/resources.neu resources/icon.png installers/linux/install.sh "$L/"

W=dist/windows/PomoLife
cp build/runtime/neutralino-win_x64.exe "$W/PomoLife.exe"
cp build/resources.neu installers/windows/pomolife.ico installers/windows/Install.bat "$W/"

tar -czf dist/PomoLife-Linux.tar.gz -C dist/linux PomoLife
(cd dist/windows && zip -qr ../PomoLife-Windows.zip PomoLife)
echo "Done. Packages are in dist/"
