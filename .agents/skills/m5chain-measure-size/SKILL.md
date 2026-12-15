---
name: m5chain-measure-size
description: moddable-m5chain の Host・デバイス Mod のサイズ計測、比較、計測記録の更新を行う。新規デバイス追加時の計測にも使う。メモリや CPU の計測には使わない。
---

# M5Chain size measurement

Use this skill when measuring or comparing M5Chain build sizes or updating measurement snapshots.
Paths below are relative to the repository root. Follow `$MODDABLE/AGENTS.md` for SDK development and validation.
Inspect `scripts/measure-sizes.mjs` and the existing measurement records for the requested target.
Update tracked snapshots when requested or required by the active device-addition workflow.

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
[`measurements/esp32-m5atom_matrix-debug.json`](../../../measurements/esp32-m5atom_matrix-debug.json), with a corresponding
[Markdown summary](../../../measurements/esp32-m5atom_matrix-debug.md). Update both files together after intentionally
rerunning the measurement under the recorded SDK revision:

```sh
npm run size -- --snapshot
```

If measurement fails, report the failure and leave the records unchanged rather than supplying estimated values.
Report the measured sizes, conditions, and any limitations of a before/after comparison.

## Optional PR size comparison

When both the base and PR head have been measured, consider sharing a Markdown comparison. Skip this step for
routine PRs. Keep reports separate using `--output-dir` in each checkout.

- Record both M5Chain SHAs, target, build mode, SDK revision and measurement scope. Check for dirty trees and
  mismatched build conditions before attributing differences to the PR.
- In `build/size-comparison.md`, list each component, base bytes, head bytes and signed delta (head minus base).
  Compare `host.withM5ChainBytes` and each named device's `archiveBytes`. Mark added, removed or unmeasured
  components explicitly. Never substitute zero or use `incrementalBytes` as the PR delta.
- Follow the [PR artifact instructions](../m5chain-pull-request/SKILL.md#optional-pr-artifacts) with the name
  `size-comparison` and this file. No snapshot update is needed for publication.
