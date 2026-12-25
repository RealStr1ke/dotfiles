# # If not running interactively, don't do anything
[[ $- == *i* ]] || return

# Add dotfile binaries to PATH before sourcing dotfiles
PATH="$HOME/.dotfiles/src/bin/main:$PATH";
PATH="$HOME/.dotfiles/src/bin/apps:$PATH";
PATH="$HOME/.dotfiles/src/bin/fun:$PATH";

for DOTFILE in `find $HOME/.dotfiles/src/shell/global -type f -name ".*" -printf "%f\n"`
do
    source "$HOME/.dotfiles/src/shell/global/$DOTFILE"
done
unset DOTFILE
# [ -f "/home/str1ke/.ghcup/env" ] && source "/home/str1ke/.ghcup/env" # ghcup-env
