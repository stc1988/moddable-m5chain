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
import {
	assertMICThreshold,
	assertMICTriggerInterval,
	MIC_COMMAND,
	MIC_REPORT_MODE,
	MIC_TRIGGER,
	type MICReportMode,
	type MICTrigger,
	micReportModeFromValue,
	micReportModeToValue,
	micTriggerFromEventPacket,
} from "micProtocol";
import type { DeviceConfiguration, DeviceConfigurationSnapshot, PacketBuffer } from "types";

export { MIC_REPORT_MODE, MIC_TRIGGER, type MICReportMode, type MICTrigger } from "micProtocol";

export type MICConfiguration = DeviceConfiguration & {
	threshold?: number;
	reportMode?: MICReportMode;
	triggerIntervalMs?: number;
	saveToFlash?: boolean;
};

export type MICConfigurationSnapshot = DeviceConfigurationSnapshot & {
	threshold: number;
	reportMode: MICReportMode;
	triggerIntervalMs: number;
};

export type MICThresholdHandler = ((trigger: MICTrigger) => void | Promise<void>) | null;

class M5ChainMIC extends withDeviceFeatures(HasLed, CanSample<number>()) {
	static readonly DEVICE_TYPE = 0x000a;
	override readonly kind = "mic" as const;
	static MIC_REPORT_MODE = MIC_REPORT_MODE;
	static MIC_TRIGGER = MIC_TRIGGER;
	static override CMD = Object.freeze({
		...super.CMD,
		...MIC_COMMAND,
	} as const);

	#onThresholdCrossed: MICThresholdHandler = null;

	set onThresholdCrossed(fn: MICThresholdHandler) {
		if (fn !== null && typeof fn !== "function") {
			throw new Error("onThresholdCrossed must be a function or null");
		}
		this.#onThresholdCrossed = fn;
	}

	get onThresholdCrossed(): MICThresholdHandler {
		return this.#onThresholdCrossed;
	}

	override async configure(options: MICConfiguration = {}): Promise<void> {
		assertKnownConfigurationOptions(options, ["threshold", "reportMode", "triggerIntervalMs", "saveToFlash"]);
		await super.configure(options);

		const saveToFlash = options.saveToFlash ?? false;
		if (saveToFlash !== true && saveToFlash !== false) {
			throw new RangeError("saveToFlash must be a boolean.");
		}
		if (options.threshold !== undefined) {
			assertMICThreshold(options.threshold);
		}
		if (options.reportMode !== undefined) {
			micReportModeToValue(options.reportMode);
		}
		if (options.triggerIntervalMs !== undefined) {
			assertMICTriggerInterval(options.triggerIntervalMs);
		}
		if (options.saveToFlash !== undefined && options.threshold === undefined) {
			throw new RangeError("options.saveToFlash requires options.threshold.");
		}

		if (options.threshold !== undefined) {
			await this.#setThreshold(options.threshold, saveToFlash);
		}
		if (options.reportMode !== undefined) {
			await this.#setReportMode(options.reportMode);
		}
		if (options.triggerIntervalMs !== undefined) {
			await this.#setTriggerInterval(options.triggerIntervalMs);
		}
	}

	override async readConfiguration(): Promise<MICConfigurationSnapshot> {
		return {
			...(await super.readConfiguration()),
			threshold: await this.#getThreshold(),
			reportMode: await this.#getReportMode(),
			triggerIntervalMs: await this.#getTriggerInterval(),
		};
	}

	override async readSample(): Promise<number | undefined> {
		const packet = await readSamplePacket(this, M5ChainMIC.CMD.GET_12ADC, "MIC");
		return readPacketUint16LE(packet, 6, "read MIC sample");
	}

	getMic12Adc(): Promise<number> {
		return readCommand(this, M5ChainMIC.CMD.GET_12ADC, "get 12-bit MIC ADC", readPacketUint16LE);
	}

	getMic8Adc(): Promise<number> {
		return readCommand(this, M5ChainMIC.CMD.GET_8ADC, "get 8-bit MIC ADC");
	}

	onDispatchEvent(buffer: PacketBuffer) {
		return this.#onThresholdCrossed?.(micTriggerFromEventPacket(buffer));
	}

	async #setThreshold(threshold: number, saveToFlash: boolean): Promise<void> {
		const bus = this.bus;
		bus.cmdBuffer[0] = threshold & 0xff;
		bus.cmdBuffer[1] = threshold >> 8;
		bus.cmdBuffer[2] = saveToFlash ? 1 : 0;
		await writeSetting(this, M5ChainMIC.CMD.SET_THRESHOLD, 3, "MIC threshold");
	}

	#getThreshold(): Promise<number> {
		return readCommand(this, M5ChainMIC.CMD.GET_THRESHOLD, "get MIC threshold", readPacketUint16LE);
	}

	async #setReportMode(mode: MICReportMode): Promise<void> {
		const bus = this.bus;
		bus.cmdBuffer[0] = micReportModeToValue(mode);
		await writeSetting(this, M5ChainMIC.CMD.SET_REPORT_MODE, 1, "MIC report mode");
	}

	async #getReportMode(): Promise<MICReportMode> {
		return micReportModeFromValue(await readCommand(this, M5ChainMIC.CMD.GET_REPORT_MODE, "get MIC report mode"));
	}

	async #setTriggerInterval(triggerIntervalMs: number): Promise<void> {
		const bus = this.bus;
		bus.cmdBuffer[0] = triggerIntervalMs & 0xff;
		bus.cmdBuffer[1] = triggerIntervalMs >> 8;
		await writeSetting(this, M5ChainMIC.CMD.SET_TRIGGER_INTERVAL, 2, "MIC trigger interval");
	}

	#getTriggerInterval(): Promise<number> {
		return readCommand(this, M5ChainMIC.CMD.GET_TRIGGER_INTERVAL, "get MIC trigger interval", readPacketUint16LE);
	}
}

export default M5ChainMIC;
