# 0013: A changeset for every pull request

- Status: accepted
- Date: 2026-11-30

## Context

With several people contributing, a hand-edited `CHANGELOG.md` causes merge conflicts and gets forgotten. Release notes should come from the people who made each change, at the time they made it.

## Decision

- **One file per pull request:** every pull request into `main` adds a changeset, a small file in `.changeset/`, using the standard `@changesets/cli` (a dev dependency, from the public npm registry). It names the size of the change (patch, minor or major) and one line for the changelog.
- **Opting out:** changes that need no entry use an empty changeset (`npx changeset --empty`), so the choice is visible in review.
- **Enforcement:** a small GitHub Actions job named `changeset` fails when a pull request into `main` adds no changeset. It's a required check in a ruleset without bypass.
- **Building the changelog:** when release notes are wanted, the maintainer runs `npx changeset version` in a pull request. That writes the new `CHANGELOG.md` section and bumps the version in `package.json`.
- **No publishing:** `package.json` is marked `private`, so nothing is ever published to npm.

## Consequences

- No more changelog conflicts, and notes are written by whoever made the change.
- Every pull request has one extra step of a few seconds, including the release-notes pull request itself, which uses an empty changeset.
- The app's version now moves with each release-notes build. For an app, that version is just a label for each release.
- The history from before changesets stays at the bottom of `CHANGELOG.md`.
