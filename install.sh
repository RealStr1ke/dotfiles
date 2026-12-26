#!/usr/bin/env bash
# Sets up these dotfiles: clones or updates the repo, installs Bun if needed,
# then runs `dots install`.
# Install with: bash -c "$(curl -fsSL https://raw.githubusercontent.com/RealStr1ke/dotfiles/main/install.sh)"
#
# Usage:
#   install.sh [--dry-run] [--force] [--headless] [--verbose]
#   install.sh --help
#
# Nothing is forced by default: --force is only passed to `dots` when you ask for it.
#
# Environment:
#   DOTFILES_DIR     where the repo lives (default: ~/.dotfiles)
#   DOTFILES_BRANCH  branch to clone and pull (default: main)
#   BUN_VERSION      optional Bun release to install if Bun is missing (default: latest)

set -euo pipefail

REPO_URL="https://github.com/RealStr1ke/dotfiles.git"
DOTFILES_DIR="${DOTFILES_DIR:-$HOME/.dotfiles}"
DOTFILES_BRANCH="${DOTFILES_BRANCH:-main}"
# Empty means the latest release. Set e.g. BUN_VERSION=bun-v1.4.5 to pin.
BUN_VERSION="${BUN_VERSION:-}"

usage() {
	cat <<'EOF'
Usage: install.sh [options]

  --dry-run      show what would happen; change nothing
  --force        pass --force to dots
  --headless     no preview or y/n question; link straight away
  --verbose      more output
  -h, --help     show this help
EOF
}

die() {
	printf 'Error: %s\n' "$*" >&2
	exit 1
}

# ----- options (checked before anything is touched) -----
dry_run=false
force=false
headless=false
verbose=false

for arg in "$@"; do
	case "$arg" in
		--dry-run|-d)          dry_run=true ;;
		--force|-f)            force=true ;;
		--headless)            headless=true ;;
		--verbose|-v)          verbose=true ;;
		-h|--help)             usage; exit 0 ;;
		*)                     printf 'Unknown option: %s\n\n' "$arg" >&2; usage >&2; exit 2 ;;
	esac
done

# ----- checks -----
[[ "$(uname -s)" == "Linux" ]] || die "these dotfiles are Linux only"
command -v git >/dev/null || die "git is required. Install it first."

# ----- repo -----
if [[ -d "$DOTFILES_DIR/.git" ]]; then
	if [[ "$dry_run" == true ]]; then
		echo "Would update $DOTFILES_DIR (git pull --ff-only, branch $DOTFILES_BRANCH)"
	else
		echo "Updating $DOTFILES_DIR..."
		git -C "$DOTFILES_DIR" pull --ff-only
		git -C "$DOTFILES_DIR" submodule update --init --recursive
	fi
elif [[ -e "$DOTFILES_DIR" ]]; then
	die "$DOTFILES_DIR exists but isn't a git repo. Move it aside, or set DOTFILES_DIR."
else
	if [[ "$dry_run" == true ]]; then
		echo "Would clone $REPO_URL (branch $DOTFILES_BRANCH) to $DOTFILES_DIR"
		echo "Nothing to check yet, since the repo isn't here. Run without --dry-run first, or clone it by hand."
		exit 0
	fi
	echo "Cloning $REPO_URL to $DOTFILES_DIR..."
	git clone --branch "$DOTFILES_BRANCH" "$REPO_URL" "$DOTFILES_DIR"
	git -C "$DOTFILES_DIR" submodule update --init --recursive
fi

CORE_DIR="$DOTFILES_DIR/core"

# ----- Bun -----
if ! command -v bun >/dev/null; then
	if [[ "$dry_run" == true ]]; then
		echo "Would install Bun (${BUN_VERSION:-latest}). Not installed, so the dry run stops here."
		exit 0
	fi
	command -v curl >/dev/null || die "curl is required to install Bun"
	echo "Installing Bun (${BUN_VERSION:-latest})..."
	# The installer script isn't checksummed, so this trusts bun.sh over HTTPS.
	curl -fsSL https://bun.sh/install | bash -s -- ${BUN_VERSION:+"$BUN_VERSION"}
	export PATH="$HOME/.bun/bin:$PATH"
	command -v bun >/dev/null || die "Bun installed, but it isn't on PATH. Add ~/.bun/bin to PATH and run this again."
fi

# ----- dependencies -----
if [[ "$dry_run" == true && ! -d "$CORE_DIR/node_modules" ]]; then
	echo "Would run bun install in $CORE_DIR"
	echo "Dependencies aren't installed, so the dots dry run is skipped. Run without --dry-run to install them."
	exit 0
fi
if [[ "$dry_run" == true ]]; then
	echo "Dependencies already installed; skipping bun install on a dry run."
else
	echo "Installing dependencies..."
	(cd "$CORE_DIR" && bun install)
fi

# ----- run dots -----
args=(install)
[[ "$dry_run" == true ]] && args+=(--dry-run)
[[ "$force" == true ]] && args+=(--force)
[[ "$headless" == true ]] && args+=(--headless)
[[ "$verbose" == true ]] && args+=(--verbose)

echo "Running: bun run main.ts ${args[*]}"
cd "$CORE_DIR"
bun run main.ts "${args[@]}"
