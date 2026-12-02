#!/usr/bin/env bash
# Push Night Reader to a new GitHub repository.
#
# Usage:
#   export GH_TOKEN=<a fine-grained personal access token with repo scope>
#   ./push_to_github.sh <your-github-username> [repo-name]
#
# Never hardcode tokens in files. The token stays in your shell environment
# only. Revoke tokens you no longer use: https://github.com/settings/tokens

set -euo pipefail

USER_NAME="${1:?Usage: ./push_to_github.sh <github-username> [repo-name]}"
REPO="${2:-night-reader}"

if [ -z "${GH_TOKEN:-}" ]; then
  echo "ERROR: set GH_TOKEN first, e.g.: export GH_TOKEN=ghp_..." >&2
  exit 1
fi

echo "==> Creating repository $USER_NAME/$REPO via GitHub API"
http_code=$(curl -s -o create_repo_response.json -w "%{http_code}" \
  -H "Authorization: Bearer $GH_TOKEN" \
  -H "Accept: application/vnd.github+json" \
  https://api.github.com/user/repos \
  -d "{\"name\":\"$REPO\",\"description\":\"Free, open-source, night-first e-book reader for Android (React Native). MIT.\",\"has_issues\":true,\"has_wiki\":false}")

if [ "$http_code" != "201" ]; then
  echo "==> Repository creation returned HTTP $http_code (422 usually means it already exists - that is fine)." >&2
fi
rm -f create_repo_response.json

echo "==> Adding remote and pushing"
git remote add origin "https://x-access-token:${GH_TOKEN}@github.com/${USER_NAME}/${REPO}.git" 2>/dev/null || \
  git remote set-url origin "https://x-access-token:${GH_TOKEN}@github.com/${USER_NAME}/${REPO}.git"

git branch -M main
git push -u origin main

echo "==> Tagging v0.1.0 (this triggers the release workflow)"
git tag -f v0.1.0
git push origin v0.1.0

echo "==> Done. Watch the build: https://github.com/${USER_NAME}/${REPO}/actions"
echo "    Release will appear at: https://github.com/${USER_NAME}/${REPO}/releases"
