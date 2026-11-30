# Workflow

## Who does what

| Role | Can do |
| --- | --- |
| Contributor (Write access) | Push `scratch/*` branches, open and merge approved pull requests into `main`, open promotion pull requests |
| Maintainer (admin) | Everything above, plus approve pull requests, merge into `preview` and `prod`, run Terraform, change AWS and repository settings |

## Branches and rules

| Branch | How it changes | Rules |
| --- | --- | --- |
| `scratch/*` | Your work | None |
| `main` | Pull request from a `scratch/*` branch | 1 approval from the code owner (stale approvals are dismissed), Copilot review requested, `branch-policy` and `changeset` checks, no force push or deletion |
| `staging` | Pull request from `main` | Anyone with Write access can merge, `branch-policy` check, no direct push, force push or deletion |
| `preview` | Pull request from `staging` | Only admins can merge, `branch-policy` check, no direct push, force push or deletion |
| `prod` | Pull request from `preview` | Only admins can merge, `branch-policy` check, no direct push, force push or deletion |

The `branch-policy` check (`.github/workflows/branch-policy.yml`) fails when a pull request comes from the wrong branch. The `changeset` check (`.github/workflows/changeset.yml`) fails when a pull request into `main` adds no file in `.changeset/`, and passes for promotions. The rules themselves are in `.github/rulesets/`. The maintainer can merge their own pull request into `main` without an approval (`gh pr merge --admin`), but can't skip either check or push directly.

## Day to day

```bash
git switch main && git pull
git switch -c scratch/short-description
# edit and test
npx changeset                                  # or: npx changeset --empty
git add -A && git commit -m "Short description of the change"
git push -u origin scratch/short-description   # the pre-push hook runs the tests
gh pr create --base main --fill
# after approval
gh pr merge --squash --delete-branch          # starts the sonic-dev pipeline
```

## Changesets and the changelog

A changeset is a small file in `.changeset/` that says what changed and how big the change is:

- **patch:** a fix, or a small change nobody has to adapt to;
- **minor:** a new feature or a new piece of infrastructure;
- **major:** a breaking change, for example a new URL scheme or a required new setting.

Pending changesets pile up on `main`. When you want release notes, for example before promoting to prod, the maintainer turns them into a new `CHANGELOG.md` section:

```bash
git switch main && git pull && git switch -c scratch/release-notes
npx changeset version        # writes CHANGELOG.md, bumps the version in package.json, deletes the used changesets
npx changeset --empty        # this pull request needs a changeset too
git add -A && git commit -m "Release notes"
git push -u origin scratch/release-notes
gh pr create --base main --fill
```

## Releasing

```bash
gh pr create --base staging --head main --title "Release to staging" --body "Promote main"
gh pr merge main --merge                       # starts the sonic-staging-pipeline
gh pr create --base preview --head staging --title "Release to preview" --body "Promote staging"
gh pr merge staging --merge                    # admin only, then start sonic-preview by hand
gh pr create --base prod --head preview --title "Release to prod" --body "Promote preview"
gh pr merge preview --merge                    # admin only, then start sonic-prod by hand
```

`gh pr merge <branch>` picks the open pull request whose source is that branch. Wait for the `branch-policy` check to pass before merging.

Start a pipeline by hand with `aws codepipeline start-pipeline-execution --name sonic-prod --profile sonic`.

Each merge creates a new commit on the release branch. The build tags images with the commit, so every environment builds its own image from the same code.

## What a pipeline does

1. **Source:** pulls its branch from GitHub through a CodeConnections connection.
2. **Build:** CodeBuild runs `buildspec.yml`. It builds the image for `linux/amd64`, tags it with the first 7 characters of the commit, skips the build when that tag already exists in ECR, and writes `values-image.yaml`.
3. **Deploy:** the EKS action installs `deploy/helm/sonic` with `values-<env>.yaml` into the environment's namespace as release `sonic-<env>`.

## Terraform changes

Open a pull request like any other change and paste the plan summary into it. After the merge, the maintainer runs `terraform apply` from `terraform/` on an up-to-date `main`. Pipelines never run Terraform.

## Copilot review

Copilot is asked to review every pull request into `main`, using `.github/copilot-instructions.md`. Its review is advice only. It appears only when the pull request's author has a Copilot plan that includes code review.
