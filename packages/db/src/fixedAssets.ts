/**
 * Fixed-asset register (Module 9). Each asset keeps its depreciation method
 * and estimates; depreciation is posted through any date as one adjusting
 * entry, and a disposal first brings depreciation up to date, then removes
 * the asset and records the gain or loss. Voided entries stop counting.
 */
import {
  accumulatedThrough,
  depreciationSchedule,
  disposal,
  divRound,
  mergeLines,
  type AssetSpec,
  type DepreciationMethod,
  type DraftEntry,
  type IsoDate,
  type Minor,
  type PostedEntry,
} from '@ledgerlab/engine';
import type { CompanyFile } from './companyFile';
import { CompanyFileError } from './companyFile';

export interface FixedAsset {
  id: string;
  tag: string;
  name: string;
  assetAccountId: string;
  accumAccountId: string;
  expenseAccountId: string;
  cost: Minor;
  salvage: Minor;
  lifeYears: number;
  method: DepreciationMethod;
  factor: number | null;
  totalUnits: number | null;
  inService: IsoDate;
}

export interface FixedAssetStatus extends FixedAsset {
  /** Depreciation posted so far (entries not voided). */
  accumulated: Minor;
  bookValue: Minor;
  lastPosted: IsoDate | null;
  disposedOn: IsoDate | null;
}

type Result = { ok: true; entries: PostedEntry[] } | { ok: false; errors: { code: string; severity: 'error'; message: string }[] };

export const specOf = (a: FixedAsset): AssetSpec => ({
  cost: a.cost,
  salvage: a.salvage,
  lifeYears: a.lifeYears,
  method: a.method,
  inService: a.inService,
  ...(a.factor !== null && { factor: a.factor }),
  ...(a.totalUnits !== null && { totalUnits: a.totalUnits }),
});

interface Row {
  id: string;
  tag: string;
  name: string;
  asset_account_id: string;
  accum_account_id: string;
  expense_account_id: string;
  cost_minor: number;
  salvage_minor: number;
  life_years: number;
  method: DepreciationMethod;
  factor: number | null;
  total_units: number | null;
  in_service: string;
}

const fail = (message: string): Result => ({ ok: false, errors: [{ code: 'FA_REJECTED', severity: 'error', message }] });

export class FixedAssetService {
  constructor(private readonly file: CompanyFile) {}

  private get db() {
    return this.file.internals();
  }

  async list(): Promise<FixedAssetStatus[]> {
    const rows = await this.db.driver.query<Row>('SELECT * FROM fixed_assets ORDER BY tag');
    const events = await this.db.driver.query<{ asset_id: string; kind: string; event_date: string; amount_minor: number }>(
      `SELECT e.asset_id, e.kind, e.event_date, e.amount_minor FROM fixed_asset_events e JOIN journal_entries j ON j.id = e.je_id WHERE j.status = 'posted' ORDER BY e.event_date`,
    );
    return rows.map((r) => {
      const a: FixedAsset = {
        id: r.id,
        tag: r.tag,
        name: r.name,
        assetAccountId: r.asset_account_id,
        accumAccountId: r.accum_account_id,
        expenseAccountId: r.expense_account_id,
        cost: r.cost_minor,
        salvage: r.salvage_minor,
        lifeYears: r.life_years,
        method: r.method,
        factor: r.factor,
        totalUnits: r.total_units,
        inService: r.in_service,
      };
      const mine = events.filter((e) => e.asset_id === r.id);
      const dep = mine.filter((e) => e.kind === 'depreciation');
      const accumulated = dep.reduce((s, e) => s + e.amount_minor, 0);
      return { ...a, accumulated, bookValue: a.cost - accumulated, lastPosted: dep.at(-1)?.event_date ?? null, disposedOn: mine.find((e) => e.kind === 'disposal')?.event_date ?? null };
    });
  }

