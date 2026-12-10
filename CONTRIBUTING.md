# Contributing

Thanks for helping out! NeuzOS is built by the Flyff community, so every fix, idea and test helps.

## Branches

- `dev` is where the work happens. Open pull requests against `dev`.
- `main` is the last release. When `dev` is in a good state, it gets tested on Windows, Linux and macOS (as far as we can) and merged into `main` for a new release.

## Setup

You need [Bun](https://bun.sh), the CI uses Bun 1.4.5.

```bash
bun install
bun dev
```

## Before you open a pull request

Run the same checks as the CI:

```bash
bun run lint
bun run typecheck
bun run test
```

- **Lint:** old errors are listed in `eslint-suppressions.json`, so only new ones fail. Don't add new entries there. If you fix old errors, run `bunx eslint . --prune-suppressions` so the list gets shorter.
- **Tests:** they live in `tests/main` (main process) and `tests/renderer`. Code that can lose user data (config, backups, migrations) should come with a test.
- Write in the pull request which OS you tested on.

## Pull requests and commits

- One topic per pull request, small ones get reviewed faster.
- Commit messages like the rest of the history: `fix: ...`, `feat: ...`, `chore: ...`, `test: ...`, `docs: ...`, lowercase.
- Pull requests get merged with a merge commit, not squashed.
- For bigger features or changes to how something works, open an issue or ask on Discord first.

## Questions

Ask in the Help Channel on our [Discord Server](https://discord.gg/k3EY7Z6MMP).
