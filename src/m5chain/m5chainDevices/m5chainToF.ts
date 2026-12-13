import CanSample from "canSample";
import HasLed from "hasLed";
import {
	assertKnownConfigurationOptions,
	readCommand,
	readPacketUint16LE,
	readSamplePacket,
	withDeviceFeatures,
	writeSetting,
} from "m5chainDevice";
import type { DeviceConfiguration, DeviceConfigurationSnapshot } from "types";

export const MeasurementMode = Object.freeze({
	STOP: 0,
	SINGLE: 1,
	CONTINUOUS: 2,
} as const);
export type MeasurementMode = (typeof MeasurementMode)[keyof typeof MeasurementMode];

export const MeasurementStatus = Object.freeze({
	IDLE: 0,
	MEASURING: 1,
} as const);
export type MeasurementStatus = (typeof MeasurementStatus)[keyof typeof MeasurementStatus];

export const MeasurementCompletionFlag = Object.freeze({
	INCOMPLETE: 0,
	COMPLETE: 1,
} as const);
export type MeasurementCompletionFlag = (typeof MeasurementCompletionFlag)[keyof typeof MeasurementCompletionFlag];

export type ToFConfiguration = DeviceConfiguration & {
	measurementTime?: number;
	measurementMode?: MeasurementMode;
};

export type ToFConfigurationSnapshot = DeviceConfigurationSnapshot & {
	measurementTime: number;
	measurementMode: MeasurementMode;
};

function measurementModeToValue(mode: MeasurementMode): number {
	if (mode !== MeasurementMode.STOP && mode !== MeasurementMode.SINGLE && mode !== MeasurementMode.CONTINUOUS) {
		throw new RangeError(`Unknown measurement mode: ${mode}`);
	}
	return mode;
}

function measurementStatusToValue(status: MeasurementStatus): number {
	if (status !== MeasurementStatus.IDLE && status !== MeasurementStatus.MEASURING) {
		throw new RangeError(`Unknown measurement status: ${status}`);
	}
	return status;
}

class M5ChainToF extends withDeviceFeatures(HasLed, CanSample<number>()) {
	static readonly DEVICE_TYPE = 0x0005;
	override readonly kind = "tof" as const;
	static override CMD = Object.freeze({
		...super.CMD,
		GET_DISTANCE: 0x50,
		SET_MEASUREMENT_TIME: 0x51,
		GET_MEASUREMENT_TIME: 0x52,
		SET_MEASUREMENT_MODE: 0x53,
		GET_MEASUREMENT_MODE: 0x54,
		SET_MEASUREMENT_STATUS: 0x55,
		GET_MEASUREMENT_STATUS: 0x56,
		GET_MEASUREMENT_COMPLETION_FLAG: 0x57,
	} as const);
	static MEASUREMENT_MODE = MeasurementMode;
	static MEASUREMENT_STATUS = MeasurementStatus;
	static MEASUREMENT_COMPLETION_FLAG = MeasurementCompletionFlag;
	override async configure(options: ToFConfiguration = {}): Promise<void> {
		assertKnownConfigurationOptions(options, ["measurementTime", "measurementMode"]);
		await super.configure(options);
		if (options.measurementTime !== undefined) {
			await this.#setMeasurementTime(options.measurementTime);
		}
		if (options.measurementMode !== undefined) {
			await this.#setMeasurementMode(options.measurementMode);
		}
	}

	override async readConfiguration(): Promise<ToFConfigurationSnapshot> {
		return {
			...(await super.readConfiguration()),
			measurementTime: await this.#getMeasurementTime(),
			measurementMode: await this.#getMeasurementMode(),
		};
	}

	override async readSample(): Promise<number | undefined> {
		const packet = await readSamplePacket(this, M5ChainToF.CMD.GET_DISTANCE, "ToF");
		return readPacketUint16LE(packet, 6, "read ToF sample");
	}

	getDistance(): Promise<number> {
		return readCommand(this, M5ChainToF.CMD.GET_DISTANCE, "get ToF distance", readPacketUint16LE);
	}
	async getMeasurementDistance(): Promise<number> {
		return await this.getDistance();
	}

	async #setMeasurementTime(time: number): Promise<void> {
		if (time < 20 || time > 200) {
			throw new RangeError("Measurement time must be between 20 and 200 milliseconds.");
		}
		const cmdBuffer = this.bus.cmdBuffer;
		cmdBuffer[0] = time;
		await writeSetting(
			this,
			M5ChainToF.CMD.SET_MEASUREMENT_TIME,
			1,
			"ToF measurement time",
			"configure measurement time",
		);
	}
	#getMeasurementTime(): Promise<number> {
		return readCommand(this, M5ChainToF.CMD.GET_MEASUREMENT_TIME, "get ToF measurement time");
	}

	async #setMeasurementMode(mode: MeasurementMode): Promise<void> {
		const cmdBuffer = this.bus.cmdBuffer;
		cmdBuffer[0] = measurementModeToValue(mode);
		await writeSetting(
			this,
			M5ChainToF.CMD.SET_MEASUREMENT_MODE,
			1,
			"ToF measurement mode",
			"configure measurement mode",
		);
	}
	async #getMeasurementMode(): Promise<MeasurementMode> {
		const mode = await readCommand(this, M5ChainToF.CMD.GET_MEASUREMENT_MODE, "get ToF measurement mode");
		switch (mode) {
			case 0:
				return MeasurementMode.STOP;
			case 1:
				return MeasurementMode.SINGLE;
			case 2:
				return MeasurementMode.CONTINUOUS;
			default:
				throw new Error(`Unknown measurement mode: ${mode}`);
		}
	}

	async #setMeasurementStatus(status: MeasurementStatus): Promise<void> {
		const cmdBuffer = this.bus.cmdBuffer;
		cmdBuffer[0] = measurementStatusToValue(status);
		await writeSetting(
			this,
			M5ChainToF.CMD.SET_MEASUREMENT_STATUS,
			1,
			"ToF measurement status",
			"set measurement status",
		);
	}
	async getMeasurementStatus(): Promise<MeasurementStatus> {
		const status = await readCommand(this, M5ChainToF.CMD.GET_MEASUREMENT_STATUS, "get ToF measurement status");
		switch (status) {
			case 0:
				return MeasurementStatus.IDLE;
			case 1:
				return MeasurementStatus.MEASURING;
			default:
				throw new Error(`Unknown measurement status: ${status}`);
		}
	}

	async getMeasurementCompletionFlag(): Promise<MeasurementCompletionFlag> {
		const flag = await readCommand(
			this,
			M5ChainToF.CMD.GET_MEASUREMENT_COMPLETION_FLAG,
			"get ToF measurement completion flag",
		);
		switch (flag) {
			case 0:
				return MeasurementCompletionFlag.INCOMPLETE;
			case 1:
				return MeasurementCompletionFlag.COMPLETE;
			default:
				throw new Error(`Unknown measurement completion flag: ${flag}`);
		}
	}
	async isMeasurementComplete(): Promise<boolean> {
		return (await this.getMeasurementCompletionFlag()) === MeasurementCompletionFlag.COMPLETE;
	}
	async triggerMeasurement(): Promise<void> {
		await this.#setMeasurementStatus(MeasurementStatus.MEASURING);
	}
}

export default M5ChainToF;
