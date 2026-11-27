# M11: Modules 13 and 14, statement of cash flows and financial statement analysis

## Features
- **Reports → Cash flows**, built from the journal:
  - Indirect and direct methods, switched with one control.
  - Operating, investing and financing sections. Investing and financing flows are shown gross: purchases and sales are listed separately.
  - Beginning and ending cash, with a check against the Cash accounts.
  - A schedule of noncash investing and financing activities.
- **Reports → Analysis**:
  - Liquidity, efficiency, solvency and profitability ratios, each shown with its formula and meaning.
  - A common-size income statement.
  - Averages use the balances at the start and end of the period. Ratios that had to use only the ending balance (a brand-new company) are marked with *.

## How the cash flow statement is built (`cashFlow.ts`)
- **Cash allocation:** for every entry that changes cash, the cash is allocated to the lines on the *other* side of the entry, in proportion to their amounts. These are the lines the cash paid for, or came from.
- **Same-side lines:** non-operating lines on the same side as cash are noncash parts of a transaction. One example is the note signed for part of an equipment purchase. These are listed as noncash activities.
- **Gains and losses** in an entry with investing or financing lines belong to that activity. This keeps the whole sale proceeds in investing.
- **Indirect method:** it adds up these items:
  - net income;
  - depreciation and amortization;
  - gains reversed and losses added back;
  - changes in operating current assets and liabilities.
- **Reconciling residual:** anything else needed to reconcile with the direct total appears as "Other noncash items". In the tests this is only bond discount amortization.
- **Hand-computed checks:**
  - Cedar Lane, January:
    - operating $1,900, investing ($4,000), financing $19,400, ending cash $17,300;
    - direct method: customers $8,300, suppliers ($500), employees ($2,000), other ($3,900);
    - indirect method reconciles with no residual;
    - noncash: an $8,000 note.
  - A sale of equipment with a gain is all investing. Bond interest is operating, with $613.91 of discount amortization as the only residual.
  - Summit Trail demo: operating ($9,402.80), financing $60,000, no residual.

## Ratios (`analysis.ts`)
- **Ratios covered:**
  - current, quick, working capital;
  - receivables turnover and collection period, inventory turnover and days, asset turnover;
  - debt ratio, debt-to-equity, times interest earned;
  - gross profit rate, profit margin, ROA, ROE.
- **Helpers:** `horizontal` and `vertical`.
- **Hand-computed checks** (Cedar Lane, after adjustments):
  - current ratio 7.90 : 1, quick ratio 7.01;
  - working capital $19,610, debt ratio 31.6%;
  - times interest earned 101.25, profit margin 45.1%, ROA 11.7% (ending balance only).

## Content
- **Module 13:**
  - Lessons (4): purpose and activities; indirect method; direct method; worked investing and financing example.
  - Exercises (6): classify; indirect; direct; investing and financing from account changes; case: a full statement from transactions (graded by the engine); case: free cash flow.
- **Module 14:**
  - Lessons (3): tools of analysis; ratio reference; worked two-year comparison.
  - Exercises (6): horizontal and vertical; liquidity and activity; profitability and solvency; interpreting ratios (choice); case: comparing two companies; case: stockholder ratios (EPS, P/E, payout, yield).

All 14 modules and the appendix are now available.

## Limitations
- ROE in the dashboard assumes there is no preferred stock. The Module 14 exercises do subtract preferred dividends where relevant.
- Trading securities are classified as investing in the generated statement. Under US GAAP their purchases and sales are classified by their nature, often as operating.
- The receivables turnover in the dashboard uses total net sales. The textbook formula uses net credit sales.
