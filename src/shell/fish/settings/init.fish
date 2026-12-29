# ssh-agent (systemd user socket)
if test -S "$XDG_RUNTIME_DIR/ssh-agent.socket"
    set -gx SSH_AUTH_SOCK "$XDG_RUNTIME_DIR/ssh-agent.socket"
end

# go
if command -q go
    set --export GOPATH $HOME/go
    set --export PATH $GOPATH/bin $PATH
end

# Homebrew
if command -q brew
    brew shellenv | source
end

# bun
# If the ~/.bun directory exists, then source the bun env
if test -d "$HOME/.bun"
    set --export BUN_INSTALL "$HOME/.bun"
    set --export PATH $BUN_INSTALL/bin $PATH
end

# TheFuck
# MOVED to an autoloaded function at fish/functions/thefuck.fish
# if is-executable thefuck
#     # thefuck --alias | source
#     # thefuck --alias fix | source
# end

# Spotify TUI
if command -q spt
    spt --completions fish | source
end

# Atuin
if command -q atuin
    atuin init fish | source
end

# rbw
if command -q rbw
    rbw gen-completions fish | source
end

# FNM
# if is-executable fnm
# 	fnm env 2> /dev/null
# end

# pyenv
# if is-executable pyenv
# 	eval "$(pyenv init -)" &>/dev/null
# end

# find-the-command
# if [ (cat /etc/os-release | grep -i arch ) ]
#   	# If shell is Fish, then source bash script
# 	if [[ "$SHELL" == "/usr/bin/fish" ]]
# 		source /usr/share/doc/find-the-command/ftc.fish quiet su noupdate noprompt
# 	end
# end
