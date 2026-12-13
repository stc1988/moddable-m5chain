import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { deviceModules } from "./lib/manifest-contracts.mjs";

const root = new URL("../", import.meta.url);
const readManifest = (file) => JSON.parse(readFileSync(new URL(file, root), "utf8"));

const typings = new URL("src/m5chain/typings/", root);
for (const entry of readdirSync(typings, { recursive: true, withFileTypes: true })) {
	if (entry.isFile()) assert(entry.name.endsWith(".d.ts"), `Expected a declaration file in typings: ${entry.name}`);
}

readManifest("manifest.json");
for (const name of ["host", "mod-base", "mod-all"]) readManifest(`manifests/${name}.json`);
assert.deepEqual(
	readdirSync(new URL("manifests/devices/", root)).sort(),
	["all", ...Object.keys(deviceModules)].map((name) => `${name}.json`).sort(),
	"Public device manifests must match deviceModules",
);
for (const [name, [moduleName]] of Object.entries(deviceModules)) {
	const file = `manifests/devices/${name}.json`;
	const manifest = `manifest_device_${name}.json`;
	assert.deepEqual(readManifest(file).include, [`../../src/m5chain/${manifest}`], `Incorrect include in ${file}`);
	const { modules } = readManifest(`src/m5chain/${manifest}`);
	assert.equal(modules[moduleName], `./m5chainDevices/${moduleName}`, `Incorrect ${moduleName} mapping in ${manifest}`);
}
readManifest("manifests/devices/all.json");
