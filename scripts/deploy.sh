#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
exec 9< .
flock 9

docroot=${SHARED_DOCROOT:-/var/www/shared}
build_dir=
publish_dir=

cleanup() {
  if [[ -n "$build_dir" ]]; then
    rm -rf -- "$build_dir"
  fi
  if [[ -n "$publish_dir" ]]; then
    sudo rm -rf -- "$publish_dir"
  fi
}
trap cleanup EXIT

case $# in
  0)
    unset SHARED_API_IMAGE
    build_dir=$(mktemp -d)
    frontend_dir=$build_dir
    ;;
  2)
    frontend_dir=$1
    if [[ ! "$2" =~ ^ghcr\.io/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$ ]]; then
      echo "Provide a GHCR API image pinned by digest." >&2
      exit 1
    fi
    export SHARED_API_IMAGE="$2"
    ;;
  *)
    echo "Usage: $0 [FRONTEND_DIR API_IMAGE_DIGEST]" >&2
    exit 2
    ;;
esac

compose=(docker compose --env-file .env.prod -f docker-compose.prod.yml)
"${compose[@]}" config --quiet
if [[ -n "$build_dir" ]]; then
  docker buildx build --target static --output "type=local,dest=$build_dir" frontend
fi
for file in index.html manifest.webmanifest sw.js; do
  test -s "$frontend_dir/$file"
done
test -d "$frontend_dir/assets"
test -d "$frontend_dir/icons"

if [[ -n "$build_dir" ]]; then
  "${compose[@]}" up --detach --build --wait --wait-timeout 120
else
  "${compose[@]}" pull api
  "${compose[@]}" up --detach --no-build --wait --wait-timeout 120
fi

# Keep earlier hashed assets available for open tabs.
sudo install -d -m 0755 "$docroot/assets" "$docroot/icons"
publish_dir=$(sudo mktemp -d "$docroot/.publish.XXXXXX")
for directory in assets icons; do
  for asset in "$frontend_dir/$directory"/*; do
    filename=${asset##*/}
    sudo install -m 0644 "$asset" "$publish_dir/$filename"
    sudo mv -f -- "$publish_dir/$filename" "$docroot/$directory/$filename"
  done
done

# The next worker must be able to precache the newly published HTML and assets.
for file in manifest.webmanifest index.html sw.js; do
  sudo install -m 0644 "$frontend_dir/$file" "$publish_dir/$file"
  sudo mv -f -- "$publish_dir/$file" "$docroot/$file"
done
