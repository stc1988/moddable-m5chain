# Library development

For application usage, start with the [README](../README.md). This page covers library changes and custom devices.
Run the commands below from the repository root.

## Contribution policy

- Inspect the affected implementation and tests before changing code. Read relevant manifests, examples, and
  documentation. Treat the implementation and tests as authoritative when documentation disagrees with them.
- Optimize the public API for application developers while keeping the implementation maintainable.
- Do not make a breaking public API change without explicit user approval. Update affected documentation and
  examples and describe the migration.
- Update public documentation and examples when a public API or observable behavior changes. Internal-only changes do
  not require unrelated documentation edits.
- Keep changes focused and organize commits into clean, sensible units.

## Validation

The [PR checks workflow](../.github/workflows/ci.yml) runs lightweight source checks on pull requests.
The [full validation workflow](../.github/workflows/sdk-validation.yml) runs all source checks, XS tests, and
ESP32 Host/Mod builds on every push to `main` and on manual runs. SDK jobs do not appear in PR checks.
Both workflows call the same [reusable source checks](../.github/workflows/checks.yml).

| Change in a PR                                                           | Checks                                                                             |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Only `docs/`, `.agents/`, `README.md`, `AGENTS.md`, or `LICENSE`         | actionlint, source lint, validation selection/report tests                         |
| Only `web/` and the documentation paths above                            | The above plus Web tests and build                                                 |
| Any other path, including shared code, dependencies, or CI configuration | All source checks: the above plus Host/Mod types, contracts, and size-script tests |

PR selection uses all changed paths since the merge base, including deletions and both sides of renames.
If the diff cannot be determined, all source checks run. Main and manual runs never skip checks based on paths;
manually running PR checks runs all source checks but does not start SDK jobs.

Each source-check run writes a **Source validation report** to the Actions run summary with each check's result.
The skip reason is shown only for skipped or unexecuted checks. `Skipped: changed paths` means the change did not
require that check; `Not executed` means an earlier
step failed, was cancelled, or did not complete. Failed and cancelled checks retain their actual outcomes.
Full validation also writes a combined report after all source and SDK jobs finish, including failed jobs.

