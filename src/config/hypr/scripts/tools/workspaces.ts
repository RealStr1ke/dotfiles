#!/usr/bin/env bun
// @ts-ignore: Bun provides this module at runtime.
import { $ } from "bun";

const [dispatcher, rawWorkspace] = process.argv.slice(2);

if (!dispatcher || !rawWorkspace) {
    console.error("Usage: workspaces.ts <focus|move|move-silent> <1-9>");
    process.exit(1);
}

const workspace = Number(rawWorkspace);
if (!Number.isInteger(workspace) || workspace < 1 || workspace > 9) {
    console.error("workspace must be 1-9");
    process.exit(1);
}

const monitors = JSON.parse(
    await $`hyprctl monitors -j`.text()
) as { focused: boolean }[];

const focused = monitors.findIndex((m) => m.focused);
const id = focused * 10 + workspace;

let expr: string = "";
switch (dispatcher) {
    case "focus":
        expr = `hl.dsp.focus({ workspace = ${id} })`;
        break;
    case "move":
        expr = `hl.dsp.window.move({ workspace = ${id} })`;
        break;
    case "move-silent":
        expr = `hl.dsp.window.move({ workspace = ${id}, follow = false })`;
        break;
    default:
        console.error("unknown dispatcher:", dispatcher);
        process.exit(1);
}

await $`hyprctl dispatch ${expr}`;
