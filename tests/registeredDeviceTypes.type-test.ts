import CanSample from "canSample";
import HasKey from "hasKey";
import HasLed, { type HasLedMethods } from "hasLed";
import { withDeviceFeatures } from "m5chainDevice";
import type { M5ChainDevice } from "m5chainDevices";
import type {
	M5ChainDeviceClass,
	M5ChainRuntimeDevice,
	M5ChainRuntimeHooks,
	M5ChainTransport,
	RegisteredM5ChainDevice,
	SampleHandler,
} from "types";

type Equal<TLeft, TRight> = (<T>() => T extends TLeft ? 1 : 2) extends <T>() => T extends TRight ? 1 : 2 ? true : false;
type Expect<T extends true> = T;

type LedDevice = Exclude<M5ChainDevice, { kind: "unknown" | "mono" | "rgb" }>;
type _LedMethodsMatch = Expect<LedDevice extends HasLedMethods ? true : false>;

type HostChainModule = typeof import("../src/m5chain/m5chain");
type ModChainModule = typeof import("../src/m5chain/typings/m5chain");
type _ChainExportsMatch = Expect<Equal<keyof HostChainModule, keyof ModChainModule>>;
type _ChainStaticMembersMatch = Expect<Equal<keyof HostChainModule["default"], keyof ModChainModule["default"]>>;
type _ChainCommandsMatch = Expect<Equal<HostChainModule["default"]["CMD"], ModChainModule["default"]["CMD"]>>;
type HostChain = import("../src/m5chain/m5chain").default<readonly []>;
type ModChain = import("../src/m5chain/typings/m5chain").default<readonly []>;
type _ChainPublicSurfaceMatches = Expect<
	Equal<Pick<HostChain, Exclude<keyof HostChain, "_notifyPollingStateChanged">>, Pick<ModChain, keyof ModChain>>
>;
type HostChainOptions = import("../src/m5chain/m5chain").M5ChainOptions<readonly []>;
type ModChainOptions = import("../src/m5chain/typings/m5chain").M5ChainOptions<readonly []>;
type _ChainOptionsMatch = Expect<Equal<HostChainOptions, ModChainOptions>>;
type RegisteredClasses = readonly [typeof import("m5chainEncoder").default, typeof import("m5chainAngle").default];
type HostRegisteredChain = import("../src/m5chain/m5chain").default<RegisteredClasses>;
type ModRegisteredChain = import("../src/m5chain/typings/m5chain").default<RegisteredClasses>;
type _RegisteredChainPublicSurfaceMatches = Expect<
	Equal<
		Pick<HostRegisteredChain, Exclude<keyof HostRegisteredChain, "_notifyPollingStateChanged">>,
		Pick<ModRegisteredChain, keyof ModRegisteredChain>
	>
>;

type HostDeviceModule = typeof import("../src/m5chain/m5chainDevices/m5chainDevice");
type ModDeviceModule = typeof import("../src/m5chain/typings/m5chainDevice");
type _DeviceExportsMatch = Expect<Equal<keyof HostDeviceModule, keyof ModDeviceModule>>;
type _DeviceCommandsMatch = Expect<
	Equal<HostDeviceModule["M5ChainDevice"]["CMD"], ModDeviceModule["M5ChainDevice"]["CMD"]>
>;
type DeviceHelpers = Exclude<keyof HostDeviceModule, "M5ChainDevice" | "withDeviceFeatures">;
type _DeviceHelperSignaturesMatch = Expect<
	Equal<Pick<HostDeviceModule, DeviceHelpers>, Pick<ModDeviceModule, DeviceHelpers>>
>;
type HostDevice = InstanceType<HostDeviceModule["M5ChainDevice"]>;
type ModDevice = InstanceType<ModDeviceModule["M5ChainDevice"]>;
type _DevicePublicSurfaceMatches = Expect<Equal<Pick<HostDevice, keyof HostDevice>, Pick<ModDevice, keyof ModDevice>>>;

type SampleHandlerResult = ReturnType<Exclude<SampleHandler<number>, null>>;
type _SampleHandlerReturnsVoidOrPromise = Expect<Equal<SampleHandlerResult, void | Promise<void>>>;

declare const transport: M5ChainTransport;
transport.readable.getReader().releaseLock();
transport.writable.getWriter().releaseLock();

declare const sampleHooks: M5ChainRuntimeHooks<number>;

if (sampleHooks.readSample && sampleHooks.dispatchOnSample) {
	const sample = await sampleHooks.readSample();
	if (sample !== undefined) {
		sampleHooks.dispatchOnSample(sample);
	}

	// @ts-expect-error The runtime hook owns its sample type; callers cannot replace it.
	await sampleHooks.readSample<string>();
	// @ts-expect-error A number sample hook cannot dispatch another sample type.
	sampleHooks.dispatchOnSample("invalid");
}

interface TestDevice extends M5ChainRuntimeDevice {
	readonly kind: "test";
	readonly known: boolean;
}

