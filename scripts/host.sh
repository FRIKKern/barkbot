#!/bin/sh
# The bot's computer, phase 1: the owner's Mac (S1). One locked folder, ~/BarkBot/home.
#   npm run host:enroll            paste the one-time token from Studio > Chat hosts (not echoed; it reaches the host on stdin)
#                                  (-- --again enrolls anew over an enrollment already in place)
#   npm run host                   run the host in this terminal; keep it open while the bot works
#   npm run host:install-agent     run the host as a LaunchAgent instead: it starts at login, restarts on failure,
#                                  and needs no terminal (-- --replace stops a host already running in a terminal)
#   npm run host:agent-status      is the LaunchAgent installed, loaded, running; its last exit code; where its logs are
#   npm run host:uninstall-agent   stop the LaunchAgent and remove it
# Tested without launchd by scripts/test-host-agent.sh.
set -eu
ROOT_DIR=$(cd "$(dirname "$0")/.." && pwd)
BIN="$ROOT_DIR/.cache/bin/barkpark-chat-host"
URL="${BARKPARK_URL:-https://guerrilla.barkpark.cloud}"
HOME_DIR="$HOME/BarkBot/home"
STATE="$HOME/.config/barkbot/chat-host.json"
SRC="${BARKPARK_SRC:-$ROOT_DIR/../barkpark}"
# The LaunchAgent (the Mac's barkbot-host.service): one per user, named after barkpark.cloud.
LABEL=cloud.barkpark.barkbot.chat-host
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOGS="$HOME/Library/Logs/BarkBot"
CMD="${1-run}"
# The host's whole PATH: scripts/locked (claude: Claude Opus 5.6, text answers only; bp: no Barkpark tools) and the system.
LOCKED="$ROOT_DIR/scripts/locked"
HOST_PATH="$LOCKED:/usr/bin:/bin:/usr/sbin:/sbin"
STAMP="$BIN.commit"

check_config() {
  command -v node >/dev/null 2>&1 || { echo "host: Node.js is required to check the enrollment configuration" >&2; return 1; }
  BARKPARK_URL="$URL" node "$ROOT_DIR/scripts/host-config.mjs" "$@"
}

require_enrollment() {
  [ -f "$STATE" ] && [ -s "$STATE" ] || {
    echo "host: no enrollment in $STATE; npm run host:enroll first" >&2
    return 1
  }
  check_config state "$STATE" || {
    echo "host: repair $STATE or re-enroll with npm run host:enroll -- --again" >&2
    return 1
  }
}

# Barkpark mints 32 bytes as unpadded base64url (43 characters).
valid_enrollment_code() {
  [ "${#1}" -eq 43 ] || return 1
  case "$1" in *[!ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-]*) return 1 ;; esac
}

build() {
mkdir -p "$HOME_DIR" "$(dirname "$STATE")" "$(dirname "$BIN")"
# The host program is built from the Barkpark checkout next door, at origin/main as last fetched
# (not the working tree: another branch or a stale pull must not decide what the bot runs).
# $BIN.commit remembers what it was built from; a newer origin/main rebuilds it.
WANT=$(git -C "$SRC" rev-parse --short=10 origin/main 2>/dev/null || true)
HAVE=$(cat "$STAMP" 2>/dev/null || true)
[ -n "$WANT" ] || echo "host: no Barkpark checkout at $SRC (set BARKPARK_SRC); using the host program as built" >&2
if [ -n "$WANT" ] && { [ ! -f "$BIN" ] || [ ! -x "$BIN" ] || [ "$HAVE" != "$WANT" ]; }; then
  # All of internal/, not a list of packages: the host imports more of it over time
  # (internal/textcut arrived in Barkpark b5ce2e033a), and a missed one fails the build.
  # A failed build keeps the program that works, so a restart never takes the host down.
  if ! command -v go >/dev/null 2>&1; then
    echo "host: Go is not installed, so the host program cannot be built from Barkpark $WANT (install Go: https://go.dev/dl or brew install go); keeping the one built from ${HAVE:-none}" >&2
  else
    TMP=$(mktemp -d "$BIN.build.XXXXXX")
    trap 'rm -rf "$TMP"' EXIT
    trap 'exit 129' HUP
    trap 'exit 130' INT
    trap 'exit 143' TERM
    # Check git's exit before reading the archive. A POSIX pipeline only reports tar's exit.
    if git -C "$SRC" archive "$WANT" go.mod go.sum cmd/barkpark-chat-host internal > "$TMP/source.tar" &&
       tar -xf "$TMP/source.tar" -C "$TMP" &&
       (cd "$TMP" && go build -o "$TMP/host" ./cmd/barkpark-chat-host) &&
       [ ! -d "$BIN" ] && mv -f "$TMP/host" "$BIN"; then
      printf '%s\n' "$WANT" > "$STAMP"
      echo "host: built the host program from Barkpark $WANT (was ${HAVE:-none})" >&2
    else
      echo "host: could not build the host program from Barkpark $WANT; keeping the one built from ${HAVE:-none}" >&2
    fi
    rm -rf "$TMP"; trap - EXIT HUP INT TERM
  fi
fi
if [ ! -f "$BIN" ] || [ ! -x "$BIN" ]; then
  if [ -n "$WANT" ]; then
    echo "host: no host program at $BIN: building it from Barkpark $WANT failed (see above)" >&2
  else
    echo "host: no host program at $BIN and no Barkpark checkout to build it from" >&2
  fi
  exit 1
fi
echo "host: running the host program built from Barkpark $(cat "$STAMP" 2>/dev/null || echo unknown)" >&2
}

