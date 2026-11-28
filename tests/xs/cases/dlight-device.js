/*---
description: validates DLight configuration transitions, sampling, events and I2C on XS
flags: [module, async]
---*/

import { M5CHAIN_DEVICE_CLASSES } from "m5chainDevices";
import M5ChainDLight, { DLIGHT_GAIN, DLIGHT_RATE, DLIGHT_RESOLUTION, DLIGHT_TRIGGER } from "m5chainDLight";
import { assertDeepEqual, assertRejects, assertThrows } from "./assertions_FIXTURE.js";

$TESTMC.timeout(15_000, "DLight device tests timed out");
function response(...data) {
	const storage = new Uint8Array(data.length + 19);
	const packet = storage.subarray(5, data.length + 14);
	packet.set(data, 6);
	return packet;
}
function createBus(resolution = 2, rate = 3) {
	const requests = [];
	const bus = {
		cmdBuffer: new Uint8Array(256),
		maxPayloadSize: 247,
		_notifyPollingStateChanged() {},
		async sendAndWait(id, cmd, data, size) {
			requests.push({ id, cmd, data: Array.from(data.subarray(0, size)) });
			if (cmd === 0x37) resolution = data[0];
			if (cmd === 0x39) rate = data[0];
			if (cmd === 0x30) return response(0x78, 0x56, 0x34, 0xf2);
			if (cmd === 0x32 || cmd === 0x36 || cmd === 0xe2) return response(1);
			if (cmd === 0x38) return response(resolution);
			if (cmd === 0x3a) return response(rate);
			if (cmd === 0x34) return response(0x64, 0x66, 0x26, 0, 0, 0, 0, 0);
			if (cmd === 0x13) return response(1, ...new Array(data[4]).fill(0x5a));
			return response(1);
		},
	};
	return { bus, requests, device: new M5ChainDLight(bus, { id: 3, type: 17 }) };
}
async function main() {
	const { bus, requests, device } = createBus();
	assert.sameValue(device.type, 17);
	assert.sameValue(device.kind, "dlight");
	assert(M5CHAIN_DEVICE_CLASSES.includes(M5ChainDLight));
	assert.sameValue(typeof device.setLedColor, "function");
	assert.sameValue(device.onKeyEvent, undefined);
	assert.sameValue(device.sample(), undefined);
	assert.sameValue(await device.getLux(), 0xf2345678);
	assert.sameValue(await device.readSample(), 0xf2345678);
	assert.sameValue(device.sample(), undefined);
	let count = 0;
	device.onSample = async (value) => {
		assert.sameValue(value, 123);
		count++;
	};
	await device.dispatchOnSample(123);
	await device.dispatchOnSample(123);
	assert.sameValue(count, 2);
	assert.sameValue(device.sample(), 123);
	device.onSample = null;
	requests.length = 0;
	await device.configure({
		gain: DLIGHT_GAIN.X18,
		resolution: DLIGHT_RESOLUTION.BITS_20_400MS,
		rate: DLIGHT_RATE.MS_1000,
		threshold: { low: 0, high: 2516580 },
		interruptEnabled: false,
		reportMode: 0,
	});
	assertDeepEqual(
		requests.map(({ cmd, data }) => ({ cmd, data })),
		[
			{ cmd: 0x38, data: [] },
			{ cmd: 0x3a, data: [] },
			{ cmd: 0x37, data: [0] },
			{ cmd: 0x39, data: [4] },
			{ cmd: 0x35, data: [4] },
			{ cmd: 0x33, data: [0x64, 0x66, 0x26, 0, 0, 0, 0, 0] },
			{ cmd: 0x31, data: [0] },
			{ cmd: 0xe1, data: [0] },
		],
	);
	assertDeepEqual(await device.readConfiguration(), {
		gain: 1,
		resolution: 0,
		rate: 4,
		threshold: { high: 2516580, low: 0 },
		interruptEnabled: true,
		reportMode: 1,
	});
	// A longer conversion must first lengthen the period; a shorter period must first shorten the conversion.
	for (const [oldResolution, oldRate, resolution, rate, writes] of [
		[4, 1, 0, 3, [0x39, 0x37]],
		[0, 3, 4, 1, [0x37, 0x39]],
	]) {
		const probe = createBus(oldResolution, oldRate);
		await probe.device.configure({ resolution, rate });
		assertDeepEqual(
			probe.requests.slice(2).map(({ cmd }) => cmd),
			writes,
		);
	}
	for (const options of [
		{ gain: 5 },
		{ gain: -1 },
		{ gain: 0.5 },
		{ gain: NaN },
		{ resolution: 5 },
		{ rate: 6 },
		{ reportMode: 2 },
		{ interruptEnabled: 1 },
		{ threshold: { low: 10, high: 10 } },
		{ threshold: { low: 0 } },
		{ threshold: null },
		{ saveToFlash: true },
		{ key: {} },
		{ rate: 0, resolution: 4 },
		{ rate: 2, resolution: 2 },
		{ gain: 1, threshold: { low: -1, high: 10 } },
	]) {
		requests.length = 0;
		await assertRejects(device.configure(options), /must|Unsupported/);
		assertDeepEqual(requests, []);
	}
	requests.length = 0;
	await assertRejects(device.configure({ gain: 1, rate: 2 }), /strictly/);
	assertDeepEqual(
		requests.map(({ cmd }) => cmd),
		[0x38, 0x3a],
	);
	// Failure after the first write must stop all later configuration operations.
	{
		const probe = createBus();
		probe.bus.sendAndWait = async (_id, cmd) => {
			probe.requests.push(cmd);
			return response(cmd === 0x35 ? 1 : 0);
		};
		await assertRejects(
			probe.device.configure({ gain: 1, threshold: { low: 100, high: 200 }, reportMode: 1 }),
			/operation failed/,
		);
		assertDeepEqual(probe.requests, [0x35, 0x33]);
	}
	for (const malformed of [response(), response(1, 0)]) {
		const probe = createBus();
		probe.bus.sendAndWait = async () => malformed;
		await assertRejects(probe.device.configure({ reportMode: 1 }), /payload length/);
		await assertRejects(probe.device.readConfiguration(), /payload length/);
		await assertRejects(probe.device.readI2CRegister(0x53, 0, 2), /payload length/);
	}
	{
		const probe = createBus();
		const reply = response(1, 99);
		probe.bus.sendAndWait = async () => reply;
		const data = await probe.device.readI2CRegister(0x53, 0, 1);
		reply[7] = 0;
		assert.sameValue(data[0], 99);
		probe.device.onThresholdCrossed = () => {};
		assertThrows(() => probe.device.onDispatchEvent(response(0, 0)), /report type/);
		probe.device.onThresholdCrossed = async () => {
			throw new Error("handler rejected");
		};
		await assertRejects(probe.device.onDispatchEvent(response(0, 0x11)), /handler rejected/);
	}
	let event;
	device.onThresholdCrossed = async (value) => {
		event = value;
	};
	await device.onDispatchEvent(response(DLIGHT_TRIGGER.HIGH_RELEASE, 0x11));
	assert.sameValue(event, DLIGHT_TRIGGER.HIGH_RELEASE);
	device.onThresholdCrossed = null;
	device.onDispatchEvent(response(0, 0x11));
	assert.sameValue(event, DLIGHT_TRIGGER.HIGH_RELEASE);
	assertThrows(() => {
		device.onThresholdCrossed = 1;
	}, /function or null/);
	requests.length = 0;
	assertDeepEqual(await device.readI2CRegister(0x53, 0xabcd, 64, 2), new Uint8Array(64).fill(0x5a));
	await device.writeI2CRegister(0x53, 0x05, Uint8Array.of(4));
	assertDeepEqual(requests, [
		{ id: 3, cmd: 0x13, data: [0x53, 2, 0xcd, 0xab, 64] },
		{ id: 3, cmd: 0x14, data: [0x53, 1, 5, 0, 1, 4] },
	]);
	requests.length = 0;
	await assertRejects(device.readI2CRegister(7, 0, 1), /integer/);
	await assertRejects(device.writeI2CRegister(0x53, 0, new Uint8Array(65)), /integer/);
	await assertRejects(device.writeI2CRegister(0x53, 0, [1]), /Uint8Array/);
	await assertRejects(device.setLedColors(1, 1, [{ r: 0, g: 0, b: 0 }]), /one LED/);
	await assertRejects(device.getLedColors(0, 2), /one LED/);
	bus.maxPayloadSize = 64;
	await assertRejects(device.readI2CRegister(0x53, 0, 64), /capacity/);
	await assertRejects(device.writeI2CRegister(0x53, 0, new Uint8Array(60)), /capacity/);
	assertDeepEqual(requests, []);
	for (const size of [0, 3, 5]) {
		bus.sendAndWait = async () => response(...new Array(size).fill(0));
		await assertRejects(device.getLux(), /payload length/);
	}
	bus.sendAndWait = async () => response(0);
	await assertRejects(device.configure({ gain: 1 }), /operation failed/);
	await assertRejects(device.readI2CRegister(0x53, 0, 1), /operation failed/);
	await assertRejects(device.writeI2CRegister(0x53, 0, Uint8Array.of(1)), /operation failed/);
	bus.sendAndWait = async () => response(6);
	await assertRejects(device.readConfiguration(), /integer/);
	bus.sendAndWait = async () => {
		throw new Error("timeout");
	};
	await assertRejects(device.readSample(), /timeout/);
	assert.sameValue(device.sample(), 123);
	device._markDisconnected();
	await assertRejects(device.getLux(), /disconnected/);
	await assertRejects(device.configure({ gain: 1 }), /disconnected/);
	await assertRejects(device.readI2CRegister(0x53, 0, 1), /disconnected/);
}
main().then($DONE, $DONE);
