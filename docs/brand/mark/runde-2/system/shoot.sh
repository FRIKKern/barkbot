#!/bin/zsh
# Takes the shared lock, waits for the machine to calm down, shoots, and always releases the lock.
LOCK="${TMPDIR:-/tmp}/bb-mark-shoot.lock"
until mkdir $LOCK 2>/dev/null; do sleep 15; done
trap 'rmdir $LOCK 2>/dev/null; pkill -f "chrome-headless-shell.*playwright" -P $$ 2>/dev/null' EXIT INT TERM HUP
waited=0
while :; do
  load=$(sysctl -n vm.loadavg | awk '{print $2}')
  if (( load < 24 )); then echo "load $load"; break; fi
  if (( waited >= 900 )); then echo "gave up waiting for load (still $load after 15 min)"; break; fi
  sleep 30; waited=$((waited + 30))
done
cd "$(dirname "$0")" && node shoot.mjs "${1:-all}"
