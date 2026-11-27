/**
 * The course: 14 modules and the time-value-of-money appendix. Chapter
 * numbers follow the course plan (module n supports chapter n). Check them
 * against your edition's table of contents.
 */
import { M1_EXERCISES, M1_LESSONS } from './m1';
import { M2_EXERCISES, M2_LESSONS } from './m2';
import { M3_EXERCISES, M3_LESSONS } from './m3';
import { M4_EXERCISES, M4_LESSONS } from './m4';
import { M5_EXERCISES, M5_LESSONS } from './m5';
import { M6_EXERCISES, M6_LESSONS } from './m6';
import { M7_EXERCISES, M7_LESSONS } from './m7';
import { M8_EXERCISES, M8_LESSONS } from './m8';
import { M9_EXERCISES, M9_LESSONS } from './m9';
import { M10_EXERCISES, M10_LESSONS } from './m10';
import { M11_EXERCISES, M11_LESSONS } from './m11';
import { M12_EXERCISES, M12_LESSONS } from './m12';
import { M13_EXERCISES, M13_LESSONS } from './m13';
import { M14_EXERCISES, M14_LESSONS } from './m14';
import { APPA_EXERCISES, APPA_LESSONS } from './appA';
import { SERVICE_MONTH } from './practiceSet';
import type { Exercise, LearnModule } from './types';

const planned = (id: LearnModule['id'], number: string, title: string, summary: string, topics: string[], comingIn: string): LearnModule => ({
  id,
  number,
  title,
  summary,
  chapter: number,
  topics,
  comingIn,
  lessons: [],
  exercises: [],
});

