#!/usr/bin/env bash
# Builds, tests and packages the extension into out/*.vsix
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TASK="$ROOT/tasks/D365DeploymentNotificationV1"

cd "$TASK"
npm ci
npm test
rm -rf dist/tests
npm prune --omit=dev

cd "$ROOT"
mkdir -p out
npx --yes tfx-cli extension create --manifest-globs vss-extension.json --output-path out

# Restore dev dependencies for local work
cd "$TASK" && npm ci >/dev/null