SDK jobs use the
[Moddable CI images](https://github.com/stc1988/moddable-ci-images), pinned to SDK 10.5.0, to run `test:xs` under Xvfb
and `test:manifests` with the ESP32 toolchain. The latter resolves public manifests and builds Hosts and Mods for
`esp32/m5atom_matrix`. These jobs pull the published simulator and ESP32 images from GHCR.

Run `npm run lint` to check exported protocol constants. In `src/m5chain/*Protocol.ts`, wrap uppercase
constant tables in `Object.freeze(...)`, including objects declared with `as const`. The
[Biome plugin](../lint/freeze-protocol-tables.grit) allows numeric, string, and boolean literals directly.
Keep runtime checks for objects created dynamically, such as normalized device registries.

For library implementation, type, or manifest changes, run the SDK-dependent checks with your installed Moddable SDK
and ESP32 toolchain:

```sh
npm run test:xs
npm run test:manifests
```

`npm run lint` and `npm test` both run `lint:contracts`. It checks public manifest entry points, declaration-only
files in `typings/`, device mappings, and generated files. `test:contracts` exercises the manifest validator and
its handling of freezing warnings. `test:xs` runs the library tests through `xsdb`. `test:manifests` requires the Moddable SDK and ESP32 toolchain; it checks resolved Host/Mod module mappings,
selective device inclusion, and preload entries, builds Hosts and Mods, and rejects M5Chain freezing warnings.
Resolved manifests and build logs are written to `build/validation/`.
For ESP32 targets, the same successful builds also produce `build/validation/size-report.json` and
`build/validation/size-report.md`, recording Host, standalone, and Mod artifact sizes without rebuilding or
calculating comparisons. Main CI publishes the Markdown report in the job summary and saves both files as the
`validation-sizes-esp32-m5atom_matrix-debug` artifact. Reports include the target, debug configuration, SDK version,
and M5Chain commit. Firmware sizes include the SDK and target runtime. The local `npm run size` command remains
available for baseline comparisons; tracked measurement snapshots are not updated by CI.

Run checks relevant to the changed files. Fix failures caused by the change and rerun the affected checks.
Report the checks performed and any hardware or behavior left unverified. Hardware timing, electrical behavior,
and browser audio still require manual verification.

## GitHub Actions dependencies

When changing workflows or action dependencies, follow the
[GitHub Actions update skill](../.agents/skills/m5chain-update-actions/SKILL.md).

## Size measurement

For Host and device Mod size measurements, comparisons, and snapshot updates, follow the
[size measurement skill](../.agents/skills/m5chain-measure-size/SKILL.md).

## Commits and pull requests

- Keep each commit focused on one coherent change. Run the relevant validation before committing, and report the
  commit hash together with the checks that passed and any hardware or behavior that was not verified.
- Do not include a package version bump in an ordinary feature or fix commit. Release version changes are created by
  the release workflow linked below.
- For PR preparation, follow the [pull request skill](../.agents/skills/m5chain-pull-request/SKILL.md).

## Releases

For release preparation, workflow execution, and publication verification, follow the
[release skill](../.agents/skills/m5chain-release/SKILL.md).

## Host and Mod type boundary

The stable public entry points are `manifests/host.json`, `manifests/mod-base.json`, `manifests/mod-all.json`, and the
files under `manifests/devices/`. They include internal manifests under `src/m5chain/`, which may move as the
implementation evolves.

The Host owns the core runtime. `src/m5chain/manifest_host.json` maps `m5chain` and `m5chainDevice` to their
implementations. Mods compile against declarations for those modules through `manifest_mod_base.json`.
Both include `manifest_chain_base.json`, which maps `types` to the shared `src/m5chain/typings/types.d.ts`.

## Built-in device registration

Edit `deviceModules` in [manifest-contracts.mjs](../scripts/lib/manifest-contracts.mjs) to register a device.
The key matches the public manifest filename without the extension. List the device module first, followed by
its dependencies. Entry order determines the order of `M5CHAIN_DEVICE_CLASSES`. Keep each device's selective
manifest and public entry point in sync with its entry.

Run `npm run generate:devices` and commit the generated `src/m5chain/m5chainDevices.ts` and
`src/m5chain/manifest_devices_all.json` with the change. Applications can use the checked-in files directly.
Run `npm run lint:contracts` to check them without rewriting files.

## Bus and transport architecture

`M5Chain` consumes an `M5ChainTransport` containing a `ReadableStream<Uint8Array>` and a
`WritableStream<Uint8Array>`. Without an injected transport, `serialTransport.ts` adapts ECMA-419 Serial callbacks to
that stream pair. The writable stream provides UART FIFO backpressure.

`M5Chain` owns frame buffering, request matching, and device-event dispatch. Its Host-only helper
`m5chainPacket` encodes frames, checks lengths and framing, and computes the checksum. A readable transport may
split a frame across arbitrary chunks or combine multiple frames in one chunk. Each chunk must be a `Uint8Array`;
`M5Chain` reconstructs frames from the byte stream. `M5Chain.close()` invokes the optional transport close hook,
cancels or aborts the streams, and releases their locks.

Packets use an `AA 55` header, a two-byte little-endian length, `id`, `cmd`, payload data, an 8-bit additive checksum, and a `55 AA` footer.
A pending request is completed only by a response matching both its device ID and command, plus any request-specific
matcher. UART requests are serialized; queued request payloads are copied before later writes can reuse the shared
command buffer. An uncontended request starts immediately; overlapping requests wait in the queue. The UART adapter
writes each stream chunk in smaller pieces as FIFO capacity becomes available.

## Custom devices

In TypeScript, every registered class must implement the complete M5Chain runtime device contract in addition to its
static `DEVICE_TYPE`. Custom device implementations should extend `M5ChainDevice` from `m5chainDevice`; this provides
the required lifecycle, connection state, and common device API. A constructor that only declares `DEVICE_TYPE` is no
longer accepted as an `M5ChainDeviceClass`.

## Feature composition

Device classes compose features with `withDeviceFeatures(...)`, which preserves the methods and sample types of
the supplied mixins. A matching interface declaration is unnecessary.

```ts
import CanSample from "canSample";
import HasKey from "hasKey";
import HasLed from "hasLed";
import { withDeviceFeatures } from "m5chainDevice";

class M5ChainEncoder extends withDeviceFeatures(HasLed, HasKey, CanSample<number>()) {
	// Device-specific implementation.
}
```

The order matters when a feature depends on commands from the composed class. Existing device classes should be used as the reference pattern.

## Sample implementation hooks

Pass the sample value type when composing a device class.

```ts
import CanSample from "canSample";
import HasLed from "hasLed";
import { withDeviceFeatures } from "m5chainDevice";

class M5ChainAngle extends withDeviceFeatures(HasLed, CanSample<number>()) {
	override async readSample(): Promise<number> {
		// Replace with this device's UART sample read.
		throw new Error("Implement the device sample read");
	}
}
```

The sample type belongs to the composed feature and its runtime hooks. Callers invoke `readSample()` without a type
argument, so its result and the value accepted by `dispatchOnSample()` cannot drift apart.

| Hook                             | Description                                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `device.hasOnSample()`           | Returns whether a sample callback is registered.                                                                                     |
| `await device.readSample()`      | Device implementation hook. Reads from the bus and returns a value to store as the latest sample, or `undefined` to skip dispatch.   |
| `device.dispatchOnSample(value)` | Stores `value` as the latest sample and passes it to the registered `onSample` handler. Object samples are passed as shallow copies. |

## LED implementation

`HasLed` contributes RGB command IDs under `CMD.RGB`. It expects the composed device class to provide `id`, `bus`,
and the base command contract from `M5ChainDevice`.
