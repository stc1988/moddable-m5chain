/*---
description: validates Chain IMU signed vectors, packet lengths, settings, and warning reports on XS
flags: [module]
---*/
import {
	assertIMUAccelODR,
	assertIMUAccelRange,
	assertIMUGyroODR,
	assertIMUGyroRange,
	IMU_ACCEL_ODR,
	IMU_ACCEL_RANGE,
	IMU_COMMAND,
	IMU_GYRO_ODR,
	IMU_GYRO_RANGE,
	IMU_REPORT_MODE,
	imuInteger,
	imuPacketView,
	imuVectorFromPacket,
	imuWarningFromPacket,
} from "imuProtocol";
import { assertDeepEqual, assertThrows } from "./assertions_FIXTURE.js";

for (const table of [IMU_COMMAND, IMU_ACCEL_RANGE, IMU_GYRO_RANGE, IMU_ACCEL_ODR, IMU_GYRO_ODR, IMU_REPORT_MODE])
	assert(Object.isFrozen(table));
const gyroRanges = { DPS_250: 0, DPS_125: 1, DPS_500: 2, DPS_1000: 4, DPS_2000: 6 };
assertDeepEqual(IMU_GYRO_RANGE, gyroRanges);
for (const [table, validate] of [
	[IMU_ACCEL_RANGE, assertIMUAccelRange],
	[gyroRanges, assertIMUGyroRange],
	[IMU_ACCEL_ODR, assertIMUAccelODR],
	[IMU_GYRO_ODR, assertIMUGyroODR],
]) {
	for (const value of Object.values(table)) validate(value);
	for (const value of [-1, 12, 0.5, NaN, Infinity]) assertThrows(() => validate(value), /must/);
}
for (const value of [3, 5, 7]) assertThrows(() => assertIMUGyroRange(value), /must/);
assertThrows(() => assertIMUGyroODR(11), /must/);
for (const value of [-1, 256, 0.5, NaN, Infinity]) assertThrows(() => imuInteger("threshold", value, 255), /must/);
const packet = new Uint8Array(30).subarray(5, 20);
packet.set([0, 0x80, 0xff, 0x7f, 0xff, 0xff], 6);
assertDeepEqual(imuVectorFromPacket(packet), { x: -32768, y: 32767, z: -1 });
assert.sameValue(imuPacketView(packet, 6).getInt16(0, true), -32768);
assertThrows(() => imuVectorFromPacket(packet.subarray(0, 14)), /payload length/);
assertThrows(() => imuVectorFromPacket(new Uint8Array(16)), /payload length/);
const event = new Uint8Array(11);
event[7] = 0x10;
for (let status = 0; status < 256; status++) {
	event[6] = status;
	assertDeepEqual(imuWarningFromPacket(event), {
		accel: Boolean(status & 1),
		gyro: Boolean(status & 2),
		temperature: (status >> 2) & 3,
	});
}
event[7] = 0x0f;
assertThrows(() => imuWarningFromPacket(event), /Unknown IMU/);
assertThrows(() => imuWarningFromPacket(event.subarray(0, 10)), /payload length/);
