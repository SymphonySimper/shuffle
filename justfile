# shuffle tasks. Run `just` to list them.

set dotenv-load := false

default:
    @just --list

# Install dependencies
install:
    pnpm install

# Frontend + your Convex dev deployment (needs `convex login`)
dev:
    pnpm dev

# Frontend + a local Convex backend, no account; dev sign-in enabled
dev-local:
    #!/usr/bin/env bash
    set -euo pipefail
    export CONVEX_AGENT_MODE=anonymous
    pnpm exec convex env set DEV_LOGIN 1 >/dev/null 2>&1 || true
    pnpm exec convex env set AUTH_GOOGLE_CLIENT_ID "${AUTH_GOOGLE_CLIENT_ID:-local-placeholder}" >/dev/null 2>&1 || true
    pnpm exec convex env set AUTH_GOOGLE_CLIENT_SECRET "${AUTH_GOOGLE_CLIENT_SECRET:-local-placeholder}" >/dev/null 2>&1 || true
    pnpm exec convex env set SITE_ORIGINS http://localhost:5173 >/dev/null 2>&1 || true
    pnpm run "/^dev:/"

# Unit, property and backend tests
test:
    pnpm test

# Type check
check:
    pnpm check

# Format everything
fmt:
    pnpm format

# Production build (Vercel output)
build:
    pnpm build

# Headless Chromium smoke test against a running `just dev-local`
e2e base="http://localhost:5173":
    BASE_URL={{base}} CHROMIUM="$(command -v chromium || command -v chromium-browser || command -v google-chrome)" node e2e/smoke.ts

# Everything that should pass before a release
ci: check test build

# Deploy the Convex backend to production
deploy-convex:
    pnpm exec convex deploy
