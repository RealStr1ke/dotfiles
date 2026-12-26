-- Laptop with the external monitor plugged in.
-- Monitors are matched by description, so it still works if the cable
-- moves to another port.
local laptop   = "desc:BOE NE160WUM-NXA"
local external = "desc:Shenzhen KTC Technology Group H27E22P 0x00000001"

return {
	monitors = {
		{ output = laptop,   mode = "1920x1200@165", position = "0x0",    scale = "1.0" },
		{ output = external, mode = "1920x1080@240", position = "1920x0", scale = "1.0" },
	},
	workspaces = {
		{ workspace = 1,  monitor = laptop,   default = true },
		{ workspace = 11, monitor = external, default = true },
	},
	-- Workspace ids that belong to each monitor. Stranded ones move back when it returns.
	ranges = {
		{ output = laptop,   from = 1,  to = 10 },
		{ output = external, from = 11, to = 20 },
	},
}
