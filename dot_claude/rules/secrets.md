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

**Schema rules:**

- If the project has a `.env.schema`, put the comment there and not in the file with the value, with the link as `@docs("Manage", <url>)`. The `varlock` skill has the syntax. Add a schema only when the user asks.
- Mark each credential `@sensitive`, because varlock prints it without that mark when the schema has `@defaultSensitive=false`. Never put its value in the schema.
- In a public repository, give only the service and the purpose of the credential, and a link without an account ID.

**Use rules:**

- Never print a secret or an env file. For the names of the variables, read `.env.schema` or `.env.example`, or run `varlock load --agent -p .env`.
- Run a command that needs secrets as `varlock run --redact-stdout -p .env -- <command>`, which hides the values in its output. Put a command that has `$NAME` in it in `sh -c '...'`.
- Do not encode, split, or write a secret to another file: varlock hides only the exact value.
