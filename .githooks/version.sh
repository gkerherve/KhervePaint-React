# KhervePaint-React — GPL-3.0-or-later. See LICENSE.
# Shared by the hooks: the version the commit being made should carry.
# kPaint's version is its commit count: the commit being made is number
# `git rev-list --count HEAD` + 1, plus KPAINT_BASE. Sourced, not run.

# The Python KhervePaint had reached v192 when this rewrite took over, so
# its numbers carry on from there.
KPAINT_BASE=192
KPAINT_BASE_FROM=1

# The number of the commit that is the Cth of the branch.
kpaint_number() {
  if [ "$1" -ge "$KPAINT_BASE_FROM" ]; then echo $(($1 + KPAINT_BASE)); else echo "$1"; fi
}

kpaint_git_dir() { git rev-parse --git-dir; }

# The command line of the git process that runs this hook (macOS / Linux
# `ps`; Git for Windows has /proc).
kpaint_parent_args() {
  ps -o args= -p "$PPID" 2>/dev/null || tr '\0' ' ' < "/proc/$PPID/cmdline" 2>/dev/null
}

# `git commit --amend` replaces HEAD instead of adding a commit.
kpaint_is_amend() {
  case " $(kpaint_parent_args) " in *" --amend "*|*" --amend="*) return 0 ;; esac
  return 1
}

kpaint_in_rebase() {
  d=$(kpaint_git_dir)
  [ -d "$d/rebase-merge" ] || [ -d "$d/rebase-apply" ]
}

kpaint_next_version() {
  if ! git rev-parse -q --verify HEAD >/dev/null; then kpaint_number 1; return; fi
  if kpaint_is_amend; then
    # The amended commit takes HEAD's place, so it keeps HEAD's number.
    kpaint_number "$(git rev-list --count HEAD)"
    return
  fi
  d=$(kpaint_git_dir)
  if [ -f "$d/MERGE_HEAD" ]; then
    # A merge commit counts the merged branch's commits too.
    n=$(git rev-list --count HEAD $(cat "$d/MERGE_HEAD"))
  else
    n=$(git rev-list --count HEAD)
  fi
  kpaint_number $((n + 1))
}
