#!/usr/bin/env bash
# Servidor Playwright MCP por stdio, con el Chromium que ya trae la imagen.
CHROME=$(ls -d /ms-playwright/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)
exec playwright-mcp --headless --isolated --no-sandbox --output-dir /tmp/pw-mcp ${CHROME:+--executable-path "$CHROME"} "$@"
