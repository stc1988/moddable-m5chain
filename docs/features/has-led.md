# HasLed API

`HasLed` adds RGB LED commands to a device class.

## TypeScript Exports

```ts
import type { LedColor } from "m5chain";
```

| Export     | Description                                                     |
| ---------- | --------------------------------------------------------------- |
| `LedColor` | `{ r: number; g: number; b: number }`, exported from `m5chain`. |

## Used By

- Encoder
- Angle
- Key
- JoyStick
- ToF
- Switch
- PIR
- MIC
- Buzzer
- ENV
- IMU
- DLight

## Common Device Methods

`HasLed` exposes LED operation methods used by application code:

```ts
await device.setLedColor({ r: 255, g: 0, b: 0 });
await device.setLedBrightness(128);
const color = await device.getLedColor();
```

LED color and brightness are output state, not device configuration. They are intentionally not accepted by `configure()`.

## Methods

| Method                                                           | Description                                                                                          |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `await device.setLedColor(color)`                                | Sets LED 0 from a `{ r, g, b }` object. Each channel must be an integer from `0` to `255`.           |
| `await device.setLedColor(r, g, b)`                              | Sets LED 0 from three channel arguments.                                                             |
| `await device.getLedColor()`                                     | Reads LED 0. Returns `{ r, g, b }` with `0` to `255` values.                                         |
| `await device.setLedColors(index, num, colors)`                  | Sets `num` LEDs starting at `index`. `colors` is an array of `{ r, g, b }`.                          |
| `await device.getLedColors(index, num)`                          | Reads `num` LED colors starting at `index`. Returns `LedColor[]`.                                    |
| `await device.setLedBrightness(brightness, saveToFlash = false)` | Sets brightness. `brightness` must be an integer from `0` to `255`; `saveToFlash` must be a boolean. |
| `await device.getLedBrightness()`                                | Reads brightness as an integer from `0` to `255`.                                                    |

`setLedColors()` and `getLedColors()` reject requests that cannot fit in one transport packet. With the default
transport buffer, the maximum is 81 colors per call.

Chain Switch, Chain PIR, Chain MIC, Chain DLight, and Chain Buzzer each have one RGB LED and therefore accept only `index = 0` and `num = 1`.

## Brightness units and migration

RGB channels and brightness use integers from `0` to `255`, matching the Moddable SDK NeoPixel LED value scale.
The methods remain asynchronous and await the device response. No `flush()` is needed.

Brightness previously used `0` to `1`. Convert existing values with `Math.round(oldBrightness * 255)`:
`0.5` becomes `128`, and full brightness `1` becomes `255`. The value `1` now means near-minimum brightness.
This also applies to Mono/RGB matrix `setBrightness()` and `configure({ brightness })`.

The device protocol has brightness levels `0` to `100`. Setters round to the nearest level; getters convert
that level back with `Math.round(level * 255 / 100)`. For example, setting `128` reads back as `128`,
while setting `1` reads back as `0`. RGB matrices use the same conversion; Mono matrices have eight levels.
