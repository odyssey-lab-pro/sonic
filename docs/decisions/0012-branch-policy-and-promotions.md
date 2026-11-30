# 0012: Branch policy and promotion pull requests

- Status: accepted
- Date: 2026-11-30

## Context

Two contributors are joining, and merging into `main` deploys to dev automatically. Everything that reaches an environment should be reviewed, and only the maintainer should ship to `preview` and `prod`.

## Decision

- **Into `main`:** pull requests only from `scratch/*` branches, with one approval from the code owner. Stale approvals are dismissed, and Copilot is asked to review.
- **Release branches:** `staging`, `preview` and `prod` change only through promotion pull requests (`main` to `staging`, `staging` to `preview`, `preview` to `prod`).
- **Who merges:** only admins can merge into `preview` and `prod`.
- **Everywhere:** no direct pushes, force pushes or deletions on the four long-lived branches.
- **How the source branch is checked:** rulesets on GitHub Free can't check where a pull request comes from, so a small GitHub Actions job (`branch-policy`) fails when it comes from the wrong branch. That check sits in a ruleset with no bypass.

## Consequences

- Nothing reaches an environment without going through a pull request, and preview and prod only move when the maintainer merges.
- Every promotion creates a merge commit, and images are tagged by commit, so each environment builds its own image from the same code. Pinning the base image would keep those builds identical.
- The maintainer can merge their own pull requests into `main` without an approval, but can't skip the branch check.
- Changing the check itself needs the code owner's approval, because it lives in `.github/`.
