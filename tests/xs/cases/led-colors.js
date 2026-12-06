/*---
description: validates LED color requests before modifying the command buffer or sending
flags: [module, async]
---*/

import HasLed from "hasLed";
import { M5ChainDevice } from "m5chainDevice";
import { assertDeepEqual, assertRejects } from "./assertions_FIXTURE.js";

$TESTMC.timeout(15_000, "LED color tests timed out");

async function main() {
	const writes = [];
	const bus = {
		cmdBuffer: new Uint8Array(256).fill(0xaa),
		maxPayloadSize: 247,
		async sendAndWait(id, command, data, size) {
			assert.sameValue(id, 1);
			writes.push({ command, data: Array.from(data.subarray(0, size)) });
			return Uint8Array.of(0, 0, 0, 0, 0, 0, 1);
		},
	};
	const Device = HasLed(M5ChainDevice);
	const device = new Device(bus, { id: 1 });
	const red = { r: 255, g: 0, b: 0 };
	const original = bus.cmdBuffer.slice();
	for (const value of [-1, 256, 0.5, NaN, Infinity, "0"]) {
		await assertRejects(device.setLedColors(value, 1, [red]), RangeError);
		await assertRejects(device.getLedColors(value, 1), RangeError);
		await assertRejects(device.setLedColors(0, value, [red]), RangeError);
		await assertRejects(device.getLedColors(0, value), RangeError);
		for (const channel of ["r", "g", "b"]) {
			await assertRejects(device.setLedColor({ ...red, [channel]: value }), RangeError);
			await assertRejects(device.setLedColors(0, 2, [red, { ...red, [channel]: value }]), RangeError);
		}
	}
	for (const colors of [null, {}, [red], [red, undefined], new Array(2)]) {
		await assertRejects(device.setLedColors(0, 2, colors), RangeError);
	}
	await assertRejects(device.setLedColors(0, 82, new Array(82).fill(red)), RangeError);
	await assertRejects(device.getLedColors(0, 82), RangeError);
	assertDeepEqual(writes, []);
	assertDeepEqual(bus.cmdBuffer, original);

	await device.setLedColor(0, 255, 128);
	assertDeepEqual(writes[0], { command: 0x20, data: [0, 1, 0, 255, 128] });
	await device.setLedColors(0, 81, new Array(81).fill(red));
	assert.sameValue(writes[1].data.length, 245);
	assertDeepEqual(writes[1].data.slice(0, 5), [0, 81, 255, 0, 0]);
	assertDeepEqual(writes[1].data.slice(-3), [255, 0, 0]);

	const count = writes.length;
	bus.maxPayloadSize = 4;
	await assertRejects(device.setLedColor(red), RangeError);
	await assertRejects(device.getLedColors(0, 1), RangeError);
	assert.sameValue(writes.length, count);
}

main().then($DONE, $DONE);
