# Library development

For application usage, start with the [README](../README.md). This page covers library changes and custom devices.
Run the commands below from the repository root.

## Contribution policy

- Optimize the public API for application developers while keeping the implementation maintainable.
- Do not make a breaking public API change without explicit user approval. Update affected documentation and
  examples and describe the migration.
- Update public documentation and examples when a public API or observable behavior changes. Internal-only changes do
  not require unrelated documentation edits.
- Preserve the stable public manifest entry points under `manifests/`; files under `src/m5chain/` are internal.
- Keep changes focused and organize commits into clean, sensible units.

## Validation

For library implementation, type, or manifest changes, run:

```sh
npm run format
npm run lint
npm run test:xs
npm run test:web
npm test
npm run typecheck
mcconfig -dn -m -p esp32/m5atom_matrix -t build ./examples/manifest.json
mcrun -dn -m -p esp32/m5atom_matrix -t build ./examples/basic/manifest.json
```

`test:xs` builds the library test host for the Moddable simulator and drives the test262-style test suite through
`xsdb`. `test:web` runs the web package's Node.js test suite. `npm test` runs both suites in that order.

The default TypeScript configuration checks the implementation, examples, and TypeScript tests. The
`tsconfig.mod.json` configuration checks the tests again with the core module specifiers mapped to the Mod-facing
declarations. Both configurations enable `noImplicitOverride` and `noUncheckedIndexedAccess`; packet and collection
indexing must either validate the requested entry or handle the possibility that it is absent.

