# Contributing to Sonic

Sonic is a small app used to learn AWS end to end. Changes are small, tested and reviewed.

## Before you start

- [docs/setup.md](docs/setup.md): get the app and tests running locally. It takes about 10 minutes and needs no AWS access.
- [docs/architecture.md](docs/architecture.md): how a request travels and where each piece lives.
- [docs/workflow.md](docs/workflow.md): branches, reviews, releases and pipelines.

## Making a change

1. Start from an up-to-date `main`, on a branch named `scratch/<short-description>`: `git switch main && git pull && git switch -c scratch/short-description`. Pull requests into `main` from any other branch name fail the `branch-policy` check and can't be merged.
2. Make the change. Add or update a test in `test/` for new behaviour.
3. Add a changeset: run `npx changeset`, pick patch, minor or major, and write one line for the changelog. If the change needs no changelog entry (a typo, a comment, CI only), run `npx changeset --empty` instead. Either way, commit the new file in `.changeset/`. The `changeset` check blocks pull requests into `main` without one.
4. Commit with a short message that says what changed, for example `Add health check to logger service`.
5. Push the branch. The pre-push hook runs the tests first.
6. Open a pull request into `main` and fill in the checklist. The maintainer is asked to review automatically, and one approval from the maintainer is required.
7. After approval, use **Squash and merge**. Merging deploys to the dev environment automatically.

`staging`, `preview` and `prod` only change through promotion pull requests (`main` to `staging`, `staging` to `preview`, `preview` to `prod`). Only admins can merge into `preview` and `prod`. `terraform apply` and anything in the AWS account are done by the maintainer.

## Rules

- Never commit secrets, passwords, keys, `.env` files, `*.tfvars`, Terraform state, IP addresses, email addresses or new AWS account IDs.
- Don't push to `main`, `staging`, `preview` or `prod` directly, and don't open pull requests from feature branches into `staging`, `preview` or `prod`. The repository rules reject both.
- Don't add a dependency without explaining why in the pull request.
- Optional features stay off when their environment variable is unset, and they must fail open.
- Changes under `terraform/` or `deploy/helm/` need the checks in [docs/setup.md](docs/setup.md#checking-infrastructure-changes) and the notes the pull request template asks for.

## Getting help

Open a draft pull request or an issue describing what you tried.
