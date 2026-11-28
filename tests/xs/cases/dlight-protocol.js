/*---
description: validates DLight payloads, timing constraints, and threshold events on XS
flags: [module]
---*/
import {
	assertDLightInteger,
	assertDLightOperation,
	assertDLightThreshold,
	assertDLightTiming,
	DLIGHT_COMMAND,
	DLIGHT_GAIN,
	DLIGHT_RATE,
	DLIGHT_RESOLUTION,
	DLIGHT_TRIGGER,
	dlightI2CHeader,
	dlightPacketView,
	dlightTimingIsValid,
	dlightTriggerFromPacket,
} from "dlightProtocol";
import { assertDeepEqual, assertThrows } from "./assertions_FIXTURE.js";

function response(...data) {
	const storage = new Uint8Array(data.length + 19);
	const packet = storage.subarray(5, data.length + 14);
	packet.set(data, 6);
	return packet;
}
assert.sameValue(dlightPacketView(response(0x78, 0x56, 0x34, 0xf2), 4).getUint32(0, true), 0xf2345678);
for (const size of [0, 3, 5])
	assertThrows(() => dlightPacketView(response(...new Array(size).fill(0)), 4), /payload length/);
for (const value of [0, 2516580]) assertDLightInteger("lux", value, 0, 2516580);
for (const value of [-1, 2516581, 0.5, NaN, Infinity, "1", undefined]) {
	assertThrows(() => assertDLightInteger("lux", value, 0, 2516580), /integer/);
}
assertDLightThreshold({ low: 0, high: 2516580 });
for (const value of [
	null,
	{},
	{ low: 1, high: 1 },
	{ low: 2, high: 1 },
	{ low: -1, high: 1 },
	{ low: 0, high: 2516581 },
]) {
	assertThrows(() => assertDLightThreshold(value), /must/);
}
const conversion = [400, 200, 100, 50, 25];
const rates = [25, 50, 100, 500, 1000, 2000];
for (let resolution = 0; resolution < 5; resolution++) {
	for (let rate = 0; rate < 6; rate++) {
		assert.sameValue(dlightTimingIsValid(resolution, rate), rates[rate] > conversion[resolution]);
		if (rates[rate] > conversion[resolution]) assertDLightTiming(resolution, rate);
		else assertThrows(() => assertDLightTiming(resolution, rate), /strictly/);
	}
}
assertThrows(() => dlightTimingIsValid(5, 3), /integer/);
assertThrows(() => dlightTimingIsValid(0, 6), /integer/);
for (let status = 0; status < 4; status++) {
	assert.sameValue(dlightTriggerFromPacket(response(status, 0x11)), status);
	assert.sameValue(dlightTriggerFromPacket(response(status | 0xfc, 0x11)), status);
}
assertThrows(() => dlightTriggerFromPacket(response(0, 0x10)), /report type/);
assertThrows(() => dlightTriggerFromPacket(response(0)), /payload length/);
assertThrows(() => dlightTriggerFromPacket(response(0, 0x11, 0)), /payload length/);
assertDLightOperation(response(1));
for (const value of [0, 2, 255]) assertThrows(() => assertDLightOperation(response(value)), /operation failed/);
assertThrows(() => assertDLightOperation(response()), /payload length/);
assertDeepEqual(dlightI2CHeader(0x53, 0xabcd, 64, 2), Uint8Array.of(0x53, 2, 0xcd, 0xab, 64));
for (const args of [
	[7, 0, 1, 1],
	[0x78, 0, 1, 1],
	[8, 256, 1, 1],
	[8, 65536, 1, 2],
	[8, 0, 0, 1],
	[8, 0, 65, 1],
	[8, 0, 1, 0],
]) {
	assertThrows(() => dlightI2CHeader(...args), /integer/);
}
for (const value of [DLIGHT_COMMAND, DLIGHT_GAIN, DLIGHT_RATE, DLIGHT_RESOLUTION, DLIGHT_TRIGGER])
	assert(Object.isFrozen(value));
