# IMU API

M5Stack documentation: [Chain IMU](https://docs.m5stack.com/en/chain/Chain_IMU).
References: [official driver](https://github.com/m5stack/M5Chain/tree/main/src/ChainIMU) and
[firmware](https://github.com/m5stack/M5Chain-Series-Internal-FW/tree/main/Chain-IMU/code/APP/Core/Chain_Function).

Include `manifests/devices/imu.json` and register `M5ChainIMU` from `m5chainIMU`,
or use the all-device manifest and registry. IMU is type `0x0010`, with `kind === "imu"`.
It provides the common device API, one RGB LED, sampling, and warning reports.

## Reading motion

```ts
import M5ChainIMU, { IMU_ACCEL_RANGE, IMU_GYRO_RANGE, IMU_ACCEL_ODR, IMU_GYRO_ODR, IMU_REPORT_MODE } from "m5chainIMU";

// Inside onDeviceListChanged, after registering M5ChainIMU in deviceClasses:
if (device.kind === "imu") {
	await device.configure({
		accelRange: IMU_ACCEL_RANGE.G_4,
		gyroRange: IMU_GYRO_RANGE.DPS_500,
		accelODR: IMU_ACCEL_ODR.HZ_104,
		gyroODR: IMU_GYRO_ODR.HZ_104,
		reportMode: IMU_REPORT_MODE.ALL,
	});
	device.onSample = (value) => {
		trace(
			`accel=${value.accelX},${value.accelY},${value.accelZ} mg gyro=${value.gyroX},${value.gyroY},${value.gyroZ} dps temperature=${value.temperature} °C\n`,
		);
	};
}
```

`await device.getAccelData()` and `await device.getGyroData()` return `{ x, y, z }` as signed
integers in mg and degrees per second respectively. `getAccelRawData()` and `getGyroRawData()`
return signed 16-bit raw counts in the same shape. `getTemperature()` returns °C in 0.01 °C steps.
The current firmware encodes temperature as unsigned and clamps negative temperatures to zero.

`onSample` receives `{ accelX, accelY, accelZ, gyroX, gyroY, gyroZ, temperature }` on every poll.
Each poll issues three sequential requests; readings are not simultaneous. A failed request rejects
the poll without publishing an incomplete sample. `sample()` returns a shallow copy of the latest
sample, or `undefined` before sampling. Clear `onSample` with `null` to stop polling this device.

## Configuration

`configure(options)` validates all supplied values before issuing commands. `readConfiguration()`
returns all current settings. Settings are not persisted to flash by this API.

| Option                 | Accepted value                                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| `accelRange`           | `IMU_ACCEL_RANGE.G_2`, `G_4`, `G_8`, or `G_16`.                                                             |
| `gyroRange`            | `IMU_GYRO_RANGE.DPS_125`, `DPS_250`, `DPS_500`, `DPS_1000`, or `DPS_2000`.                                  |
| `accelODR`             | A value from `IMU_ACCEL_ODR`.                                                                               |
| `gyroODR`              | A value from `IMU_GYRO_ODR`.                                                                                |
| `reportMode`           | Bitmask 0–7: OR `IMU_REPORT_MODE.ACCEL`, `GYRO`, `TEMPERATURE`; `ALL` enables all, `DISABLED` disables all. |
| `motionThreshold`      | `{ accel, gyro }`, integers 0–255 in mg and dps respectively.                                               |
| `temperatureThreshold` | `{ low, high }`, integers 0–255 °C with `low < high`.                                                       |

Both ODR tables provide `OFF`, `HZ_12_5`, `HZ_26`, `HZ_52`, `HZ_104`, `HZ_208`, `HZ_416`,
`HZ_833`, `HZ_1660`, `HZ_3330`, and `HZ_6660`. Only `IMU_ACCEL_ODR` also has `HZ_1_6`.
ODR controls the sensor's output rate and does not change the bus polling interval.
Motion thresholds apply to the absolute change on any axis relative to a firmware-maintained reference,
using a strict greater-than comparison; they are not thresholds on total acceleration or angular speed.
The firmware updates that reference as motion activates and releases.

## Warning reports

Set `device.onWarning = (warning) => { ... }` to receive automatic reports; clear it with `null`.
The callback receives `{ accel, gyro, temperature }`. `accel` and `gyro` are booleans indicating
the reported motion-active state. `temperature` retains its last transition code:

| Code | Meaning                 |
| ---- | ----------------------- |
| 0    | High threshold released |
| 1    | High threshold active   |
| 2    | Low threshold active    |
| 3    | Low threshold released  |

Reports may be triggered by another channel, so the temperature code is not a current in-range snapshot.
The firmware also controls the indicator LED according to its alarm state.

## TypeScript exports

The device module exports `IMU_ACCEL_RANGE`, `IMU_GYRO_RANGE`, `IMU_ACCEL_ODR`, `IMU_GYRO_ODR`,
`IMU_REPORT_MODE`, `IMUAccelRange`, `IMUGyroRange`, `IMUAccelODR`, `IMUGyroODR`, `IMUVector`,
`IMUSample`, `IMUMotionThreshold`, `IMUTemperatureThreshold`, `IMUWarning`, `IMUWarningHandler`,
`IMUConfiguration`, and `IMUConfigurationSnapshot`, along with the default `M5ChainIMU` class.
