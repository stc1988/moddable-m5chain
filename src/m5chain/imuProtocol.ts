export const IMU_COMMAND = Object.freeze({
	GET_ACCEL_DATA: 0x30,
	GET_GYRO_DATA: 0x31,
	GET_ACCEL_RAW_DATA: 0x32,
	GET_GYRO_RAW_DATA: 0x33,
	GET_TEMPERATURE: 0x34,
	SET_ACCEL_RANGE: 0x35,
	GET_ACCEL_RANGE: 0x36,
	SET_GYRO_RANGE: 0x37,
	GET_GYRO_RANGE: 0x38,
	SET_ACCEL_ODR: 0x39,
	GET_ACCEL_ODR: 0x3a,
	SET_GYRO_ODR: 0x3b,
	GET_GYRO_ODR: 0x3c,
	REPORT_WARNING: 0xe0,
	SET_REPORT_MODE: 0xe1,
	GET_REPORT_MODE: 0xe2,
	SET_MOTION_THRESHOLD: 0xe3,
	GET_MOTION_THRESHOLD: 0xe4,
	SET_TEMPERATURE_THRESHOLD: 0xe5,
	GET_TEMPERATURE_THRESHOLD: 0xe6,
} as const);

export const IMU_ACCEL_RANGE = Object.freeze({ G_2: 0, G_16: 1, G_4: 2, G_8: 3 } as const);
export const IMU_GYRO_RANGE = Object.freeze({ DPS_250: 0, DPS_125: 1, DPS_500: 2, DPS_1000: 4, DPS_2000: 6 } as const);
export const IMU_GYRO_ODR = Object.freeze({
	OFF: 0,
	HZ_12_5: 1,
	HZ_26: 2,
	HZ_52: 3,
	HZ_104: 4,
	HZ_208: 5,
	HZ_416: 6,
	HZ_833: 7,
	HZ_1660: 8,
	HZ_3330: 9,
	HZ_6660: 10,
} as const);
export const IMU_ACCEL_ODR = Object.freeze({ ...IMU_GYRO_ODR, HZ_1_6: 11 } as const);
export const IMU_REPORT_MODE = Object.freeze({ DISABLED: 0, ACCEL: 1, GYRO: 2, TEMPERATURE: 4, ALL: 7 } as const);
export type IMUAccelRange = (typeof IMU_ACCEL_RANGE)[keyof typeof IMU_ACCEL_RANGE];
export type IMUGyroRange = (typeof IMU_GYRO_RANGE)[keyof typeof IMU_GYRO_RANGE];
export type IMUAccelODR = (typeof IMU_ACCEL_ODR)[keyof typeof IMU_ACCEL_ODR];
export type IMUGyroODR = (typeof IMU_GYRO_ODR)[keyof typeof IMU_GYRO_ODR];
export type IMUVector = { x: number; y: number; z: number };
export type IMUSample = {
	accelX: number;
	accelY: number;
	accelZ: number;
	gyroX: number;
	gyroY: number;
	gyroZ: number;
	temperature: number;
};
export type IMUMotionThreshold = { accel: number; gyro: number };
export type IMUTemperatureThreshold = { low: number; high: number };
export type IMUWarning = { accel: boolean; gyro: boolean; temperature: 0 | 1 | 2 | 3 };

export function imuPacketView(packet: Uint8Array, payloadSize: number): DataView {
	if (packet.length !== payloadSize + 9) throw new Error("IMU response has an invalid payload length.");
	return new DataView(packet.buffer, packet.byteOffset + 6, payloadSize);
}
export function imuInteger(name: string, value: number, max: number): void {
	if (!Number.isInteger(value) || value < 0 || value > max)
		throw new RangeError(`${name} must be an integer between 0 and ${max}.`);
}
export function assertIMUAccelRange(value: number): asserts value is IMUAccelRange {
	imuInteger("accelRange", value, 3);
}
export function assertIMUGyroRange(value: number): asserts value is IMUGyroRange {
	if (!Object.values(IMU_GYRO_RANGE).includes(value as IMUGyroRange))
		throw new RangeError("gyroRange must be a supported IMU range.");
}
export function assertIMUAccelODR(value: number): asserts value is IMUAccelODR {
	imuInteger("accelODR", value, 11);
}
export function assertIMUGyroODR(value: number): asserts value is IMUGyroODR {
	imuInteger("gyroODR", value, 10);
}
export function imuVectorFromPacket(packet: Uint8Array): IMUVector {
	const view = imuPacketView(packet, 6);
	return { x: view.getInt16(0, true), y: view.getInt16(2, true), z: view.getInt16(4, true) };
}
export function imuWarningFromPacket(packet: Uint8Array): IMUWarning {
	const view = imuPacketView(packet, 2);
	if (view.getUint8(1) !== 0x10) throw new Error("Unknown IMU warning report type.");
	const status = view.getUint8(0);
	return {
		accel: Boolean(status & 1),
		gyro: Boolean(status & 2),
		temperature: ((status >> 2) & 3) as IMUWarning["temperature"],
	};
}
