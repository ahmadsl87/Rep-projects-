# M9: Module 10, liabilities, and Appendix A, time value of money

## Features
- **Reports → Schedules**, three calculators. They do not post anything.
  - **Bond amortization**: price, discount or premium, and a full schedule. Effective-interest or straight-line; annual, semiannual or quarterly payments.
  - **Installment note** schedule.
  - **Present and future value** of single amounts and ordinary annuities.
- **New accounts in every chart:**
  - Payroll Taxes Payable (described as FICA and unemployment)
  - Income Tax Withholding Payable
  - Estimated Warranty Liability
  - Warranty Expense
- **Sales tax:** Sales Tax Payable stays in the merchandiser charts. A core copy was tried, but it clashed with the existing account id.

## Engine
- `tvm.ts`:
  - Factors: `pvFactor`, `fvFactor`, `pvAnnuityFactor`, `fvAnnuityFactor`.
  - Amounts (rounded to cents): `presentValue`, `futureValue`, `presentValueOfAnnuity`, `futureValueOfAnnuity`, `annuityPayment`.
- `liabilities.ts`:
  - Bonds: `bondPrice`, `bondSchedule` (effective or straight-line; the last period plugs to face) and `bondRetirement`.
  - Notes: `installmentSchedule` (pays off to exactly zero).
  - Payroll: `payroll()` handles the Social Security and unemployment wage bases.
- **Hand-computed checks:**
  - $10,000 due in 3 years at 10% has a present value of $7,513.15.
  - $1,000 for 5 years at 8% grows to $1,469.33.
  - The present value of $1,000 a year for 5 years at 10% is $3,790.79.
  - A $20,000 loan at 8% for 36 months has a payment of $626.73. The first payment is $133.33 interest and $493.40 principal.
  - **Bonds at a discount:** $100,000 of 8% semiannual bonds for 5 years at a 10% market rate are priced at $92,278.27. First-period interest is $4,613.91, amortization $613.91, and carrying value $92,892.18.
  - **Bonds at a premium:** at a 6% market rate the price is $108,530.20 and first-period interest is $3,255.91.
  - **Straight-line amortization:** $772.17 per period.
  - **Payroll:**
    - On $2,000 gross pay: FICA $153, net pay $1,607, employer taxes $273.
    - With $6,500 already earned this year: FUTA is $3 and SUTA is $27.

## Payroll rates are illustrative
`ILLUSTRATIVE_PAYROLL_RATES` uses:
- Social Security 6.2%, on wages up to $170,000. The $170,000 is a round number, not any specific year's wage base.
- Medicare 1.45%.
- FUTA 0.6% and SUTA 5.4%, each on the first $7,000.

Each exercise states the rates it uses. These figures are **not verified** for any tax year and must not be used for real payroll.

## Content
- **Module 10 lessons (5):** current liabilities and notes payable; payroll; bonds; installment notes, leases (ASC 842 in outline), contingencies and warranties; a worked bond-discount example.
- **Module 10 exercises (8):** note across year end (journal); payroll calculation; payroll entries (journal); bond price; bond entries (journal, corporation chart); contingencies (classify); case: bond schedule and retirement; case: installment note.
- **Appendix A lessons (3):** concepts, uses in accounting, worked example.
- **Appendix A exercises (4):** single amounts; annuities; case: loans and bond prices; case: comparing payment plans.
- Answers that depend on table rounding accept a stated tolerance.
