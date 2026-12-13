import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const isDocumentation = (file) =>
	file.startsWith("docs/") || file.startsWith(".agents/") || ["README.md", "AGENTS.md", "LICENSE"].includes(file);

export function selectChecks(files, fullReason) {
	if (fullReason) return { library: true, web: true, reason: fullReason };
	const relevant = files.filter((file) => !isDocumentation(file));
	const library = relevant.some((file) => !file.startsWith("web/"));
	return {
		library,
		web: relevant.length > 0,
		reason: `${files.length} changed path(s) compared with the PR merge base.`,
		libraryReason: library ? "Changes outside documentation and web/." : "No changes outside documentation and web/.",
		webReason: relevant.length ? "Web or shared inputs changed." : "Only documentation changed (or no changed paths).",
	};
}

export function planChecks(eventName, event, full, git = (...args) => execFileSync("git", args, { encoding: "utf8" })) {
	if (full || eventName !== "pull_request")
		return selectChecks([], "Full validation requested; path filtering disabled.");
	try {
		const base = event.pull_request.base.sha;
		const head = event.pull_request.head.sha;
		if (!/^[a-f0-9]{40}$/.test(base) || !/^[a-f0-9]{40}$/.test(head)) throw new Error("Missing PR commits");
		const mergeBase = git("merge-base", base, head).trim();
		const files = git("diff", "--name-only", "--no-renames", "-z", mergeBase, head).split("\0").filter(Boolean);
		return { ...selectChecks(files), base: mergeBase, head };
	} catch {
		return selectChecks([], "Could not determine the complete PR diff; running all source checks.");
	}
}

export function createReport(plan, steps) {
	const checks = [
		["workflows", "actionlint"],
		["dependencies", "Library dependency installation"],
		["web-dependencies", "Web dependency installation"],
		["policy", "Validation selection/report tests"],
		["lint", "Source lint"],
		["types", "Host/Mod types", "library"],
		["contracts", "Library contracts", "library"],
		["size", "Size-script tests", "library"],
		["web-tests", "Web tests", "web"],
		["web-build", "Web build", "web"],
	];
	const rows = checks.map(([id, label, scope]) => {
		const outcome = steps[id]?.outcome;
		if (outcome && outcome !== "skipped") {
			const reason = scope
				? (plan?.[`${scope}Reason`] ?? plan?.reason ?? "Selected for validation.")
				: "Always required.";
			return `| ${label} | ${outcome} | ${reason} |`;
		}
		if (scope && plan?.[scope] === false) return `| ${label} | Skipped: changed paths | ${plan[`${scope}Reason`]} |`;
		return `| ${label} | Not executed | An earlier step failed, was cancelled, or did not complete. |`;
	});
	return [
		"## Source validation report",
		"",
		plan?.reason ?? "Validation planning did not complete; no path-based skips were approved.",
		...(plan?.base ? [`Compared commits: \`${plan.base}\` → \`${plan.head}\`.`] : []),
		"",
		"| Check | Result | Reason |",
		"| --- | --- | --- |",
		...rows,
		"",
		"XS and ESP32 checks belong to **Full validation** (main pushes and manual runs), not PR checks.",
		"",
	].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	if (process.argv[2] === "plan") {
		const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
		const plan = planChecks(process.env.GITHUB_EVENT_NAME, event, process.env.FULL_VALIDATION === "true");
		appendFileSync(
			process.env.GITHUB_OUTPUT,
			`library=${plan.library}\nweb=${plan.web}\nplan=${JSON.stringify(plan)}\n`,
		);
	} else if (process.argv[2] === "report") {
		const plan = process.env.VALIDATION_PLAN ? JSON.parse(process.env.VALIDATION_PLAN) : undefined;
		const steps = JSON.parse(process.env.VALIDATION_STEPS);
		appendFileSync(process.env.GITHUB_STEP_SUMMARY, createReport(plan, steps));
	} else {
		throw new Error("Usage: ci-validation.mjs plan|report");
	}
}
