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

## Optional PR artifacts

Skip artifacts for routine PRs. Keep the validation summary and limitations in the PR body even when sharing
a detailed report. Publish only when the user has authorized sharing the report on the PR.

- For hardware checks actually performed, write `build/hardware-verification.md` with the tested SHA, board,
  firmware, Chain connection order, steps, expected and observed behavior, failures and untested cases.
  Include relevant log excerpts or media links after removing secrets and private identifiers.
- For measured size changes, use the [size comparison instructions](../m5chain-measure-size/SKILL.md#optional-pr-size-comparison)
  and substitute `size-comparison` and `build/size-comparison.md` below.

With authenticated GitHub CLI and the [PR artifacts preview](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/adding-artifacts-to-a-pull-request)
available, run `gh extension install github/gh-pr-artifact` if needed. Set `PR_URL` to the intended PR URL.
Verify the repository and compare the returned head SHA with the tested revision before publishing.
If they differ, keep the report local and explain the mismatch.

```sh
gh pr view "$PR_URL" --json url,headRefOid
```

After verifying the SHA and reviewing the report for sensitive content, publish it and check the report
and commit association in the PR's **Artifacts** tab.

```sh
gh pr-artifact publish "$PR_URL" --name hardware-verification --body-file build/hardware-verification.md
```

If publication is unavailable, retain the local report and continue the normal PR workflow.
