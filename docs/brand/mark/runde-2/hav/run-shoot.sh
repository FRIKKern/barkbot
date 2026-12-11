#!/bin/zsh
# Take the shared lock, wait for load < 24 (max 15 min), shoot, release the lock on any exit.
LOCK="${TMPDIR:-/tmp}/bb-mark-shoot.lock"
until mkdir $LOCK 2>/dev/null; do sleep 15; done
trap 'rmdir $LOCK 2>/dev/null' EXIT INT TERM HUP
n=0
while :; do
  l=$(sysctl -n vm.loadavg | awk '{print $2}')
  if (( l < 24 )); then echo "load $l ok"; break; fi
  (( n++ >= 30 )) && { echo "load still $l after 15 min, shooting anyway"; break; }
  sleep 30
done
node "$(dirname "$0")/shoot.mjs" "$@"
