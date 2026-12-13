import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	allDeviceModules,
	assertFrozenBuild,
	assertManifestContract,
	deviceModules,
} from "./lib/manifest-contracts.mjs";
import { createValidationSizeMarkdown, readArtifactSize } from "./measure-sizes.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const moddable = process.env.MODDABLE;
if (!moddable) throw new Error("MODDABLE must point to the SDK checkout.");
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== "--target"))
	throw new Error("Usage: check-manifests.mjs [--target platform]");
const target = args[1] ?? "esp32/m5atom_matrix";
const work = mkdtempSync(path.join(tmpdir(), "m5chain-validation-"));
const builds = [];
const reports = path.join(root, "build", "validation");
mkdirSync(reports, { recursive: true });
for (const extension of ["json", "md"]) rmSync(path.join(reports, `size-report.${extension}`), { force: true });

function findFiles(directory, name) {
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const file = path.join(directory, entry.name);
		return entry.isDirectory() ? findFiles(file, name) : entry.name === name ? [file] : [];
	});
}

async function run(tool, args, name) {
	let output = "";
	const child = spawn(tool, args, { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
	child.stdout.on("data", (data) => {
		output += data;
	});
	child.stderr.on("data", (data) => {
		output += data;
	});
	await new Promise((resolve, reject) => {
		child.on("error", reject);
		child.on("close", (code) => {
			writeFileSync(path.join(reports, `${name}.log`), output);
			if (code !== 0) reject(new Error(`${tool} exited ${code}:\n${output}`));
			else resolve();
		});
	});
	assertFrozenBuild(output);
}

async function check(name, includes, contract, build = false) {
	const project = path.join(work, name);
	const output = path.join(project, "output");
	mkdirSync(output, { recursive: true });
	const manifest = path.join(project, "manifest.json");
	writeFileSync(path.join(project, "probe.js"), "export default function () {}\n");
	writeFileSync(
		manifest,
		JSON.stringify(
			{
				build: { NAME: `m5chain-validate-${name}` },
				include: includes,
				modules: { "*": "./probe" },
				...(contract.mod
					? { creation: { main: "probe" } }
					: {
							defines: { XS_MODS: 1, main: { async: 1 } },
							config: { startupSound: false, startupVibration: false },
							creation: { main: "probe", heap: { initial: 8192, incremental: 0 } },
							strip: [],
						}),
			},
			null,
			"\t",
		),
	);
	await run("mcconfig", ["-dn", "-p", target, "-o", output, manifest], `${name}-resolve`);
	const flats = findFiles(output, "manifest_flat.json");
	if (flats.length !== 1) throw new Error(`${name}: expected one resolved manifest, found ${flats.length}`);
	const flat = readFileSync(flats[0], "utf8");
	assertManifestContract(JSON.parse(flat), contract);
	writeFileSync(path.join(reports, `${name}.json`), flat);
	if (build) builds.push({ name, tool: contract.mod ? "mcrun" : "mcconfig", output, manifest });
	console.log(`PASS ${name} (resolved)`);
}

const hostBase = path.join(moddable, "examples", "manifest_base.json");
const modBase = [
	path.join(moddable, "examples", "manifest_mod.json"),
	path.join(moddable, "examples", "manifest_typings.json"),
];
const publicManifest = (name) => path.join(root, "manifests", name);
try {
	await check("host", [hostBase, publicManifest("host.json")], {}, true);
	await check("standalone", [hostBase, path.join(root, "manifest.json")], { devices: allDeviceModules }, true);
	await check("mod-base", [...modBase, publicManifest("mod-base.json")], { mod: true }, true);
	await check("mod-all", [...modBase, publicManifest("mod-all.json")], { mod: true, devices: allDeviceModules }, true);
	for (const [name, devices] of [...Object.entries(deviceModules), ["all", allDeviceModules]]) {
		const device = publicManifest(`devices/${name}.json`);
		await check(`host-device-${name}`, [hostBase, publicManifest("host.json"), device], { devices });
		await check(
			`mod-device-${name}`,
			[...modBase, publicManifest("mod-base.json"), device],
			{ mod: true, devices },
			name !== "all",
		);
	}
	const artifacts = [];
	for (const { name, tool, output, manifest } of builds) {
		await run(tool, ["-dn", "-m", "-p", target, "-t", "build", "-o", output, manifest], `${name}-build`);
		if (target.startsWith("esp32/")) {
			const artifact = tool === "mcrun" ? `m5chain-validate-${name}.xsa` : "xs_esp32.bin";
			artifacts.push({ name, artifact, bytes: readArtifactSize(output, artifact) });
		}
		console.log(`PASS ${name} (built)`);
	}
	if (artifacts.length) {
		const report = {
			schemaVersion: 1,
			generatedAt: new Date().toISOString(),
			target,
			build: "debug",
			moddable: { version: readFileSync(path.join(moddable, "tools", "VERSION"), "utf8").trim() },
			m5chain: {
				revision: execFileSync("git", ["-c", `safe.directory=${root}`, "-C", root, "rev-parse", "HEAD"], {
					encoding: "utf8",
				}).trim(),
			},
			artifacts,
		};
		const markdown = createValidationSizeMarkdown(report);
		writeFileSync(path.join(reports, "size-report.json"), `${JSON.stringify(report, null, "\t")}\n`);
		writeFileSync(path.join(reports, "size-report.md"), markdown);
		console.log(markdown);
	}
	console.log(`Manifest contracts passed; reports: ${reports}`);
} finally {
	rmSync(work, { recursive: true, force: true });
}
