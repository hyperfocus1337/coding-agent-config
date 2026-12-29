# Messages

When the hook blocks, the commit does not occur, and the output of `git commit` holds the block message. An agent sees it in the result of its shell call, and you see it in your terminal or git client.

A content block message names the rule, the file, the line, and the fingerprint of each finding. A finding on the file name shows `(file name)` instead of the line and the fingerprint. `--redact` keeps the secret value out of the report, the hook output, and the context of the model. The message gives the command to inspect the finding, with the config that the hook used, and lists the fixes in this order: remove the secret or add the file to `.gitignore`, a `betterleaks:allow` comment, a `.betterleaksignore` entry, and, as the last resort, `.agent-allow-secrets`.

A binary block message lists the paths of the files. It does not tell if the content or the name of a file caused the block, see [Binary files](checks.md#binary-files). It gives the command to inspect a file and lists the fixes: drop the file or add it to `.gitignore`, `.agent-allow-secrets`, or `AGENT_ALLOW_SECRETS`.

A passing commit gives no output from this hook unless the content scan fails or reaches its 4 s cap. In that case, the hook writes a warning with the command to run by hand, and the commit continues.
