# ToF API

M5Stack documentation: [Chain ToF](https://docs.m5stack.com/en/chain/Chain_ToF)

## TypeScript Exports

```ts
import M5ChainToF, {
	MeasurementMode,
	MeasurementCompletionFlag,
	MeasurementStatus,
	type ToFConfiguration,
	type ToFConfigurationSnapshot,
} from "m5chainToF";
```

These exports can also be used as TypeScript types.

| Export                      | Description                                                          |
| --------------------------- | -------------------------------------------------------------------- |
| `MeasurementMode`           | Measurement mode values: `STOP = 0`, `SINGLE = 1`, `CONTINUOUS = 2`. |
| `MeasurementStatus`         | Measurement status values: `IDLE = 0`, `MEASURING = 1`.              |
| `MeasurementCompletionFlag` | Completion flag values: `INCOMPLETE = 0`, `COMPLETE = 1`.            |

## Usage

Use inside the [device-list handler](README.md#import-pattern).

```ts
import M5ChainToF, { MeasurementMode } from "m5chainToF";

if (device.kind === "tof") {
	const tof = device;

	await tof.setLedColor(80, 80, 255);
	await tof.configure({
		measurementTime: 50,
		measurementMode: MeasurementMode.CONTINUOUS,
	});

	tof.onSample = (sample) => {
		trace(`distance=${sample}mm\n`);
	};
}
```

## Device-specific Methods

| Method                                        | Description                                                                                                          |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `await device.getDistance()`                  | Reads measured distance in millimeters.                                                                              |
| `await device.getMeasurementDistance()`       | Alias for `getDistance()`.                                                                                           |
| `await device.getMeasurementStatus()`         | Reads measurement status as a `MeasurementStatus` value.                                                             |
| `await device.getMeasurementCompletionFlag()` | Reads completion flag as `MeasurementCompletionFlag.INCOMPLETE` (`0`) or `MeasurementCompletionFlag.COMPLETE` (`1`). |
| `await device.isMeasurementComplete()`        | Returns `true` when completion flag is `MeasurementCompletionFlag.COMPLETE` (`1`).                                   |
| `await device.triggerMeasurement()`           | Starts a measurement by setting status to measuring.                                                                 |

## Configuration

| Option            | Description                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- |
| `measurementTime` | Sets measurement time. Range: `20` to `200` ms.                                                                     |
| `measurementMode` | Sets mode. Use `MeasurementMode.STOP` (`0`), `MeasurementMode.SINGLE` (`1`), or `MeasurementMode.CONTINUOUS` (`2`). |

## Sample Value

`onSample` receives the measured distance in millimeters on every poll.
