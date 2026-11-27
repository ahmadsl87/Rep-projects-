# M5: Module 6 merchandising, business forms, Customers / Vendors / Inventory

## Features
- **Customers** and **Vendors** pages: contacts with credit terms and open balances, and a list of documents. Forms:
  - invoice / bill;
  - receive payment / pay bills, with discounts;
  - credit memo / vendor credit (returns).
- **Show me the entry** in every form: the live journal entry, built by the same `preview()` that posting uses, with notes explaining costs, discounts and freight.
- **Inventory** page: items, quantity and cost on hand (perpetual), with the total agreeing with Merchandise Inventory. Periodic companies get a **period-end calculator**: it computes cost of goods sold from the ledger and a physical count and posts the entry.
- **New company** dialog: merchandisers choose a perpetual or periodic system and a cost flow (FIFO, LIFO, moving average, specific identification).
- Merchandiser and corporation charts now include **Purchases, Purchase Returns and Allowances, Purchase Discounts and Freight-in** (new engine subtype `contra_cogs`, which reduces cost of goods sold and is closed at year end).

## Engine
- **`inventory.ts`:**
  - perpetual costing (FIFO, LIFO, moving average, specific identification), with cost adjustments split between goods still on hand and goods sold;
  - periodic costing (FIFO, LIFO, weighted average);
  - lower of cost or NRV/market.
  - Costs are exact: a lot keeps its total cost and the last unit takes the remainder.
- **`terms.ts`:** credit terms ("2/10, n/30"), due dates and discounts.
- **`documents.ts`:** posting rules for every document in both systems, plus the periodic cost-of-goods-sold entry.

## Database (migration 2)
- **Tables:** `contacts`, `items`, `documents`, `document_lines`, `applications`, `inventory_movements`. All document data is immutable (triggers); errors are corrected with credit memos or vendor credits.
- **`merchOf(file)`:** `preview()` / `post()` writes the document, lines, applications, inventory movements, journal entry and audit record in **one transaction**.
- **Rules:**
  - Inventory documents for an item must be in date order, so posted costs never change.
  - Payments cannot exceed the open balance.
  - Returns cannot exceed the quantity sold or bought.
  - Purchase discounts are not taken on freight.

## Content: Module 6
- **Lessons (5):** merchandising companies and inventory systems; purchases (FOB terms, returns, discounts); sales, returns, discounts and gross profit percentage; the periodic system and its cost-of-goods-sold formula; a worked example with the business forms.
- **Exercises (6):**
  - FOB terms (classify);
  - discounts (numeric);
  - a full perpetual cycle (6 journal entries);
  - gross profit (numeric);
  - case: periodic journal entries;
  - case: gross profit analysis.

## Verification
- **Engine:** 117 tests. The hand-computed costing figures match for FIFO, LIFO and moving average: cost of goods sold $290 / $304 / $295.60, ending inventory $70 / $56 / $64.40, and $63 periodic weighted average. A full perpetual month and the periodic entries are also covered.
- **Database:** 65 tests, including the same month through the forms, refusals, immutability, the periodic system and specific identification.
- **Content:** 120 tests; every new exercise is checked across 250 versions.
- **End-to-end:** 24 tests, including a perpetual cycle through the real forms and the periodic period-end entry.

**Bugs found and fixed:**
- Credit terms were not stored when a form left them to the contact's default, so no discount could be taken.
- A purchase return was treated as "sold" when splitting a later discount.
- The periodic calculator defaulted to the wrong period.
- The freight field overflowed the bill dialog.
