#!/bin/bash
# The three steps of scripts/webkit-look.mjs on a rented, throw-away Ubuntu 24.04 machine. Each is started by itself.
#   bash scripts/webkit-steps.sh prepare                     with the network: everything the other two need. No browser is started
#   bash scripts/webkit-steps.sh empty                       network closed: an empty page, SANDBOX YES (0) or SANDBOX NO (8), and the end in both cases
#   bash scripts/webkit-steps.sh walk [--without-sandbox]    network closed: BarkBot's page. At SANDBOX NO it ends with 8, unless that word is given
# Ends also with: 4 pictures from before are in the way, 7 libraries missing, 9 the network was not closed, 10 the control before the closing
# failed, 90 the closing itself failed, 124 the time was up.
#
# Closed how: the step runs in a network room of its own (unshare --net) with only 127.0.0.1 in it. The machine's own network, and with it SSH, is
# not touched: no firewall rule and no route is changed. The room also has its own process list and an empty /run, so nothing in it reaches a service
# outside that could fetch something for it; and no rights to take back, so sudo is dead in there. When the step ends, all in the room is stopped.
set -euo pipefail
W=$HOME/webkit-1
export PATH=$W/tools/node_modules/.bin:$HOME/node/bin:/usr/local/bin:/usr/bin:/bin CI=true
cd "$(dirname "$0")/.."

closed() { # <seconds> <pictures, or nothing> <command ...>
  local limit=$1 shots=$2 out; shift 2
  # Control: an address that answers now, and must not answer inside.
  out=$(getent ahostsv4 registry.npmjs.org | awk 'NR == 1 { print $1 }') || true
  if [ -z "$out" ] || ! timeout 6 bash -c "exec 3<>/dev/tcp/$out/443" 2>/dev/null; then
    echo "The control failed: registry.npmjs.org does not answer with the network open, so a closed one could not be proven."; exit 10
  fi
  echo "Control: $out answers with the network open. Now it is closed."
  exec sudo -n unshare --net --mount --pid --fork --kill-child --mount-proc -- /bin/bash -c '
    ip link set lo up || exit 90
    [ -z "$(ip route)$(ip -6 route show default)" ] || exit 90
    [ -z "$(ip -o link show up | grep -v ": lo:")" ] || exit 90
    mount -t tmpfs -o mode=755,size=16m tmpfs /run || exit 90
    user=$1 home=$2 path=$3 out=$4 shots=$5 limit=$6; shift 6
    group=$(id -g "$user") || exit 90
    exec setpriv --reuid="$user" --regid="$group" --init-groups --bounding-set=-all --inh-caps=-all \
      env -i HOME="$home" USER="$user" PATH="$path" LANG=C.UTF-8 CI=true BARKBOT_OUT="$out" BARKBOT_SHOTS="$shots" \
      timeout -k 10 "$limit" "$@"
  ' closed "$(id -un)" "$HOME" "$PATH" "$out" "$shots" "$limit" "$@"
}

case "${1:-}" in
  prepare)
    node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 18) ? 0 : 1)' || { echo "Node 22.18 or newer is needed"; exit 1; }
    node --check scripts/webkit-look.mjs
    npm install --prefix "$W/tools" --no-audit --no-fund --ignore-scripts playwright@1.63.0 pnpm@9.15.4
    playwright install --with-deps webkit
    # What WebKit's sandbox on Linux is made of: without them a NO would say nothing about WebKit.
    sudo -n env DEBIAN_FRONTEND=noninteractive apt-get install -y -q bubblewrap xdg-dbus-proxy
    (cd app && pnpm install --frozen-lockfile --ignore-scripts)
    echo "PREPARED $(git rev-parse HEAD)"
    ;;
  empty)
    closed 120 '' node scripts/webkit-look.mjs --empty
    ;;
  walk)
    [ $# = 1 ] || { [ $# = 2 ] && [ "$2" = --without-sandbox ]; } || { echo "walk takes nothing, or --without-sandbox"; exit 64; }
    shift
    mkdir -p "$HOME/webkit-1-bilder"
    [ -z "$(ls -A "$HOME/webkit-1-bilder")" ] || { echo "Pictures from before are in ~/webkit-1-bilder"; exit 4; }
    closed 900 "$HOME/webkit-1-bilder" node scripts/webkit-look.mjs "$@"
    ;;
  *) echo "prepare, empty or walk"; exit 64 ;;
esac
