/*---
description: matches, serializes and times out M5Chain requests through an injected transport
flags: [module, async]
---*/

import { assertDeepEqual, assertRejects } from "./assertions_FIXTURE.js";
import { concat, fixture, nextTurn, packet } from "./transport_FIXTURE.js";

$TESTMC.timeout(15_000, "transport request tests timed out");

async function main() {
	const f = fixture();
	try {
		const matches = [];
		const pending = f.chain.sendAndWait(1, 0x30, Uint8Array.of(7), 1, {
			match(bytes, size) {
				matches.push([bytes[6], size]);
				return bytes[6] === 42;
			},
		});
		let completed = false;
		pending.then(() => {
			completed = true;
		});
		f.receive(concat(packet(2, 0x30, [42]), packet(1, 0x31, [42]), packet(1, 0x30, [41])));
		await nextTurn();
		assert.sameValue(completed, false);
		assertDeepEqual(matches, [[41, 10]], "matcher only receives matching IDs and commands");
		const expected = packet(1, 0x30, [42]);
		f.receive(expected);
		assertDeepEqual(await pending, expected);

		const start = f.writes.length;
		const data = Uint8Array.of(10);
		const first = f.chain.sendAndWait(1, 0x32, data, 1);
		data[0] = 20;
		const second = f.chain.sendAndWait(2, 0x33, data, 1);
		data[0] = 30;
		const third = f.chain.sendAndWait(3, 0x34, data, 1);
		data[0] = 99;
		await nextTurn();
		assertDeepEqual(f.writes.slice(start), [packet(1, 0x32, [10])]);
		f.receive(packet(1, 0x32));
		await first;
		await nextTurn();
		assertDeepEqual(f.writes.slice(start), [packet(1, 0x32, [10]), packet(2, 0x33, [20])]);
		f.receive(packet(2, 0x33));
		await second;
		await nextTurn();
		assertDeepEqual(f.writes.at(-1), packet(3, 0x34, [30]));
		f.receive(packet(3, 0x34));
		await third;

		// Timeout must release the request queue; a late response must not match its successor.
		const timeout = assertRejects(f.chain.sendAndWait(1, 0x35, new Uint8Array(0), 0, { timeoutMs: 20 }), /timeout/);
		const successor = f.chain.sendAndWait(2, 0x36, new Uint8Array(0), 0);
		await timeout;
		await nextTurn();
		assertDeepEqual(f.writes.at(-1), packet(2, 0x36));
		f.receive(concat(packet(1, 0x35), packet(2, 0x36, [8])));
		assertDeepEqual(await successor, packet(2, 0x36, [8]));
		assertDeepEqual(await f.chain.sendAndWaitForResult(3, 0x37, new Uint8Array(0), 0, { timeoutMs: 20 }), {
			__m5chain: "timeout",
			id: 3,
			cmd: 0x37,
		});
	} finally {
		await f.chain.close();
	}

	const failed = fixture();
	try {
		const error = new Error("write failed");
		failed.onWrite = () => {
			throw error;
		};
		assert.sameValue(
			await assertRejects(failed.chain.sendAndWait(1, 0x30, new Uint8Array(0), 0), /write failed/),
			error,
		);
		await assertRejects(failed.chain.sendAndWait(2, 0x31, new Uint8Array(0), 0), /write failed/);
	} finally {
		await failed.chain.close();
	}
}

main().then($DONE, $DONE);
