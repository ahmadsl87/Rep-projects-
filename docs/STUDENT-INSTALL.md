# Installing LedgerLab

LedgerLab works offline. Nothing is uploaded; your work stays on your computer.

## Mac (Apple Silicon or Intel)
1. Open `LedgerLab_<version>_universal.dmg`.
2. Drag **LedgerLab** onto the **Applications** folder in that window.
3. Eject the disk image (click ⏏ next to "LedgerLab" in the Finder sidebar).
4. Open **LedgerLab** from Applications.
5. The first time, macOS says it cannot verify the developer. Click **Done**, then open **System Settings → Privacy & Security**. Scroll down and click **Open Anyway** next to LedgerLab, then confirm.

If macOS says LedgerLab **"is damaged"**, open **Terminal** (⌘ + Space, type Terminal) and paste:
```sh
xattr -cr /Applications/LedgerLab.app && codesign --force --deep --sign - /Applications/LedgerLab.app && echo DONE
```
Wait for `DONE`, then open LedgerLab again.

## Windows 10 or 11
1. Run `LedgerLab_<version>_x64-setup.exe`.
2. If **"Windows protected your PC"** appears, click **More info → Run anyway**.
3. Follow the installer, then open **LedgerLab** from the Start menu.

## Getting started
- **Learn** has all 14 modules and the time-value-of-money appendix.
- **Explore the demo company** opens a sample business you can practise in.
- To do an assignment: **Learn → Assignments → Import assignment pack**, and choose the `.llpack` file from your instructor. When you finish, click **Export my results (CSV)** and hand in that file.
