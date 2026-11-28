# DLight API

M5Stack documentation: [Chain DLight](https://docs.m5stack.com/en/chain/Chain_DLight).
Official [ChainDLight driver](https://github.com/m5stack/M5Chain/tree/main/src/ChainDLight) and
[internal firmware](https://github.com/m5stack/M5Chain-Series-Internal-FW/tree/main/Chain-DLight/code/APP/Core).

## TypeScript Exports

```ts
import M5ChainDLight, {
	DLIGHT_GAIN,
	DLIGHT_RESOLUTION,
	DLIGHT_RATE,
	DLIGHT_REPORT_MODE,
	DLIGHT_TRIGGER,
	type DLightConfiguration,
	type DLightConfigurationSnapshot,
	type DLightGain,
	type DLightResolution,
	type DLightRate,
	type DLightReportMode,
	type DLightThreshold,
	type DLightTrigger,
	type DLightThresholdHandler,
} from "m5chainDLight";
```

`M5ChainDLight` has type ID `0x0011`, `kind: "dlight"`, common device methods, one RGB LED,
and the shared sample API. Include `manifests/devices/dlight.json` with the Mod base, or use the all-device manifest.
Register `M5ChainDLight` in `deviceClasses`; see the [complete import pattern](README.md#import-pattern).

## Usage

Inside an async device-list handler, narrow by `kind`:

```ts
if (device.kind === "dlight") {
	await device.configure({
		gain: DLIGHT_GAIN.X3,
		resolution: DLIGHT_RESOLUTION.BITS_18_100MS,
		rate: DLIGHT_RATE.MS_500,
		threshold: { low: 100, high: 2000 },
		interruptEnabled: false,
		reportMode: DLIGHT_REPORT_MODE.DISABLED,
	});
	device.onSample = (lux) => trace(`illuminance=${lux} lux\n`);
}
```

For threshold events, set `interruptEnabled: true` and `reportMode: DLIGHT_REPORT_MODE.ENABLED`, then assign
`device.onThresholdCrossed`. Setting either callback to `null` clears it. Handlers may return promises;
rejections from threshold handlers go to `m5chain.onError` with `context.source === "event"`.

## Methods and types

| Method                             | Result                                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------------------- |
| `await device.getLux()`            | Last illuminance acquired by the device, an unsigned 32-bit integer in lux.                  |
| `await device.readSample()`        | Same UART read as `getLux()`; does not update the shared sample cache itself.                |
| `device.sample()`                  | Latest polled sample, or `undefined` before polling. No UART request.                        |
| `await device.configure(options)`  | Validates supplied settings, then applies them.                                              |
| `await device.readConfiguration()` | `DLightConfigurationSnapshot` with all six settings below. Reads are sequential, not atomic. |

`onSample` receives a `number` on every successful poll, including unchanged values. The firmware rounds
sensor lux to the nearest integer and clamps it to `2516580`. The UART read returns the firmware's last
acquired value; it does not start a new conversion or report sensor-read failures. A failed sensor acquisition
can therefore leave a stale value, including the initial zero.

## Configuration

| Option             | Values                                                                                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gain`             | `DLIGHT_GAIN.X1`, `X3`, `X6`, `X9`, `X18` (codes 0–4). Default X3.                                                                                         |
| `resolution`       | `DLIGHT_RESOLUTION.BITS_20_400MS`, `BITS_19_200MS`, `BITS_18_100MS`, `BITS_17_50MS`, `BITS_16_25MS` (codes 0–4). Default 18-bit/100 ms.                    |
| `rate`             | `DLIGHT_RATE.MS_25`, `MS_50`, `MS_100`, `MS_500`, `MS_1000`, `MS_2000` (codes 0–5). Default 500 ms. These are Chain codes, not raw sensor register values. |
| `threshold`        | `DLightThreshold`: `{ low, high }` in integer lux, each `0`–`2516580`, with `low < high`. Defaults 100 and 2047.                                           |
| `interruptEnabled` | Boolean. Default `true`. Controls interrupt-based acquisition, separately from report delivery.                                                            |
| `reportMode`       | `DLIGHT_REPORT_MODE.DISABLED` (0) or `ENABLED` (1). Default enabled.                                                                                       |

The period must be **strictly greater** than the resolution's conversion time. Equal values are rejected;
25 ms is consequently unusable with the supported resolutions. `configure()` reads the current resolution and
period for timing updates, validates the final combination, and orders writes to keep intermediate settings valid.
Invalid supplied options are rejected before any UART request. A partial timing update incompatible with the current
setting is rejected after the two reads, before any writes. Device failures stop subsequent writes; settings already
applied are not rolled back. Avoid concurrent configuration or raw register writes while a configuration is in progress.

Sensor settings and threshold updates have no save-to-flash option and revert after power cycling. The current firmware
also recognizes legacy threshold data already in flash, so startup thresholds can differ. Gain, resolution, and period
writes restart sensing and reapply thresholds. Threshold conversion rounds to raw sensor units and saturates at
20 bits; if both limits collapse to the same raw value the firmware separates them by one count. Effective sensor
thresholds can therefore differ from the requested lux limits, especially at high gain. Readback normally returns
the requested limits, rather than the quantized sensor limits.

The product page and Arduino header describe interrupt-enabled acquisition as updating only outside the threshold
band. The inspected internal firmware also polls while the interrupt pin is inactive, and uses interrupt/data-ready
handling while it is active. Do not assume an inside-band value is held on every firmware version. Use
`interruptEnabled: false` for continuous acquisition without depending on interrupt handling. Disabling report
delivery alone does not change the acquisition mode. Actual update timing and event delivery need hardware verification.

## Threshold events

`DLightThresholdHandler` is `((trigger: DLightTrigger) => void | Promise<void>) | null`.
The two-byte event payload contains a transition in bits 0–1 and report type `0x11` in the second byte.

| `DLIGHT_TRIGGER` | Code | Meaning                                  |
| ---------------- | ---- | ---------------------------------------- |
| `LOW_THRESHOLD`  | 0    | Lux moved below the low limit.           |
| `HIGH_THRESHOLD` | 1    | Lux moved above the high limit.          |
| `LOW_RELEASE`    | 2    | Lux returned to or above the low limit.  |
| `HIGH_RELEASE`   | 3    | Lux returned to or below the high limit. |

These are transitions, not the current light level. The first acquired value after history reset can immediately
report an out-of-band condition. A jump across both limits can send a release and a new entry as separate reports.
Delivery requires interrupt measurement and reporting enabled. The firmware also overlays the RGB LED for threshold
conditions. Configuration changes can reset transition history; disabling reports alone does not reset it.

## I2C register access

The official firmware exposes register passthrough on the internal sensor I2C bus. These methods do not add ChainBus
GPIO, scanning, bus-speed configuration, or a general external I2C port.

| Method                                                                             | Description                                               |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `await device.readI2CRegister(address, register, length, registerAddressSize = 1)` | Returns a copied `Uint8Array`.                            |
| `await device.writeI2CRegister(address, register, data, registerAddressSize = 1)`  | Writes a `Uint8Array`; rejects a failed operation status. |

Addresses are unshifted 7-bit values from `0x08` to `0x77`; the internal LTR-308ALS is `0x53`.
Register-address size is 1 or 2 bytes, with register values bounded accordingly. Transfers are 1–64 bytes and must
fit the transport payload (5-byte request header, plus data for writes; 1-byte status plus data for read replies).
The device uses a 100 ms I2C timeout. Writing the sensor refreshes firmware configuration from registers, including
quantized threshold readback, and resets transition history. Prefer `configure()` for ordinary sensor setup.
