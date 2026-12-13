/*---
description: scans, dispatches events and releases M5Chain stream transports on shutdown or failure
flags: [module, async]
---*/

import { M5ChainDevice } from "m5chainDevice";
import M5Chain from "m5chain";
import { assertDeepEqual, assertRejects, assertThrows } from "./assertions_FIXTURE.js";
import { fixture, nextTurn, packet } from "./transport_FIXTURE.js";

$TESTMC.timeout(15_000, "transport lifecycle tests timed out");

class TestDevice extends M5ChainDevice {
	static DEVICE_TYPE = 0x1234;
	kind = "test";
	onDispatchEvent(bytes) {
		return this.onEvent?.(bytes[6]);
	}
}

async function main() {
	const f = fixture([TestDevice]);
	try {
		// Leave the test module evaluation stack before starting the full scan.
		await nextTurn();
		f.onWrite = async (bytes) => {
			// Deliver replies asynchronously, as the physical UART does.
			await nextTurn();
			const id = bytes[4];
			const command = bytes[5];
			let data;
			switch (command) {
				case M5Chain.CMD.HEARTBEAT:
					data = [];
					break;
				case M5Chain.CMD.ENUM:
					data = [2];
					break;
				case M5Chain.CMD.GET_DEVICE_TYPE:
					data = id === 1 ? [0x34, 0x12] : [0x78, 0x56];
					break;
				case M5ChainDevice.CMD.GET_UID:
					data = [1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
					break;
				default:
					throw new Error(`Unexpected command ${command}`);
			}
			const response = packet(id, command, data);
			f.receive(response.slice(0, 5));
			f.receive(response.slice(5));
		};
		const lists = [];
		f.chain.onDeviceListChanged = (devices) => lists.push(devices);
		await f.chain.start();
		const [known, unknown] = f.chain.devices;
		assertDeepEqual(
			f.chain.devices.map((device) => [device.id, device.kind, device.type, device.connected]),
			[
				[1, "test", 0x1234, true],
				[2, "unknown", 0x5678, true],
			],
		);
		assert.sameValue(known.uuid, "0102030405060708090A0B0C");
		assert.sameValue(unknown.known, false);
		assert.sameValue(lists.length, 1);
		const sent = f.writes.length;
		await f.chain.start();
		assert.sameValue(f.writes.length, sent, "start is idempotent");

		let event;
		known.onEvent = (value) => {
			event = value;
		};
		f.receive(packet(1, 0xe0, [9]));
		await nextTurn();
		assert.sameValue(event, 9);
		const callbackError = new Error("event handler failed");
		known.onEvent = async () => {
			throw callbackError;
		};
		const errorReported = new Promise((resolve) => {
			f.chain.onError = (error, context) => resolve({ error, context });
		});
		f.receive(packet(1, 0xe0, [10]));
		const failure = await errorReported;
		assert.sameValue(failure.error, callbackError);
		assert.sameValue(failure.context.source, "deviceEvent");
		assert.sameValue(failure.context.device, known);

		let disconnected = 0;
		known.onDisconnected = () => {
			disconnected++;
		};
		await f.chain.stop();
		assert.sameValue(disconnected, 1);
		assert.sameValue(known.connected, false);
		assert.sameValue(unknown.connected, false);
		assertThrows(() => known.bus, /disconnected/);
		assertDeepEqual(f.chain.devices, []);
		assertDeepEqual(lists.at(-1), []);
		assertDeepEqual(f.lifecycle, [], "stop keeps the transport open");
		await f.chain.start();
		assert.sameValue(f.chain.devices.length, 2);
		assert.notSameValue(f.chain.devices[0], known);

		f.onWrite = undefined;
		const pending = assertRejects(f.chain.sendAndWait(1, 0x30, new Uint8Array(0), 0), /aborted/);
		const queued = f.chain.sendAndWaitForResult(2, 0x31, new Uint8Array(0), 0);
		await f.chain.close();
		await pending;
		assertDeepEqual(await queued, { __m5chain: "abort", reason: "M5Chain stopped" });
		assert.sameValue(f.chain.closed, true);
		assertDeepEqual(f.lifecycle, [["close"], ["cancel", "M5Chain closed"], ["abort", "M5Chain closed"]]);
		assert.sameValue(f.transport.readable.locked, false);
		assert.sameValue(f.transport.writable.locked, false);
		await f.chain.close();
		assert.sameValue(f.lifecycle.length, 3, "close is idempotent");
		await assertRejects(f.chain.start(), /closed/);
	} finally {
		await f.chain.close();
	}

	for (const mode of ["error", "end", "invalid chunk"]) {
		const broken = fixture();
		try {
			const pending = assertRejects(broken.chain.sendAndWait(1, 0x30, new Uint8Array(0), 0), /transport failed/);
			const queued = broken.chain.sendAndWaitForResult(2, 0x31, new Uint8Array(0), 0);
			if (mode === "error") broken.fail(new Error("read failed"));
			else if (mode === "end") broken.end();
			else broken.receive(new ArrayBuffer(9));
			await pending;
			assertDeepEqual(await queued, { __m5chain: "abort", reason: "transport failed" });
			assert.sameValue(broken.errors.length, 1);
			assert.sameValue(broken.errors[0].context.source, "transport");
			await assertRejects(broken.chain.start(), /unavailable/);
		} finally {
			// Canceling an errored readable stream rethrows its original error after cleanup.
			if (mode === "error") await assertRejects(broken.chain.close(), /read failed/);
			else await broken.chain.close();
		}
		assert.sameValue(broken.transport.readable.locked, false);
		assert.sameValue(broken.transport.writable.locked, false);
	}
}

main().then($DONE, $DONE);