  add(input: Omit<FixedAsset, 'id'>): Promise<FixedAsset> {
    return this.db.write(async () => {
      const a: FixedAsset = { ...input, id: this.db.newId(), tag: input.tag.trim(), name: input.name.trim() };
      if (!a.tag || !a.name) throw new CompanyFileError('BAD_ASSET', 'Enter an asset tag and a name.');
      depreciationSchedule(specOf(a), { unitsByYear: [] }); // validates the estimates
      const chart = await this.file.chart();
      const asset = chart.get(a.assetAccountId);
      const accum = chart.get(a.accumAccountId);
      const expense = chart.get(a.expenseAccountId);
      if (!asset || (asset.subtype !== 'ppe' && asset.subtype !== 'intangible')) throw new CompanyFileError('BAD_ASSET', 'Choose a property, plant and equipment or intangible asset account.');
      if (!accum || accum.subtype !== 'contra_asset') throw new CompanyFileError('BAD_ASSET', 'Choose an accumulated depreciation (or amortization) account: a contra asset.');
      if (!expense || expense.type !== 'expense') throw new CompanyFileError('BAD_ASSET', 'Choose an expense account for depreciation.');
      if ((await this.db.driver.query('SELECT 1 FROM fixed_assets WHERE tag = ?', [a.tag])).length) throw new CompanyFileError('DUPLICATE_TAG', `Asset tag ${a.tag} is already used.`);
      const at = this.db.now();
      const audit = this.db.auditWriter();
      await this.db.runBatch(
        [
          {
            sql: `INSERT INTO fixed_assets (id, tag, name, asset_account_id, accum_account_id, expense_account_id, cost_minor, salvage_minor, life_years, method, factor, total_units, in_service, created_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            params: [a.id, a.tag, a.name, a.assetAccountId, a.accumAccountId, a.expenseAccountId, a.cost, a.salvage, a.lifeYears, a.method, a.factor, a.totalUnits, a.inService, at],
          },
          await audit.statement({ at, userName: this.db.user, action: 'asset_add', entity: 'fixed_asset', entityId: a.id, after: a }),
        ],
        audit,
      );
      return a;
    });
  }

  /** Depreciation still to post through `date` for each time-based asset in service and not disposed. */
  async due(date: IsoDate, fiscalYearEndMonth?: number): Promise<{ asset: FixedAssetStatus; amount: Minor }[]> {
    const fyEnd = fiscalYearEndMonth ?? (await this.fyEndMonth());
    return (await this.list())
      .filter((a) => !a.disposedOn && a.method !== 'units_of_output' && a.inService <= date)
      .map((asset) => ({ asset, amount: accumulatedThrough(specOf(asset), date, { fiscalYearEndMonth: fyEnd }) - asset.accumulated }))
      .filter((d) => d.amount > 0);
  }

  private async fyEndMonth(): Promise<number> {
    const fy = (await this.file.fiscalYears())[0];
    return fy ? Number(fy.endDate.slice(5, 7)) : 12;
  }

  /** Post all depreciation due through `date` as one adjusting entry. */
  depreciateThrough(date: IsoDate): Promise<Result> {
    return this.db.write(async () => {
      const due = await this.due(date);
      if (due.length === 0) return fail('No depreciation is due through that date.');
      return this.commitDepreciation(date, due.map((d) => ({ asset: d.asset, amount: d.amount })), 'Depreciation and amortization from the fixed-asset register');
    });
  }

  /** Units-of-output: record depreciation for the units produced in a period. */
  recordUnits(assetId: string, date: IsoDate, units: number): Promise<Result> {
    return this.db.write(async () => {
      const asset = (await this.list()).find((a) => a.id === assetId);
      if (!asset || asset.method !== 'units_of_output' || !asset.totalUnits) return fail('Choose a units-of-output asset.');
      if (asset.disposedOn) return fail('This asset has been disposed of.');
      if (!Number.isSafeInteger(units) || units <= 0) return fail('Enter the units produced as a whole number.');
      const amount = Math.min(divRound((asset.cost - asset.salvage) * units, asset.totalUnits), asset.bookValue - asset.salvage);
      if (amount <= 0) return fail('The asset is fully depreciated.');
      return this.commitDepreciation(date, [{ asset, amount, units }], `Depreciation: ${asset.name}, ${units} units`);
    });
  }

  private async commitDepreciation(date: IsoDate, items: { asset: FixedAssetStatus; amount: Minor; units?: number }[], memo: string): Promise<Result> {
    const draft: DraftEntry = {
      date,
      entryType: 'adjusting',
      source: 'depreciation',
      memo,
      lines: mergeLines(items.flatMap((i) => [{ accountId: i.asset.expenseAccountId, debit: i.amount, credit: 0 }, { accountId: i.asset.accumAccountId, debit: 0, credit: i.amount }])),
    };
    const v = await this.file.validate(draft);
    if (!v.ok) return { ok: false, errors: v.errors.map((e) => ({ code: e.code, severity: 'error' as const, message: e.message })) };
    const id = this.db.newId();
    return this.db.commit([{ id, draft, insert: true }], async () =>
      items.map((i) => ({
        sql: 'INSERT INTO fixed_asset_events (id, asset_id, kind, event_date, amount_minor, units, je_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
        params: [this.db.newId(), i.asset.id, 'depreciation', date, i.amount, i.units ?? null, id],
      })),
    ) as Promise<Result>;
  }

  /** Bring depreciation up to date, then remove the asset and record the gain or loss. */
  dispose(input: { assetId: string; date: IsoDate; proceeds: Minor; cashAccountId: string; gainAccountId: string; lossAccountId: string }): Promise<Result> {
    return this.db.write(async () => {
      const asset = (await this.list()).find((a) => a.id === input.assetId);
      if (!asset) return fail('Choose an asset.');
      if (asset.disposedOn) return fail(`${asset.name} was already disposed of on ${asset.disposedOn}.`);
      if (input.date < asset.inService) return fail('The disposal date is before the asset was placed in service.');
      if (asset.lastPosted && input.date < asset.lastPosted) return fail(`Depreciation is already posted through ${asset.lastPosted}; dispose of it on or after that date.`);
      const catchUp = asset.method === 'units_of_output' ? 0 : Math.max(0, accumulatedThrough(specOf(asset), input.date, { fiscalYearEndMonth: await this.fyEndMonth() }) - asset.accumulated);
      const accumulated = asset.accumulated + catchUp;
      const r = disposal({ cost: asset.cost, accumulated, proceeds: input.proceeds });
      const lines = [
        ...(input.proceeds > 0 ? [{ accountId: input.cashAccountId, debit: input.proceeds, credit: 0 }] : []),
        ...(accumulated > 0 ? [{ accountId: asset.accumAccountId, debit: accumulated, credit: 0 }] : []),
        ...(r.gainLoss < 0 ? [{ accountId: input.lossAccountId, debit: -r.gainLoss, credit: 0 }] : []),
        { accountId: asset.assetAccountId, debit: 0, credit: asset.cost },
        ...(r.gainLoss > 0 ? [{ accountId: input.gainAccountId, debit: 0, credit: r.gainLoss }] : []),
      ];
      const items: { id: string; draft: DraftEntry; insert: true }[] = [];
      const depId = this.db.newId();
      if (catchUp > 0) {
        items.push({ id: depId, insert: true, draft: { date: input.date, entryType: 'standard', source: 'depreciation', memo: `Depreciation to the date of disposal: ${asset.name}`, lines: [{ accountId: asset.expenseAccountId, debit: catchUp, credit: 0 }, { accountId: asset.accumAccountId, debit: 0, credit: catchUp }] } });
      }
      const dispId = this.db.newId();
      const verb = input.proceeds > 0 ? 'Sold' : 'Retired';
      items.push({ id: dispId, insert: true, draft: { date: input.date, entryType: 'standard', source: 'depreciation', memo: `${verb} ${asset.name}: book value ${(r.bookValue / 100).toFixed(2)}, ${r.gainLoss >= 0 ? 'gain' : 'loss'} ${(Math.abs(r.gainLoss) / 100).toFixed(2)}`, lines } });
      for (const it of items) {
        const v = await this.file.validate(it.draft);
        if (!v.ok) return { ok: false, errors: v.errors.map((e) => ({ code: e.code, severity: 'error' as const, message: e.message })) };
      }
      return this.db.commit(items, async () => [
        ...(catchUp > 0 ? [{ sql: 'INSERT INTO fixed_asset_events (id, asset_id, kind, event_date, amount_minor, je_id) VALUES (?, ?, ?, ?, ?, ?)', params: [this.db.newId(), asset.id, 'depreciation', input.date, catchUp, depId] }] : []),
        { sql: 'INSERT INTO fixed_asset_events (id, asset_id, kind, event_date, amount_minor, proceeds_minor, je_id) VALUES (?, ?, ?, ?, ?, ?, ?)', params: [this.db.newId(), asset.id, 'disposal', input.date, r.gainLoss, input.proceeds, dispId] },
      ]) as Promise<Result>;
    });
  }
}

const services = new WeakMap<CompanyFile, FixedAssetService>();
export function fixedAssetsOf(file: CompanyFile): FixedAssetService {
  let s = services.get(file);
  if (!s) services.set(file, (s = new FixedAssetService(file)));
  return s;
}
