#!/bin/zsh
# Take the shared shoot lock, wait for the load gate, shoot, and always release the lock.
LOCK="${TMPDIR:-/tmp}/bb-mark-shoot.lock"
until mkdir $LOCK 2>/dev/null; do sleep 15; done
trap 'rmdir $LOCK 2>/dev/null' EXIT INT TERM HUP
for i in $(seq 1 30); do
  L=$(sysctl -n vm.loadavg | awk '{print $2}')
  if (( $(echo "$L < 24" | bc) )); then echo "load $L ok"; break; fi
  echo "load $L, waiting"; [ $i = 30 ] && echo "GAVE UP on load gate after 15 min (load $L)"; sleep 30
done
node "$(dirname "$0")/shoot.mjs" "$@"
