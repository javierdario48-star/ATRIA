#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
node -e "if(+process.versions.node.split('.')[0]<22)process.exit(1)" || { echo 'Se necesita Node.js 22 o superior.'; exit 1; }
exec node qa/v5/local-multiplayer-menu.mjs
