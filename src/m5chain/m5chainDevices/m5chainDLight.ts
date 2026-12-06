import CanSample from "canSample";
import {
	assertDLightInteger,
	assertDLightOperation,
	assertDLightThreshold,
	assertDLightTiming,
	DLIGHT_COMMAND,
	DLIGHT_GAIN,
	DLIGHT_RATE,
	DLIGHT_REPORT_MODE,
	DLIGHT_RESOLUTION,
	DLIGHT_TRIGGER,
	type DLightGain,
	type DLightRate,
	type DLightReportMode,
	type DLightResolution,
	type DLightThreshold,
	type DLightTrigger,
	dlightI2CHeader,
	dlightPacketView,
	dlightTimingIsValid,
	dlightTriggerFromPacket,
} from "dlightProtocol";
import HasLed from "hasLed";
import { assertKnownConfigurationOptions, withDeviceFeatures } from "m5chainDevice";
import type { DeviceConfiguration, DeviceConfigurationSnapshot, LedColor, PacketBuffer } from "types";

export {
	DLIGHT_GAIN,
	DLIGHT_RATE,
	DLIGHT_REPORT_MODE,
	DLIGHT_RESOLUTION,
	DLIGHT_TRIGGER,
	type DLightGain,
	type DLightRate,
	type DLightReportMode,
	type DLightResolution,
	type DLightThreshold,
	type DLightTrigger,
} from "dlightProtocol";

export type DLightConfiguration = DeviceConfiguration & {
	gain?: DLightGain;
	resolution?: DLightResolution;
	rate?: DLightRate;
	threshold?: DLightThreshold;
	interruptEnabled?: boolean;
	reportMode?: DLightReportMode;
};
export type DLightConfigurationSnapshot = DeviceConfigurationSnapshot & {
	gain: DLightGain;
	resolution: DLightResolution;
	rate: DLightRate;
	threshold: DLightThreshold;
	interruptEnabled: boolean;
	reportMode: DLightReportMode;
};
export type DLightThresholdHandler = ((trigger: DLightTrigger) => void | Promise<void>) | null;

class M5ChainDLight extends withDeviceFeatures(HasLed, CanSample<number>()) {
	static readonly DEVICE_TYPE = 0x0011;
	override readonly kind = "dlight" as const;
	static DLIGHT_GAIN = DLIGHT_GAIN;
	static DLIGHT_RATE = DLIGHT_RATE;
	static DLIGHT_RESOLUTION = DLIGHT_RESOLUTION;
	static DLIGHT_REPORT_MODE = DLIGHT_REPORT_MODE;
	static DLIGHT_TRIGGER = DLIGHT_TRIGGER;
	static override CMD = Object.freeze({ ...super.CMD, ...DLIGHT_COMMAND } as const);
	#onThresholdCrossed: DLightThresholdHandler = null;

	set onThresholdCrossed(fn: DLightThresholdHandler) {
		if (fn !== null && typeof fn !== "function") throw new TypeError("onThresholdCrossed must be a function or null.");
		this.#onThresholdCrossed = fn;
	}
	get onThresholdCrossed(): DLightThresholdHandler {
		return this.#onThresholdCrossed;
	}

	override async configure(options: DLightConfiguration = {}): Promise<void> {
		await super.configure(options);
		assertKnownConfigurationOptions(options, [
			"gain",
			"resolution",
			"rate",
			"threshold",
			"interruptEnabled",
			"reportMode",
		]);
		const { gain, resolution, rate, interruptEnabled, reportMode } = options;
		if (gain !== undefined) assertDLightInteger("gain", gain, 0, 4);
		if (resolution !== undefined) assertDLightInteger("resolution", resolution, 0, 4);
		if (rate !== undefined) assertDLightInteger("rate", rate, 0, 5);
		if (reportMode !== undefined) assertDLightInteger("reportMode", reportMode, 0, 1);
		if (interruptEnabled !== undefined && typeof interruptEnabled !== "boolean") {
			throw new TypeError("interruptEnabled must be a boolean.");
		}
		if (options.threshold !== undefined) assertDLightThreshold(options.threshold);
		const threshold = options.threshold === undefined ? undefined : { ...options.threshold };
		if (resolution !== undefined && rate !== undefined) assertDLightTiming(resolution, rate);

		if (resolution !== undefined || rate !== undefined) {
			await this.#updateTimingSafely(resolution, rate);
		}
		if (gain !== undefined) await this.#writeByte(DLIGHT_COMMAND.SET_GAIN, gain);
		if (threshold !== undefined) {
			const data = new Uint8Array(8);
			const view = new DataView(data.buffer);
			view.setUint32(0, threshold.high, true);
			view.setUint32(4, threshold.low, true);
			await this.#write(DLIGHT_COMMAND.SET_THRESHOLD, data);
		}
		if (interruptEnabled !== undefined)
			await this.#writeByte(DLIGHT_COMMAND.SET_INTERRUPT_ENABLE, interruptEnabled ? 1 : 0);
		if (reportMode !== undefined) await this.#writeByte(DLIGHT_COMMAND.SET_REPORT_MODE, reportMode);
	}

