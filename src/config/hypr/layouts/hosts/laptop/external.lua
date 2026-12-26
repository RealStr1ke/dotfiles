-- External monitor only. Lid closed, or you want the laptop screen off.
-- auto = false: auto-switching never picks this layout. It only comes up
-- when you choose it with SUPER+G or `layout.ts set external`.
local external = "desc:Shenzhen KTC Technology Group H27E22P 0x00000001"

return {
	auto = false,
	monitors = {
		{ output = external, mode = "1920x1080@240", position = "0x0", scale = "1.0" },
	},
	workspaces = {
		{ workspace = 11, monitor = external, default = true },
	},
	ranges = {
		{ output = external, from = 11, to = 20 },
	},
	-- Turn the laptop screen off (lid closed, or you only want the external).
	disabled = { "desc:BOE NE160WUM-NXA" },
}
