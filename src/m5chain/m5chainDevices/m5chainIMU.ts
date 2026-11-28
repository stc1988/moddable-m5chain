import CanSample from "canSample";
import HasLed from "hasLed";
import {
	assertIMUAccelODR,
	assertIMUAccelRange,
	assertIMUGyroODR,
	assertIMUGyroRange,
	IMU_COMMAND,
	type IMUAccelODR,
	type IMUAccelRange,
	type IMUGyroODR,
	type IMUGyroRange,
	type IMUMotionThreshold,
	type IMUSample,
	type IMUTemperatureThreshold,
	type IMUVector,
	type IMUWarning,
	imuInteger,
	imuPacketView,
	imuVectorFromPacket,
	imuWarningFromPacket,
} from "imuProtocol";
import { assertKnownConfigurationOptions, withDeviceFeatures } from "m5chainDevice";
import type { DeviceConfiguration, DeviceConfigurationSnapshot, PacketBuffer } from "types";

export {
	IMU_ACCEL_ODR,
	IMU_ACCEL_RANGE,
	IMU_GYRO_ODR,
	IMU_GYRO_RANGE,
	IMU_REPORT_MODE,
	type IMUAccelODR,
	type IMUAccelRange,
	type IMUGyroODR,
	type IMUGyroRange,
	type IMUMotionThreshold,
	type IMUSample,
	type IMUTemperatureThreshold,
	type IMUVector,
	type IMUWarning,
} from "imuProtocol";

export type IMUConfiguration = DeviceConfiguration & {
	accelRange?: IMUAccelRange;
	gyroRange?: IMUGyroRange;
	accelODR?: IMUAccelODR;
	gyroODR?: IMUGyroODR;
	reportMode?: number;
	motionThreshold?: IMUMotionThreshold;
	temperatureThreshold?: IMUTemperatureThreshold;
};
export type IMUConfigurationSnapshot = DeviceConfigurationSnapshot & Required<IMUConfiguration>;
export type IMUWarningHandler = ((warning: IMUWarning) => void | Promise<void>) | null;

class M5ChainIMU extends withDeviceFeatures(HasLed, CanSample<IMUSample>()) {
	static readonly DEVICE_TYPE = 0x0010;
	override readonly kind = "imu" as const;
	static override CMD = Object.freeze({ ...super.CMD, ...IMU_COMMAND } as const);
	#onWarning: IMUWarningHandler = null;
	set onWarning(fn: IMUWarningHandler) {
		if (fn !== null && typeof fn !== "function") throw new Error("onWarning must be a function or null");
		this.#onWarning = fn;
	}
	get onWarning(): IMUWarningHandler {
		return this.#onWarning;
	}
	onDispatchEvent(packet: PacketBuffer) {
		return this.#onWarning?.(imuWarningFromPacket(packet));
	}

