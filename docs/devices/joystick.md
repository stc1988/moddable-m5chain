# JoyStick API

M5Stack documentation: [Chain Joystick](https://docs.m5stack.com/en/chain/Chain_Joystick)

## TypeScript Exports

```ts
import M5ChainJoyStick, {
	KEY_EVENT,
	KEY_MODE,
	KEY_STATUS,
	type JoystickConfiguration,
	type JoystickConfigurationSnapshot,
	type JoystickMappedRange,
	type JoystickValue,
	type KeyEvent,
	type KeyMode,
	type KeyStatus,
} from "m5chainJoyStick";
```

`KEY_EVENT`, `KEY_MODE`, and `KEY_STATUS` values can also be used through their TypeScript types.

| Export                | Description                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| `KEY_EVENT`           | Key event constants: `SINGLE_CLICK`, `DOUBLE_CLICK`, `LONG_PRESS`.                               |
| `KEY_MODE`            | Key mode constants: `PASSIVE`, `ACTIVE`.                                                         |
| `KEY_STATUS`          | Key status constants: `RELEASED`, `PRESSED`.                                                     |
| `KeyEvent`            | Type of values passed to `onKeyEvent`.                                                           |
| `KeyMode`             | Type of values accepted by `configure({ key: { mode } })` and returned by `readConfiguration()`. |
| `KeyStatus`           | Type of key status values used internally by key state reads.                                    |
| `JoystickValue`       | `{ x: number; y: number }`.                                                                      |
| `JoystickMappedRange` | `{ xMin, xMax, yMin, yMax }`.                                                                    |

## Usage

Use inside the [device-list handler](README.md#import-pattern).

```ts
import M5ChainJoyStick, { KEY_EVENT, KEY_MODE } from "m5chainJoyStick";

if (device.kind === "joystick") {
	const joystick = device;

	await joystick.setLedColor(0, 180, 255);
	await joystick.configure({
		key: { mode: KEY_MODE.ACTIVE },
		mappedRange: { xMin: -100, xMax: 100, yMin: -100, yMax: 100 },
	});

	joystick.onKeyEvent = (keyEvent) => {
		if (keyEvent === KEY_EVENT.LONG_PRESS) {
			trace("joystick long press\n");
		}
	};

	joystick.onSample = (sample) => {
		trace(`joystick x=${sample.x} y=${sample.y}\n`);
	};
}
```

## Device-specific Methods

| Method                                       | Description                                                  |
| -------------------------------------------- | ------------------------------------------------------------ |
| `await device.getJoystick16Adc()`            | Reads raw 16-bit ADC values. Range: `0` to `65535`.          |
| `await device.getJoystick8Adc()`             | Reads raw 8-bit ADC values. Range: `0` to `255`.             |
| `await device.getJoystickMappedInt16Value()` | Reads signed mapped 16-bit values. Range: `-4095` to `4095`. |
| `await device.getJoystickMappedInt8Value()`  | Reads signed mapped 8-bit values. Range: `-128` to `127`.    |

## Configuration

| Option        | Description                                                  |
| ------------- | ------------------------------------------------------------ |
| `mappedRange` | Sets mapped output ranges with `{ xMin, xMax, yMin, yMax }`. |

## Sample Value

`onSample` receives `{ x, y }` from `getJoystickMappedInt8Value()` on every poll.
