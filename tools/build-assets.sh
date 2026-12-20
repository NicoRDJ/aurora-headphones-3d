#!/bin/sh
# Render every image in Blender and convert it to WebP. Usage: sh tools/build-assets.sh
set -e
cd "$(dirname "$0")/.."
BLENDER=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
mkdir -p .renders assets/renders
"$BLENDER" -b --factory-startup -P tools/render.py -- all .renders
for f in .renders/*.png; do cwebp -quiet -q 82 -alpha_q 90 "$f" -o "assets/renders/$(basename "$f" .png).webp"; done
