# PowerShell profile (PowerShell 7). Windows PowerShell 5.1 can link this same file.
# Every optional tool is checked first, so a missing tool doesn't error on startup.

# Prompt
if (Get-Command starship -ErrorAction SilentlyContinue) {
    Invoke-Expression (&starship init powershell)
}

# History prediction needs PSReadLine 2.2+, so skip it on Windows PowerShell 5.1.
try {
    Set-PSReadLineOption -PredictionSource History -ErrorAction Stop
} catch {
    # Older PSReadLine: keep the default behaviour
}

Set-PSReadLineKeyHandler -Key UpArrow -Function HistorySearchBackward
Set-PSReadLineKeyHandler -Key DownArrow -Function HistorySearchForward
Set-PSReadLineKeyHandler -Key RightArrow -Function ForwardChar

function twitch {
    param(
        [Parameter(Mandatory = $true, HelpMessage = "Enter the Twitch streamer's name")]
        [string]$Streamer
    )

    # Needs streamlink and mpv on PATH
    $url = "https://twitch.tv/$Streamer"
    streamlink -p mpv --title "{author} - {category} - {title}" $url best
}

# Directory listing: eza when installed, otherwise PowerShell's default ls (Get-ChildItem)
if (Get-Command eza -ErrorAction SilentlyContinue) {
    # Remove the built-in 'ls' alias first, otherwise the function won't bind
    Remove-Item Alias:ls -ErrorAction SilentlyContinue

    function ls {
        # $args passes any extra flags (like -la) straight to eza
        eza --icons --group-directories-first $args
    }
}

#f45873b3-b655-43a6-b217-97c00aa0db58 PowerToys CommandNotFound module
if (Get-Module -ListAvailable Microsoft.WinGet.CommandNotFound) {
    Import-Module -Name Microsoft.WinGet.CommandNotFound
}
#f45873b3-b655-43a6-b217-97c00aa0db58

if (Get-Command sfsu -ErrorAction SilentlyContinue) {
    Invoke-Expression (&sfsu hook)
}

if (Get-Command scoop-search -ErrorAction SilentlyContinue) {
    . ([ScriptBlock]::Create((& scoop-search --hook | Out-String)))
}
