# If the starship binary exists, use it as the prompt
if command -q starship
    starship init fish | source
end
