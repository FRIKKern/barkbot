#!/bin/zsh
# Takes the shared lock, waits for the load gate (< 24, up to 15 min), shoots, and always releases the lock.
LOCK="${TMPDIR:-/tmp}/bb-mark-shoot.lock"
until mkdir $LOCK 2>/dev/null; do sleep 15; done
trap 'rmdir $LOCK 2>/dev/null' EXIT INT TERM HUP
gave_up=1
for i in {1..30}; do
  l=$(sysctl -n vm.loadavg | awk '{print $2}')
  if (( l < 24 )); then gave_up=0; break; fi
  echo "load $l, waiting"; sleep 30
done
(( gave_up )) && echo "LOAD GATE: gave up after 15 min (load $(sysctl -n vm.loadavg)), shooting anyway"
echo "load at start: $(sysctl -n vm.loadavg)"
node "$(dirname "$0")/shoot.mjs" "${1:-all}"
