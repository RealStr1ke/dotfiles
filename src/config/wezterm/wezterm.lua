-- WezTerm config. Mirrors the kitty setup (same colours, font, and alt+shift keys).
-- Shared across Linux and Windows. Only the shell differs per platform.
local wezterm = require 'wezterm'
local act = wezterm.action

local config = wezterm.config_builder()

-- Shell: fish on Linux (kitty's default), PowerShell 7 on Windows
if wezterm.target_triple:find('windows') then
  config.default_prog = { 'pwsh.exe', '-NoLogo' }
end

-- Font
config.font = wezterm.font('CaskaydiaCove NF')
config.font_size = 11.0
config.harfbuzz_features = { 'calt=1', 'clig=1', 'liga=1' }

-- Colours (Catppuccin Mocha, same values as kitty.conf)
config.colors = {
  foreground = '#CDD6F4',
  background = '#11111B',
  cursor_bg = '#F5E0DC',
  cursor_fg = '#1E1E2E',
  cursor_border = '#F5E0DC',
  selection_fg = '#1E1E2E',
  selection_bg = '#F5E0DC',
  split = '#B4BEFE',
  compose_cursor = '#F9E2AF',
  ansi = { '#45475A', '#F38BA8', '#A6E3A1', '#F9E2AF', '#89B4FA', '#F5C2E7', '#94E2D5', '#BAC2DE' },
  brights = { '#585B70', '#F38BA8', '#A6E3A1', '#F9E2AF', '#89B4FA', '#F5C2E7', '#94E2D5', '#A6ADC8' },
}

-- Cursor: beam, blinking like kitty
config.default_cursor_style = 'BlinkingBar'
config.cursor_blink_rate = 500

-- Selection copies on select, like kitty's copy_on_select
config.mouse_bindings = {
  {
    event = { Up = { streak = 1, button = 'Left' } },
    mods = 'NONE',
    action = act.CompleteSelection 'ClipboardAndPrimarySelection',
  },
}

-- Window
config.window_padding = { left = 0, right = 0, top = 0, bottom = 0 }
config.window_decorations = 'TITLE | RESIZE'
config.initial_cols = 110
config.initial_rows = 30
config.window_background_opacity = 1.0
config.scrollback_lines = 10000

-- Tab bar at the bottom, like kitty's tab_bar_edge bottom
config.tab_bar_at_bottom = true
config.use_fancy_tab_bar = false
config.hide_tab_bar_if_only_one_tab = false
config.colors.tab_bar = {
  background = '#11111B',
  active_tab = { bg_color = '#CBA6F7', fg_color = '#11111B', intensity = 'Bold' },
  inactive_tab = { bg_color = '#181825', fg_color = '#CDD6F4' },
  new_tab = { bg_color = '#11111B', fg_color = '#CDD6F4' },
}

-- Keys: same alt+shift layout as kitty.conf
config.keys = {
  -- clipboard
  { key = 'c', mods = 'ALT|SHIFT', action = act.CopyTo 'Clipboard' },
  { key = 'v', mods = 'ALT|SHIFT', action = act.PasteFrom 'Clipboard' },
  { key = 's', mods = 'ALT|SHIFT', action = act.PasteFrom 'PrimarySelection' },
  { key = 'Insert', mods = 'SHIFT', action = act.PasteFrom 'PrimarySelection' },

  -- scrollback
  { key = 'h', mods = 'ALT|SHIFT', action = act.ActivateCopyMode },
  { key = 'k', mods = 'ALT|SHIFT', action = act.ScrollByLine(-1) },
  { key = 'j', mods = 'ALT|SHIFT', action = act.ScrollByLine(1) },
  { key = 'PageUp', mods = 'ALT|SHIFT', action = act.ScrollByPage(-1) },
  { key = 'PageDown', mods = 'ALT|SHIFT', action = act.ScrollByPage(1) },

  -- windows (kitty "window" = split pane)
  { key = 'Enter', mods = 'ALT|SHIFT', action = act.SplitHorizontal { domain = 'CurrentPaneDomain' } },
  { key = '[', mods = 'ALT|SHIFT', action = act.ActivatePaneDirection 'Prev' },
  { key = ']', mods = 'ALT|SHIFT', action = act.ActivatePaneDirection 'Next' },
  { key = 'w', mods = 'ALT|SHIFT', action = act.CloseCurrentPane { confirm = true } },
  { key = 'n', mods = 'ALT|SHIFT', action = act.SpawnWindow },

  -- tabs
  { key = 't', mods = 'ALT|SHIFT', action = act.SpawnTab 'CurrentPaneDomain' },
  { key = 'q', mods = 'ALT|SHIFT', action = act.CloseCurrentTab { confirm = true } },
  { key = 'RightArrow', mods = 'ALT|SHIFT', action = act.ActivateTabRelative(1) },
  { key = 'LeftArrow', mods = 'ALT|SHIFT', action = act.ActivateTabRelative(-1) },
  { key = '.', mods = 'ALT|SHIFT', action = act.MoveTabRelative(1) },
  { key = ',', mods = 'ALT|SHIFT', action = act.MoveTabRelative(-1) },
  { key = '`', mods = 'CTRL|SHIFT|ALT', action = act.PromptInputLine {
      description = 'Tab title',
      action = wezterm.action_callback(function(window, _, line)
        if line then window:active_tab():set_title(line) end
      end),
  } },

  -- font size
  { key = '=', mods = 'ALT|SHIFT', action = act.IncreaseFontSize },
  { key = '-', mods = 'ALT|SHIFT', action = act.DecreaseFontSize },
  { key = 'Backspace', mods = 'ALT|SHIFT', action = act.ResetFontSize },

  -- open URLs with ctrl+shift click, like kitty's open_url_modifiers
  { key = 'u', mods = 'CTRL|SHIFT', action = act.QuickSelect },
}

config.mouse_bindings[#config.mouse_bindings + 1] = {
  event = { Down = { streak = 1, button = 'Right' } },
  mods = 'NONE',
  action = act.PasteFrom 'PrimarySelection',
}

return config
