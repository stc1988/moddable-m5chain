import CanSample from "canSample";
import HasLed from "hasLed";
import {
	assertKnownConfigurationOptions,
	readCommand,
	readPacketByte,
	readSamplePacket,
	withDeviceFeatures,
	writeSetting,
} from "m5chainDevice";
import {
	assertPIRHoldSeconds,
	PIR_COMMAND,
	PIR_REPORT_MODE,
	PIR_STATUS,
	type PIRReportMode,
	type PIRStatus,
	pirReportModeFromValue,
	pirReportModeToValue,
	pirStatusFromEventPacket,
	pirStatusFromValue,
} from "pirProtocol";
import type { DeviceConfiguration, DeviceConfigurationSnapshot, PacketBuffer } from "types";

export { PIR_REPORT_MODE, PIR_STATUS, type PIRReportMode, type PIRStatus } from "pirProtocol";

export type PIRConfiguration = DeviceConfiguration & {
	reportMode?: PIRReportMode;
	holdSeconds?: number;
	saveToFlash?: boolean;
};

export type PIRConfigurationSnapshot = DeviceConfigurationSnapshot & {
	reportMode: PIRReportMode;
	holdSeconds: number;
};

export type PIRPresenceHandler = ((status: PIRStatus) => void | Promise<void>) | null;

class M5ChainPIR extends withDeviceFeatures(HasLed, CanSample<PIRStatus>()) {
	static readonly DEVICE_TYPE = 0x0009;
	override readonly kind = "pir" as const;
	static PIR_STATUS = PIR_STATUS;
	static PIR_REPORT_MODE = PIR_REPORT_MODE;
	static override CMD = Object.freeze({
		...super.CMD,
		...PIR_COMMAND,
	} as const);

	#onPresenceChanged: PIRPresenceHandler = null;

	set onPresenceChanged(fn: PIRPresenceHandler) {
		if (fn !== null && typeof fn !== "function") {
			throw new Error("onPresenceChanged must be a function or null");
		}
		this.#onPresenceChanged = fn;
	}

	get onPresenceChanged(): PIRPresenceHandler {
		return this.#onPresenceChanged;
	}

	override async configure(options: PIRConfiguration = {}): Promise<void> {
		assertKnownConfigurationOptions(options, ["reportMode", "holdSeconds", "saveToFlash"]);
		await super.configure(options);
		const { reportMode, holdSeconds } = options;
		const saveToFlash = options.saveToFlash ?? false;
		if (holdSeconds !== undefined) {
			assertPIRHoldSeconds(holdSeconds);
			if (typeof saveToFlash !== "boolean") throw new RangeError("saveToFlash must be a boolean.");
		} else if (options.saveToFlash !== undefined) {
			throw new RangeError("options.saveToFlash requires options.holdSeconds.");
		}
		if (reportMode !== undefined) await this.#setReportMode(reportMode);
		if (holdSeconds !== undefined) await this.#setHoldSeconds(holdSeconds, saveToFlash);
	}

	override async readConfiguration(): Promise<PIRConfigurationSnapshot> {
		return {
			...(await super.readConfiguration()),
			reportMode: await this.#getReportMode(),
			holdSeconds: await this.#getHoldSeconds(),
		};
	}

	override async readSample(): Promise<PIRStatus | undefined> {
		const packet = await readSamplePacket(this, M5ChainPIR.CMD.GET_STATUS, "PIR");
		return pirStatusFromValue(readPacketByte(packet, 6, "read PIR sample"));
	}

	async getPresenceStatus(): Promise<PIRStatus> {
		return pirStatusFromValue(await readCommand(this, M5ChainPIR.CMD.GET_STATUS, "get PIR presence status"));
	}

	async isPersonDetected(): Promise<boolean> {
		return (await this.getPresenceStatus()) === PIR_STATUS.PERSON_DETECTED;
	}

	onDispatchEvent(buffer: PacketBuffer) {
		return this.#onPresenceChanged?.(pirStatusFromEventPacket(buffer));
	}

	async #setReportMode(mode: PIRReportMode): Promise<void> {
		const bus = this.bus;
		bus.cmdBuffer[0] = pirReportModeToValue(mode);
		await writeSetting(this, M5ChainPIR.CMD.SET_REPORT_MODE, 1, "PIR report mode");
	}

	async #getReportMode(): Promise<PIRReportMode> {
		return pirReportModeFromValue(await readCommand(this, M5ChainPIR.CMD.GET_REPORT_MODE, "get PIR report mode"));
	}

	async #setHoldSeconds(holdSeconds: number, saveToFlash: boolean): Promise<void> {
		const bus = this.bus;
		bus.cmdBuffer[0] = holdSeconds;
		bus.cmdBuffer[1] = saveToFlash ? 1 : 0;
		await writeSetting(this, M5ChainPIR.CMD.SET_HOLD_SECONDS, 2, "PIR hold time");
	}

	#getHoldSeconds(): Promise<number> {
		return readCommand(this, M5ChainPIR.CMD.GET_HOLD_SECONDS, "get PIR hold time");
	}
}

export default M5ChainPIR;