The Host and Mod build output should contain no `not frozen` warnings for preloaded M5Chain modules. Module-level
lookup tables, exported constant objects, and class command tables must remain frozen so preloaded instances can stay
in flash. See
[Using XS Preload to Optimize Applications](https://github.com/Moddable-OpenSource/moddable/blob/public/documentation/xs/preload.md).

After changing a manifest's `modules`, `include`, or `preload`, inspect the generated `manifest_flat.json` under the
corresponding `build/tmp/` directory. Confirm that the expected modules and preload entries are present. A successful
build alone does not prove that an imported module was supplied by the resolved manifests; a missing module may fail
only when the import is evaluated at runtime.

Documentation-only and web-only changes do not require unrelated device builds. Run the formatter, linter, tests, and
builds relevant to the affected files, and report hardware behavior that remains unverified. For changes under
`web/`, run `npm run web:build` in addition to formatting and linting.

## GitHub Actions dependencies

Workflows use explicit action release tags. Dependabot checks GitHub Actions dependencies weekly.

To generate the workflow dependency lockfile, run the official GitHub CLI extension from the repository root:

```sh
gh extension install github/gh-actions-lock
gh actions-lock
gh actions-lock --verify
```

Commit the generated `.github/workflows/actions.lock` together with any workflow changes. Do not edit the lockfile
by hand. After onboarding, rerun `gh actions-lock` whenever a workflow or an action dependency changes; Dependabot
updates the corresponding lockfile entries when it updates an onboarded workflow's action versions.

See [GitHub's workflow dependency lockfile documentation](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles)
for availability and runtime behavior. Updating action tags alone does not enable dependency locking; the generated
lockfile must also be committed.

## Size measurement

Run `npm run size` to measure debug-build flash usage for the M5Chain Host and its device Mods. The command defaults
to `esp32/m5atom_matrix` and writes machine-readable JSON plus a Markdown summary to `build/size-report.json` and
`build/size-report.md`.

```sh
npm run size
npm run size -- --target esp32/m5atom_s3
```

The Host measurement compares the final `xs_esp32.bin` against the same minimal Host without M5Chain. Each device
measurement compares its final `.xsa` archive against the same `mod-base` archive, so shared features and archive
overhead are included in the device's standalone cost. These baseline comparisons describe the cost of adopting
M5Chain or a device, not the size change introduced by a commit or pull request. The JSON field `incrementalBytes`
also refers to this baseline cost. In PR descriptions, report any before/after change separately, and do not present
an unchanged Host's baseline cost as a PR size increase. The report records the target, debug configuration, package
version, and the complete Moddable SDK and M5Chain Git revisions. Results are comparable only when those inputs match.

Use `--mod-only` to skip the Host firmware builds. This also permits measuring Mod archives for targets other than
ESP32. Use `--output-dir <path>` to choose another report directory.

The repository keeps the latest reviewed measurement for the default target in
[`measurements/esp32-m5atom_matrix-debug.json`](../measurements/esp32-m5atom_matrix-debug.json), with a corresponding
[Markdown summary](../measurements/esp32-m5atom_matrix-debug.md). Update both files together after intentionally
rerunning the measurement under the recorded SDK revision:

```sh
npm run size -- --snapshot
```

## Commits and pull requests

- Keep each commit focused on one coherent change. Run the relevant validation before committing, and report the
  commit hash together with the checks that passed and any hardware or behavior that was not verified.
- Do not include a package version bump in an ordinary feature or fix commit. Release version changes are created by
  the release workflow described below.
- Pull requests should summarize the user-visible behavior, list validation performed, and call out breaking changes
  or unverified hardware behavior explicitly.
- Give each pull request one primary release-note label. Prefer `breaking-change`, `device`, `enhancement`, `bug`,
  `documentation`, `web`, `dependencies`, or `maintenance`; `.github/release.yml` defines the accepted aliases and
  category order. Use `no-release-notes` or `skip-changelog` only when the merged change should be omitted from the
  generated release notes. Unlabeled pull requests appear under `Other Changes`.

## Releases

- Create releases only from the default branch after the intended changes are merged and their required validation
  has passed. The repository Actions settings must allow `GITHUB_TOKEN` write access, and branch protection must allow
  the release workflow to push its version commit and tag.
- Use the `Create GitHub Release` workflow in `.github/workflows/release.yml` through the Actions UI or a
  `workflow_dispatch` API client. With GitHub CLI, run `gh workflow run release.yml --ref main -f version=1.2.3`.
  Supply an explicit npm-compatible version without the `v` prefix; the workflow creates the `v<version>` tag.
- Do not manually edit `package.json` or `package-lock.json`, create the release commit or tag, or publish the GitHub
  Release unless recovery from a failed workflow has been explicitly authorized. The workflow performs these steps,
  verifies both version files, confirms the tagged commit contains the requested package version, and atomically
  pushes the default branch and annotated tag before publishing the release.
- The workflow uses GitHub's generated Release Notes with `.github/release.yml`. After dispatch, wait for the workflow
  to complete and verify that the release tag, the `package.json` version at that tag, and the published release version
  all match before reporting success.
- The current workflow publishes a normal release. Do not use it for a prerelease or draft release without first
  updating the workflow to represent that release type explicitly.

## Host and Mod type boundary

The stable public entry points are `manifests/host.json`, `manifests/mod-base.json`, `manifests/mod-all.json`, and the
files under `manifests/devices/`. They include internal manifests under `src/m5chain/`, which may move as the
implementation evolves.

The Host owns the core runtime. `src/m5chain/manifest_host.json` maps `m5chain`, `m5chainDevice`, and `types` to the
implementation sources. Mods compile against the Host-owned runtime through declaration-only mappings in
`src/m5chain/manifest_mod_base.json` and `src/m5chain/typings/`.

Keep these two type surfaces synchronized:

- Changes to `src/m5chain/types.ts` must be reflected in `src/m5chain/typings/types.d.ts`.
- Public API changes to `src/m5chain/m5chain.ts` or `src/m5chain/m5chainDevices/m5chainDevice.ts` must be reflected in
  the corresponding declaration under `src/m5chain/typings/`.
- Do not add runtime behavior under `src/m5chain/typings/`.
- Validate both the Host application and a Mod after changing either surface.

## Bus and transport architecture

`M5Chain` consumes an `M5ChainTransport` containing a `ReadableStream<Uint8Array>` and a
`WritableStream<Uint8Array>`. Without an injected transport, `serialTransport.ts` adapts ECMA-419 Serial callbacks to
that stream pair. The writable stream provides UART FIFO backpressure.

Keep frame buffering, validation, request matching, and device-event dispatch in `M5Chain`. A readable transport may
split a frame across arbitrary chunks or combine multiple frames in one chunk. Each chunk must be a `Uint8Array`;
`M5Chain` reconstructs frames from the byte stream. `M5Chain.close()` invokes the optional transport close hook,
cancels or aborts the streams, and releases their locks.

Packets use an `AA 55` header, a two-byte little-endian length, `id`, `cmd`, payload data, CRC8, and a `55 AA` footer.
A pending request is completed only by a response matching both its device ID and command, plus any request-specific
matcher. UART requests are serialized; queued request payloads are copied before later writes can reuse the shared
command buffer. An uncontended request starts immediately; overlapping requests wait in the queue. The UART adapter
writes each stream chunk in smaller pieces as FIFO capacity becomes available.

## Device creation and sampling

Applications select supported device classes with the required `deviceClasses` option. The registry is copied during
construction, and unregistered device types become `UnknownDevice`. LED, key, and sampling behavior is composed with
`withDeviceFeatures(...)`; Mono and RGB share the matrix-display base class.

Public sample-capable APIs use `onSample` and synchronous `sample()` terminology. UART sampling remains internal to
the poll loop through `readSample()`. Angle, JoyStick, ToF, Switch, PIR, MIC, ENV, and IMU dispatch every successfully read
value. Encoder dispatches only when its value changes and exposes the delta from the previous value. Internal
scheduling may retain poll terminology such as `pollingInterval`.

## Type-safe device APIs

TypeScript rejects combining a custom `transport` with UART port or pins. Key settings belong to
`KeyDeviceConfiguration` and `KeyDeviceConfigurationSnapshot`, used only by key-capable devices.
Device-specific configuration types expose the settings accepted by that device. Fixed `DEVICE_TYPE` fields
are `static readonly`.

`withDeviceFeatures(...)` preserves the methods and sample types of the supplied mixins, so device classes
do not need a matching interface declaration to advertise those methods. Overrides must use `override`.

## Custom devices

In TypeScript, every registered class must implement the complete M5Chain runtime device contract in addition to its
static `DEVICE_TYPE`. Custom device implementations should extend `M5ChainDevice` from `m5chainDevice`; this provides
the required lifecycle, connection state, and common device API. A constructor that only declares `DEVICE_TYPE` is no
longer accepted as an `M5ChainDeviceClass`.

## Feature composition

Device classes compose features with `withDeviceFeatures(...)`.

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

`HasLed` contributes RGB command IDs under `CMD.RGB`. It expects the composed device class to provide `id`, `bus`, and the base command contract from `M5ChainDevice`.

The implementation validates LED indexes, LED counts, RGB channel values, brightness, and `saveToFlash` before sending commands to the bus.
