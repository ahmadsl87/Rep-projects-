# LedgerLab

A desktop financial accounting learning app that works like small-business accounting software. Students learn by recording transactions in a working company file and watching the ledgers and statements update.

- Architecture and database schema: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Module notes: [`docs/modules/`](docs/modules/)

## Status

| Step | Scope | State |
|---|---|---|
| M0 | Accounting engine core: journal → ledger → trial balance → statements → closing | Done (94 tests) |
| M1 | SQLite company files, migrations, atomic posting, audit log, backup/restore, seed chart of accounts | Next, awaiting approval |

## Development

Requirements: Node 20+ and pnpm 10.

```sh
pnpm install
pnpm test        # all packages
pnpm typecheck
```

All companies, transactions and problems in this repository are original teaching material.