declare const TestDevice: M5ChainDeviceClass<TestDevice>;
declare const device: RegisteredM5ChainDevice<readonly [typeof TestDevice]>;

if (device.known) {
	const knownKind: "test" = device.kind;
	void knownKind;
} else {
	const unknownKind: "unknown" = device.kind;
	void unknownKind;
}

declare class IncompleteDevice {
	static readonly DEVICE_TYPE: 2;
	readonly kind: "incomplete";
}

// @ts-expect-error Registered device classes must implement the runtime device contract.
type _IncompleteDeviceRegistry = RegisteredM5ChainDevice<readonly [typeof IncompleteDevice]>;

import M5ChainAngle from "m5chainAngle";
import M5ChainChainBus, { type ChainBusGPIOMode } from "m5chainChainBus";
import M5ChainEncoder from "m5chainEncoder";
import M5ChainMIC, { MIC_REPORT_MODE, type MICTrigger } from "m5chainMIC";
import M5ChainSwitch, { SWITCH_DIRECTION, SWITCH_REPORT_MODE } from "m5chainSwitch";
import M5Chain from "m5chain";

const chain = new M5Chain({ deviceClasses: [M5ChainAngle, M5ChainEncoder], transport });
// @ts-expect-error Custom transport and UART pins are mutually exclusive.
new M5Chain({ deviceClasses: [], transport, transmit: 1 });
new M5Chain({ deviceClasses: [], port: 2 });
// @ts-expect-error Custom transport and UART port are mutually exclusive.
new M5Chain({ deviceClasses: [], transport, port: 2 });
// @ts-expect-error Device IDs are fixed.
M5ChainEncoder.DEVICE_TYPE = 2;
type _EncoderIdIsLiteral = Expect<Equal<typeof M5ChainEncoder.DEVICE_TYPE, 1>>;
for (const device of chain.devices) {
	// @ts-expect-error Applications cannot access the runtime bus through discovered devices.
	device.bus;
	// @ts-expect-error Sample reads belong to the internal polling loop.
	device.readSample();
	// @ts-expect-error Device disconnection is owned by the runtime.
	device._markDisconnected();
	if (device.kind === "angle") {
		await device.configure({ rotationDirection: 0 });
		// @ts-expect-error Angle has no key settings.
		await device.configure({ key: { mode: 1 } });
	}
	if (device.kind === "encoder") {
		await device.configure({ key: { mode: 1 } });
	}
}
const chainBusChain = new M5Chain({ deviceClasses: [M5ChainChainBus], transport });
for (const device of chainBusChain.devices) {
	if (device.kind === "chainbus") {
		await device.i2c.configure({ frequency: 400_000 });
		await device.gpio1.configure({ mode: "interrupt", edge: "both" });
		const mode: ChainBusGPIOMode = await device.gpio1.readMode();
		void mode;
		device.gpio2.onInterrupt = async (edge) => {
			const typedEdge: "rising" | "falling" = edge;
			void typedEdge;
		};
		// @ts-expect-error Unsupported I2C speed.
		await device.i2c.configure({ frequency: 1_000_000 });
		// @ts-expect-error Analog mode has no pull option.
		await device.gpio1.configure({ mode: "analog", pull: "up" });
	}
}
const switchChain = new M5Chain({ deviceClasses: [M5ChainSwitch], transport });
for (const device of switchChain.devices) {
	if (device.kind === "switch") {
		await device.configure({
			direction: SWITCH_DIRECTION.DOWN_TO_UP_INCREASES,
			thresholds: { open: 3967, close: 80 },
			reportMode: SWITCH_REPORT_MODE.ENABLED,
		});
		const sample: number | undefined = device.sample();
		void sample;
		// @ts-expect-error Switch thresholds require both open and close values.
		await device.configure({ thresholds: { open: 3967 } });
	}
}
const micChain = new M5Chain({ deviceClasses: [M5ChainMIC], transport });
for (const device of micChain.devices) {
	if (device.kind === "mic") {
		await device.configure({ threshold: 2048, reportMode: MIC_REPORT_MODE.ENABLED, triggerIntervalMs: 500 });
		const sample: number | undefined = device.sample();
		void sample;
		device.onThresholdCrossed = (trigger) => {
			const typedTrigger: MICTrigger = trigger;
			void typedTrigger;
		};
		// @ts-expect-error MIC thresholds are numeric 12-bit values.
		await device.configure({ threshold: { low: 100, high: 200 } });
	}
}
const SampleDevice = withDeviceFeatures(HasLed, CanSample<number>());
declare const sampled: InstanceType<typeof SampleDevice>;
const latest: number | undefined = sampled.sample();
void latest;
await sampled.setLedColor(1, 2, 3);
// @ts-expect-error Composition must preserve the sample type.
sampled.dispatchOnSample("wrong");
// @ts-expect-error No key feature was composed.
sampled.isKeyPressed();

