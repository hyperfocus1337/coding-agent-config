#!/usr/bin/env bash
# Print one verdict line for each local branch and each branch on origin. Changes nothing.
# Used by /git:branches:cleanup. Run `git fetch --prune` first.

default=$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD)
base=""
for candidate in "${default#origin/}" main master; do
  [ -n "$candidate" ] || continue
  git rev-parse --verify --quiet "refs/heads/$candidate" >/dev/null && base=$candidate && break
done
current=$(git branch --show-current)

prs=unknown open_prs="" merged_prs=""
if [ -n "$base" ] &&
  open_prs=$(gh pr list --state open --limit 1000 --json headRefName,baseRefName --jq '.[] | .headRefName, .baseRefName') &&
  merged_prs=$(gh pr list --state merged --base "$base" --limit 1000 --json headRefName,headRefOid,isCrossRepository --jq '.[] | select(.isCrossRepository | not) | .headRefName, .headRefOid'); then
  prs=known
fi
echo "base=${base:-none found} current=${current:-detached HEAD} prs=$prs"
gh repo view --json deleteBranchOnMerge,viewerPermission --jq '"deleteBranchOnMerge=\(.deleteBranchOnMerge) permission=\(.viewerPermission)"'

listed() { printf '%s\n' "$1" | grep -qxF -- "$2"; }
contained() {
  git merge-base --is-ancestor "$1" "$base" ||
    git merge-base --is-ancestor "$1" "refs/remotes/origin/$base" 2>/dev/null
}
# The tip is the head of a merged PR, or the branch had a merged PR and the base contains the tip.
merged_pr() { listed "$merged_prs" "$2" || { listed "$merged_prs" "$1" && contained "$2"; }; }

git for-each-ref --format '%(refname:lstrip=2)|%(upstream)|%(upstream:track)|%(objectname)|%(contents:subject)' refs/heads |
  while IFS='|' read -r branch upstream track sha subject; do
    case "$branch" in
      "$current" | "$base")
        printf 'KEEP\t%s\tcurrent or default branch\n' "$branch"; continue
        ;;
    esac
    remote_name=${upstream#refs/remotes/origin/}
    remote_name=${remote_name:-$branch}
    ahead="?" flag=-D
    if [ -n "$base" ]; then
      ahead=$(git rev-list --count "$base..$sha")
      git merge-base --is-ancestor "$sha" "$base" && flag=-d
    fi
    if listed "$open_prs" "$remote_name"; then
      printf 'KEEP\t%s\topen PR\n' "$branch"
    elif [ -n "$base" ] && { merged_pr "$remote_name" "$sha" || { [ -z "$upstream" ] && contained "$sha"; }; }; then
      printf 'MERGED\t%s\t%s\t%s\t%s\t%s\n' "$branch" "$flag" "$sha" "$ahead" "$subject"
    elif [ "$track" = "[gone]" ]; then
      printf 'STALE\t%s\t-D\t%s\t%s\t%s\n' "$branch" "$sha" "$ahead" "$subject"
    elif [ -n "$upstream" ]; then
      printf 'KEEP\t%s\tremote branch still exists, no merged PR for this tip\n' "$branch"
    elif [ -z "$base" ]; then
      printf 'KEEP\t%s\tno default branch to compare against\n' "$branch"
    else
      printf 'KEEP\t%s\tnot merged into %s, ahead by %s\n' "$branch" "$base" "$ahead"
    fi
  done

if [ "$prs" = known ]; then
  git for-each-ref --format '%(refname:lstrip=3)|%(objectname)|%(contents:subject)' refs/remotes/origin |
    while IFS='|' read -r branch sha subject; do
      case "$branch" in HEAD | "$base") continue ;; esac
      if listed "$open_prs" "$branch"; then
        printf 'KEEP\torigin/%s\topen PR\n' "$branch"
      elif merged_pr "$branch" "$sha"; then
        printf 'REMOTE\torigin/%s\tpush\t%s\t%s\t%s\n' "$branch" "$sha" "$(git rev-list --count "refs/remotes/origin/$base..$sha")" "$subject"
      else
        printf 'KEEP\torigin/%s\tno merged PR for this tip\n' "$branch"
      fi
    done
fi
