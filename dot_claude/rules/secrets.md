## Secrets

**Scope:**

Tokens and other credentials in a local file that allows comments, such as `.env`, `.env.*`, `.envrc`, `terraform.tfvars`, and `*.auto.tfvars`.

**Comment rules:**

- When you add a credential, put 3 comment lines above it: the service and the name that the credential has there, its permissions with their scope, and the link to the page where the user can change or revoke it.
- When you change the permissions, change the comment too.

```sh
# Cloudflare API token: example-photos
# Permissions: Workers R2 Storage: Edit (account), Zone: Read (example.com)
# Manage: https://dash.cloudflare.com/<account id>/settings/api-tokens
CLOUDFLARE_API_TOKEN=...
```
