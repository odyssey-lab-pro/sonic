# Rotate the upload API key

**Use when** the key may have leaked, when someone who knew it leaves, and after every rebuild. The secret is not in Terraform, so a rebuild loses it.

The key protects `POST /uploads/presign` in `dev`. It lives in the Kubernetes secret `sonic-upload-key`, under the key `api-key`.

1. Create or replace the secret with a new random key:
   ```bash
   kubectl --context sonic-k8s-tf -n dev create secret generic sonic-upload-key \
     --from-literal=api-key="$(openssl rand -hex 24)" --dry-run=client -o yaml | kubectl --context sonic-k8s-tf apply -f -
   ```
2. Restart the app so it reads the new key:
   ```bash
   kubectl --context sonic-k8s-tf -n dev rollout restart deployment/sonic-dev
   ```
3. Read the key to share it privately (never in chat, a pull request or git):
   ```bash
   kubectl --context sonic-k8s-tf -n dev get secret sonic-upload-key -o jsonpath='{.data.api-key}' | base64 -d; echo
   ```

## Verify

From the allowed IP:

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://sonics.dev/dev/uploads/presign \
  -H 'content-type: application/json' -H "x-api-key: <new key>" -d '{"filename":"test.json"}'
```

It should print 200 with the new key, and 401 with the old one.
