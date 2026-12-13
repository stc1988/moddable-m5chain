import assert from "node:assert/strict";
import { existsSync } from "node:fs";

export const coreModules = [
	"m5chain",
	"m5chainPacket",
	"m5chainDevice",
	"types",
	"connectionConfig",
	"createM5ChainDevice",
	"deviceRegistry",
	"m5chainUnknownDevice",
	"serialTransport",
];
export const modCoreModules = ["m5chain", "m5chainDevice", "types"];
// Registration order is public. Each device module comes first, followed by its dependencies.
export const deviceModules = {
	encoder: ["m5chainEncoder", "hasLed", "hasKey", "canSample"],
	angle: ["m5chainAngle", "hasLed", "canSample"],
	key: ["m5chainKey", "hasLed", "hasKey"],
	joystick: ["m5chainJoyStick", "hasLed", "hasKey", "canSample"],
	tof: ["m5chainToF", "hasLed", "canSample"],
	mic: ["m5chainMIC", "micProtocol", "hasLed", "canSample"],
	pir: ["m5chainPIR", "pirProtocol", "hasLed", "canSample"],
	buzzer: ["m5chainBuzzer", "buzzerProtocol", "hasLed"],
	chainbus: ["m5chainChainBus", "chainBusProtocol", "hasLed"],
	mono: ["m5chainMono", "m5chainMatrixDisplay", "matrixDisplayProtocol"],
	rgb: ["m5chainRGB", "m5chainMatrixDisplay", "matrixDisplayProtocol"],
	switch: ["m5chainSwitch", "switchProtocol", "hasLed", "canSample"],
	env: ["m5chainENV", "envProtocol", "hasLed", "canSample"],
	imu: ["m5chainIMU", "imuProtocol", "hasLed", "canSample"],
	dlight: ["m5chainDLight", "dlightProtocol", "hasLed", "canSample"],
};
export const allDeviceModules = [...new Set([...Object.values(deviceModules).flat(), "m5chainDevices"])];
export const libraryModules = [...coreModules, ...allDeviceModules];

export function assertManifestContract(manifest, { mod = false, devices = [] } = {}) {
	const expected = [...(mod ? modCoreModules : coreModules), ...devices];
	for (const name of expected) {
		const sources = manifest.modules?.[name];
		assert(Array.isArray(sources) && sources.length === 1, `${name}: expected exactly one source mapping`);
		const declaration = name === "types" || (mod && modCoreModules.includes(name));
		const source = `${sources[0]}${declaration ? ".d.ts" : ".ts"}`;
		assert(existsSync(source), `${name}: missing ${declaration ? "declaration" : "runtime source"}: ${source}`);
		if (!declaration) assert(manifest.preload?.includes(name), `${name}: missing preload entry`);
	}
	for (const name of libraryModules) {
		if (!expected.includes(name)) assert(!manifest.modules?.[name], `${name}: unexpected module in selective manifest`);
	}
	assert(!manifest.preload?.includes("types"), "types: declaration must not be preloaded");
	if (mod) {
		for (const name of coreModules) assert(!manifest.preload?.includes(name), `${name}: Mod must use Host runtime`);
	}
}

export function assertFrozenBuild(output) {
	const warnings = output
		.split(/\r?\n/)
		.filter(
			(line) =>
				/### (?:warning|error): /.test(line) &&
				line.includes(": not frozen") &&
				libraryModules.some(
					(name) =>
						line.includes(`: ${name}:`) ||
						line.includes(`: ${name}.`) ||
						line.includes(`: ${name}(`) ||
						line.includes(`: ${name}[`),
				),
		);
	assert.equal(warnings.length, 0, `M5Chain preload objects are not frozen:\n${warnings.join("\n")}`);
}
