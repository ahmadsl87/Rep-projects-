# M12: Instructor mode and report exports

## Instructor mode
See `docs/INSTRUCTOR.md` for how it works and the security model.

**Code:**
- `packages/content/src/learn/assignments.ts`:
  - pack format, signing and verification;
  - sealing and unsealing of custom answer keys;
  - locked feedback, reveal policy;
  - results CSV with check codes, and its verifier;
  - PBKDF2 password hashing.
- App database migration 2 (`packs`, `settings`, plus `attempts.pack_id` and `attempts.assignment_id`).
- `ExerciseRunner` assignment mode: fixed seed, attempts left, locked keys, no "try another version".
- Pages: `features/learn/Assignments.tsx` (student) and `features/instructor/InstructorPage.tsx`.

**Tests:**
- Unit:
  - a pack round-trips, and the key is not visible in the file;
  - an edited pack is refused, and unknown exercises are refused;
  - locked feedback never contains the answer;
  - the reveal policy behaves as set;
  - CSV rows verify, and an edited row is flagged;
  - PBKDF2 hashing and checking work.
- End-to-end:
  - the instructor sets a password, writes a custom problem and builds and exports a pack;
  - the student imports it and gets locked feedback, then a correct submission;
  - attempts are counted and results exported;
  - the instructor rejects a wrong password, then verifies the results file.

## Report exports
Every report in **Reports** (except the Schedules calculators) exports to **Excel (.xlsx)**, **PDF** or **CSV**. The export reads the report exactly as it is shown on screen.

**Writers** (no dependencies; `apps/desktop/src/lib/export`):
- `xlsx.ts`:
  - an Office Open XML workbook with a stored ZIP;
  - numbers as numeric cells with a `#,##0.00;(#,##0.00)` format;
  - bold totals.
- `pdf.ts`:
  - PDF 1.4 with the standard Helvetica fonts (WinAnsi encoding);
  - right-aligned amounts and page numbers.
  - Characters outside WinAnsi (for example Arabic) print as "?". For those, use **Print**: the system print dialog can save to PDF.
- `table.ts`:
  - reads the rendered report into rows;
  - writes CSV (UTF-8 with BOM), and text starting with `=`, `+`, `-` or `@` is neutralised against formula injection.

**Desktop file access:** two new Rust commands, `write_export` and `read_import`. They only accept `.llpack`, `.csv`, `.xlsx` and `.pdf` paths (unit-tested), and reads are capped at 10 MB.

**Verification:**
- Unit tests check the CRC-32 standard check value, the xlsx parts, the PDF structure and xref offsets, and CSV quoting.
- The e2e test downloads all three formats.
- During development the files were opened with external tools: openpyxl read the workbook's values, and `pdftotext` and pypdf read the PDF. These checks are not part of the automated suite.
- **Not verified:** opening the files in Microsoft Excel, Apple Numbers or Adobe Acrobat.
