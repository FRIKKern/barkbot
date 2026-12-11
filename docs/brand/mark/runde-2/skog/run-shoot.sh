#!/bin/zsh
# Take the shared shoot lock, wait for the load gate, shoot, and always release the lock.
LOCK="${TMPDIR:-/tmp}/bb-mark-shoot.lock"
until mkdir $LOCK 2>/dev/null; do sleep 15; done
trap 'rmdir $LOCK 2>/dev/null' EXIT INT TERM HUP
for i in {1..30}; do
  L=$(sysctl -n vm.loadavg | awk '{print $2}')
  if (( L < 24 )); then echo "load $L ok"; break; fi
  echo "load $L, waiting"; [[ $i == 30 ]] && echo "gave up waiting for load < 24 after 15 min (load $L)"
  sleep 30
done
cd "$(dirname "$0")" && node shoot.mjs "${1:-all}"
pgrep -fl chrome-headless-shell | grep -c skog || true
