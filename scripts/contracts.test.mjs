import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { assertFrozenBuild, assertManifestContract, deviceModules } from "./lib/manifest-contracts.mjs";

const root = fileURLToPath(new URL("../src/m5chain/", import.meta.url));
const read = (name) => JSON.parse(readFileSync(path.join(root, name), "utf8"));

function fixture(mod = false) {
	const modules = {};
	const preload = [];
	const encoder = read("manifest_device_encoder.json");
	for (const part of [
		read("manifest_chain_base.json"),
		read(mod ? "manifest_mod_base.json" : "manifest_host.json"),
		encoder,
		...encoder.include.map(read),
	]) {
		for (const [name, source] of Object.entries(part.modules)) modules[name] = [path.resolve(root, source)];
		preload.push(...(part.preload ?? []));
	}
	return { modules, preload };
}

test("manifest validation rejects missing modules, declarations, preloads, and unrelated devices", () => {
	for (const mod of [false, true]) {
		const options = { mod, devices: deviceModules.encoder };
		assertManifestContract(fixture(mod), options);
		const typesPreload = fixture(mod);
		typesPreload.preload.push("types");
		assert.throws(() => assertManifestContract(typesPreload, options), /types: declaration/);
		const missingModule = fixture(mod);
		delete missingModule.modules.m5chainEncoder;
		assert.throws(() => assertManifestContract(missingModule, options), /m5chainEncoder/);
		const missingSource = fixture(mod);
		missingSource.modules.m5chainEncoder = [path.join(root, "missing/m5chainEncoder")];
		assert.throws(() => assertManifestContract(missingSource, options), /missing runtime source/);
		const missingPreload = fixture(mod);
		missingPreload.preload = missingPreload.preload.filter((name) => name !== "m5chainEncoder");
		assert.throws(() => assertManifestContract(missingPreload, options), /missing preload/);
		const unrelated = fixture(mod);
		unrelated.modules.m5chainAngle = [path.join(root, "m5chainDevices/m5chainAngle")];
		assert.throws(() => assertManifestContract(unrelated, options), /unexpected module/);
	}
	const wrongRuntime = fixture(true);
	wrongRuntime.modules.m5chain = fixture().modules.m5chain;
	assert.throws(
		() => assertManifestContract(wrongRuntime, { mod: true, devices: deviceModules.encoder }),
		/missing declaration/,
	);
	const corePreload = fixture(true);
	corePreload.preload.push("m5chain");
	assert.throws(
		() => assertManifestContract(corePreload, { mod: true, devices: deviceModules.encoder }),
		/Host runtime/,
	);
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
