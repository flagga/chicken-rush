#!/bin/sh
# Builds the linux/amd64 image for mittwald and pushes it to the GitHub Container Registry.
#   scripts/publish-image.sh <github-user-or-org>
# Requires a prior `docker login ghcr.io` with a token that has the write:packages scope.
set -eu
OWNER="${1:?usage: scripts/publish-image.sh <github-user-or-org>}"
OWNER_LC=$(echo "$OWNER" | tr '[:upper:]' '[:lower:]') # registry paths must be lowercase
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION=$(git -C "$ROOT" rev-parse --short HEAD)
if [ -n "$(git -C "$ROOT" status --porcelain)" ]; then
  echo "Working tree has uncommitted changes; commit first so the tag matches the code." >&2
  exit 1
fi
IMAGE="ghcr.io/$OWNER_LC/chicken-rush:$VERSION"
docker buildx build --platform linux/amd64 -f "$ROOT/infra/docker/app.Dockerfile" --target prod \
  --build-arg VERSION="$VERSION" \
  --label org.opencontainers.image.description="Chicken Rush – Weihnachtsfeier-Rennspiel (SPA, Laravel, Game-Server)" \
  -t "$IMAGE" --push "$ROOT"
echo "pushed $IMAGE"
