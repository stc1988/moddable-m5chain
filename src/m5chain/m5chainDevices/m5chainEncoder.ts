import CanSample from "canSample";
import HasKey from "hasKey";
import HasLed from "hasLed";
import {
	assertKnownConfigurationOptions,
	readCommand,
	readPacketInt16LE,
	readSamplePacket,
	withDeviceFeatures,
	writeSetting,
} from "m5chainDevice";
import type { KeyDeviceConfiguration, KeyDeviceConfigurationSnapshot } from "types";

export { KEY_EVENT, KEY_MODE, KEY_STATUS, type KeyEvent, type KeyMode, type KeyStatus } from "hasKey";

export const EncoderABDirection = Object.freeze({
	CLOCKWISE_INCREASE: 0,
	CLOCKWISE_DECREASE: 1,
} as const);
export type EncoderABDirection = (typeof EncoderABDirection)[keyof typeof EncoderABDirection];

export const SaveToFlash = Object.freeze({
	DISABLE: 0,
	ENABLE: 1,
} as const);
export type SaveToFlash = (typeof SaveToFlash)[keyof typeof SaveToFlash];

export type EncoderConfiguration = KeyDeviceConfiguration & {
	abDirection?: EncoderABDirection;
	saveToFlash?: SaveToFlash;
};

export type EncoderConfigurationSnapshot = KeyDeviceConfigurationSnapshot & {
	abDirection: EncoderABDirection;
};

function encoderABDirectionToValue(direction: EncoderABDirection): number {
	if (direction !== EncoderABDirection.CLOCKWISE_INCREASE && direction !== EncoderABDirection.CLOCKWISE_DECREASE) {
		throw new RangeError(`Unknown encoder AB direction: ${direction}`);
	}
	return direction;
}

function saveToFlashToValue(saveToFlash: SaveToFlash): number {
	if (saveToFlash !== SaveToFlash.DISABLE && saveToFlash !== SaveToFlash.ENABLE) {
		throw new RangeError(`Unknown save-to-flash value: ${saveToFlash}`);
	}
	return saveToFlash;
}

class M5ChainEncoder extends withDeviceFeatures(HasLed, HasKey, CanSample<number>()) {
	static readonly DEVICE_TYPE = 0x0001;
	override readonly kind = "encoder" as const;
	static override CMD = Object.freeze({
		...super.CMD,
		GET_VALUE: 0x10,
		GET_INC_VALUE: 0x11,
		RESET_VALUE: 0x13,
		RESET_INC_VALUE: 0x14,
		SET_AB_STATUS: 0x15,
		GET_AB_STATUS: 0x16,
	} as const);
	static ENCODER_AB_DIRECTION = EncoderABDirection;
	static SAVE_TO_FLASH = SaveToFlash;
	#lastValue: number | undefined;
	override async configure(options: EncoderConfiguration = {}): Promise<void> {
		assertKnownConfigurationOptions(options, ["key", "abDirection", "saveToFlash"]);
		await super.configure(options);
		if (options.abDirection !== undefined) {
			await this.#setEncoderABDirect(options.abDirection, options.saveToFlash ?? SaveToFlash.DISABLE);
		} else if (options.saveToFlash !== undefined) {
			throw new RangeError("options.saveToFlash requires options.abDirection.");
		}
	}

	override async readConfiguration(): Promise<EncoderConfigurationSnapshot> {
		return {
			...(await super.readConfiguration()),
			abDirection: await this.#getEncoderABDirect(),
		};
	}

	override async readSample(): Promise<number | undefined> {
		const packet = await readSamplePacket(this, M5ChainEncoder.CMD.GET_VALUE, "Encoder");
		const current = readPacketInt16LE(packet, 6, "read encoder sample");

		if (this.#lastValue === undefined) {
			this.#lastValue = current;
			return undefined;
		}

		const delta = current - this.#lastValue;
		if (delta === 0) return undefined;
		this.#lastValue = current;
		return delta;
	}

	getEncoderValue(): Promise<number> {
		return readCommand(this, M5ChainEncoder.CMD.GET_VALUE, "get encoder value", readPacketInt16LE);
	}

	getEncoderIncValue(): Promise<number> {
		return readCommand(this, M5ChainEncoder.CMD.GET_INC_VALUE, "get encoder increment value", readPacketInt16LE);
	}

	async resetEncoderValue(): Promise<void> {
		const result = await readCommand(this, M5ChainEncoder.CMD.RESET_VALUE, "reset encoder value");
		if (result !== 1) {
			throw new Error("resetEncoderValue failed.\n");
		}
	}

	async resetEncoderIncValue(): Promise<void> {
		const result = await readCommand(this, M5ChainEncoder.CMD.RESET_INC_VALUE, "reset encoder increment value");
		if (result !== 1) {
			throw new Error("resetEncoderIncValue failed.\n");
		}
	}
	async #setEncoderABDirect(direct: EncoderABDirection, saveToFlash: SaveToFlash = 0): Promise<void> {
		const cmdBuffer = this.bus.cmdBuffer;
		cmdBuffer[0] = encoderABDirectionToValue(direct);
		cmdBuffer[1] = saveToFlashToValue(saveToFlash);
		await writeSetting(this, M5ChainEncoder.CMD.SET_AB_STATUS, 2, "encoder AB direction");
	}

	async #getEncoderABDirect(): Promise<EncoderABDirection> {
		const direction = await readCommand(this, M5ChainEncoder.CMD.GET_AB_STATUS, "get encoder AB direction");
		switch (direction) {
			case 0:
				return EncoderABDirection.CLOCKWISE_INCREASE;
			case 1:
				return EncoderABDirection.CLOCKWISE_DECREASE;
			default:
				throw new Error(`Unknown encoder AB direction: ${direction}`);
		}
	}
}

export default M5ChainEncoder;
