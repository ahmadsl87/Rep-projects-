/** Credit terms such as "2/10, n/30": 2% discount if paid within 10 days, otherwise due in 30. */
import { addDays, type IsoDate } from './dates';
import { divRound, type Minor } from './money';

export interface CreditTerms {
  /** Discount in basis points (2% = 200). */
  discountBp: number;
  discountDays: number;
  netDays: number;
  label: string;
}

export function parseTerms(text: string): CreditTerms {
  const t = text.trim().toLowerCase().replace(/\s+/g, '');
  const withDiscount = /^(\d+(?:\.\d+)?)\/(\d+),n\/(\d+)$/.exec(t);
  if (withDiscount) {
    const discountBp = Math.round(Number(withDiscount[1]) * 100);
    return { discountBp, discountDays: Number(withDiscount[2]), netDays: Number(withDiscount[3]), label: `${withDiscount[1]}/${withDiscount[2]}, n/${withDiscount[3]}` };
  }
  const net = /^n\/(\d+)$/.exec(t);
  if (net) return { discountBp: 0, discountDays: 0, netDays: Number(net[1]), label: `n/${net[1]}` };
  if (t === '' || t === 'cash' || t === 'dueonreceipt') return { discountBp: 0, discountDays: 0, netDays: 0, label: 'Due on receipt' };
  throw new RangeError(`"${text}" is not a recognised credit term. Use a form like "2/10, n/30" or "n/30".`);
}

export function dueDate(invoiceDate: IsoDate, terms: CreditTerms): IsoDate {
  return addDays(invoiceDate, terms.netDays);
}

export function discountDeadline(invoiceDate: IsoDate, terms: CreditTerms): IsoDate | null {
  return terms.discountBp > 0 ? addDays(invoiceDate, terms.discountDays) : null;
}

/** The discount available when `amount` is paid on `paidOn` (0 once the discount period has passed). */
export function discountFor(amount: Minor, invoiceDate: IsoDate, paidOn: IsoDate, terms: CreditTerms): Minor {
  const deadline = discountDeadline(invoiceDate, terms);
  if (!deadline || paidOn > deadline) return 0;
  return divRound(amount * terms.discountBp, 10000);
}
