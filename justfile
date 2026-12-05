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
    # A fresh clone has no local deployment yet: create it, which writes .env.local
    # (its first push fails until the variables below are set).
    if ! grep -qs '^PUBLIC_CONVEX_URL=.' .env.local; then
        pnpm exec convex dev --once >/dev/null 2>&1 || true
        grep -qs '^PUBLIC_CONVEX_URL=.' .env.local || { echo "Could not create the local Convex deployment"; exit 1; }
    fi
    pnpm exec convex env set DEV_LOGIN 1 >/dev/null 2>&1 || true
    pnpm exec convex env set AUTH_GOOGLE_CLIENT_ID "${AUTH_GOOGLE_CLIENT_ID:-local-placeholder}" >/dev/null 2>&1 || true
    pnpm exec convex env set AUTH_GOOGLE_CLIENT_SECRET "${AUTH_GOOGLE_CLIENT_SECRET:-local-placeholder}" >/dev/null 2>&1 || true
    pnpm exec convex env set SITE_ORIGINS http://localhost:5173 >/dev/null 2>&1 || true
    pnpm run "/^dev:/"

# Unit, property and backend tests (property tests play a quick sample)
test:
    pnpm test

# The same tests with the full property-test counts (what `just ci` runs)
test-deep:
    DEEP=1 pnpm test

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

# Screenshot the dev pages at every device size in e2e/devices.ts; fails if one scrolls sideways
sizes base="http://localhost:5173":
    BASE_URL={{base}} CHROMIUM="$(command -v chromium || command -v chromium-browser || command -v google-chrome)" node e2e/sizes.ts

# Play real games (2, 4 and 6 players on mixed devices) and check what every player sees
games base="http://localhost:5173":
    BASE_URL={{base}} CHROMIUM="$(command -v chromium || command -v chromium-browser || command -v google-chrome)" node e2e/games.ts

# Composited layers on each screen (fails over budget); CPU=4 also times frames on a slowed CPU; PHONE=1 measures real fps on an adb-attached Android phone
gpu base="http://localhost:5173":
    BASE_URL={{base}} CHROMIUM="$(command -v chromium || command -v chromium-browser || command -v google-chrome)" node e2e/gpu.ts

# Real frame rates on the adb-attached phone, on a production build that keeps the dev pages
gpu-phone:
    #!/usr/bin/env bash
    set -euo pipefail
    VITE_DEV_PAGES=1 pnpm build >/dev/null
    pnpm exec vite preview --port 4173 --strictPort >/dev/null & preview=$!
    trap 'kill $preview' EXIT
    sleep 3
    PHONE=1 BASE_URL=http://localhost:4173 node e2e/gpu.ts

# The same for Pile-Up: real games on mixed devices, every screen checked after every move
pile base="http://localhost:5173":
    BASE_URL={{base}} CHROMIUM="$(command -v chromium || command -v chromium-browser || command -v google-chrome)" node e2e/pile.ts

# The same for Peek: real games on mixed devices, every screen checked after every move
peek base="http://localhost:5173":
    BASE_URL={{base}} CHROMIUM="$(command -v chromium || command -v chromium-browser || command -v google-chrome)" node e2e/peek.ts

# Everything that should pass before a release
ci: check test-deep
    {{ if path_exists(".env.local") == "true" { "" } else { "PUBLIC_CONVEX_URL=http://127.0.0.1:3210" } }} pnpm build

# Push .env.prod's variables to the Convex production deployment (Vercel deploys the code)
convex-env:
    #!/usr/bin/env bash
    set -euo pipefail
    [ -f .env.prod ] || { echo "Missing .env.prod; copy the template in .env.example"; exit 1; }
    if grep -qE '^[[:space:]]*DEV_LOGIN=' .env.prod; then echo "Refusing: DEV_LOGIN must never be set in production"; exit 1; fi
    key="$(grep -E '^[[:space:]]*CONVEX_DEPLOY_KEY=' .env.prod | tail -1 | cut -d= -f2-)"
    key="${key%\"}"; key="${key#\"}"; key="${key%\'}"; key="${key#\'}"
    export CONVEX_DEPLOY_KEY="$key"
    [ -n "$CONVEX_DEPLOY_KEY" ] || { echo "CONVEX_DEPLOY_KEY is empty in .env.prod"; exit 1; }
    grep -vE '^[[:space:]]*(#|$|CONVEX_DEPLOY_KEY=)' .env.prod | pnpm exec convex env set --force

# Ship main to production: checks, then fast-forward `release`; Vercel deploys Convex and the site from it
release:
    #!/usr/bin/env bash
    set -euo pipefail
    [ "$(git branch --show-current)" = main ] || { echo "Run from main"; exit 1; }
    [ -z "$(git status --porcelain)" ] || { echo "Working tree is not clean"; exit 1; }
    git fetch -q origin
    [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "Push main first"; exit 1; }
    just ci
    git push origin HEAD:release
