# Feature API Guides

These APIs are available on the concrete device instances returned by M5Chain.

Import and register the device class you use; you do not need to import its mixins.

## Features

| Feature                    | Module      | Adds                                                                  |
| -------------------------- | ----------- | --------------------------------------------------------------------- |
| [HasLed](has-led.md)       | `hasLed`    | RGB LED color and brightness methods                                  |
| [HasKey](has-key.md)       | `hasKey`    | Key state, key events, key mode methods                               |
| [CanSample](can-sample.md) | `canSample` | `onSample` callback, `sample()` accessor, and serial-bus sample reads |

See the [device index](../devices/README.md) for feature support.

For custom device implementation, see [feature composition](../development.md#feature-composition).
