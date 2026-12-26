-- Fallback for devices not listed in layouts/hosts/devices.lua.
-- Adds no monitor or workspace rules, so the catch-all monitor rule in
-- hyprland.lua is the only one that applies.
return {
	monitors = {},
	workspaces = {},
}
