/*---
description: checks Mono and RGB scroll directions against device-specific wire bytes
flags: [module, async]
---*/

import Mono from "m5chainMono";
import RGB from "m5chainRGB";
import { assertDeepEqual } from "./assertions_FIXTURE.js";

$TESTMC.timeout(15_000, "matrix scroll tests timed out");

async function main() {
	for (const [Device, leftLoop, rightBounce, colorBytes] of [
		[Mono, 0x11, 0x02, []],
		[RGB, 0x01, 0x12, [0, 0]],
	]) {
		const requests = [];
		const bus = {
			async sendAndWait(id, command, data, size) {
				assert.sameValue(id, 1);
				requests.push([command, ...data.subarray(0, size)]);
				if (command === 0x41) return Uint8Array.of(0, 0, 0, 0, 0, 0, rightBounce, 100, 0, ...colorBytes, 1, 0x41);
				return Uint8Array.of(0, 0, 0, 0, 0, 0, 1);
			},
		};
		const device = new Device(bus, { id: 1 });
		await device.scrollText("M5", { direction: "left", behavior: "loop", intervalMs: 100 });
		const scroll = await device.readScrollText();
		assertDeepEqual(requests, [[0x10, 1], [0x40, leftLoop, 100, 0, ...colorBytes, 2, 0x4d, 0x35], [0x42, 0], [0x41]]);
		assert.sameValue(scroll.direction, "right");
		assert.sameValue(scroll.behavior, "bounce");
		assert.sameValue(scroll.text, "A");
	}
}

main().then($DONE, $DONE);
