--- [[ hyprland config lol ]]---

--- [ FUNCTIONS ] ---

-- exec
-- function exec(cmd)
-- 	hl.exec_cmd(cmd)
-- end

-- dispatch exec
-- function dsp_exec(cmd)
-- 	hl.dsp.exec_cmd(cmd)
-- end

function cmdBind(keybind, command)
	hl.bind(keybind, hl.dsp.exec_cmd(command))
end

function keybind(keys)
	return table.concat(keys, "+")
end


--- [ MONITORS ] ---
hl.monitor({
    output   = "",
    mode     = "highres",
    position = "auto",
    scale    = "1.0",
})

-- Device layout. layouts/hosts/devices.lua maps this machine's DMI product name to
-- a folder under layouts/hosts/. The layout inside it is the contents of
-- ~/.local/state/hypr/layout if that file exists, otherwise the device's
-- default. Switch with: echo solo > ~/.local/state/hypr/layout && hyprctl reload
local function read_file(path)
	local f = io.open(path, "r")
	if not f then return nil end
	local contents = f:read("*a")
	f:close()
	return (contents:gsub("%s+$", ""))
end

local function file_exists(path)
	local f = io.open(path, "r")
	if f then f:close() return true end
	return false
end

local config_dir = os.getenv("HOME") .. "/.config/hypr"
local product = read_file("/sys/class/dmi/id/product_name") or ""
local device = dofile(config_dir .. "/layouts/hosts/devices.lua")[product]
	or { folder = "generic", default = "default" }
local layout = read_file(os.getenv("HOME") .. "/.local/state/hypr/layout") or device.default

local profile_path = config_dir .. "/layouts/hosts/" .. device.folder .. "/" .. layout .. ".lua"
if not file_exists(profile_path) then
	profile_path = config_dir .. "/layouts/hosts/" .. device.folder .. "/" .. device.default .. ".lua"
end
local profile = dofile(profile_path)

for _, monitor in ipairs(profile.monitors) do
	hl.monitor(monitor)
end

-- Screens this layout turns off. The catch-all rule above would otherwise keep them on.
for _, output in ipairs(profile.disabled or {}) do
	hl.monitor({ output = output, disabled = true })
end


--- [ APPLICATIONS ] ---
local apps = {
	terminal = {
		kitty = "kitty",
		gnome = "gnome-terminal",
	},
    browser = {
		helium = "helium-browser",
		zen = "zen-browser",
		firefox = "firefox",
		firefox_dev = "firefox-developer-edition",
	},
	editor = {
	    zed = "zeditor",
		vscode_insiders = "code-insiders",
		neovim = "kitty --detach nvim",
		gedit = "gedit",
	},
	files = {
		nautilus = "nautilus",
		yazi = "kitty --detach yazi",
	},
	music = {
		spotify = "~/.dotfiles/src/bin/apps/spotify",
		feishin = "feishin",
	},
	launcher = {
		hyprlauncher = "hyprlauncher",
		vicinae = "vicinae toggle",
		rofi = "~/.config/rofi/launcher.sh drun"
	},
	email = {
		betterbird = "betterbird",
		thunderbird = "thunderbird",
		mailspring = "mailspring",
	},
	polkit = {
		hyprpolkit = "systemctl --user start hyprpolkitagent",
		lxpolkit = "/usr/lib/lxpolkit/lxpolkit",
    },
    social = {
        discord = "discord",
        vesktop = "vesktop",
        equibop = "equibop",
    },
	other = {
		obsidian = "obsidian",
		hyprlock = "hyprlock",
		calculator = "qalculate-gtk",
		asus = "rog-control-center",
        colorpicker = "~/.config/hypr/scripts/tools/colorpicker.ts --notify",
	}
}

--- [ VARIABLES ] ---
local keys = {
	super = "SUPER",
	shift = "SHIFT",
	ctrl  = "CTRL",
	alt   = "ALT",
}

local home = os.getenv("HOME")
local wallpaper = home .. "/.dotfiles/assets/wallpapers/collection/discord-snowsgiving/OM_snowyjapan.png"

