# M5Chain API and lifecycle

[Quick start](../README.md#quick-start) · [Device guides](devices/README.md) · [Shared features](features/README.md)

## M5Chain

- `new M5Chain({ deviceClasses, port = 1, transmit, receive, transport, debug = false, pollingInterval = 30, connectionCheckInterval = 1000 })`
  - `pollingInterval` and `connectionCheckInterval` must be non-negative finite numbers.
  - `port` selects the hardware UART. Separate instances can use separate ports concurrently.
  - `transport` is an optional `M5ChainTransport` stream pair for simulation or custom I/O; it is mutually exclusive
    with `port`, `transmit`, and `receive`.
- `await m5chain.start()` scans the chain and rejects if enumeration fails; no connected chain is a successful empty scan
- `await m5chain.stop()` stops polling, disconnects current device instances, and allows a later `start()`
- `await m5chain.close()` stops the chain and closes UART permanently
- `m5chain.closed`
- `m5chain.devices` read-only snapshot of the current device array

## Common Device API (`M5ChainDevice`)

- `device.id`
- `device.kind` human-readable device type (`encoder`, `angle`, `key`, `joystick`, `tof`, `chainbus`, `switch`, `pir`, `mic`, `buzzer`, `mono`, `rgb`, `env`, `imu`, `dlight`, or `unknown`)
- `device.type` numeric device type ID used by the M5Chain protocol
- `device.known` (`false` for device types not registered in this instance's `deviceClasses`, including unsupported types)
- `device.connected`
- `device.uuid` (`undefined` until `init()` completes)
- `await device.configure(options)` applies device and feature settings
- `await device.readConfiguration()` reads current device and feature settings from the chain device
- `await device.getUID(uidType = 1)` (`uidType: 0 | 1`)
- `await device.getBootloaderVersion()`
- `await device.getFirmwareVersion()`

Built-in devices check locally verifiable settings before sending configuration commands. For example,
`pir.configure({ reportMode: 1, holdSeconds: 256 })` rejects without changing the report mode.
Commands run in sequence. If a later command fails on the device, earlier changes are not rolled back.

Unknown device types remain in the device list as `M5ChainUnknownDevice`. They expose the common device API, allowing
applications to keep using recognized devices on the same chain and to report unsupported type IDs.

`M5Chain` derives its connected-device union from the classes passed in `deviceClasses`, plus `UnknownDevice`. The
`RegisteredM5ChainDevice`, `M5ChainDeviceClass`, `M5ChainDeviceLike`, and generic `M5ChainOptions` types are exported from
`m5chain`. These application-facing types omit bus transport, initialization, event dispatch, and polling hooks used by
device implementations. The `m5chainDevices` all-device aggregate also exports its inferred `M5ChainDevice` union.

## Shared features

See [LED](features/has-led.md), [key](features/has-key.md), and [sampling](features/can-sample.md) APIs.
The [device index](devices/README.md) lists which devices support each feature.

## Events

### `m5chain.onDeviceListChanged = (devices) => {}`

- Called after the initial scan completes in `start()`
- Called again after re-scan when the chain sends `ENUM_PLEASE` or connection monitoring detects a topology change
- Also called when polling removes a failed device, and with an empty list when an active chain stops
- `devices` is the current connected device list

### `device.onDisconnected = () => {}`

- Called before a disconnected device instance is removed or replaced during re-scan
- Works for devices without `onSample`, such as Key, through connection monitoring
- The disconnected instance has `device.connected === false` and can no longer access the bus
- Set to `null` to remove the handler

### `m5chain.onError = (error, context) => {}`

Reports scan failures, device initialization failures, transport failures, synchronous exceptions, and rejected
promises from application callbacks. `context.source` identifies the failure kind; device-specific failures also
provide `context.device`.

An initial scan protocol failure also rejects `start()` so application startup can fail explicitly. A heartbeat timeout
with no connected chain remains a successful scan with an empty device list. Background re-scan failures are reported
through `onError` without stopping connection monitoring.

### `device.onKeyEvent = (keyEvent) => {}`

See [HasKey](features/has-key.md) for active reporting, event constants, and handler examples.

### `device.onSample = (sample) => {}`

See [CanSample](features/can-sample.md) for polling, cached values, sample types, and asynchronous handlers.

### `pir.onPresenceChanged = (status) => {}`

Available on Chain PIR. When PIR report mode is enabled, the device sends a change-driven event with
`PIR_STATUS.NO_PERSON` or `PIR_STATUS.PERSON_DETECTED`. See the [PIR API](devices/pir.md).

### `switchDevice.onSwitchChanged = (status) => {}`

Available on Chain Switch. When automatic report mode is enabled, the device sends a change-driven event with
`SWITCH_STATUS.CLOSED` or `SWITCH_STATUS.OPEN`. See the [Switch API](devices/switch.md).

### `imu.onWarning = (warning) => {}`

Available on Chain IMU. Reports acceleration and angular velocity motion states and temperature threshold
transitions when reporting is enabled. See the [IMU API](devices/imu.md).

### `env.onWarning = (warning) => {}`

Available on Chain ENV. Reports the last threshold transition codes for temperature, humidity, pressure,
and altitude when their reporting bits are enabled. See the [ENV API](devices/env.md).

### `mic.onThresholdCrossed = (trigger) => {}`

Available on Chain MIC. When automatic report mode is enabled, the device reports rising and falling crossings as
`MIC_TRIGGER.HIGH_THRESHOLD` or `MIC_TRIGGER.LOW_THRESHOLD`. See the [MIC API](devices/mic.md).

### `dlight.onThresholdCrossed = (trigger) => {}`

Available on Chain DLight. Reports low/high threshold entry and release when interrupt measurement and reporting
are enabled. Samples are integer lux values. See the [DLight API](devices/dlight.md) for timing and measurement-mode constraints.

### Sample-read failures

Polling failures are tracked per device. A device is removed from the current list after three consecutive sample-read
failures without disconnecting other responsive devices.

## Register all supported devices

When using the all-device manifest, import `M5CHAIN_DEVICE_CLASSES` from `m5chainDevices` and pass it as
`deviceClasses`. The registry is copied at construction; duplicate type IDs are rejected.
