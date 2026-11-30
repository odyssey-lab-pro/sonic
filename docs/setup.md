# Local setup

You need no AWS access to develop, test and open pull requests.

## Prerequisites

- Git and Node.js 22 with npm (the container image uses `node:22-alpine`)
- Optional: Docker (to run Redis locally), Helm 3 and Terraform 1.10 or newer (to check infrastructure changes), the GitHub CLI `gh`

## Get the code and run the tests

```bash
git clone https://github.com/odyssey-lab-pro/sonic.git
cd sonic
npm ci
git config core.hooksPath .githooks
npm test
```

`npm ci` uses the public npm registry (see `.npmrc`). The `git config` line turns on the pre-push hook, so the tests run before every push and a failing test cancels it. The tests take about a second.

## Run the app

```bash
node index.js
curl http://localhost:3000/home
```

Without database settings, `/db` returns an error, but everything else works. `/cache-demo` reports `"enabled": false`, and uploads and profiling are off.

To try the cache and the remote logger:

```bash
docker run --rm -p 6379:6379 redis:7-alpine          # terminal 1
(cd services/logger && npm ci && node index.js)        # terminal 2, listens on port 3100
REDIS_URL=redis://localhost:6379 LOGGER_SERVICE_URL=http://localhost:3100/log node index.js
```

Call `/cache-demo` twice: the first answer is `miss`, the second is `hit`. Log lines appear in the logger's terminal.

To send the logs through Kafka to a Go and a Rust service instead, see [log-stream.md](log-stream.md).

## Checking infrastructure changes

These checks need no AWS credentials.

```bash
helm lint deploy/helm/sonic
for env in dev staging preview prod; do
  helm template sonic-$env deploy/helm/sonic -f deploy/helm/sonic/values-$env.yaml --set image.tag=test > /dev/null && echo "$env ok"
done
helm template envoy deploy/helm/envoy --set ingress.cloudfrontPrefixList=pl-test --set ingress.originVerify=test > /dev/null && echo "envoy ok"

cd terraform
terraform fmt -check -recursive
terraform init -backend=false && terraform validate
```

`terraform plan` and `terraform apply` need AWS access. The maintainer runs them and pastes the plan summary into the pull request.

## Troubleshooting

- **The hook doesn't run:** check `git config core.hooksPath`. It should print `.githooks`.
- **`npm ci` fails:** check that `.npmrc` points at `https://registry.npmjs.org/` and that you're on Node 22 or newer.
- **Push rejected with "Changes must be made through a pull request":** push a branch and open a pull request instead (see [workflow.md](workflow.md)).
- **The `changeset` check fails:** run `npx changeset` (or `npx changeset --empty`), commit the new file in `.changeset/` and push again.
- **The `branch-policy` check fails:** pull requests into `main` must come from a `scratch/*` branch. Rename yours with `git branch -m scratch/<name>`, push it, and open a new pull request.
