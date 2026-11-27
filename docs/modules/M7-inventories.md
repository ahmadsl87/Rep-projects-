# M7: Module 8, inventories

## Features
- **Inventory page (perpetual companies)**
  - *What if we used another cost flow method?* The company's own purchases, sales, returns and discounts costed under FIFO, LIFO and moving average, side by side: net sales, cost of goods sold, gross profit and ending inventory, with a by-item breakdown. Sales returns keep the cost recorded when they were posted (a stated simplification).
  - **Inventory turnover and days in inventory** from the cost of goods sold, ending inventory and a beginning balance the user enters.
  - **Lower of cost and net realizable value**, item by item: enter NRV, see the write-down, and post it (debit Cost of Goods Sold, credit Merchandise Inventory).
  - The footer now reconciles the total cost of items to the Merchandise Inventory account. Any difference is labelled as write-downs and other entries posted directly to inventory.
- **Demo company 2: Summit Trail Outfitters, Inc.** (start screen → *Explore the merchandising demo*). This is a merchandising corporation using a perpetual system and FIFO. Its January transactions are posted through the same document services as the forms:
  - two vendors and two customers, and three items;
  - three bills, including one with freight;
  - three invoices;
  - a payment with a discount, and a receipt with a discount;
  - a sales return (credit memo), and a payment without a discount;
  - general journal entries for stock, rent and wages.

## Engine
- `endingInventoryErrorEffects(direction)`: the two-year effects of an ending-inventory error, which counterbalance by the end of year 2.
- `inventoryTurnover(cogs, beginning, ending)`: turnover to 2 decimals and days to 1 decimal. Check: $300,000 ÷ $50,000 = 6.00 times, 60.8 days.
- `MerchService.methodComparison()` (db).
- `runDocumentScript(file, script)` (db) runs a demo script through the real services.

## Demo company 2, computed by hand
FIFO, perpetual system. Freight on the first bill ($100) is allocated by line amount: tents $58.82, packs $41.18.

| Item | Ending units | Ending cost |
|---|---:|---:|
| TENT-2P | 12 | $1,912.46 (11 × $160 = $1,760 + 1 returned unit at its sale cost $152.46) |
| PACK-40 | 25 | $1,849.86 (5 left of the first lot, $349.86 + 20 × $75) |
| BOOT-HK | 7 | $630.00 |
| **Total** | | **$4,392.32** |

**Income statement**
- Sales $12,980, less returns $260 and discounts $34.80, gives net sales $12,685.20.
- COGS is $6,855.68. That is $1,937.26 + $3,339.29 + $1,769.59, less $38.00 (the share of the purchase discount on goods already sold), less $152.46 (the returned tent).
- Gross profit is $5,829.52. Expenses are $5,500, so net income is **$329.52**.

**Balance sheet**
- Cash $50,597.20, A/R $9,240, A/P $3,900.
- Total assets are **$64,229.52**, which equals $3,900 of liabilities plus $60,329.52 of equity.

The db test `demoScript.test.ts` asserts all of these figures. The e2e test `inventory.spec.ts` checks them in the UI and posts a $130 write-down, after which the account balance is $4,262.32.

## Content: Module 8
- **Lessons (5):**
  - cost flow assumptions;
  - the methods in perpetual and periodic systems;
  - LCNRV, including shrinkage and a note on lower of cost or market for LIFO and retail;
  - inventory errors and turnover;
  - a worked example comparing three methods on one set of purchases.
- **Exercises (9):**
  - periodic FIFO/LIFO/average, with a recognised "unweighted average" mistake;
  - perpetual FIFO/LIFO/moving average, where periodic LIFO is recognised as a mistake;
  - LCNRV item by item, where the total-inventory approach is recognised as a mistake;
  - error effects (classify);
  - turnover;
  - method concepts (choice);
  - case: gross profit and tax effect of LIFO vs FIFO;
  - case: shrinkage and write-down entries (journal);
  - case: restating two years of income.
- Every exercise is validated across 250 seeds: the model answer earns full marks, and an empty answer is explained.

## Not verified
- The mapping of Module 8 to textbook chapter 8 has not been checked against the 18th edition.
- Lesson wording should be reviewed by the instructor.
