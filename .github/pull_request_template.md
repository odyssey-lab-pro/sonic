## What and why

<!-- One or two sentences. Promotion pull requests (main to staging, and so on) can just say "Promote main". -->

## Checklist

- [ ] The branch is `scratch/<something>` (into `main`), or this is a promotion (`main` to `staging`, `staging` to `preview`, `preview` to `prod`)
- [ ] A changeset is included (`npx changeset`, or `npx changeset --empty` when no changelog entry is needed). Promotions don't need one
- [ ] `npm test` passes (the pre-push hook runs it)
- [ ] New behaviour has a test in `test/`
- [ ] No secrets, passwords, keys, IP addresses, email addresses or new account IDs in the diff
- [ ] Optional features stay off when their environment variable is unset

## If Terraform code changed (`*.tf`, `*.tftpl`, `.terraform.lock.hcl`)

- [ ] `terraform fmt -check` and `terraform validate` pass
- [ ] Plan summary pasted below (the maintainer runs `terraform plan`), with anything replaced or destroyed called out

## If `deploy/helm/` changed

- [ ] `helm lint` and `helm template` pass for every environment
- [ ] The four `values-<env>.yaml` files are consistent, and any differences are intentional

## Cost

- [ ] No new AWS resources, or the rough monthly cost is noted here, along with whether the nightly destroy removes them
