---
name: m5chain-pull-request
description: moddable-m5chain の PR 作成・更新時に、本文、検証結果、リリースノート用ラベルを整える。通常の実装作業やリリース公開には使わない。
---

# M5Chain pull requests

Use this skill when creating or updating a pull request in this repository. Follow the requested scope;
loading this skill alone does not request a commit, push, merge, or release.

Paths below are relative to the repository root. Follow the commit policy and relevant validation in
`docs/development.md`. Inspect the diff and validation results before preparing the PR.

- Pull requests should summarize the user-visible behavior, list validation performed, and call out breaking changes
  or unverified hardware behavior explicitly.
- Give each pull request one primary release-note label. Prefer `breaking-change`, `device`, `enhancement`, `bug`,
  `documentation`, `web`, `dependencies`, or `maintenance`; `.github/release.yml` defines the accepted aliases and
  category order. Use `no-release-notes` or `skip-changelog` only when the merged change should be omitted from the
  generated release notes. Unlabeled pull requests appear under `Other Changes`.
