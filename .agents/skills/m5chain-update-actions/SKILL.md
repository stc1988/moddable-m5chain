---
name: m5chain-update-actions
description: moddable-m5chain の GitHub Actions workflow や action 依存を変更するときに、バージョン方針と依存 lockfile の生成・検証を適用する。通常のライブラリ実装や workflow の実行だけには使わない。
---

# M5Chain GitHub Actions updates

Use this skill when changing GitHub Actions workflows or their action dependencies in this repository.
Paths below are relative to the repository root. Inspect the affected workflows,
`.github/dependabot.yml`, and `.github/workflows/actions.lock` before editing.
Keep changes within the requested scope; loading this skill does not request a dependency upgrade.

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
