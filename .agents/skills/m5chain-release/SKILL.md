---
name: m5chain-release
description: moddable-m5chain の GitHub Release 作成時に、公開前の条件確認、release workflow の実行、公開結果の検証を行う。通常の実装や PR 作成には使わない。
---

# M5Chain releases

Use this skill when creating a release in this repository. Run the release workflow only within the
user-requested scope; loading this skill alone does not request publication.

Paths below are relative to the repository root. Read `.github/workflows/release.yml` and `.github/release.yml`
before execution to confirm the workflow and Release Notes configuration.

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