	override async configure(options: IMUConfiguration = {}): Promise<void> {
		await super.configure(options);
		assertKnownConfigurationOptions(options, [
			"accelRange",
			"gyroRange",
			"accelODR",
			"gyroODR",
			"reportMode",
			"motionThreshold",
			"temperatureThreshold",
		]);
		// Validate every option before sending any commands.
		if (options.accelRange !== undefined) assertIMUAccelRange(options.accelRange);
		if (options.gyroRange !== undefined) assertIMUGyroRange(options.gyroRange);
		if (options.accelODR !== undefined) assertIMUAccelODR(options.accelODR);
		if (options.gyroODR !== undefined) assertIMUGyroODR(options.gyroODR);
		if (options.reportMode !== undefined) imuInteger("reportMode", options.reportMode, 7);
		if (options.motionThreshold !== undefined) {
			imuInteger("motionThreshold.accel", options.motionThreshold.accel, 255);
			imuInteger("motionThreshold.gyro", options.motionThreshold.gyro, 255);
		}
		if (options.temperatureThreshold !== undefined) {
			imuInteger("temperatureThreshold.low", options.temperatureThreshold.low, 255);
			imuInteger("temperatureThreshold.high", options.temperatureThreshold.high, 255);
			if (options.temperatureThreshold.low >= options.temperatureThreshold.high)
				throw new RangeError("temperatureThreshold.low must be less than temperatureThreshold.high.");
		}
		if (options.accelRange !== undefined)
			await this.#set(IMU_COMMAND.SET_ACCEL_RANGE, Uint8Array.of(options.accelRange));
		if (options.gyroRange !== undefined) await this.#set(IMU_COMMAND.SET_GYRO_RANGE, Uint8Array.of(options.gyroRange));
		if (options.accelODR !== undefined) await this.#set(IMU_COMMAND.SET_ACCEL_ODR, Uint8Array.of(options.accelODR));
		if (options.gyroODR !== undefined) await this.#set(IMU_COMMAND.SET_GYRO_ODR, Uint8Array.of(options.gyroODR));
		if (options.reportMode !== undefined)
			await this.#set(IMU_COMMAND.SET_REPORT_MODE, Uint8Array.of(options.reportMode));
		if (options.motionThreshold !== undefined)
			await this.#set(
				IMU_COMMAND.SET_MOTION_THRESHOLD,
				Uint8Array.of(options.motionThreshold.accel, options.motionThreshold.gyro),
			);
		if (options.temperatureThreshold !== undefined)
			await this.#set(
				IMU_COMMAND.SET_TEMPERATURE_THRESHOLD,
				Uint8Array.of(options.temperatureThreshold.low, options.temperatureThreshold.high),
			);
	}
	override async readConfiguration(): Promise<IMUConfigurationSnapshot> {
		const accelRange = (await this.#get(IMU_COMMAND.GET_ACCEL_RANGE, 1)).getUint8(0);
		assertIMUAccelRange(accelRange);
		const gyroRange = (await this.#get(IMU_COMMAND.GET_GYRO_RANGE, 1)).getUint8(0);
		assertIMUGyroRange(gyroRange);
		const accelODR = (await this.#get(IMU_COMMAND.GET_ACCEL_ODR, 1)).getUint8(0);
		assertIMUAccelODR(accelODR);
		const gyroODR = (await this.#get(IMU_COMMAND.GET_GYRO_ODR, 1)).getUint8(0);
		assertIMUGyroODR(gyroODR);
		const reportMode = (await this.#get(IMU_COMMAND.GET_REPORT_MODE, 1)).getUint8(0);
		imuInteger("reportMode", reportMode, 7);
		const motion = await this.#get(IMU_COMMAND.GET_MOTION_THRESHOLD, 2);
		const temperature = await this.#get(IMU_COMMAND.GET_TEMPERATURE_THRESHOLD, 2);
		return {
			...(await super.readConfiguration()),
			accelRange,
			gyroRange,
			accelODR,
			gyroODR,
			reportMode,
			motionThreshold: { accel: motion.getUint8(0), gyro: motion.getUint8(1) },
			temperatureThreshold: { low: temperature.getUint8(0), high: temperature.getUint8(1) },
		};
	}
	async getAccelData(): Promise<IMUVector> {
		return this.#vector(IMU_COMMAND.GET_ACCEL_DATA);
	}
	async getGyroData(): Promise<IMUVector> {
		return this.#vector(IMU_COMMAND.GET_GYRO_DATA);
	}
	async getAccelRawData(): Promise<IMUVector> {
		return this.#vector(IMU_COMMAND.GET_ACCEL_RAW_DATA);
	}
	async getGyroRawData(): Promise<IMUVector> {
		return this.#vector(IMU_COMMAND.GET_GYRO_RAW_DATA);
	}
	async getTemperature(): Promise<number> {
		return (await this.#get(IMU_COMMAND.GET_TEMPERATURE, 2)).getUint16(0, true) / 100;
	}
	override async readSample(): Promise<IMUSample> {
		const accel = await this.getAccelData();
		const gyro = await this.getGyroData();
		const temperature = await this.getTemperature();
		return {
			accelX: accel.x,
			accelY: accel.y,
			accelZ: accel.z,
			gyroX: gyro.x,
			gyroY: gyro.y,
			gyroZ: gyro.z,
			temperature,
		};
	}
	async #vector(command: number): Promise<IMUVector> {
		const bus = this.bus;
		return imuVectorFromPacket(await bus.sendAndWait(this.id, command, bus.cmdBuffer, 0));
	}
	async #get(command: number, size: number): Promise<DataView> {
		const bus = this.bus;
		return imuPacketView(await bus.sendAndWait(this.id, command, bus.cmdBuffer, 0), size);
	}
	async #set(command: number, data: Uint8Array): Promise<void> {
		const packet = await this.bus.sendAndWait(this.id, command, data, data.length);
		if (imuPacketView(packet, 1).getUint8(0) !== 1) throw new Error("IMU operation failed.");
	}
}
export default M5ChainIMU;
