#!/bin/sh
# Bring a lane branch up to main and push it, from its worktree:  npm run land
#   1. rebase onto origin/main; a conflict in a GENERATED file is settled by regenerating it
#      (npm run docs), never by hand; any other conflict stops here for a person.
#      A Gate A record (parity/gate-a/<state>.json) is settled the same way: keep main's, then
#      measure the rebased tree. Two lanes often lift the same state (a frame fix lifts the menus).
#   2. Gate A and Gate B (feel, judged here; CI only reports it) re-measure the rebased tree and
#      record it (a count below the record stops here); scripts/behaviour.mjs runs every behaviour
#      rule; npm run check must pass.
#   3. push the branch; open or update its pull request.
#   DRY=1 npm run land    rebase and check, no push
#   BASE=main npm run land  rebase onto the local main instead of origin/main (testing this script)
set -eu
SELF=$(git hash-object "$0")   # this run's own script, to notice a newer one after the rebase
# README.md is NOT here: nothing generates it. Its News block is written by the daily news run
# (docs/decisions/0009), never by a lane, so a README conflict is a real one.
GEN='^(docs/PARITY\.md|docs/images/(roadmap|journeys|oracle-hero|hero|brand/hero-(light|dark))\.svg|app/src/gate/transcripts\.ts)$'
REC='^parity/gate-(a|b)/[^/]+\.json$'
branch=$(git rev-parse --abbrev-ref HEAD)
[ "$branch" = main ] && { echo "land: on main; lanes land from their own branch (worktree)" >&2; exit 2; }
# A detached worktree reads as HEAD: rebasing it and pushing a branch named HEAD helps nobody.
[ "$branch" = HEAD ] && { echo "land: detached HEAD; check out a lane branch first (git switch <lane>)" >&2; exit 2; }
[ -z "$(git status --porcelain)" ] || { echo "land: commit first, the tree is not clean" >&2; exit 2; }
# Pushing then failing on a missing gh leaves a pushed branch with no PR: check it before any work.
[ "${DRY:-}" = 1 ] || command -v gh >/dev/null || { echo 'land: needs the GitHub CLI (gh) to open the pull request' >&2; exit 2; }
BASE=${BASE:-origin/main}   # BASE=main: rebase onto the local main (testing this script)
[ "$BASE" = origin/main ] && git fetch -q origin main
in_rebase() { [ -d "$(git rev-parse --git-path rebase-merge)" ] || [ -d "$(git rev-parse --git-path rebase-apply)" ]; }
git rebase -q "$BASE" >/dev/null 2>&1 || true
n=0
while in_rebase; do
  n=$((n + 1)); [ $n -gt 50 ] && { echo "land: the rebase is still going after 50 steps; stopping (git rebase --abort to undo)" >&2; exit 1; }
  conflicted=$(git diff --name-only --diff-filter=U)
  if [ -n "$conflicted" ]; then
    other=$(printf '%s\n' "$conflicted" | grep -Ev "$GEN" | grep -Ev "$REC" || true)
    if [ -n "$other" ]; then echo "land: conflicts a person must settle:" >&2; printf '%s\n' "$other" | sed 's/^/  /' >&2; echo "(fix, git add, git rebase --continue, then npm run land again)" >&2; exit 1; fi
    # In a rebase, --ours is main. Records: main's numbers are the bar the re-measure must meet.
    printf '%s\n' "$conflicted" | grep -E "$REC" | xargs git checkout --ours -- 2>/dev/null || true
    printf '%s\n' "$conflicted" | grep -E "$GEN" | xargs git checkout --theirs -- 2>/dev/null || true
    npm run -s docs
    node scripts/transcript-scenes.mjs   # transcripts.ts is written from fixtures/states, not by docs
    git checkout -q -- README.md 2>/dev/null || true
    # docs rewrites every generated file, conflicted or not: stage them all, or --continue refuses.
    printf '%s\n' "$conflicted" | xargs git add --
    git add docs/PARITY.md docs/images app/src/gate/transcripts.ts
  fi
  if GIT_EDITOR=true git rebase --continue >/dev/null 2>&1; then continue; fi
  [ -n "$(git diff --name-only --diff-filter=U)" ] && continue          # the next commit conflicts: settle it
  if git diff --cached --quiet; then git rebase --skip >/dev/null 2>&1 || true; continue; fi   # settled to nothing: drop it
  echo "land: the rebase stopped and the reason is not a conflict; see git status (git rebase --abort to undo)" >&2; exit 1
done
[ "$(git merge-base HEAD "$BASE")" = "$(git rev-parse "$BASE")" ] || { echo "land: the branch is not on $BASE after the rebase; stopping" >&2; exit 1; }
# The rebase may have brought a newer land.sh: run the new one, once (it finds the branch already on main).
if [ -z "${LAND_RESTARTED:-}" ] && [ "$(git hash-object "$0")" != "$SELF" ]; then echo "land: land.sh changed in the rebase; running the new one"; LAND_RESTARTED=1 exec sh "$0"; fi
node scripts/gate.mjs --show 0   # records the rebased tree; exits 1 if any state fell below its record
# Gate B (feel) is judged here, on the Mac the oracle's timings were recorded on; CI only reports it.
node scripts/gate-b.mjs --show 0   # a missing gate-b.mjs fails here, never skips
node scripts/behaviour.mjs   # what the frame does, rule by rule with controls; exits 1 if any rule fails
npm run -s docs
git checkout -q -- README.md   # README's News is the daily news run's to write, never a lane's
if [ -n "$(git status --porcelain)" ]; then git add -A docs parity && git commit -q -m "Re-record the gates and regenerate docs after rebase"; fi
node scripts/build-check.mjs   # a production build carries no test hook (BARKBOT_TEST_*); exits 1 if one does
npm run -s check
[ "${DRY:-}" = 1 ] && { echo "land: dry run, rebased and checked; not pushed"; exit 0; }
git push -q --force-with-lease -u origin "$branch"
# gh pr view also finds an earlier landing's merged or closed PR: only an OPEN one is reused.
state=$(gh pr view "$branch" --json state -q .state 2>/dev/null || true)
[ "$state" = OPEN ] || gh pr create --fill --base main --head "$branch" >/dev/null
url=$(gh pr list --head "$branch" --state open --json url -q '.[0].url')
[ -n "$url" ] || { echo "land: $branch is pushed but has no open pull request" >&2; exit 1; }
echo "land: $branch is on origin/main + pushed; PR: $url"
