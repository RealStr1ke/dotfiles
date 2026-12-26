-- Laptop on its own screen, no external monitor.
local laptop   = "desc:BOE NE160WUM-NXA"
local external = "desc:Shenzhen KTC Technology Group H27E22P 0x00000001"

return {
	monitors = {
		{ output = laptop, mode = "1920x1200@165", position = "0x0", scale = "1.0" },
	},
	workspaces = {
		{ workspace = 1, monitor = laptop, default = true },
	},
	ranges = {
		{ output = laptop, from = 1, to = 10 },
	},
	-- Turn the external screen off, so it doesn't stay on with the laptop-only layout.
	disabled = { external },
}
