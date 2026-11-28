/*---
description: validates Chain IMU sampling, configuration, warning callbacks, and failure handling on XS
flags: [module, async]
---*/
import { M5CHAIN_DEVICE_CLASSES } from "m5chainDevices";
import M5ChainIMU, { IMU_ACCEL_ODR, IMU_ACCEL_RANGE, IMU_GYRO_ODR, IMU_GYRO_RANGE, IMU_REPORT_MODE } from "m5chainIMU";
import { assertDeepEqual, assertRejects, assertThrows } from "./assertions_FIXTURE.js";

$TESTMC.timeout(15_000, "IMU device tests timed out");
function response(...data) {
	const packet = new Uint8Array(9 + data.length);
	packet.set(data, 6);
	return packet;
}
const replies = {
	48: [0, 0x80, 0xff, 0x7f, 0xff, 0xff],
	49: [0xff, 0xff, 0, 0, 0xe8, 3],
	50: [0, 0, 0, 0x80, 0xff, 0x7f],
	51: [0xff, 0x7f, 0xff, 0xff, 0, 0x80],
	52: [0xff, 0xff],
	54: [2],
	56: [6],
	58: [11],
	60: [10],
	226: [7],
	228: [0, 255],
	230: [10, 40],
};
async function main() {
	const requests = [];
	const bus = {
		cmdBuffer: new Uint8Array(64),
		maxPayloadSize: 64,
		_notifyPollingStateChanged() {},
		async sendAndWait(id, cmd, data, size) {
			requests.push({ id, cmd, data: Array.from(data.subarray(0, size)) });
			return response(...(replies[cmd] ?? [1]));
		},
	};
	const device = new M5ChainIMU(bus, { id: 3, type: 16 });
	assert.sameValue(device.kind, "imu");
	assert.sameValue(device.type, 16);
	assert(M5CHAIN_DEVICE_CLASSES.includes(M5ChainIMU));
	assert(Object.isFrozen(M5ChainIMU.CMD));
	assert.sameValue(typeof device.setLedColor, "function");
	assertDeepEqual(await device.getAccelData(), { x: -32768, y: 32767, z: -1 });
	assertDeepEqual(await device.getGyroData(), { x: -1, y: 0, z: 1000 });
	assertDeepEqual(await device.getAccelRawData(), { x: 0, y: -32768, z: 32767 });
	assertDeepEqual(await device.getGyroRawData(), { x: 32767, y: -1, z: -32768 });
	assert.sameValue(await device.getTemperature(), 655.35);
	requests.length = 0;
	const sample = await device.readSample();
	assertDeepEqual(sample, {
		accelX: -32768,
		accelY: 32767,
		accelZ: -1,
		gyroX: -1,
		gyroY: 0,
		gyroZ: 1000,
		temperature: 655.35,
	});
	assertDeepEqual(
		requests.map(({ cmd }) => cmd),
		[0x30, 0x31, 0x34],
	);
	assert.sameValue(device.sample(), undefined);
	let count = 0;
	device.onSample = (value) => {
		value.accelX = 0;
		count++;
	};
	device.dispatchOnSample(sample);
	device.dispatchOnSample(sample);
	assert.sameValue(count, 2);
	const cached = device.sample();
	cached.gyroX = 0;
	assertDeepEqual(device.sample(), sample);
	device.onSample = null;
	assert.sameValue(device.hasOnSample(), false);
	requests.length = 0;
	await device.configure({
		accelRange: IMU_ACCEL_RANGE.G_4,
		gyroRange: IMU_GYRO_RANGE.DPS_2000,
		accelODR: IMU_ACCEL_ODR.HZ_1_6,
		gyroODR: IMU_GYRO_ODR.HZ_6660,
		reportMode: IMU_REPORT_MODE.ALL,
		motionThreshold: { accel: 0, gyro: 255 },
		temperatureThreshold: { low: 10, high: 40 },
	});
	assertDeepEqual(requests, [
		{ id: 3, cmd: 0x35, data: [2] },
		{ id: 3, cmd: 0x37, data: [6] },
		{ id: 3, cmd: 0x39, data: [11] },
		{ id: 3, cmd: 0x3b, data: [10] },
		{ id: 3, cmd: 0xe1, data: [7] },
		{ id: 3, cmd: 0xe3, data: [0, 255] },
		{ id: 3, cmd: 0xe5, data: [10, 40] },
	]);
	assertDeepEqual(await device.readConfiguration(), {
		accelRange: 2,
		gyroRange: 6,
		accelODR: 11,
		gyroODR: 10,
		reportMode: 7,
		motionThreshold: { accel: 0, gyro: 255 },
		temperatureThreshold: { low: 10, high: 40 },
	});
	let warning;
	device.onWarning = (value) => {
		warning = value;
	};
	device.onDispatchEvent(response(0x0b, 0x10));
	assertDeepEqual(warning, { accel: true, gyro: true, temperature: 2 });
	assertThrows(() => device.onDispatchEvent(response(0, 0)), /Unknown IMU/);
	assertThrows(() => {
		device.onWarning = 1;
	}, /function or null/);
	device.onWarning = null;
	assert.sameValue(device.onWarning, null);
	requests.length = 0;
	for (const options of [
		{ accelRange: 4 },
		{ gyroRange: 3 },
		{ accelODR: 12 },
		{ gyroODR: 11 },
		{ reportMode: 8 },
		{ motionThreshold: { accel: -1, gyro: 0 } },
		{ motionThreshold: { accel: 0, gyro: 256 } },
		{ temperatureThreshold: { low: 40, high: 40 } },
		{ temperatureThreshold: { low: 0, high: 256 } },
		{ accelRange: 2, temperatureThreshold: { low: 40, high: 10 } },
		{ unknown: true },
	])
		await assertRejects(device.configure(options), /must|Unsupported/);
	assertDeepEqual(requests, []);
	bus.sendAndWait = async () => response();
	for (const read of [
		() => device.getAccelData(),
		() => device.getGyroData(),
		() => device.getAccelRawData(),
		() => device.getGyroRawData(),
		() => device.getTemperature(),
		() => device.readSample(),
		() => device.readConfiguration(),
		() => device.configure({ reportMode: 0 }),
	])
		await assertRejects(read(), /payload length/);
	assertDeepEqual(device.sample(), sample);
	bus.sendAndWait = async () => response(0);
	await assertRejects(device.configure({ reportMode: 0 }), /operation failed/);
	bus.sendAndWait = async () => response(5);
	await assertRejects(device.readConfiguration(), /must/);
	device._markDisconnected();
	await assertRejects(device.getTemperature(), /disconnected/);
}
main().then(() => $DONE(), $DONE);