export const MODULES: LearnModule[] = [
  {
    id: 'm1',
    number: '1',
    title: 'Accounting and decision making',
    summary: 'Who uses accounting information, forms of business, the rule makers, the conceptual framework, ethics and the accounting equation.',
    chapter: '1',
    topics: ['Users of accounting information', 'Business forms', 'GAAP, IFRS, FASB, SEC', 'Conceptual framework', 'Ethics', 'Accounting equation'],
    lessons: M1_LESSONS,
    exercises: M1_EXERCISES,
  },
  {
    id: 'm2',
    number: '2',
    title: 'Basic financial statements',
    summary: 'The balance sheet, income statement, statement of retained earnings and statement of cash flows, and how they link.',
    chapter: '2',
    topics: ['Balance sheet', 'Income statement', 'Retained earnings', 'Cash flows', 'Articulation'],
    lessons: M2_LESSONS,
    exercises: M2_EXERCISES,
  },
  {
    id: 'm3',
    number: '3',
    title: 'The accounting cycle: capturing economic events',
    summary: 'Accounts, debits and credits, the journal, posting to the ledger, and the trial balance.',
    chapter: '3',
    topics: ['Chart of accounts', 'Debit/credit rules', 'General journal', 'Posting', 'Trial balance'],
    lessons: M3_LESSONS,
    exercises: M3_EXERCISES,
  },
  {
    id: 'm4',
    number: '4',
    title: 'Accruals and deferrals',
    summary: 'Accrual accounting and the adjusting entries for prepaids, supplies, depreciation, unearned revenue and accruals.',
    chapter: '4',
    topics: ['Accrual vs cash basis', 'Deferrals', 'Accruals', 'Depreciation', 'Adjusted trial balance'],
    lessons: M4_LESSONS,
    exercises: M4_EXERCISES,
  },
  {
    id: 'm5',
    number: '5',
    title: 'Reporting financial results',
    summary: 'Statements from the adjusted trial balance, the classified balance sheet, closing entries, the post-closing trial balance and the worksheet, then a full practice set.',
    chapter: '5',
    topics: ['Classified balance sheet', 'Closing entries', 'Post-closing trial balance', 'Worksheet', 'Practice set'],
    lessons: M5_LESSONS,
    exercises: M5_EXERCISES,
    practiceSets: [SERVICE_MONTH],
  },
  {
    id: 'm6',
    number: '6',
    title: 'Merchandising activities',
    summary: 'Perpetual and periodic systems, purchases, sales, returns, discounts, freight terms and gross profit, using real business forms.',
    chapter: '6',
    topics: ['Perpetual vs periodic', 'FOB terms', 'Discounts', 'Returns', 'Gross profit'],
    lessons: M6_LESSONS,
    exercises: M6_EXERCISES,
  },
  {
    id: 'm7',
    number: '7',
    title: 'Financial assets',
    summary: 'Cash and internal control, bank reconciliations, petty cash, receivables and the allowance method, notes receivable and marketable securities.',
    chapter: '7',
    topics: ['Bank reconciliation', 'Petty cash', 'Allowance method', 'Aging', 'Notes receivable', 'Securities'],
    lessons: M7_LESSONS,
    exercises: M7_EXERCISES,
  },
  {
    id: 'm8',
    number: '8',
    title: 'Inventories and cost of goods sold',
    summary: 'Specific identification, FIFO, LIFO and average cost in periodic and perpetual systems; lower of cost and NRV; inventory errors and turnover.',
    chapter: '8',
    topics: ['Cost flow methods', 'Perpetual vs periodic costing', 'LCNRV', 'Inventory errors', 'Turnover'],
    lessons: M8_LESSONS,
    exercises: M8_EXERCISES,
  },
  {
    id: 'm9',
    number: '9',
    title: 'Plant and intangible assets',
    summary: 'Cost of plant assets, straight-line, units-of-output and declining-balance depreciation, partial years, revisions, disposals, impairment and intangibles.',
    chapter: '9',
    topics: ['Capitalization', 'Depreciation methods', 'Disposals', 'Impairment', 'Intangibles'],
    lessons: M9_LESSONS,
    exercises: M9_EXERCISES,
  },
  {
    id: 'm10',
    number: '10',
    title: 'Liabilities',
    summary: 'Current liabilities, notes payable, payroll, bonds with effective-interest amortization, installment notes, leases, contingencies and warranties.',
    chapter: '10',
    topics: ['Notes payable', 'Payroll', 'Bonds', 'Installment notes', 'Contingencies'],
    lessons: M10_LESSONS,
    exercises: M10_EXERCISES,
  },
  {
    id: 'm11',
    number: '11',
    title: 'Stockholders’ equity: paid-in capital',
    summary: 'Corporations, issuing common and preferred stock, cash dividends and arrears, treasury stock and book value per share.',
    chapter: '11',
    topics: ['Stock issuance', 'Preferred dividends', 'Treasury stock', 'Book value per share'],
    lessons: M11_LESSONS,
    exercises: M11_EXERCISES,
  },
  {
    id: 'm12',
    number: '12',
    title: 'Income and changes in retained earnings',
    summary: 'Continuing and discontinued operations, comprehensive income, EPS, stock dividends and splits, prior-period adjustments.',
    chapter: '12',
    topics: ['Discontinued operations', 'EPS', 'Stock dividends', 'Splits', 'Prior-period adjustments'],
    lessons: M12_LESSONS,
    exercises: M12_EXERCISES,
  },
  {
    id: 'm13',
    number: '13',
    title: 'Statement of cash flows',
    summary: 'Operating, investing and financing activities; the indirect and direct methods; noncash activities; free cash flow.',
    chapter: '13',
    topics: ['Indirect method', 'Direct method', 'Investing and financing', 'Free cash flow'],
    lessons: M13_LESSONS,
    exercises: M13_EXERCISES,
  },
  {
    id: 'm14',
    number: '14',
    title: 'Financial statement analysis',
    summary: 'Horizontal and vertical analysis, and liquidity, activity, solvency, profitability and market ratios.',
    chapter: '14',
    topics: ['Trend analysis', 'Common-size statements', 'Ratios', 'Interpretation'],
    lessons: M14_LESSONS,
    exercises: M14_EXERCISES,
  },
  {
    id: 'appA',
    number: 'A',
    title: 'Appendix: time value of money',
    summary: 'Present and future values of single amounts and annuities, tied to loans, bonds and leases.',
    chapter: 'Appendix',
    topics: ['PV/FV', 'Annuities', 'Loan payments', 'Bond prices'],
    lessons: APPA_LESSONS,
    exercises: APPA_EXERCISES,
  },
];

export const moduleById = (id: string): LearnModule | undefined => MODULES.find((m) => m.id === id);

export const exerciseById = (id: string): Exercise | undefined => MODULES.flatMap((m) => m.exercises).find((e) => e.id === id);
