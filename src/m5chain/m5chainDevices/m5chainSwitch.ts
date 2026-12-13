import CanSample from "canSample";
import HasLed from "hasLed";
import {
	assertKnownConfigurationOptions,
	assertObjectOption,
	readCommand,
	readPacketUint16LE,
	readSamplePacket,
	withDeviceFeatures,
	writeSetting,
} from "m5chainDevice";
import {
	assertSwitchThresholds,
	SWITCH_COMMAND,
	SWITCH_DIRECTION,
	SWITCH_REPORT_MODE,
	SWITCH_STATUS,
	type SwitchDirection,
	type SwitchReportMode,
	type SwitchStatus,
	switchDirectionFromValue,
	switchDirectionToValue,
	switchReportModeFromValue,
	switchReportModeToValue,
	switchStatusFromEventPacket,
	switchStatusFromValue,
} from "switchProtocol";
import type { DeviceConfiguration, DeviceConfigurationSnapshot, PacketBuffer } from "types";

export {
	SWITCH_DIRECTION,
	SWITCH_REPORT_MODE,
	SWITCH_STATUS,
	type SwitchDirection,
	type SwitchReportMode,
	type SwitchStatus,
} from "switchProtocol";

export type SwitchThresholds = {
	open: number;
	close: number;
};

export type SwitchConfiguration = DeviceConfiguration & {
	direction?: SwitchDirection;
	thresholds?: SwitchThresholds;
	reportMode?: SwitchReportMode;
	saveToFlash?: boolean;
};

export type SwitchConfigurationSnapshot = DeviceConfigurationSnapshot & {
	direction: SwitchDirection;
	thresholds: SwitchThresholds;
	reportMode: SwitchReportMode;
};

export type SwitchChangeHandler = ((status: SwitchStatus) => void | Promise<void>) | null;

class M5ChainSwitch extends withDeviceFeatures(HasLed, CanSample<number>()) {
	static readonly DEVICE_TYPE = 0x0007;
	override readonly kind = "switch" as const;
	static SWITCH_DIRECTION = SWITCH_DIRECTION;
	static SWITCH_REPORT_MODE = SWITCH_REPORT_MODE;
	static SWITCH_STATUS = SWITCH_STATUS;
	static override CMD = Object.freeze({
		...super.CMD,
		...SWITCH_COMMAND,
	} as const);

	#onSwitchChanged: SwitchChangeHandler = null;

	set onSwitchChanged(fn: SwitchChangeHandler) {
		if (fn !== null && typeof fn !== "function") {
			throw new Error("onSwitchChanged must be a function or null");
		}
		this.#onSwitchChanged = fn;
	}

	get onSwitchChanged(): SwitchChangeHandler {
		return this.#onSwitchChanged;
	}

	override async configure(options: SwitchConfiguration = {}): Promise<void> {
		assertKnownConfigurationOptions(options, ["direction", "thresholds", "reportMode", "saveToFlash"]);
		await super.configure(options);
		const saveToFlash = options.saveToFlash ?? false;
		if (saveToFlash !== true && saveToFlash !== false) {
			throw new RangeError("saveToFlash must be a boolean.");
		}
		if (options.direction !== undefined) {
			switchDirectionToValue(options.direction);
		}
		if (options.thresholds !== undefined) {
			assertObjectOption("options.thresholds", options.thresholds);
			assertSwitchThresholds(options.thresholds.open, options.thresholds.close);
		}
		if (options.reportMode !== undefined) {
			switchReportModeToValue(options.reportMode);
		}
		if (options.saveToFlash !== undefined && options.direction === undefined && options.thresholds === undefined) {
			throw new RangeError("options.saveToFlash requires options.direction or options.thresholds.");
		}

		if (options.direction !== undefined) {
			await this.#setDirection(options.direction, saveToFlash);
		}
		if (options.thresholds !== undefined) {
			await this.#setThresholds(options.thresholds, saveToFlash);
		}
		if (options.reportMode !== undefined) {
			await this.#setReportMode(options.reportMode);
		}
	}

	override async readConfiguration(): Promise<SwitchConfigurationSnapshot> {
		return {
			...(await super.readConfiguration()),
			direction: await this.#getDirection(),
			thresholds: await this.#getThresholds(),
			reportMode: await this.#getReportMode(),
		};
	}

	override async readSample(): Promise<number | undefined> {
		const packet = await readSamplePacket(this, M5ChainSwitch.CMD.GET_12ADC, "Switch");
		return readPacketUint16LE(packet, 6, "read switch sample");
	}

	getSwitch12Adc(): Promise<number> {
		return readCommand(this, M5ChainSwitch.CMD.GET_12ADC, "get 12-bit switch ADC", readPacketUint16LE);
	}

	getSwitch8Adc(): Promise<number> {
		return readCommand(this, M5ChainSwitch.CMD.GET_8ADC, "get 8-bit switch ADC");
	}

	async getSwitchStatus(): Promise<SwitchStatus> {
		return switchStatusFromValue(await readCommand(this, M5ChainSwitch.CMD.GET_STATUS, "get switch status"));
	}

	async isOpen(): Promise<boolean> {
		return (await this.getSwitchStatus()) === SWITCH_STATUS.OPEN;
	}

	onDispatchEvent(buffer: PacketBuffer) {
		return this.#onSwitchChanged?.(switchStatusFromEventPacket(buffer));
	}

	async #setDirection(direction: SwitchDirection, saveToFlash: boolean): Promise<void> {
		const bus = this.bus;
		bus.cmdBuffer[0] = switchDirectionToValue(direction);
		bus.cmdBuffer[1] = saveToFlash ? 1 : 0;
		await writeSetting(this, M5ChainSwitch.CMD.SET_DIRECTION, 2, "switch direction");
	}

	async #getDirection(): Promise<SwitchDirection> {
		return switchDirectionFromValue(await readCommand(this, M5ChainSwitch.CMD.GET_DIRECTION, "get switch direction"));
	}

	async #setThresholds(thresholds: SwitchThresholds, saveToFlash: boolean): Promise<void> {
		assertSwitchThresholds(thresholds.open, thresholds.close);
		const bus = this.bus;
		bus.cmdBuffer[0] = thresholds.open & 0xff;
		bus.cmdBuffer[1] = thresholds.open >> 8;
		bus.cmdBuffer[2] = thresholds.close & 0xff;
		bus.cmdBuffer[3] = thresholds.close >> 8;
		bus.cmdBuffer[4] = saveToFlash ? 1 : 0;
		await writeSetting(this, M5ChainSwitch.CMD.SET_THRESHOLDS, 5, "switch thresholds");
	}

	async #getThresholds(): Promise<SwitchThresholds> {
		const bus = this.bus;
		const packet = await bus.sendAndWait(this.id, M5ChainSwitch.CMD.GET_THRESHOLDS, bus.cmdBuffer, 0);
		return {
			open: readPacketUint16LE(packet, 6, "get switch open threshold"),
			close: readPacketUint16LE(packet, 8, "get switch close threshold"),
		};
	}

	async #setReportMode(mode: SwitchReportMode): Promise<void> {
		const bus = this.bus;
		bus.cmdBuffer[0] = switchReportModeToValue(mode);
		await writeSetting(this, M5ChainSwitch.CMD.SET_REPORT_MODE, 1, "switch report mode");
	}

	async #getReportMode(): Promise<SwitchReportMode> {
		return switchReportModeFromValue(
			await readCommand(this, M5ChainSwitch.CMD.GET_REPORT_MODE, "get switch report mode"),
		);
	}
}

export default M5ChainSwitch;
