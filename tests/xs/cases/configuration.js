/*---
description: checks multi-setting configuration before any device I/O
flags: [module, async]
---*/

import ChainBus from "m5chainChainBus";
import Encoder from "m5chainEncoder";
import JoyStick from "m5chainJoyStick";
import Key from "m5chainKey";
import Mono from "m5chainMono";
import PIR from "m5chainPIR";
import ToF from "m5chainToF";
import { assertDeepEqual, assertRejects } from "./assertions_FIXTURE.js";

$TESTMC.timeout(15_000, "configuration tests timed out");

async function main() {
	const requests = [];
	const bus = {
		cmdBuffer: new Uint8Array(64),
		async sendAndWait(id, cmd, data, size) {
			assert.sameValue(id, 1);
			requests.push([cmd, ...data.subarray(0, size)]);
			const packet = new Uint8Array(10);
			packet[6] = 1;
			return packet;
		},
	};
	const device = (Class) => new Class(bus, { id: 1, type: Class.DEVICE_TYPE });
	const key = { mode: 1 };
	const pir = device(PIR);
	await assertRejects(pir.configure({ reportMode: 1, holdSeconds: 256 }), /holdSeconds/);
	await assertRejects(pir.configure({ reportMode: 1, saveToFlash: true }), /requires/);
	await assertRejects(pir.configure({ reportMode: 1, holdSeconds: 2, saveToFlash: 1 }), /boolean/);
	await assertRejects(device(ToF).configure({ measurementTime: 50, measurementMode: 3 }), /measurement mode/);
	await assertRejects(device(Mono).configure({ rotation: 90, brightness: 256 }), /brightness/);
	await assertRejects(device(Encoder).configure({ key, abDirection: 2 }), /direction/);
	await assertRejects(device(Encoder).configure({ key, saveToFlash: 1 }), /requires/);
	await assertRejects(device(JoyStick).configure({ key, mappedRange: null }), /mappedRange/);
	await assertRejects(
		device(Key).configure({ key: { mode: 1, triggerInterval: { longPressMs: 500 } } }),
		/longPressMs/,
	);
	const chain = device(ChainBus);
	const i2c = { frequency: 400000 };
	const gpio1 = { mode: "output", drive: "open-drain" };
	await assertRejects(chain.configure({ i2c, gpio1, gpio2: { mode: "interrupt", edge: "invalid" } }), /edge/);
	assertDeepEqual(requests, []);

	await chain.configure({ i2c, gpio1, gpio2: { mode: "interrupt", edge: "both", pull: "up" } });
	await chain.gpio1.configure({ mode: "input", pull: "down" });
	await chain.gpio2.configure({ mode: "analog" });
	assertDeepEqual(requests.splice(0), [
		[0x10, 1],
		[0x30, 1, 1, 2],
		[0x50, 2, 0, 2],
		[0x40, 1, 1],
		[0x60, 2],
	]);
	await device(Encoder).configure({
		key: { mode: 1, triggerInterval: { longPressMs: 5000 } },
		abDirection: 1,
		saveToFlash: 0,
	});
	assertDeepEqual(requests.splice(0), [[0xe4, 1], [0xe3], [0xe2, 1, 2], [0x15, 1, 0]]);
	await pir.configure({ reportMode: 1, holdSeconds: 5, saveToFlash: true });
	await device(ToF).configure({ measurementTime: 50, measurementMode: 2 });
	assertDeepEqual(requests, [
		[0xe1, 1],
		[0xe3, 5, 1],
		[0x51, 50],
		[0x53, 2],
	]);
}

main().then($DONE, $DONE);
