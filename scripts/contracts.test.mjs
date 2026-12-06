import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
	allDeviceModules,
	assertFrozenBuild,
	assertManifestContract,
	coreModules,
	deviceModules,
	modCoreModules,
} from "./lib/manifest-contracts.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (name) => readFileSync(path.join(root, name), "utf8");

test("shared Host and Mod type definitions stay identical", () => {
	assert.equal(read("src/m5chain/types.ts"), read("src/m5chain/typings/types.d.ts"));
});
test("the Mod core surface contains only declaration files", () => {
	const files = readdirSync(path.join(root, "src/m5chain/typings"), { recursive: true, withFileTypes: true });
	for (const file of files) if (file.isFile()) assert(file.name.endsWith(".d.ts"), file.name);
});
test("public manifest entry points remain available and each device has a contract", () => {
	for (const name of ["host", "mod-base", "mod-all"]) JSON.parse(read(`manifests/${name}.json`));
	assert.deepEqual(
		readdirSync(path.join(root, "manifests/devices")).sort(),
		["all", ...Object.keys(deviceModules)].map((name) => `${name}.json`).sort(),
	);
	JSON.parse(read("manifest.json"));
});

function fixture(mod = false) {
	const modules = {};
	const preloads = [];
	const files = readdirSync(path.join(root, "src/m5chain"), { recursive: true, withFileTypes: true }).filter((entry) =>
		entry.isFile(),
	);
	for (const name of [...(mod ? modCoreModules : coreModules), ...allDeviceModules]) {
		const declaration = mod && modCoreModules.includes(name);
		const file = files.find((entry) => entry.name === `${name}${declaration ? ".d.ts" : ".ts"}`);
		assert(file, name);
		modules[name] = [path.join(file.parentPath, name)];
		if (name !== "types" && !declaration) preloads.push(name);
	}
	return { modules, preload: preloads };
}
test("manifest validation rejects missing modules, declarations, preloads, and unrelated devices", () => {
	for (const mod of [false, true]) {
		const options = { mod, devices: allDeviceModules };
		assertManifestContract(fixture(mod), options);
		const missingModule = fixture(mod);
		delete missingModule.modules.m5chainEncoder;
		assert.throws(() => assertManifestContract(missingModule, options), /m5chainEncoder/);
		const missingSource = fixture(mod);
		missingSource.modules.m5chainEncoder = [path.join(root, "missing/m5chainEncoder")];
		assert.throws(() => assertManifestContract(missingSource, options), /missing runtime source/);
		const missingPreload = fixture(mod);
		missingPreload.preload = missingPreload.preload.filter((name) => name !== "m5chainEncoder");
		assert.throws(() => assertManifestContract(missingPreload, options), /missing preload/);
		assert.throws(
			() => assertManifestContract(fixture(mod), { mod, devices: deviceModules.encoder }),
			/unexpected module/,
		);
	}
	const wrongRuntime = fixture(true);
	wrongRuntime.modules.m5chain = fixture().modules.m5chain;
	assert.throws(
		() => assertManifestContract(wrongRuntime, { mod: true, devices: allDeviceModules }),
		/missing declaration/,
	);
	const corePreload = fixture(true);
	corePreload.preload.push("m5chain");
	assert.throws(() => assertManifestContract(corePreload, { mod: true, devices: allDeviceModules }), /Host runtime/);
});
test("M5Chain freezing warnings fail even when the build exits successfully", () => {
	assertFrozenBuild("### warning: globalThis.$262: not frozen\n");
	for (const warning of [
		"### warning: m5chain: not frozen",
		"### warning: m5chainEncoder.default.CMD: not frozen",
		"### warning: buzzerProtocol.BUZZER_NOTE: not frozen",
		"### warning: m5chainDevices.M5CHAIN_DEVICE_CLASSES[0]: not frozen",
	])
		assert.throws(() => assertFrozenBuild(warning), /not frozen/);
});
