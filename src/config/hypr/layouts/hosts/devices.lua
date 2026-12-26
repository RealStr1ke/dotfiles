-- Maps each device to its folder in layouts/hosts/.
-- Keys are the DMI product name, which is what the hardware reports, so it
-- doesn't change if the hostname does. Find yours with:
--   cat /sys/class/dmi/id/product_name
--
-- folder:  the folder under layouts/hosts/ with this device's layouts
-- default: the layout used when none is picked (see hyprland.lua)
--
-- Unknown devices use layouts/hosts/generic/.
return {
	["ASUS TUF Gaming A16 FA608UP_FA608UP"] = { folder = "laptop", default = "solo" },
}