--- [ AUTOSTART ] ---
hl.on("hyprland.start", function()
	-- aylur's gtk shell --
	hl.exec_cmd("ags")

	-- wallpaper (wallpaper.ts starts awww-daemon itself) --
	hl.exec_cmd("~/.config/hypr/scripts/tools/wallpaper.ts set " .. wallpaper)

	-- idle lock, see hypridle.conf --
	hl.exec_cmd("hypridle")

	-- monitor layout watcher --
	hl.exec_cmd("~/.config/hypr/layouts/internal/layout-watch.sh")

	-- copyq daemon --
	-- hl.exec_cmd("copyq")

	-- rog control center --
	hl.exec_cmd(apps.other.asus)

	-- polkit --
	-- hl.exec_cmd("/usr/lib/policykit-1-gnome/polkit-gnome-authentication-agent-1")
	-- hl.exec_cmd("/usr/lib/polkit-gnome/polkit-gnome-authentication-agent-1")
	-- hl.exec_cmd("/usr/lib/lxpolkit/lxpolkit")
	hl.exec_cmd(apps.polkit.hyprpolkit)

	-- xwayland video bridge --
	-- hl.exec_cmd("xwaylandvideobridge")

	-- bluetooth utils --
	-- hl.exec_cmd("blueman-applet")
	-- hl.exec_cmd("blueman-tray")
	-- hl.exec_cmd("mpris-proxy")

	-- opentabletdriver --
	-- hl.exec_cmd("otd-daemon")

	-- openasar's discord arrpc --
	hl.exec_cmd("arrpc")

	-- network manager applet --
    hl.exec_cmd("nm-applet")

    -- dbus activation environment --
    hl.exec_cmd("dbus-update-activation-environment --all")

	-- gnome keyring daemon --
    hl.exec_cmd("gnome-keyring-daemon --start --components=secrets")

	-- hyprland language server --
	hl.exec_cmd("hyprls")

	-- tailscale tray --
	-- hl.exec_cmd("trayscale --hide-window")

	-- vicinae --
	hl.exec_cmd("vicinae server")

end)

--- [ ENVIRONMENT VARIABLES ] ---
local env = {
	["XCURSOR_SIZE"] = "24",
	["HYPRCURSOR_SIZE"] = "24",
	["XCURSOR_THEME"] = "Bibata-Modern-Classic",
	["HYPRCURSOR_THEME"] = "Bibata-Modern-Classic",

	["XDG_CURRENT_DESKTOP"] = "Hyprland",
	["QT_QPA_PLATFORMTHEME"] = "qt6ct",
	-- ["GTK_THEME"] = "catppuccin-mocha-mauve-standard+default",
}

-- load env vars
for name, value in pairs(env) do
	hl.env(name, value)
end


--- [ APPEARANCE ] ---
hl.config({
    general = {
        gaps_in  = 5,
        gaps_out = 10,
        border_size = 2,

        col = {
            active_border   = { colors = {"rgb(f5e0dc)", "rgb(fab387)", "rgb(b4befe)", "rgb(cba6f7)"}, angle = 45 },
            inactive_border = "rgb(181825)",
        },

		resize_on_border = true,
        allow_tearing = true,
        layout = "dwindle",
    },

    decoration = {
        rounding       = 15,
        rounding_power = 2,

        active_opacity   = 1.0,
        inactive_opacity = 0.9,

        shadow = {
            enabled      = false,
            range        = 4,
            render_power = 3,
            color        = 0xee1a1a1a,
        },

        blur = {
            enabled   = true,
            size      = 4,
            passes    = 2,
            vibrancy  = 0.1696,
        },

		dim_inactive = false,
		dim_strength = 0.05,
    },

    animations = {
        enabled = true,
    },

    render = {
        cm_auto_hdr = 0,
        -- direct_scanout = 1
    }
})


--- [ ANIMATIONS ] ---

-- default curves
-- hl.curve("easeOutQuint",   { type = "bezier", points = { {0.23, 1},    {0.32, 1}    } })
-- hl.curve("easeInOutCubic", { type = "bezier", points = { {0.65, 0.05}, {0.36, 1}    } })
-- hl.curve("linear",         { type = "bezier", points = { {0, 0},       {1, 1}       } })
-- hl.curve("almostLinear",   { type = "bezier", points = { {0.5, 0.5},   {0.75, 1}    } })
-- hl.curve("quick",          { type = "bezier", points = { {0.15, 0},    {0.1, 1}     } })

-- default springs
-- hl.curve("easy",           { type = "spring", mass = 1, stiffness = 238.1191, damping = 24.21279333 })

-- [ curves ] -- (from hyprland.conf)
hl.curve("easeOutQuart", { type = "bezier", points = { {0.25, 1.0}, {0.50, 1.0} } })
hl.curve("easeOutCirc",  { type = "bezier", points = { {0.00, 0.55}, {0.45, 1.00} } })
hl.curve("easeOutExpo",  { type = "bezier", points = { {0.16, 1.0}, {0.30, 1.0} } })
hl.curve("easeOutBack",  { type = "bezier", points = { {0.34, 1.56}, {0.64, 1.0} } })
hl.curve("apparate",     { type = "bezier", points = { {0, 1.0}, {0, 1.0} } })

