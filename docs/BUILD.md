# Building, packaging and signing LedgerLab

LedgerLab is a Tauri 2 app. The Rust side is small: SQLite through rusqlite, plus file dialogs. The rest is React and TypeScript in a pnpm monorepo.

## What has been verified, and what has not
| Step | Status |
|---|---|
| Unit tests: engine, grader, content, db, desktop | Run here on Linux; all pass |
| End-to-end UI tests in Chromium, against the browser preview | Run here; all pass |
| Rust tests | Run here on Linux; all pass |
| Linux release build (`.deb`, 5.3 MB) and a WebDriver smoke test of the real binary (open company, adjusted trial balance $39,940, post entry #20, Learn exercise saved to app.db) | Run here; passed |
| macOS `.dmg` (Apple Silicon and Intel) and Windows `.exe`/`.msi` builds | **Not run.** This environment is Linux only. The GitHub Actions release workflow is written for them but has **not been executed**. |
| Code signing and notarization | **Not run.** There are no certificates here. The steps below follow Tauri 2's documented variables. Check them against the current Tauri documentation before relying on them. |

## Prerequisites
- **Node.js 22.13 or later** (the database tests use Node's built-in `node:sqlite`).
- **pnpm 10**: `corepack enable`. The version is pinned in `package.json`.
- **Rust (stable)**: `rustup`.
- **Platform libraries:**
  - **macOS:** Xcode Command Line Tools (`xcode-select --install`).
  - **Windows:** Microsoft C++ Build Tools ("Desktop development with C++") and WebView2. WebView2 is preinstalled on Windows 10 (recent updates) and Windows 11.
  - **Linux (Debian/Ubuntu):** `sudo apt-get install libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`.

## Develop
```sh
pnpm install
pnpm test                                  # all unit tests
pnpm typecheck
pnpm --filter @ledgerlab/desktop dev       # browser preview (sql.js) at http://localhost:5173
pnpm --filter @ledgerlab/desktop e2e       # Playwright end-to-end tests
cd apps/desktop && pnpm tauri dev          # the desktop app with hot reload
cd apps/desktop/src-tauri && cargo test    # Rust tests
```

## Build installers locally
Run these from `apps/desktop`.

| Target | Command | Output (under `src-tauri/target/…/release/bundle/`) |
|---|---|---|
| macOS, Apple Silicon | `rustup target add aarch64-apple-darwin && pnpm tauri build --target aarch64-apple-darwin` | `dmg/LedgerLab_<version>_aarch64.dmg`, `macos/LedgerLab.app` |
| macOS, Intel | `rustup target add x86_64-apple-darwin && pnpm tauri build --target x86_64-apple-darwin` | `dmg/LedgerLab_<version>_x64.dmg` |
| macOS, universal (one file for both) | `rustup target add aarch64-apple-darwin x86_64-apple-darwin && pnpm tauri build --target universal-apple-darwin` | `dmg/LedgerLab_<version>_universal.dmg` |
| Windows | `pnpm tauri build` | `nsis/LedgerLab_<version>_x64-setup.exe`, `msi/LedgerLab_<version>_x64_en-US.msi` |
| Linux | `pnpm tauri build` | `deb/…deb`, `appimage/…AppImage` |

**Build machines:**
- macOS installers must be built on a Mac.
- Windows installers should be built on Windows. Tauri documents cross-compiling the NSIS installer from Linux or macOS, but that was not tried.

**Installer formats:** `src-tauri/tauri.conf.json` sets `bundle.targets` to app, dmg, nsis, msi, deb and appimage. Each platform builds the formats it supports. The `.msi` (WiX) is built only on Windows.

## Continuous integration (GitHub Actions)
**`.github/workflows/ci.yml`** runs on every push and pull request:
- typecheck;
- unit tests;
- Playwright end-to-end tests;
- `cargo test` on Ubuntu.

**`.github/workflows/release.yml`** builds on four runners:
- macOS for Apple Silicon (`macos-latest`, `aarch64-apple-darwin`);
- macOS for Intel (`x86_64-apple-darwin`);
- Windows;
- Ubuntu.

**How the release workflow works:**
- It uses `tauri-apps/tauri-action`.
- It runs on a `v*` tag (for example `git tag v0.2.0 && git push origin v0.2.0`), or manually from the Actions tab.
- On a tag it creates a **draft** release with the installers attached.
- Installers are also kept as workflow artifacts.

**Not run yet:** neither workflow has been run. The action versions are pinned to major tags (`@v4`, `@v2`, `@v0`). Review them on the first run.

## Code signing

### macOS (Developer ID + notarization)
Without a Developer ID, builds are **ad-hoc signed** (`bundle.macOS.signingIdentity: "-"` in `tauri.conf.json`). Apple Silicon Macs require at least this; without it, a downloaded app is reported as "damaged". An ad-hoc signed download still shows a Gatekeeper warning the first time. The user opens it via right-click → Open, or System Settings → Privacy & Security → **Open Anyway**. When the `APPLE_SIGNING_IDENTITY` secret is set, it replaces the ad-hoc identity.

Unsigned apps are blocked by Gatekeeper on other Macs. The user has to right-click the app, choose Open, or allow it in System Settings → Privacy & Security.

To distribute properly:
1. **Join the Apple Developer Program.** Create a **Developer ID Application** certificate. Export it from Keychain Access as a `.p12` file with a password.
2. **Add the repository secrets** that `release.yml` passes to the Tauri CLI:

| Secret | Value |
|---|---|
| `APPLE_CERTIFICATE` | The `.p12` file, base64-encoded (`base64 -i cert.p12 \| pbcopy`) |
| `APPLE_CERTIFICATE_PASSWORD` | The `.p12` export password |
| `APPLE_SIGNING_IDENTITY` | e.g. `Developer ID Application: Your Name (TEAMID)` |
| `APPLE_ID` | Apple ID email used for notarization |
| `APPLE_PASSWORD` | An **app-specific password** for that Apple ID (appleid.apple.com) |
| `APPLE_TEAM_ID` | Your 10-character team ID |

3. **Sign and notarize.** With these set, Tauri signs the app, submits it to Apple's notary service and staples the ticket. Tauri also supports App Store Connect API keys (`APPLE_API_ISSUER`, `APPLE_API_KEY`, `APPLE_API_KEY_PATH`) instead of an Apple ID.
4. **Check the result locally:**

```sh
codesign --verify --deep --strict --verbose=2 LedgerLab.app
spctl --assess --type execute --verbose LedgerLab.app
xcrun stapler validate LedgerLab_<version>_aarch64.dmg
```

### Windows (Authenticode)
**Why sign:** an unsigned installer triggers a Microsoft Defender SmartScreen warning ("Windows protected your PC"). Users can continue through **More info → Run anyway**.

**Getting a certificate:** buy a code-signing certificate from a certificate authority, or use Azure Trusted Signing. Since 2023, CAs issue new OV/EV certificates on hardware tokens or cloud HSMs, not as exportable `.pfx` files. Plan for the CA's signing tool or a cloud signing service.

There are two documented ways to sign with Tauri 2:
1. **Certificate in the Windows certificate store** (local builds). Set these in `src-tauri/tauri.conf.json`:
   ```json
   "bundle": { "windows": { "certificateThumbprint": "<SHA-1 thumbprint>", "digestAlgorithm": "sha256", "timestampUrl": "http://timestamp.digicert.com" } }
   ```
   Tauri then signs the executable and both installers with `signtool`.
2. **Custom sign command** (cloud HSM, Azure Trusted Signing, a hardware token on a self-hosted runner). Set `bundle.windows.signCommand` to the command your provider documents. Tauri replaces `%1` with the file to sign.

Both are left **unconfigured** in this repository, because they depend on your certificate provider.

**Checking the result:**
- Right-click the `.exe` → Properties → Digital Signatures.
- Or run `signtool verify /pa /v LedgerLab_<version>_x64-setup.exe`.

### Linux
`.deb` and AppImage files are normally distributed unsigned. If your distribution channel needs it, sign them with your GPG key (`dpkg-sig` or a signed apt repository).

## Versioning
Bump `version` in all three places for a release:
- `apps/desktop/src-tauri/tauri.conf.json`
- `apps/desktop/src-tauri/Cargo.toml`
- `apps/desktop/package.json`

Then tag the commit.

**File compatibility:**
- Company files (`.llco`) record their schema version. A newer app migrates older files when it opens them. An older app refuses newer files with a clear message.
- Assignment packs carry `version: 1`.

## Where data lives
- **Company files** are wherever the user saves them.
- **Learning progress, instructor settings and imported packs** are in `app.db` in the OS app-data directory, for the identifier `app.ledgerlab.desktop`:
  - macOS: `~/Library/Application Support/app.ledgerlab.desktop/`
  - Windows: `%APPDATA%\app.ledgerlab.desktop\`
  - Linux: `~/.local/share/app.ledgerlab.desktop/`

  These locations are Tauri's `app_data_dir` defaults. Only the Linux one was observed here.
- **The browser preview** keeps the app database in `localStorage`. Company files live only in memory until downloaded.
