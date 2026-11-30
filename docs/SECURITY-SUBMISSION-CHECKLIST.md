# Security and submission checklist

## Repository

- [ ] Git status is understood and intended files are committed.
- [ ] Commit author matches the candidate GitHub account and uses its privacy-preserving noreply address.
- [ ] `origin` points to the candidate-owned repository and contains no embedded credentials.
- [ ] `.gitignore` excludes dependencies, build output, coverage, logs, and local environment files.
- [ ] Archive contains `.git` history and excludes `node_modules`, `dist`, coverage, environment files, older archives, and credentials.

## Sensitive data

- [ ] `npm run scan` reports no likely private keys, access tokens, passwords, or non-example email addresses.
- [ ] No `.env` files, cloud configuration, browser profiles, database dumps, or editor history are included.
- [ ] Seed records contain only fictional people, organizations, addresses, identifiers, and events.
- [ ] Contact emails use reserved example domains.
- [ ] Exported operational backups are not committed.

## Quality

- [ ] `npm install` succeeds from a clean checkout.
- [ ] `npm run lint` succeeds.
- [ ] `npm run typecheck` succeeds.
- [ ] `npm run test` succeeds.
- [ ] `npm run build` succeeds.
- [ ] Main routes have been checked at desktop and mobile widths.
- [ ] Keyboard focus, labels, empty states, and status text are present.
- [ ] Exact first-party LOC is reported without dependencies or generated output.

## Documentation and ownership

- [ ] README setup commands match package scripts.
- [ ] Architecture and data model are documented.
- [ ] Business rules and known limitations are honest.
- [ ] Ownership declaration is completed according to the receiving organization's policy.
- [ ] Tool/library assistance is disclosed where required.
- [ ] The final ZIP opens and repository verification passes after extraction.
