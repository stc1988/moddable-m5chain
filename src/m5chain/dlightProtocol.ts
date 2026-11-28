export const DLIGHT_COMMAND = Object.freeze({
	I2C_READ_REGISTER: 0x13,
	I2C_WRITE_REGISTER: 0x14,
	GET_LUX: 0x30,
	SET_INTERRUPT_ENABLE: 0x31,
	GET_INTERRUPT_ENABLE: 0x32,
	SET_THRESHOLD: 0x33,
	GET_THRESHOLD: 0x34,
	SET_GAIN: 0x35,
	GET_GAIN: 0x36,
	SET_RESOLUTION: 0x37,
	GET_RESOLUTION: 0x38,
	SET_RATE: 0x39,
	GET_RATE: 0x3a,
	REPORT_TRIGGER: 0xe0,
	SET_REPORT_MODE: 0xe1,
	GET_REPORT_MODE: 0xe2,
} as const);

export const DLIGHT_GAIN = Object.freeze({ X1: 0, X3: 1, X6: 2, X9: 3, X18: 4 } as const);
export const DLIGHT_RESOLUTION = Object.freeze({
	BITS_20_400MS: 0,
	BITS_19_200MS: 1,
	BITS_18_100MS: 2,
	BITS_17_50MS: 3,
	BITS_16_25MS: 4,
} as const);
export const DLIGHT_RATE = Object.freeze({ MS_25: 0, MS_50: 1, MS_100: 2, MS_500: 3, MS_1000: 4, MS_2000: 5 } as const);
export const DLIGHT_REPORT_MODE = Object.freeze({ DISABLED: 0, ENABLED: 1 } as const);
export const DLIGHT_TRIGGER = Object.freeze({
	LOW_THRESHOLD: 0,
	HIGH_THRESHOLD: 1,
	LOW_RELEASE: 2,
	HIGH_RELEASE: 3,
} as const);
export type DLightGain = (typeof DLIGHT_GAIN)[keyof typeof DLIGHT_GAIN];
export type DLightResolution = (typeof DLIGHT_RESOLUTION)[keyof typeof DLIGHT_RESOLUTION];
export type DLightRate = (typeof DLIGHT_RATE)[keyof typeof DLIGHT_RATE];
export type DLightReportMode = (typeof DLIGHT_REPORT_MODE)[keyof typeof DLIGHT_REPORT_MODE];
export type DLightTrigger = (typeof DLIGHT_TRIGGER)[keyof typeof DLIGHT_TRIGGER];
export type DLightThreshold = { low: number; high: number };

const CONVERSION_MS = Object.freeze([400, 200, 100, 50, 25]);
const RATE_MS = Object.freeze([25, 50, 100, 500, 1000, 2000]);

export function assertDLightInteger(name: string, value: number, min: number, max: number): void {
	if (!Number.isInteger(value) || value < min || value > max) {
		throw new RangeError(`${name} must be an integer between ${min} and ${max}.`);
	}
}

export function assertDLightThreshold(value: DLightThreshold): void {
	if (!value || typeof value !== "object") throw new TypeError("threshold must contain low and high lux values.");
	assertDLightInteger("threshold.low", value.low, 0, 2516580);
	assertDLightInteger("threshold.high", value.high, 0, 2516580);
	if (value.low >= value.high) throw new RangeError("threshold.low must be less than threshold.high.");
}

export function dlightTimingIsValid(resolution: DLightResolution, rate: DLightRate): boolean {
	assertDLightInteger("resolution", resolution, 0, 4);
	assertDLightInteger("rate", rate, 0, 5);
	return (RATE_MS[rate] as number) > (CONVERSION_MS[resolution] as number);
}

export function assertDLightTiming(resolution: DLightResolution, rate: DLightRate): void {
	if (!dlightTimingIsValid(resolution, rate)) {
		throw new RangeError("rate must be strictly longer than the resolution conversion time.");
	}
}

export function dlightPacketView(packet: Uint8Array, payloadSize: number): DataView {
	if (packet.length !== payloadSize + 9) throw new Error("DLight response has an invalid payload length.");
	return new DataView(packet.buffer, packet.byteOffset + 6, payloadSize);
}

export function assertDLightOperation(packet: Uint8Array): void {
	if (dlightPacketView(packet, 1).getUint8(0) !== 1) throw new Error("DLight operation failed.");
}

export function dlightTriggerFromPacket(packet: Uint8Array): DLightTrigger {
	const view = dlightPacketView(packet, 2);
	if (view.getUint8(1) !== 0x11) throw new Error("Unknown DLight report type.");
	const status = view.getUint8(0);
	// Only bit0-bit1 describe this report's transition.
	return (status & 3) as DLightTrigger;
}

export function dlightI2CHeader(
	address: number,
	register: number,
	length: number,
	registerAddressSize: 1 | 2,
): Uint8Array {
	assertDLightInteger("address", address, 0x08, 0x77);
	assertDLightInteger("registerAddressSize", registerAddressSize, 1, 2);
	assertDLightInteger("register", register, 0, registerAddressSize === 1 ? 0xff : 0xffff);
	assertDLightInteger("length", length, 1, 64);
	return Uint8Array.of(address, registerAddressSize, register & 0xff, register >> 8, length);
}