# No locked claude, no host: it must never fall back to another one.
require_locked() {
  for F in claude bp; do
    [ -f "$LOCKED/$F" ] && [ -x "$LOCKED/$F" ] || { echo "host: $LOCKED/$F is missing or not executable; restore it from git before running the host" >&2; return 1; }
  done
}

# The LaunchAgent's pid, or nothing when it is not loaded or not running.
agent_pid() {
  command -v launchctl >/dev/null 2>&1 || return 0
  launchctl print "gui/$(id -u)/$LABEL" 2>/dev/null | awk '$1 == "pid" && $2 == "=" { print $3; exit }' || true
}
# Every host program of this user on this enrollment (its --state), one pid per line, the
# LaunchAgent's own left out. Matched on the whole command line in awk, through the environment,
# so the matcher never finds itself; any checkout's build counts, since they share the state file.
other_hosts() {
  ROWS=$(ps -Aww -o pid=,uid=,command=) || { echo "host: could not check for running hosts" >&2; return 1; }
  printf '%s\n' "$ROWS" | P="barkpark-chat-host run --state $STATE" U=$(id -u) A=$(agent_pid) \
    awk 'BEGIN { p = ENVIRON["P"] }
      $1 ~ /^[1-9][0-9]*$/ && $2 == ENVIRON["U"] "" && $1 != ENVIRON["A"] "" {
        cmd = $0
        sub(/^[[:space:]]*[0-9]+[[:space:]]+[0-9]+[[:space:]]+/, "", cmd)
        if (cmd == p || (length(cmd) > length(p) && substr(cmd, length(cmd) - length(p)) == "/" p)) print $1
      }'
}
xml() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }

# The plist: the command npm run host execs ($BIN run --state $STATE), from the folder npm runs it
# in. No secret: the enrollment credential stays in $STATE, which the host program reads itself.
# PATH is HOST_PATH, as npm run host gives it. The status label is off: its answer does not name its model.
#  KeepAlive SuccessfulExit=false  restart on a crash or a failed exit, as Restart=on-failure on the VM;
#                                  a clean exit (bootout, a host told to stop) stays stopped
#  ThrottleInterval 10             at most one start every 10 s, so a crash loop does not spin
#  ProcessType Adaptive            not Background: Background caps CPU and I/O for work nobody asked
#                                  for, and every turn is a person waiting on a reply (QUALITY's feel
#                                  budgets). Adaptive lets launchd lift it when it is in use.
plist() {
  cat <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key>
	<string>$LABEL</string>
	<key>ProgramArguments</key>
	<array>
		<string>$(xml "$BIN")</string>
		<string>run</string>
		<string>--state</string>
		<string>$(xml "$STATE")</string>
	</array>
	<key>WorkingDirectory</key>
	<string>$(xml "$ROOT_DIR")</string>
	<key>EnvironmentVariables</key>
	<dict>
		<key>PATH</key>
		<string>$(xml "$HOST_PATH")</string>
		<key>BARKPARK_CHAT_HOST_STATUS_LABEL</key>
		<string>off</string>
	</dict>
	<key>RunAtLoad</key>
	<true/>
	<key>KeepAlive</key>
	<dict>
		<key>SuccessfulExit</key>
		<false/>
	</dict>
	<key>ThrottleInterval</key>
	<integer>10</integer>
	<key>ProcessType</key>
	<string>Adaptive</string>
	<key>StandardOutPath</key>
	<string>$(xml "$LOGS/chat-host.out.log")</string>
	<key>StandardErrorPath</key>
	<string>$(xml "$LOGS/chat-host.err.log")</string>
</dict>
</plist>
EOF
}