type _BaseCommandIsLiteral = Expect<Equal<typeof SampleDevice.CMD.GET_UID, 0xf8>>;
type _LedCommandIsNumber = Expect<Equal<typeof SampleDevice.CMD.RGB.SET_RGB_VALUE, number>>;
// @ts-expect-error Composition must reject commands from absent features.
SampleDevice.CMD.KEY;
// @ts-expect-error Command values cannot accept strings.
SampleDevice.CMD.RGB.SET_RGB_VALUE = "invalid";
// @ts-expect-error Unknown commands must not silently become any.
SampleDevice.CMD.RGB.UNKNOWN_COMMAND;

const KeyAndLedDevice = withDeviceFeatures(HasKey, HasLed);
type _KeyCommandIsNumber = Expect<Equal<typeof KeyAndLedDevice.CMD.KEY.GET_STATUS, number>>;
type _CombinedLedCommandIsNumber = Expect<Equal<typeof KeyAndLedDevice.CMD.RGB.GET_RGB_VALUE, number>>;
const BaseDevice = withDeviceFeatures();
type _EmptyCompositionKeepsBaseCommands = Expect<Equal<typeof BaseDevice.CMD.GET_UID, 0xf8>>;

import M5ChainENV, { ENV_RATE, type ENVSample, type ENVWarning } from "m5chainENV";
import M5ChainIMU, { IMU_ACCEL_RANGE, IMU_GYRO_ODR, type IMUSample, type IMUWarning } from "m5chainIMU";

const imuChain = new M5Chain({ deviceClasses: [M5ChainIMU], transport });
for (const device of imuChain.devices) {
	if (device.kind === "imu") {
		await device.configure({ accelRange: IMU_ACCEL_RANGE.G_4, gyroODR: IMU_GYRO_ODR.HZ_104 });
		device.onSample = (sample) => {
			const value: IMUSample = sample;
			void value;
		};
		device.onWarning = (warning) => {
			const value: IMUWarning = warning;
			void value;
		};
		const sample: IMUSample | undefined = device.sample();
		void sample;
		// @ts-expect-error IMU has no key reporting.
		device.onKeyEvent = null;
		// @ts-expect-error Gyroscope range codes are not contiguous.
		await device.configure({ gyroRange: 3 });
		// @ts-expect-error 1.6 Hz is accelerometer-only.
		await device.configure({ gyroODR: 11 });
		// @ts-expect-error Motion thresholds require both channels.
		await device.configure({ motionThreshold: { accel: 50 } });
	}
}

const envChain = new M5Chain({ deviceClasses: [M5ChainENV], transport });
for (const device of envChain.devices) {
	if (device.kind === "env") {
		await device.configure({ temperatureRate: ENV_RATE.HZ_4, seaLevelPressure: 1013.3 });
		device.onSample = (sample) => {
			const value: ENVSample = sample;
			void value;
		};
		device.onWarning = (warning) => {
			const value: ENVWarning = warning;
			void value;
		};
		const sample: ENVSample | undefined = device.sample();
		void sample;
		// @ts-expect-error ENV has no key reporting.
		device.onKeyEvent = null;
		// @ts-expect-error ENV rates must be supported codes.
		await device.configure({ temperatureRate: 16 });
		// @ts-expect-error Thresholds require both limits.
		await device.configure({ humidityThreshold: { low: 20 } });
	}
}

import M5ChainDLight, { DLIGHT_GAIN, DLIGHT_RATE, DLIGHT_RESOLUTION, type DLightTrigger } from "m5chainDLight";

const dlightChain = new M5Chain({ deviceClasses: [M5ChainDLight], transport });
for (const device of dlightChain.devices) {
	if (device.kind === "dlight") {
		await device.configure({
			gain: DLIGHT_GAIN.X3,
			resolution: DLIGHT_RESOLUTION.BITS_18_100MS,
			rate: DLIGHT_RATE.MS_500,
			threshold: { low: 100, high: 2000 },
			interruptEnabled: true,
			reportMode: 1,
		});
		device.onSample = (sample) => {
			const value: number = sample;
			void value;
		};
		device.onThresholdCrossed = async (trigger) => {
			const value: DLightTrigger = trigger;
			void value;
		};
		const sample: number | undefined = device.sample();
		const lux: number = await device.getLux();
		const configuration = await device.readConfiguration();
		const enabled: boolean = configuration.interruptEnabled;
		void [sample, lux, enabled];
		await device.readI2CRegister(0x53, 0x06, 1);
		// @ts-expect-error DLight has no key feature.
		device.onKeyEvent = null;
		// @ts-expect-error Gains are supported protocol codes.
		await device.configure({ gain: 5 });
		// @ts-expect-error Rates are supported protocol codes.
		await device.configure({ rate: 6 });
		// @ts-expect-error Thresholds require both limits.
		await device.configure({ threshold: { low: 100 } });
		// @ts-expect-error Sensor settings do not support persistence.
		await device.configure({ saveToFlash: true });
		// @ts-expect-error Interrupt enable is a boolean.
		await device.configure({ interruptEnabled: 1 });
	}
}
