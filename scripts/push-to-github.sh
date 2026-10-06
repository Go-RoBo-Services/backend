#!/usr/bin/env bash
# Script to initialize and push the GoRoBo backend to Go-RoBo-Services/backend
set -e

REPO_URL="https://github.com/Go-RoBo-Services/backend.git"

echo "=========================================="
echo " Publishing GoRoBo Backend to GitHub      "
echo " Target: $REPO_URL"
echo "=========================================="

cd "$(dirname "$0")/.."

if [ ! -d ".git" ]; then
  echo "Initializing git repository..."
  git init
  git branch -M main
fi

git add .
git commit -m "feat: initial commit of GoRoBo production backend (Hono + TypeScript + Postgres/SQLite)" || true

echo "Configuring remote..."
git remote remove origin 2>/dev/null || true
git remote add origin "$REPO_URL"

echo ""
echo "Ready to push! Run:"
echo "  git push -u origin main"
echo ""
