import type {
	ChainBus,
	DeviceConfiguration,
	DeviceConfigurationSnapshot,
	DeviceConstructor,
	DeviceDisconnectHandler,
	DeviceFactoryOptions,
	DeviceMixin,
} from "types";

declare class M5ChainDevice {
	static readonly CMD: Readonly<{
		GET_UID: 0xf8;
		GET_BOOTLOADER_VERSION: 0xf9;
		GET_VERSION_DEVICE: 0xfa;
	}>;
	readonly kind: string;
	readonly known: boolean;
	constructor(bus: ChainBus, options: DeviceFactoryOptions);
	get bus(): ChainBus;
	get connected(): boolean;
	get id(): number;
	get type(): number;
	get uuid(): string | undefined;
	init(): Promise<void>;
	_markDisconnected(): void;
	onDisconnected: DeviceDisconnectHandler;
	configure(options?: DeviceConfiguration): Promise<void>;
	readConfiguration(): Promise<DeviceConfigurationSnapshot>;
	getUID(uidType?: number): Promise<string>;
	getBootloaderVersion(): Promise<number>;
	getFirmwareVersion(): Promise<number>;
}

declare function readSamplePacket(
	device: Pick<M5ChainDevice, "bus" | "id">,
	cmd: number,
	name: string,
): Promise<Uint8Array>;
declare function readCommand(
	device: Pick<M5ChainDevice, "bus" | "id">,
	cmd: number,
	operation: string,
	decode?: typeof readPacketUint16LE,
): Promise<number>;
declare function writeSetting(
	device: Pick<M5ChainDevice, "bus" | "id">,
	cmd: number,
	size: number,
	operation: string,
	failure?: string,
): Promise<void>;
declare function assertObjectOption(name: string, value: unknown): void;
declare function assertKnownConfigurationOptions(options: DeviceConfiguration, known: string[]): void;
declare function readPacketByte(packet: Uint8Array, offset: number, operation: string, packetKind?: string): number;
declare function packetPayloadView(packet: Uint8Array, payloadSize: number, operation: string): DataView;
declare function assertIntegerInRange(name: string, value: unknown, min: number, max: number): asserts value is number;
declare function readPacketUint16LE(packet: Uint8Array, offset: number, operation: string): number;
declare function readPacketInt8(packet: Uint8Array, offset: number, operation: string): number;
declare function readPacketInt16LE(packet: Uint8Array, offset: number, operation: string): number;
type FeatureMethods<T> = T extends DeviceMixin<infer TAdded, M5ChainDevice> ? TAdded : never;
type FeatureCommands<T> =
	T extends DeviceMixin<object, M5ChainDevice, infer TStatics>
		? TStatics extends { CMD: infer TCommands }
			? TCommands
			: object
		: never;
type IntersectFeatures<T> = (T extends unknown ? (value: T) => void : never) extends (value: infer TResult) => void
	? TResult
	: never;
declare function withDeviceFeatures<const TFeatures extends readonly DeviceMixin<object, M5ChainDevice>[]>(
	...features: TFeatures
): DeviceConstructor<M5ChainDevice & IntersectFeatures<FeatureMethods<TFeatures[number]>>> & {
	CMD: typeof M5ChainDevice.CMD & IntersectFeatures<FeatureCommands<TFeatures[number]>>;
};

export {
	assertIntegerInRange,
	assertKnownConfigurationOptions,
	assertObjectOption,
	M5ChainDevice,
	packetPayloadView,
	readCommand,
	readPacketByte,
	readPacketInt8,
	readPacketInt16LE,
	readPacketUint16LE,
	readSamplePacket,
	withDeviceFeatures,
	writeSetting,
};
