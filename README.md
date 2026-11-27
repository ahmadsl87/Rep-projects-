# LedgerLab

A desktop financial accounting learning app that works like small-business accounting software. Students learn by recording transactions in a working company file and watching the ledgers and statements update.

- Architecture and database schema: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Module notes: [`docs/modules/`](docs/modules/)

| Package | Purpose |
|---|---|
| `packages/engine` | Pure TypeScript accounting engine (journal, ledger, trial balances, statements, closing) |
| `packages/db` | SQLite company files: schema, migrations, atomic posting, triggers, audit chain, backup/inspect |
| `packages/content` | Original teaching content (seed charts of accounts so far) |

## Status

| Step | Scope | State |
|---|---|---|
| M0 | Accounting engine core: journal → ledger → trial balance → statements → closing | Done |
| M1 | SQLite company files, migrations, atomic posting, audit log, backup/restore, seed charts of accounts | Done |
| M2 | Desktop shell (Tauri + React): sidebar, company open/create, journal, ledger, statements | Next, awaiting approval |

## Development

Requirements: Node 22.13+ (the database tests use Node's built-in SQLite) and pnpm 10.

```sh
pnpm install
pnpm test        # all packages
pnpm typecheck
```

All companies, transactions and problems in this repository are original teaching material.
