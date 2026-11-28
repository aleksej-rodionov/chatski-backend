# Project context

Chatski Backend is a modular monolith on Node.js and TypeScript: Express REST and a WebSocket
server share one process, feature modules live in `src/modules/*`, and data is stored in
PostgreSQL through Prisma.

Before starting a task, read:

- `docs/PROJECT.md` for stable product and
  [architecture decisions](docs/PROJECT.md#architecture-decisions);
- the linked GitHub issue for task-specific requirements and acceptance criteria;
- `README.md` for local setup and production deploy;
- `API.md` for the current REST and WebSocket contract.

Keep these files concise. Update `docs/PROJECT.md` only when a durable project decision changes.

This repository is the source of truth for API contracts used by Chatski Mobile.

# Definition of done

Each implementation task should:

- be linked to a GitHub issue;
- live in its own branch and PR targeting `dev`;
- include proportionate tests;
- pass all checks below;
- avoid unrelated refactors.

# Checks

```bash
yarn format:check
yarn lint
yarn typecheck
yarn test
yarn build
```

# Review guidelines

Issue:

- The PR covers every requirement of the linked issue, including its clarifications.
- Flag changes the issue does not require, including unrelated refactors.

Code:

- Follows the [architecture decisions](docs/PROJECT.md#architecture-decisions) and
  [backend invariants](docs/PROJECT.md#backend-invariants).
- Flag API endpoints, fields or events that the issue does not justify.
- Tests prove the changed behavior; existing tests are not weakened or removed to make checks pass.
- No secrets, tokens, or other users' personal data in logs, responses, or source code. The only
  exception is the development-only `EMAIL_PROVIDER=local` sink, which logs email action links.

Docs:

- An API contract change updates `API.md` in the same PR.
- `docs/PROJECT.md` is updated in the same PR when a durable project decision changes.
- `AGENTS.md` is updated when the workflow or checks change.
- Each rule lives in one place; flag guidance duplicated between `AGENTS.md` and `docs/PROJECT.md`.

# Addressing review comments

Verify each review comment against the code before fixing it; reply with the reason when it is not
valid.

# Git

Commit messages use the format `#<issue_number> <short commit name>`. Take the issue number from
the start of the current branch name.
