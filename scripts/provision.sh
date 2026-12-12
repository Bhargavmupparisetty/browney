#!/usr/bin/env bash
# Gloombook backend provisioning via Firebase CLI + Cloudflare Wrangler.
# Usage:
#   FIREBASE_PROJECT=<your-project-id> \
#   CLOUDFLARE_ACCOUNT_ID=<your-account-id> \
#   CLOUDFLARE_API_TOKEN=<your-api-token> \
#   ./scripts/provision.sh
#
# Firebase authentication must already be available to firebase-tools. For
# Cloudflare, an API token is preferred; without one, authenticate Wrangler
# interactively before running this script.
set -euo pipefail

: "${FIREBASE_PROJECT:?Set FIREBASE_PROJECT to your Gloombook Firebase project id}"
PUBLIC_BUCKET="${R2_PUBLIC_BUCKET_NAME:-gloombook-public}"
PRIVATE_BUCKET="${R2_PRIVATE_BUCKET_NAME:-gloombook-private}"
WR=(npx --yes wrangler@4.20.0)
FB=(npx --yes firebase-tools@latest)

if [[ -n "${CLOUDFLARE_API_TOKEN:-}" ]]; then
  : "${CLOUDFLARE_ACCOUNT_ID:?Set CLOUDFLARE_ACCOUNT_ID when using CLOUDFLARE_API_TOKEN}"
  echo "Cloudflare: using CLOUDFLARE_API_TOKEN for account $CLOUDFLARE_ACCOUNT_ID"
else
  echo "Cloudflare: CLOUDFLARE_API_TOKEN is not set; Wrangler must already be logged in."
fi

echo "==> Firebase: Firestore rules + indexes -> $FIREBASE_PROJECT"
"${FB[@]}" deploy --only firestore:rules,firestore:indexes --project "$FIREBASE_PROJECT"

echo "==> Cloudflare R2: buckets"
"${WR[@]}" r2 bucket create "$PUBLIC_BUCKET"  || echo "(public bucket exists)"
"${WR[@]}" r2 bucket create "$PRIVATE_BUCKET" || echo "(private bucket exists)"

echo "==> Cloudflare R2: CORS for presigned browser uploads"
"${WR[@]}" r2 bucket cors set "$PUBLIC_BUCKET"  --file r2-cors-public.json --force
"${WR[@]}" r2 bucket cors set "$PRIVATE_BUCKET" --file r2-cors-public.json --force

echo "==> Cloudflare R2: enable public r2.dev URL for the PUBLIC bucket only"
"${WR[@]}" r2 bucket dev-url enable "$PUBLIC_BUCKET" --force || true

echo "Done. Remaining manual steps: enable Google sign-in in Firebase Console,"
echo "create an R2 API token (Cloudflare dashboard), and fill .env.local."
