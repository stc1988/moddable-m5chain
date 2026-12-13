import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import {
	createMarkdown,
	createValidationSizeMarkdown,
	formatBytes,
	parseArgs,
	readArtifactSize,
	snapshotReportName,
} from "./measure-sizes.mjs";

test("parses size measurement options", () => {
	const options = parseArgs([
		"--target",
		"esp32/m5atom_s3",
		"--output-dir",
		"reports",
		"--mod-only",
		"--keep-temp",
		"--snapshot",
	]);

	assert.equal(options.target, "esp32/m5atom_s3");
	assert.equal(options.outputDirectory.endsWith("/reports"), true);
	assert.equal(options.modOnly, true);
	assert.equal(options.keepTemporaryFiles, true);
	assert.equal(options.snapshot, true);
});

test("rejects unknown size measurement options", () => {
	assert.throws(() => parseArgs(["--unknown"]), /Unknown argument/);
	assert.throws(() => parseArgs(["--target"]), /requires a value/);
});

test("formats byte counts", () => {
	assert.equal(formatBytes(12345), "12,345 B");
	assert.equal(snapshotReportName("esp32/m5atom_matrix", "debug"), "esp32-m5atom_matrix-debug");
});

test("renders host and mod measurements", () => {
	const markdown = createMarkdown({
		generatedAt: "2026-10-10T00:00:00.000Z",
		target: "esp32/m5atom_matrix",
		build: "debug",
		moddable: { version: "10.0.0", revision: "sdk-revision", dirty: false },
		m5chain: { revision: "library-revision", dirty: true },
		host: { baselineBytes: 1000, withM5ChainBytes: 1250, incrementalBytes: 250 },
		mods: {
			baselineBytes: 100,
			devices: [{ name: "angle", archiveBytes: 140, incrementalBytes: 40 }],
			allDevices: { archiveBytes: 200, incrementalBytes: 100 },
		},
	});

	assert.match(markdown, /M5Chain core \| 1,250 B \| 250 B/);
	assert.match(markdown, /angle \| 140 B \| 40 B/);
	assert.match(markdown, /M5Chain: `library-revision` \(dirty\)/);
});

test("reads final build artifacts, ignoring intermediate copies and rejecting missing or ambiguous output", (t) => {
	const output = mkdtempSync(path.join(tmpdir(), "m5chain-artifact-test-"));
	t.after(() => rmSync(output, { recursive: true, force: true }));
	for (const directory of ["bin/project", "tmp/project"]) mkdirSync(path.join(output, directory), { recursive: true });
	writeFileSync(path.join(output, "bin/project/xs_esp32.bin"), new Uint8Array(123));
	writeFileSync(path.join(output, "tmp/project/xs_esp32.bin"), new Uint8Array(456));
	writeFileSync(path.join(output, "bin/project/device.xsa"), new Uint8Array(78));
	assert.equal(readArtifactSize(output, "xs_esp32.bin"), 123);
	assert.equal(readArtifactSize(output, "device.xsa"), 78);
	assert.throws(() => readArtifactSize(output, "missing.xsa"), /found 0/);
	mkdirSync(path.join(output, "bin/other"));
	writeFileSync(path.join(output, "bin/other/xs_esp32.bin"), new Uint8Array(9));
	assert.throws(() => readArtifactSize(output, "xs_esp32.bin"), /found 2/);
});

test("validation report contains measured sizes and build conditions without comparisons", () => {
	const markdown = createValidationSizeMarkdown({
		generatedAt: "2026-12-13T00:00:00.000Z",
		target: "esp32/m5atom_matrix",
		build: "debug",
		moddable: { version: "10.5.0" },
		m5chain: { revision: "commit-sha" },
		artifacts: [
			{ name: "host", artifact: "xs_esp32.bin", bytes: 123456 },
			{ name: "mod-device-angle", artifact: "angle.xsa", bytes: 1234 },
		],
	});
	assert.match(markdown, /host \| xs_esp32.bin \| 123,456 B/);
	assert.match(markdown, /mod-device-angle \| angle.xsa \| 1,234 B/);
	assert.match(markdown, /Moddable SDK: `10.5.0`/);
	assert.match(markdown, /M5Chain: `commit-sha`/);
	assert.doesNotMatch(markdown, /baseline|incremental|previous|delta/i);
});
