#!/usr/bin/env bash
# Starts an image and checks that it serves the game: infra/smoke-test.sh <image>
set -euo pipefail

image=${1:?Usage: infra/smoke-test.sh <image>}
container=$(docker run --detach --publish 127.0.0.1::8787 "$image")

finish() {
  status=$?
  if [ "$status" -ne 0 ]; then docker logs "$container" || true; fi
  docker rm --force "$container" >/dev/null
  exit "$status"
}
trap finish EXIT

base="http://$(docker port "$container" 8787/tcp | head -n 1)"
get() { curl --fail --silent --show-error --max-time 10 "$@"; }

get --retry 20 --retry-delay 1 --retry-all-errors "$base/health" >/dev/null

# An invitation link must open the web version, including its script.
page=$(get "$base/join/ABCD")
script=$(grep -oE '/_expo/[^"]+\.js' <<<"$page" | head -n 1) || {
  echo "The page has no script" >&2
  exit 1
}
get "$base$script" >/dev/null
get --head --header 'Accept-Encoding: gzip' "$base$script" | grep -qi '^content-encoding: gzip' || {
  echo "The script is not compressed" >&2
  exit 1
}

echo "The image serves the game"