-- [ animation settings ] -- (from hyprland.conf)
hl.animation({ leaf = "windows",        enabled = true, speed = 2,   bezier = "easeOutQuart", style = "popin" })
hl.animation({ leaf = "windowsMove",    enabled = true, speed = 3,   bezier = "easeOutCirc" })
hl.animation({ leaf = "border",         enabled = true, speed = 5,   bezier = "default" })
hl.animation({ leaf = "borderangle",    enabled = true, speed = 50,  bezier = "default", style = "loop" })
hl.animation({ leaf = "fade",           enabled = true, speed = 10,  bezier = "easeOutExpo" })
hl.animation({ leaf = "workspaces",     enabled = true, speed = 3,   bezier = "easeOutBack", style = "slide" })
hl.animation({ leaf = "specialWorkspace", enabled = true, speed = 6, bezier = "apparate", style = "slidefade" })


--- [ INPUT ] ---
hl.config({
    input = {
        kb_layout  = "us",
		repeat_rate = 25,
		repeat_delay = 400,

        follow_mouse = 1,
		mouse_refocus = true,

        sensitivity = 0,
		accel_profile = "flat",

		touchpad = {
            natural_scroll = true,
	        disable_while_typing = true,
			tap_to_click = true,
        },
    },
})

-- touchpad workspace switching gesture
hl.gesture({
    fingers = 3,
    direction = "horizontal",
    action = "workspace"
})


--- [ MISC ] ---
hl.config({
    misc = {
        force_default_wallpaper = -1,
        disable_hyprland_logo   = false,
    },
    layers = {
        allow_new_top_layers_over_existing_fullscreen = true,
    },
})

hl.layer_rule({	match = { namespace = "vicinae" }, blur = true, dim_around = true })

--- [ LAYOUTS ] ---
hl.config({
    dwindle = {
        preserve_split = true,
    },
    master = {
        new_status = "master",
    },
    scrolling = {
        fullscreen_on_one_column = true,
    },
})

--- [ WINDOWS & WORKSPACES ] ---

-- Ignore maximize requests from all apps.
hl.window_rule({
    name  = "suppress-maximize-events",
    match = { class = ".*" },
    suppress_event = "maximize",
})

-- Workspace monitor rules (from the device layout). A layout switch reapplies
-- them. Workspaces stranded on a missing monitor are moved back by layout.ts
-- when that monitor returns.
for _, rule in ipairs(profile.workspaces) do
	hl.workspace_rule(rule)
end


--- [ KEYBINDS ] ---

-- [ applications ] --

-- Terminal
cmdBind(keybind({keys.super, "C"}), apps.terminal.kitty)
cmdBind(keybind({keys.super, keys.shift, "C"}), apps.terminal.gnome)

-- File Manager
cmdBind(keybind({keys.super, "E"}), apps.files.nautilus)
cmdBind(keybind({keys.super, keys.shift, "E"}), apps.files.yazi)

-- Launcher
cmdBind(keybind({keys.super, "A"}), apps.launcher.vicinae)

-- Color Picker
cmdBind(keybind({keys.super, "INSERT"}), apps.other.colorpicker)

-- Music Player
cmdBind(keybind({keys.super, "M"}), apps.music.spotify)
cmdBind(keybind({keys.super, keys.shift, "M"}), apps.music.feishin)

-- Browser
cmdBind(keybind({keys.super, "B"}), apps.browser.helium)

-- Code Editor
cmdBind(keybind({keys.super, "I"}), apps.editor.zed)
cmdBind(keybind({keys.super, keys.shift, "I"}), apps.editor.neovim)

-- Text Editor
cmdBind(keybind({keys.super, "N"}), apps.editor.gedit)

-- Obsidian
cmdBind(keybind({keys.super, "O"}), apps.other.obsidian)

-- Discord
cmdBind(keybind({ keys.super, "D" }), apps.social.discord)
cmdBind(keybind({ keys.super, keys.shift, "D" }), apps.social.equibop)

-- Calculator
cmdBind(keybind({"XF86Calculator"}), apps.other.calculator)

-- Lock Screen
cmdBind(keybind({keys.super, keys.shift, "L"}), apps.other.hyprlock)
cmdBind("switch:on:Lid Switch", apps.other.hyprlock)

-- cycle this device's layouts (layouts/hosts/<device>/, see layouts/layout.ts) --
cmdBind(keybind({keys.super, keys.shift, "G"}), "~/.config/hypr/layouts/layout.ts next")

