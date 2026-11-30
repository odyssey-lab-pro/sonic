# Add a new environment

**Example:** an environment called `qa`. It adds three pods (Sonic, logger and Redis), so check there is room: about 17 pods fit on each node.

## In code (one pull request)

1. **Terraform:**
   - add `qa` to the namespace list in `terraform/namespaces.tf`;
   - add it to `logger_redis_envs` in `terraform/variables.tf`;
   - add it to the app Pod Identity associations in `terraform/iam.tf`.
2. **Helm values:** create `deploy/helm/sonic/values-qa.yaml`, copying `values-staging.yaml`. Change `DB_NAME` to `sonic_qa`, `ENV_NAME` to `qa`, and point `LOGGER_SERVICE_URL` and `REDIS_URL` at the `qa` namespace.
3. **Envoy:** add a route in `deploy/helm/envoy/values.yaml` (`name: qa`, `service: sonic-qa`, `namespace: qa`, `port: 80`).
4. **CloudFront function:** if the environment should be private, add `qa` to `RESTRICTED` in `terraform/ip_restrict.js.tftpl`, and add a case to `test/ip-restrict.test.js`.
5. **Branch rules:** add the new branch to the promotion chain in `.github/workflows/branch-policy.yml` and to the release rulesets in `.github/rulesets/`.

## Outside the code (maintainer)

1. **Create the database** `sonic_qa` on `database-1` from a temporary client pod. The password is in the database secret in the Secrets Manager console.
   ```bash
   kubectl --context sonic-k8s-tf -n qa run mysql-client --rm -it --restart=Never --image=mysql:8.4 -- \
     mysql -h <db_endpoint> -u admin -p -e "CREATE DATABASE sonic_qa;"
   ```
2. **Create the branch** `qa` from the branch it promotes from, and push it before the rulesets are updated.
3. **Create the pipeline:** in the CodePipeline console, copy an existing pipeline. Use source branch `qa`, the same build, and a deploy action with namespace `qa`, release `sonic-qa` and `values-qa.yaml`.
4. **Give the pipeline access:**
   - allow its service role to use the GitHub connection;
   - add the role name to `pipeline_role_names` in `terraform/variables.tf`, so it gets cluster access.
5. **Apply the rules:** run `terraform apply`, then apply the updated rulesets with `gh api`.
6. **Deploy:** run the pipeline.

## Verify

- `kubectl --context sonic-k8s-tf -n qa get pods` shows three running pods.
- `https://sonics.dev/qa/home` returns 200 from the allowed IP and 403 from anywhere else.
