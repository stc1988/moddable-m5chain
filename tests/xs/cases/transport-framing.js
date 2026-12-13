/*---
description: reconstructs and validates M5Chain frames through an injected stream transport
flags: [module, async]
---*/

import { assertDeepEqual, assertRejects, assertThrows } from "./assertions_FIXTURE.js";
import { concat, fixture, nextTurn, packet } from "./transport_FIXTURE.js";

$TESTMC.timeout(15_000, "transport framing tests timed out");

async function main() {
	const f = fixture();
	try {
		// Pin the wire format independently of the packet fixture, including checksum wraparound.
		f.chain.sendPacket(1, 0x30, Uint8Array.of(0xff, 2), 2);
		await nextTurn();
		assertDeepEqual(f.writes[0], Uint8Array.of(0xaa, 0x55, 5, 0, 1, 0x30, 0xff, 2, 0x32, 0x55, 0xaa));

		const response = packet(1, 0x31, [0xaa, 0x55, 0xff]);
		for (let split = 1; split < response.length; split++) {
			let completed = false;
			const pending = f.chain.sendAndWait(1, 0x31, new Uint8Array(0), 0);
			pending.then(() => {
				completed = true;
			});
			f.receive(response.slice(0, split));
			await nextTurn();
			assert.sameValue(completed, false, `incomplete frame at split ${split}`);
			f.receive(response.slice(split));
			assertDeepEqual(await pending, response);
		}

		// Reject corrupted frames and resynchronize, including a header split after noise.
		const badCRC = packet(1, 0x32, [1]);
		badCRC[7] ^= 1;
		const badFooter = packet(1, 0x32, [2]);
		badFooter[9] = 0;
		const pending = f.chain.sendAndWait(1, 0x32, new Uint8Array(0), 0);
		let completed = false;
		pending.then(() => {
			completed = true;
		});
		f.receive(concat(badCRC, badFooter, Uint8Array.of(0xaa, 0x55, 0, 0, 0, 0, 0, 0, 0)));
		f.receive(Uint8Array.of(0xaa, 0x55, 0xff, 0xff, 0, 0, 0, 0, 0));
		await nextTurn();
		assert.sameValue(completed, false, "invalid frames must not complete the request");
		const valid = packet(1, 0x32, [3]);
		f.receive(concat(new Uint8Array(12).fill(0x11), valid.slice(0, 1)));
		await nextTurn();
		f.receive(valid.slice(1));
		assertDeepEqual(await pending, valid);

		// A single readable chunk can contain responses for consecutive queued requests.
		const first = f.chain.sendAndWait(1, 0x33, new Uint8Array(0), 0);
		const second = f.chain.sendAndWait(2, 0x34, new Uint8Array(0), 0);
		await nextTurn();
		const a = packet(1, 0x33, [4]);
		const b = packet(2, 0x34, [5]);
		f.receive(concat(a, b));
		assertDeepEqual(await first, a);
		assertDeepEqual(await second, b);
		await nextTurn();
		assertDeepEqual(f.writes.slice(-2), [packet(1, 0x33), packet(2, 0x34)]);
		const payload = new Uint8Array(247).fill(0xff);
		assert.sameValue(f.chain.maxPayloadSize, 247);
		assertThrows(() => f.chain.sendPacket(1, 0x35, payload, 248), /between 0 and 247/);
		await assertRejects(f.chain.sendAndWait(1, 0x35, payload, -1), RangeError);
		const max = f.chain.sendAndWait(1, 0x35, payload, 247);
		await assertRejects(f.chain.sendAndWaitForResult(1, 0x36, payload, 1.5), RangeError);
		await assertRejects(f.chain.sendAndWait(1, 0x36, Uint8Array.of(0), 2), /contains 1 bytes/);
		await nextTurn();
		assertDeepEqual(f.writes.at(-1), packet(1, 0x35, payload));

		// Skip an oversized frame, then preserve a split 300-byte response after compaction.
		const oversized = packet(1, 0x35, new Uint8Array(292));
		const largest = packet(1, 0x35, new Uint8Array(291).fill(0xab));
		f.receive(concat(oversized, largest.slice(0, 290)));
		await nextTurn();
		f.receive(largest.slice(290));
		assertDeepEqual(await max, largest);
		await nextTurn();
		assertDeepEqual(f.writes.at(-1), packet(1, 0x35, payload));
		assert.sameValue(f.errors.length, 0);
	} finally {
		await f.chain.close();
	}
}

main().then($DONE, $DONE);