-- Media Control
hl.bind("XF86AudioMedia", hl.dsp.exec_cmd("playerctl play-pause"), { locked = true })
hl.bind("XF86AudioPause", hl.dsp.exec_cmd("playerctl play-pause"), { locked = true })
hl.bind("XF86AudioPlay",  hl.dsp.exec_cmd("playerctl play-pause"), { locked = true })
hl.bind("XF86AudioStop",  hl.dsp.exec_cmd("playerctl stop"),       { locked = true })
hl.bind("XF86AudioPrev",  hl.dsp.exec_cmd("playerctl previous"),   { locked = true })
hl.bind("XF86AudioNext",  hl.dsp.exec_cmd("playerctl next"),       { locked = true })
hl.bind(keybind({keys.super, "P"}), hl.dsp.exec_cmd("playerctl play-pause"),         { locked = true })
hl.bind(keybind({keys.super, "bracketleft"}), hl.dsp.exec_cmd("playerctl previous"), { locked = true })
hl.bind(keybind({keys.super, "bracketright"}), hl.dsp.exec_cmd("playerctl next"),    { locked = true })

-- Brightness Control
hl.bind("XF86MonBrightnessUp",   hl.dsp.exec_cmd("brightnessctl -e4 -n2 set 5%+"), { locked = true, repeating = true })
hl.bind("XF86MonBrightnessDown", hl.dsp.exec_cmd("brightnessctl -e4 -n2 set 5%-"), { locked = true, repeating = true })

-- Volume Control
hl.bind("XF86AudioRaiseVolume", hl.dsp.exec_cmd("wpctl set-volume -l 1 @DEFAULT_AUDIO_SINK@ 5%+"), { locked = true, repeating = true })
hl.bind("XF86AudioLowerVolume", hl.dsp.exec_cmd("wpctl set-volume @DEFAULT_AUDIO_SINK@ 5%-"),      { locked = true, repeating = true })
hl.bind("XF86AudioMute",        hl.dsp.exec_cmd("wpctl set-mute @DEFAULT_AUDIO_SINK@ toggle"),     { locked = true, repeating = true })
hl.bind("XF86AudioMicMute",     hl.dsp.exec_cmd("wpctl set-mute @DEFAULT_AUDIO_SOURCE@ toggle"),   { locked = true, repeating = true })


-- [ windows & workspaces ] --

-- Workspace switching and moving windows to workspaces (per-monitor)
for i = 1, 9 do
	cmdBind(keybind({keys.super, tostring(i)}), "~/.config/hypr/scripts/tools/workspaces.ts focus " .. tostring(i))
	cmdBind(keybind({keys.super, keys.shift, tostring(i)}), "~/.config/hypr/scripts/tools/workspaces.ts move " .. tostring(i))
	cmdBind(keybind({keys.super, keys.alt, tostring(i)}), "~/.config/hypr/scripts/tools/workspaces.ts move-silent " .. tostring(i))
end

-- Special workspace
hl.bind(keybind({keys.super, "0"}), hl.dsp.workspace.toggle_special("magic"))
hl.bind(keybind({keys.super, keys.shift, "0"}), hl.dsp.window.move({ workspace = "special:magic" }))
hl.bind(keybind({keys.super, keys.alt, "0"}), hl.dsp.window.move({ workspace = "special:magic", follow = false }))

-- Move windows & window focus in directions (left, right, up, down)
for _, direction in ipairs({"left", "right", "up", "down"}) do
	hl.bind(keybind({keys.super, direction}), hl.dsp.window.move({ direction = direction }))
	hl.bind(keybind({keys.super, keys.shift, direction}), hl.dsp.focus({ direction = direction }))
end

-- Move/resize windows with SUPER + LMB/RMB and dragging
hl.bind(keybind({keys.super, "mouse:272"}), hl.dsp.window.drag(), { mouse = true })
hl.bind(keybind({keys.super, "mouse:273"}), hl.dsp.window.resize(), { mouse = true })

-- Scroll through existing workspaces with SUPER + scroll
hl.bind(keybind({keys.super, "mouse_down"}), hl.dsp.focus({ workspace = "e+1" }))
hl.bind(keybind({keys.super, "mouse_up"}),   hl.dsp.focus({ workspace = "e-1" }))

-- Close window
hl.bind(keybind({keys.super, "W"}), hl.dsp.window.close())

-- Toggle fullscreen
hl.bind(keybind({keys.super, "F"}), hl.dsp.window.fullscreen({ action = "toggle" }))

-- Toggle focus following mouse (runtime only, starts with follow mouse on by default)
hl.bind(keybind({keys.super, keys.shift, "F"}), function()
	local current = hl.get_config("input.follow_mouse")
	hl.config({ input = { follow_mouse = current == 0 and 1 or 0 } })
end)

-- Float window
hl.bind(keybind({keys.super, "S"}), hl.dsp.window.float({ action = "toggle" }))

-- Toggle split (dwindle layout only)
hl.bind(keybind({keys.super, "T"}), hl.dsp.layout("togglesplit"))

-- Pseudotile window
hl.bind(keybind({keys.super, keys.shift, "T"}), hl.dsp.window.pseudo())
