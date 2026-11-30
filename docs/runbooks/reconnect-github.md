# Reconnect the pipelines to GitHub

**Use when** the repository is renamed or moved to another owner, when the connection shows `ERROR`, or when pipelines stop starting on pushes or fail at the Source stage.

The pipelines and the nightly job read GitHub through an AWS CodeConnections connection. The connection uses the "AWS Connector for GitHub" app installed on one GitHub account or organisation, and only sees the repositories that installation allows.

1. **Create a connection.** In the AWS console (us-east-1), go to Developer Tools → Settings → Connections → Create connection → GitHub.
   - Name it `odyssey-lab-pro-github`, then choose Connect to GitHub → Install a new app.
   - Choose the `odyssey-lab-pro` organisation, then "Only select repositories": `sonic`.
   - Choose Install, then Connect. The status must be **Available**.
2. **Point each pipeline at it.** For `sonic-dev`, `sonic-staging-pipeline`, `sonic-preview` and `sonic-prod`, choose Edit → Source stage → Edit action. Set the connection to the new one and the repository to `odyssey-lab-pro/sonic`, and keep the branch. Then Done → Save. For `sonic-dev` and `sonic-staging-pipeline`, check that the push trigger on their branch is still there.
3. **Let each pipeline role use it.** In IAM, open each role `AWSCodePipelineServiceRole-us-east-1-<pipeline>`, find the statement with `codestar-connections:UseConnection`, and add the new connection's ARN. Add it in both the `arn:aws:codestar-connections:...` and `arn:aws:codeconnections:...` forms.
4. **Update the nightly job.** `terraform/nightly/variables.tf` has `github_repo` and `github_connection_name`. Check they match, then run `terraform apply` in `terraform/nightly/`.
5. **Test each pipeline:** `aws codepipeline start-pipeline-execution --name sonic-dev --profile sonic`. The Source stage should succeed.
6. **Clean up:** delete the old connection once everything works.

Each person with a local clone also runs: `git remote set-url origin https://github.com/odyssey-lab-pro/sonic.git`.
