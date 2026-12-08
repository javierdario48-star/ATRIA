#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
if [[ "${CODESPACES:-}" != true || -z "${CODESPACE_NAME:-}" || -z "${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-}" ]]; then
  echo "Este iniciador es solo para GitHub Codespaces." >&2; exit 1
fi
if ! node -e 'process.exit(+process.versions.node.split(".")[0]>=22?0:1)' 2>/dev/null; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  if [[ ! -s "$NVM_DIR/nvm.sh" ]]; then echo "Node.js 22+ no está disponible. Selecciona un entorno Codespaces con Node.js." >&2; exit 1; fi
  set +u
  source "$NVM_DIR/nvm.sh"
  nvm install 22
  nvm use 22
  set -u
fi
qa_tools="$HOME/.cache/atria-companions-tools"
export PLAYWRIGHT_MODULE_PATH="$qa_tools/node_modules/playwright"
if ! node -e 'process.exit(require(process.env.PLAYWRIGHT_MODULE_PATH+"/package.json").version==="1.58.2"?0:1)' 2>/dev/null; then
  npm install --prefix "$qa_tools" --no-save --ignore-scripts playwright@1.58.2
fi
# Install browser + OS dependencies once, only in disposable development environment.
if [[ ! -f "$qa_tools/chromium-ready-1.58.2" ]]; then
  node "$PLAYWRIGHT_MODULE_PATH/cli.js" install --with-deps chromium
  touch "$qa_tools/chromium-ready-1.58.2"
fi
echo "En PORTS, verifica que 8080 sea Private; nunca Public. Sin cuentas reales ni datos personales."
exec node qa/v5/companion-lab.mjs --codespace
