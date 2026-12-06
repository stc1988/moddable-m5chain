# Device API Guides

All devices provide the [common device API](../api.md#common-device-api-m5chaindevice).
Shared LED, key, and sampling methods are documented in [Feature API Guides](../features/README.md).
The device guides below cover additional methods, configuration, units, and protocol constraints.

## Devices

| Device                  | Class                  | Module                 | Capabilities                                                |
| ----------------------- | ---------------------- | ---------------------- | ----------------------------------------------------------- |
| [Encoder](encoder.md)   | `M5ChainEncoder`       | `m5chainEncoder`       | LED, key, sampling                                          |
| [Angle](angle.md)       | `M5ChainAngle`         | `m5chainAngle`         | LED, sampling                                               |
| [Key](key.md)           | `M5ChainKey`           | `m5chainKey`           | LED, key                                                    |
| [JoyStick](joystick.md) | `M5ChainJoyStick`      | `m5chainJoyStick`      | LED, key, sampling                                          |
| [ToF](tof.md)           | `M5ChainToF`           | `m5chainToF`           | LED, sampling                                               |
| [ChainBus](chainbus.md) | `M5ChainChainBus`      | `m5chainChainBus`      | LED, I2C, GPIO, ADC, GPIO interrupts                        |
| [Switch](switch.md)     | `M5ChainSwitch`        | `m5chainSwitch`        | LED, sampling, open/close events                            |
| [PIR](pir.md)           | `M5ChainPIR`           | `m5chainPIR`           | LED, sampling, presence-change events                       |
| [MIC](mic.md)           | `M5ChainMIC`           | `m5chainMIC`           | LED, sampling, threshold-crossing events                    |
| [Buzzer](buzzer.md)     | `M5ChainBuzzer`        | `m5chainBuzzer`        | LED, tone and note output                                   |
| [Mono](mono.md)         | `M5ChainMono`          | `m5chainMono`          | 8x8 monochrome matrix display                               |
| [RGB](rgb.md)           | `M5ChainRGB`           | `m5chainRGB`           | 8x8 RGB matrix display                                      |
| [ENV](env.md)           | `M5ChainENV`           | `m5chainENV`           | LED, environmental sampling, warnings, altitude calibration |
| [IMU](imu.md)           | `M5ChainIMU`           | `m5chainIMU`           | LED, motion sampling, warnings                              |
| [DLight](dlight.md)     | `M5ChainDLight`        | `m5chainDLight`        | LED, illuminance sampling, threshold events, I2C registers  |
| Unknown                 | `M5ChainUnknownDevice` | `m5chainUnknownDevice` | Common device information                                   |

## Import Pattern

Each module exports its device class as the default export. Device-specific `*Configuration` types describe
`configure()` inputs; `*ConfigurationSnapshot` types describe `readConfiguration()` results.

Applications import the device classes they support, pass them to `M5Chain`, and narrow the inferred device union with
`device.kind`.

```ts
import M5Chain from "m5chain";
import M5ChainEncoder from "m5chainEncoder";

const m5chain = new M5Chain({
	deviceClasses: [M5ChainEncoder],
});

m5chain.onDeviceListChanged = (devices) => {
	for (const device of devices) {
		if (device.kind === "encoder") {
			device.onSample = (delta) => {
				trace(`encoder delta=${delta}\n`);
			};
		}
	}
};

await m5chain.start();
```

Key-capable devices also export `KEY_EVENT`, `KEY_MODE`, `KEY_STATUS`, and their related types from their device modules.

```ts
import M5ChainKey, { KEY_EVENT, KEY_MODE, type KeyEvent, type KeyMode } from "m5chainKey";
```