	async #updateTimingSafely(resolution: DLightResolution | undefined, rate: DLightRate | undefined): Promise<void> {
		const currentResolution = (await this.#readCode(DLIGHT_COMMAND.GET_RESOLUTION, 4)) as DLightResolution;
		const currentRate = (await this.#readCode(DLIGHT_COMMAND.GET_RATE, 5)) as DLightRate;
		assertDLightTiming(resolution ?? currentResolution, rate ?? currentRate);
		const canSetResolutionBeforeRate = resolution !== undefined && dlightTimingIsValid(resolution, currentRate);
		if (canSetResolutionBeforeRate && resolution !== undefined)
			await this.#writeByte(DLIGHT_COMMAND.SET_RESOLUTION, resolution);
		if (rate !== undefined) await this.#writeByte(DLIGHT_COMMAND.SET_RATE, rate);
		if (!canSetResolutionBeforeRate && resolution !== undefined)
			await this.#writeByte(DLIGHT_COMMAND.SET_RESOLUTION, resolution);
	}

	override async readConfiguration(): Promise<DLightConfigurationSnapshot> {
		const gain = (await this.#readCode(DLIGHT_COMMAND.GET_GAIN, 4)) as DLightGain;
		const resolution = (await this.#readCode(DLIGHT_COMMAND.GET_RESOLUTION, 4)) as DLightResolution;
		const rate = (await this.#readCode(DLIGHT_COMMAND.GET_RATE, 5)) as DLightRate;
		const view = dlightPacketView(await this.#request(DLIGHT_COMMAND.GET_THRESHOLD), 8);
		const threshold = { high: view.getUint32(0, true), low: view.getUint32(4, true) };
		assertDLightThreshold(threshold);
		const interruptEnabled = (await this.#readCode(DLIGHT_COMMAND.GET_INTERRUPT_ENABLE, 1)) === 1;
		const reportMode = (await this.#readCode(DLIGHT_COMMAND.GET_REPORT_MODE, 1)) as DLightReportMode;
		return { gain, resolution, rate, threshold, interruptEnabled, reportMode };
	}

	async getLux(): Promise<number> {
		return dlightPacketView(await this.#request(DLIGHT_COMMAND.GET_LUX), 4).getUint32(0, true);
	}
	override async readSample(): Promise<number> {
		return this.getLux();
	}
	onDispatchEvent(packet: PacketBuffer) {
		return this.#onThresholdCrossed?.(dlightTriggerFromPacket(packet));
	}

	async readI2CRegister(
		address: number,
		register: number,
		length: number,
		registerAddressSize: 1 | 2 = 1,
	): Promise<Uint8Array> {
		const data = dlightI2CHeader(address, register, length, registerAddressSize);
		this.#assertPayloadCapacity(data.length, length + 1);
		const packet = await this.#request(DLIGHT_COMMAND.I2C_READ_REGISTER, data);
		if (packet.length === 10) assertDLightOperation(packet);
		const view = dlightPacketView(packet, length + 1);
		if (view.getUint8(0) !== 1) throw new Error("DLight I2C read operation failed.");
		return packet.slice(7, 7 + length);
	}
	async writeI2CRegister(
		address: number,
		register: number,
		data: Uint8Array,
		registerAddressSize: 1 | 2 = 1,
	): Promise<void> {
		if (!(data instanceof Uint8Array)) throw new TypeError("data must be a Uint8Array.");
		const header = dlightI2CHeader(address, register, data.length, registerAddressSize);
		this.#assertPayloadCapacity(header.length + data.length, 1);
		const payload = new Uint8Array(header.length + data.length);
		payload.set(header);
		payload.set(data, header.length);
		await this.#write(DLIGHT_COMMAND.I2C_WRITE_REGISTER, payload);
	}
	#assertPayloadCapacity(requestSize: number, responseSize: number): void {
		if (Math.max(requestSize, responseSize) > this.bus.maxPayloadSize)
			throw new RangeError("DLight I2C request exceeds transport payload capacity.");
	}

	override async setLedColors(index: number, num: number, colors: LedColor[]): Promise<void> {
		this.#assertLedRange(index, num);
		return super.setLedColors(index, num, colors);
	}
	override async getLedColors(index: number, num: number): Promise<LedColor[]> {
		this.#assertLedRange(index, num);
		return super.getLedColors(index, num);
	}
	#assertLedRange(index: number, num: number): void {
		if (index !== 0 || num !== 1) throw new RangeError("DLight has one LED; index must be 0 and num must be 1.");
	}

	async #request(command: number, data: Uint8Array = new Uint8Array(0)): Promise<Uint8Array> {
		const bus = this.bus;
		return bus.sendAndWait(this.id, command, data, data.length);
	}
	async #write(command: number, data: Uint8Array): Promise<void> {
		assertDLightOperation(await this.#request(command, data));
	}
	async #writeByte(command: number, value: number): Promise<void> {
		await this.#write(command, Uint8Array.of(value));
	}
	async #readCode(command: number, max: number): Promise<number> {
		const value = dlightPacketView(await this.#request(command), 1).getUint8(0);
		assertDLightInteger("DLight configuration response", value, 0, max);
		return value;
	}
}
export default M5ChainDLight;
