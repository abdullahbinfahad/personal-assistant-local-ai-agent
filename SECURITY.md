# Security policy

Personal Assistant Local is intended for **loopback-only** use. Do not expose port `8765` to the internet without adding authentication, TLS, rate limiting, and an independent security review.

The application accepts only files the user explicitly selects, stores those copies under a local workspace, and marks common credential-like filenames as withheld. Do not commit the `workspace/` directory, `.env` files, API tokens, browser profiles, user uploads, reports, or logs.

External services are intentionally optional. Configure each provider with user-owned credentials and least privilege. Report vulnerabilities privately through the repository’s security reporting channel once it is published; do not include credentials or private documents in an issue.
