# Key API

M5Stack documentation: [Chain Key](https://docs.m5stack.com/en/chain/Chain_Key)

## TypeScript Exports

```ts
import M5ChainKey, { KEY_EVENT, KEY_MODE, KEY_STATUS, type KeyEvent, type KeyMode, type KeyStatus } from "m5chainKey";
```

The Key device has no additional device-specific methods.

## Usage

Use inside the [device-list handler](README.md#import-pattern).

```ts
import M5ChainKey, { KEY_EVENT, KEY_MODE } from "m5chainKey";

if (device.kind === "key") {
	const key = device;

	await key.setLedColor(255, 255, 255);
	await key.configure({ key: { mode: KEY_MODE.ACTIVE } });

	key.onKeyEvent = async (keyEvent) => {
		if (keyEvent === KEY_EVENT.DOUBLE_CLICK) {
			await key.setLedColor(255, 0, 0);
		}
	};
}
```

See [HasKey](../features/has-key.md) for key methods, configuration, and event semantics.
