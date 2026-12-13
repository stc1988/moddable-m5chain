import assert from "node:assert/strict";
import test from "node:test";
import { createReport, planChecks, selectChecks } from "./ci-validation.mjs";

test("documentation and web changes skip only unrelated PR checks", () => {
	assert.equal(selectChecks(["docs/api.md", "README.md"]).web, false);
	assert.equal(selectChecks(["docs/api.md", "README.md"]).library, false);
	assert.equal(selectChecks(["web/buzzer/src/main.ts", "docs/api.md"]).library, false);
	assert.equal(selectChecks(["web/buzzer/src/main.ts"]).web, true);
	for (const file of ["src/m5chain/m5chain.ts", "package-lock.json", ".github/workflows/checks.yml", "unknown-file"]) {
		assert.equal(selectChecks([file]).library, true);
		assert.equal(selectChecks([file]).web, true);
	}
});

const event = { pull_request: { base: { sha: "a".repeat(40) }, head: { sha: "b".repeat(40) } } };

test("manual and main validation always run all checks without consulting changed paths", () => {
	const fail = () => assert.fail("Full runs must not depend on a diff");
	for (const [name, full] of [
		["push", false],
		["workflow_dispatch", false],
		["pull_request", true],
	]) {
		const plan = planChecks(name, event, full, fail);
		assert.equal(plan.library, true);
		assert.equal(plan.web, true);
	}
});

test("PR selection uses the full merge-base diff and includes both paths of a rename", () => {
	const calls = [];
	const plan = planChecks("pull_request", event, false, (...args) => {
		calls.push(args);
		return calls.length === 1 ? `${"c".repeat(40)}\n` : "src/removed.ts\0docs/renamed.md\0web/a\nb.ts\0";
	});
	assert.deepEqual(calls[0], ["merge-base", event.pull_request.base.sha, event.pull_request.head.sha]);
	assert.deepEqual(calls[1], [
		"diff",
		"--name-only",
		"--no-renames",
		"-z",
		"c".repeat(40),
		event.pull_request.head.sha,
	]);
	assert.equal(plan.library, true);
	assert.equal(plan.web, true);
});

test("missing history or invalid event data falls back to all checks", () => {
	for (const data of [event, {}]) {
		const plan = planChecks("pull_request", data, false, () => {
			throw new Error("missing history");
		});
		assert.equal(plan.library, true);
		assert.equal(plan.web, true);
		assert.match(plan.reason, /Could not determine/);
	}
});

test("report distinguishes changed-path skips from failure, cancellation, and upstream failures", () => {
	const plan = selectChecks(["docs/api.md"]);
	const report = createReport(plan, {
		workflows: { outcome: "success" },
		lint: { outcome: "failure" },
		policy: { outcome: "cancelled" },
		types: { outcome: "skipped" },
	});
	assert.match(report, /actionlint \| success \| \|/);
	assert.match(report, /Source lint \| failure \| \|/);
	assert.match(report, /report tests \| cancelled \| \|/);
	assert.match(report, /Host\/Mod types \| Skipped: changed paths \| No changes outside documentation and web\//);
	const executed = createReport(selectChecks(["src/m5chain/m5chain.ts"]), { size: { outcome: "success" } });
	assert.match(executed, /Size-script tests \| success \| \|/);
	assert.doesNotMatch(executed, /Changes outside documentation|Always required/);
	assert.match(createReport(selectChecks([], "Full run"), {}), /Host\/Mod types \| Not executed/);
	assert.match(createReport(undefined, {}), /no path-based skips were approved/);
});
