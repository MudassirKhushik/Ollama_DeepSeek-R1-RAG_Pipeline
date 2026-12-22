#!/bin/sh
# Builds the static site: the same interface as chat-app, with the in-browser backend.
set -e
cd "$(dirname "$0")/.."
mkdir -p _site
cp chat-app/public/* _site/
cp live-demo/backend.js live-demo/worker.js _site/