# The command list, printed by help and after an unknown command.
usage() {
  cat <<'USAGE'
usage: host.sh <command>   (npm run host:<command>; run is plain npm run host)
  enroll [--again]             paste the one-time token from Studio > Chat hosts (not echoed);
                               --again enrolls anew over an enrollment already in place
  run                          run the host in this terminal; keep it open while the bot works (the default)
  install-agent [--replace]    run the host as a LaunchAgent: starts at login, restarts on failure, no terminal
  agent-status                 is the LaunchAgent installed, loaded, running; its last exit code; where its logs are
  uninstall-agent              stop the LaunchAgent and remove it
  help                         print this list (also -h, --help)
USAGE
}

mac_only() {
  [ "$(uname -s)" = Darwin ] || { echo "host: $CMD is for a Mac (launchd); the VM runs barkbot-host.service" >&2; exit 2; }
  command -v launchctl >/dev/null 2>&1 || { echo "host: launchctl is unavailable" >&2; exit 1; }
}

case "$CMD" in
  enroll|install-agent)
    case "$CMD" in enroll) FLAG=--again ;; install-agent) FLAG=--replace ;; esac
    [ $# -le 1 ] || { [ $# -eq 2 ] && [ "$2" = "$FLAG" ]; } ||
      { echo "usage: host.sh $CMD [$FLAG]" >&2; exit 2; }
    ;;
  run|agent-status|uninstall-agent|-h|--help|help)
    [ $# -le 1 ] || { echo "usage: host.sh $CMD (it takes no argument)" >&2; exit 2; }
    ;;
esac

case "$CMD" in
  enroll)
    AGAIN="${2:-}"
    check_config url
    if { [ -e "$STATE" ] || [ -L "$STATE" ]; } && [ ! -f "$STATE" ]; then
      echo "host: $STATE must be a regular file before enrolling" >&2
      exit 1
    fi
    # Already enrolled: say so before the code is asked for, so a one-time code is not spent over an
    # enrollment that works, and a host running on it is not cut off (the VM's step does the same).
    if [ -s "$STATE" ] && [ -z "$AGAIN" ]; then
      require_enrollment
      echo "host: this Mac is already enrolled ($STATE); npm run host:enroll -- --again to enroll it anew" >&2
      exit 1
    fi
    # --again replaces the state file, so a host running on it (LaunchAgent or terminal) would go on
    # with a replaced enrollment: stop first. The LaunchAgent counts only when it runs on this $STATE.
    if [ -n "$AGAIN" ]; then
      AGENT=$(agent_pid)
      if [ -n "$AGENT" ]; then
        AGENT_CMD=$(ps -ww -o command= -p "$AGENT" 2>/dev/null) ||
          { echo "host: could not check the LaunchAgent process (pid $AGENT); try again" >&2; exit 1; }
        case "$AGENT_CMD" in
          "barkpark-chat-host run --state $STATE"|*"/barkpark-chat-host run --state $STATE") ;;
          *) AGENT= ;;
        esac
      fi
      if [ -n "$AGENT" ]; then
        echo "host: the LaunchAgent $LABEL runs on this enrollment (pid $AGENT); npm run host:uninstall-agent first, then npm run host:enroll -- --again" >&2
        exit 1
      fi
      RUNNING=$(other_hosts)
      if [ -n "$RUNNING" ]; then
        echo "host: a host is running on this enrollment (pid $(printf '%s' "$RUNNING" | tr '\n' ' ')), likely npm run host in a terminal; Ctrl-C it first, then npm run host:enroll -- --again" >&2
        exit 1
      fi
    fi
    build
    # The code goes to the host program on stdin (Barkpark #27644), never in its argv, where the
    # process list would show it. Typed at a terminal it is not echoed; it can also be piped in.
    # A host program built before that reader (Barkpark 9df5f9e192) wants --token: it was built from
    # a Barkpark checkout whose origin/main is older, so fetching is what moves it. Said before the
    # code is asked for, so the code is not spent.
    READER=9df5f9e192
    if [ -n "$WANT" ] && [ -s "$STAMP" ]; then
      BUILT=$(cat "$STAMP")
      # Only when both commits are in the checkout: a shallow clone may hold neither, and says nothing.
      if git -C "$SRC" cat-file -e "$READER^{commit}" 2>/dev/null && git -C "$SRC" cat-file -e "$BUILT^{commit}" 2>/dev/null &&
         ! git -C "$SRC" merge-base --is-ancestor "$READER" "$BUILT" 2>/dev/null; then
        echo "host: the host program was built from Barkpark $BUILT, which predates its stdin reader ($READER, #27644)." >&2
        echo "host: fetch Barkpark (git -C \"$SRC\" fetch origin), then run npm run host:enroll again: it rebuilds first." >&2
        exit 1
      fi
    fi
    unset ENROLL_CODE # also removes any export attribute inherited from the caller
    # read fails at the end of input with no newline (a code piped from pbpaste) but keeps what it read.
    if [ -t 0 ]; then
      TTY_MODE=$(stty -g)
      trap 'stty "$TTY_MODE"; printf "\n"; exit 130' INT HUP TERM
      stty -echo
      printf 'One-time enrollment token: '
      IFS= read -r ENROLL_CODE || :
      stty "$TTY_MODE"
      trap - INT HUP TERM; printf '\n'
    else
      printf 'One-time enrollment token: '
      IFS= read -r ENROLL_CODE || :
    fi
    ENROLL_CODE="${ENROLL_CODE:-}"
    ENROLL_CODE="${ENROLL_CODE#"${ENROLL_CODE%%[![:space:]]*}"}"
    ENROLL_CODE="${ENROLL_CODE%"${ENROLL_CODE##*[![:space:]]}"}"
    [ -n "$ENROLL_CODE" ] || { echo "host: no enrollment code given" >&2; exit 1; }
    valid_enrollment_code "$ENROLL_CODE" ||
      { echo "host: invalid enrollment code; copy the one-time code from Studio" >&2; exit 1; }
    if ! printf '%s\n' "$ENROLL_CODE" | "$BIN" enroll --url "$URL" --root "$HOME_DIR" --state "$STATE"; then
      echo "host: enrollment failed. If it asked for --token, the host program predates Barkpark's stdin reader: git -C \"$SRC\" fetch origin, then npm run host:enroll again." >&2
      exit 1
    fi
    ;;
  run)
    require_enrollment
    require_locked
    # One host per enrollment: a second one would race the first for the same turns.
    if [ -n "$(agent_pid)" ]; then
      echo "host: the host already runs as the LaunchAgent $LABEL (npm run host:agent-status); npm run host:uninstall-agent to run it here instead" >&2
      exit 1
    fi
    RUNNING=$(other_hosts)
    [ -z "$RUNNING" ] || { echo "host: a host is already running on this enrollment (pid $RUNNING); stop it first" >&2; exit 1; }
    build
    # A turn keeps its temporary files in the user's own folder; a terminal without TMPDIR gets macOS's name for it.
    TMPDIR="${TMPDIR:-$(getconf DARWIN_USER_TEMP_DIR 2>/dev/null || :)}"
    export TMPDIR
    exec env PATH="$HOST_PATH" BARKPARK_CHAT_HOST_STATUS_LABEL=off "$BIN" run --state "$STATE"
    ;;
  install-agent)
    mac_only
    REPLACE="${2:-}"
    require_enrollment
    require_locked
    if { [ -e "$PLIST" ] || [ -L "$PLIST" ]; } && [ ! -f "$PLIST" ]; then
      echo "host: $PLIST must be a regular file before installing" >&2
      exit 1
    fi
    # A host in a terminal (npm run host) is stopped only when asked: it may be in the middle of a reply.
    RUNNING=$(other_hosts)
    if [ -n "$RUNNING" ]; then
      if [ -z "$REPLACE" ]; then
        echo "host: a host is already running outside the LaunchAgent (pid $RUNNING), likely npm run host in a terminal." >&2
        echo "host: stop it, or run npm run host:install-agent -- --replace to stop it and install the LaunchAgent." >&2
        exit 1
      fi
      echo "host: stopping the host already running (pid $RUNNING)" >&2
      # shellcheck disable=SC2086 # one pid per word
      kill $RUNNING 2>/dev/null || true
      i=0
      while :; do
        RUNNING=$(other_hosts)
        [ -n "$RUNNING" ] || break
        i=$((i + 1))
        [ "$i" -le 20 ] || { echo "host: pid $RUNNING did not stop within 10 s; nothing installed" >&2; exit 1; }
        sleep 0.5
      done
    fi
    build
    mkdir -p "$(dirname "$PLIST")" "$LOGS"
    NEW=$(mktemp "$PLIST.new.XXXXXX")
    trap 'rm -f "$NEW"' EXIT
    trap 'exit 129' HUP
    trap 'exit 130' INT
    trap 'exit 143' TERM
    plist > "$NEW"
    plutil -lint -s "$NEW" >/dev/null || { echo "host: the generated plist does not lint; nothing installed" >&2; exit 1; }
    DOMAIN="gui/$(id -u)"
    LOADED=
    launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1 && LOADED=1
    if [ -n "$LOADED" ] && [ -f "$PLIST" ] && cmp -s "$NEW" "$PLIST"; then
      echo "host: the LaunchAgent $LABEL is already installed and loaded, unchanged. To restart it on a rebuilt host program: launchctl kickstart -k $DOMAIN/$LABEL" >&2
      exit 0
    fi
    # Changed or not loaded: unload what is there, put the new plist in place, load it.
    [ -z "$LOADED" ] || launchctl bootout "$DOMAIN/$LABEL" || { echo "host: could not unload the old LaunchAgent; nothing changed" >&2; exit 1; }
    mv "$NEW" "$PLIST"
    # A previous launchctl disable outlives a reinstall, so enabling must succeed.
    launchctl enable "$DOMAIN/$LABEL" || { echo "host: launchctl enable $DOMAIN/$LABEL failed; the plist is in place, retry npm run host:install-agent" >&2; exit 1; }
    launchctl bootstrap "$DOMAIN" "$PLIST" || { echo "host: launchctl bootstrap $DOMAIN $PLIST failed; the plist is in place, see npm run host:agent-status" >&2; exit 1; }
    echo "host: installed and loaded the LaunchAgent $LABEL: it starts at login and restarts on failure. Logs: $LOGS/chat-host.{out,err}.log" >&2
    ;;
  uninstall-agent)
    mac_only
    DOMAIN="gui/$(id -u)"
    if launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1; then
      launchctl bootout "$DOMAIN/$LABEL" || { echo "host: could not unload the LaunchAgent $LABEL; the plist is kept" >&2; exit 1; }
      echo "host: unloaded the LaunchAgent $LABEL" >&2
    fi
    if [ -f "$PLIST" ]; then rm -f "$PLIST"; echo "host: removed $PLIST" >&2
    else echo "host: no LaunchAgent plist at $PLIST" >&2; fi
    ;;
  agent-status)
    mac_only
    DOMAIN="gui/$(id -u)"
    [ -f "$PLIST" ] && echo "plist:   $PLIST" || echo "plist:   none (npm run host:install-agent)"
    if INFO=$(launchctl print "$DOMAIN/$LABEL" 2>/dev/null); then
      echo "loaded:  $DOMAIN/$LABEL"
      printf '%s\n' "$INFO" | awk '($2 == "=" && ($1 == "state" || $1 == "pid")) || /^[ \t]*last exit code =/ { sub(/^[ \t]+/, ""); print "         " $0 }'
    else
      echo "loaded:  no"
    fi
    RUNNING=$(other_hosts)
    [ -z "$RUNNING" ] || echo "also:    a host outside the LaunchAgent (pid $RUNNING)"
    echo "logs:    $LOGS/chat-host.out.log, $LOGS/chat-host.err.log"
    ;;
  -h|--help|help)
    usage
    ;;
  *) echo "host.sh: unknown command" >&2; usage >&2; exit 2 ;;
esac
