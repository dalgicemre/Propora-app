# Financial Formulas and Assumptions

This document is the specification for PROPORA's calculation engine
(`src/lib/finance`). Every number shown in the app comes from the formulas
below. Each formula is implemented as a pure, deterministic TypeScript
function and covered by automated tests (`src/lib/finance/__tests__`).

**Generative AI never performs these calculations.** AI features may explain
results, but they never produce the numbers.

## 1. Conventions

| Topic | Convention |
|---|---|
| Arithmetic | `decimal.js` with 34 significant digits, half-even rounding internally. No binary floating point for money. |
| Rounding | Only for display/storage, in the currency's ISO 4217 minor unit (JPY 0, KWD 3, most others 2), half away from zero. |
| Rates | Decimal fractions in the engine (`0.05` = 5 %). The UI multiplies by 100 for display. |
| Period | "Annual" metrics refer to the **first year of ownership** unless stated otherwise. |
| Currency | All inputs of one analysis are in the property currency. Conversion uses only user-supplied or provider rates with date and source. Rates are never invented. |
| Missing values | Omitted optional inputs count as zero **and** are reported as missing by the data-quality module. |
| Undefined results | A metric that has no mathematical meaning (e.g. a payback period with negative NOI) is returned as *unavailable* with a reason code, never as `NaN`, `Infinity` or a clamped number. |

Unavailable reason codes: `missing_input`, `invalid_input`, `zero_denominator`,
`non_positive_denominator`, `non_positive_noi`, `no_debt`, `no_sign_change`,
`multiple_solutions`, `no_solution`, `missing_fx_rate`.

## 2. Costs entered as amounts or percentages

Every cost is either a fixed amount or `rate × base`. Allowed bases:

| Cost group | Allowed bases |
|---|---|
| Acquisition costs | purchase price, property value, loan amount |
| Operating expenses, capex reserve | purchase price, property value (at the start of the year), scheduled rent, effective (collected) rent |
| Loan amount | purchase price (LTV at purchase), property value |
| Financing fees | loan amount, purchase price |
| Selling costs | sale price |

Fixed operating expenses are **annual** amounts and grow with the expense
growth rate. Percentage-based expenses follow their base (rent-based ones grow
with rent, value-based ones with property value).

## 3. Acquisition

```
Transaction costs      = purchase taxes + registration + legal fees + agent commission + other acquisition costs
Initial capex          = renovation + furnishing
Total acquisition cost = purchase price + transaction costs + initial capex
```

Financing fees are **not** part of total acquisition cost; they are part of
initial cash invested.

```
Down payment          = purchase price − loan amount
Initial cash invested = down payment + transaction costs + initial capex + financing fees
                      = total acquisition cost − loan amount + financing fees
```

## 4. Income and NOI

```
Scheduled rent (annual)  = monthly rent × 12 × (1 + rent growth)^(year − 1)
Effective rental income  = scheduled rent × (1 − vacancy rate)
Other operating income   = other monthly income × 12 × (1 + rent growth)^(year − 1)
Net operating income     = effective rental income + other operating income − operating expenses
```

Vacancy applies to rent only, as specified. NOI **excludes** mortgage debt
service, income taxes, depreciation and capital expenditure.

## 5. Headline metrics (year one)

| Metric | Formula | Unavailable when |
|---|---|---|
| Gross rental yield | annual scheduled rent / purchase price | price ≤ 0 |
| Net rental yield (on acquisition cost) | NOI / total acquisition cost | cost ≤ 0 |
| Capitalization rate | NOI / current market value | value ≤ 0 |
| Annual pre-tax cash flow | NOI − annual debt service − capex reserve | — |
| Cash-on-cash return | annual pre-tax cash flow / initial cash invested | initial cash ≤ 0 (fully financed) |
| Loan-to-value | outstanding loan balance / current property value | no loan |
| Debt service coverage ratio | NOI / annual debt service | no loan (`no_debt`) |
| Simple unleveraged payback | total acquisition cost / NOI | NOI ≤ 0 (`non_positive_noi`) |
| Price per m² | purchase price / area | area missing or ≤ 0 |
| Return on equity (cash basis) | annual pre-tax cash flow / (current value − loan balance) | equity ≤ 0 |
| Break-even occupancy | see below | scheduled rent × (1 − variable rate) ≤ 0 |

If no current market value is given, cap rate, LTV and ROE use the purchase
price and carry the note `basis_purchase_price`, which the UI displays.

**Break-even occupancy.** The share `o` of scheduled rent that must be
collected for pre-tax cash flow to be zero. Expenses charged as a percentage of
collected rent (e.g. management fees) shrink with occupancy, so they are
solved for exactly rather than treated as fixed:

```
o × R × (1 − v) + I − F − DS − C = 0
o = (F + DS + C − I) / (R × (1 − v))
```

`R` scheduled rent, `v` total rate of expenses based on collected rent, `I`
other income, `F` all other operating expenses, `DS` debt service, `C` capex
reserve. A value above 100 % means rent alone cannot cover costs; a negative
value is reported as 0 %.

## 6. Mortgages

```
M = P × r × (1 + r)^n / ((1 + r)^n − 1)        (r ≠ 0)
M = P / n                                       (r = 0)
```

`P` principal, `n` number of monthly payments, `r` periodic rate:

- `nominal_monthly` (default): `r = annual rate / 12`
- `effective_annual`: `r = (1 + annual rate)^(1/12) − 1`

Interest-only months pay `balance × r`; the remaining months amortize the
full principal with the annuity formula. A loan that is interest-only for its
whole term repays the principal as a balloon with the final payment. Each row
of the amortization schedule holds payment, interest, principal and closing
balance. The final payment absorbs any residual so the balance ends at exactly
zero. Annual debt service is the sum of that year's twelve payments.

Remaining balance after `k` payments is taken from the schedule and tested
against the closed form `B_k = P(1 + r)^k − M((1 + r)^k − 1)/r`.

## 7. Projections and exit

For each year `t = 1 … H` (H = holding period: 1, 5, 10, 20 or 30 years in the
product, any whole number from 1 to 50 in the engine):

```
Property value (end of year t) = V₀ × (1 + appreciation)^t
Cash flow_t = NOI_t − debt service_t − capex reserve_t
```

`V₀` is the current market value, or the purchase price when none is given.

At the end of year `H`:

```
Sale price         = V₀ × (1 + appreciation)^H
Net sale proceeds  = sale price − selling costs − outstanding loan balance
```

Explicit equity cash flows used for IRR, NPV and equity multiple:

```
CF₀ = −initial cash invested
CF_t = cash flow_t                     (t = 1 … H − 1)
CF_H = cash flow_H + net sale proceeds
```

- **NPV** = Σ CF_t / (1 + discount rate)^t. Unavailable without a discount rate.
- **Equity multiple** = Σ positive cash flows / Σ |negative cash flows|. Negative
  annual cash flows count as additional equity contributed.
- **Total profit** = Σ CF_t. **Cumulative cash flow** is the running sum.

### Nominal, inflation-adjusted and currency-adjusted returns

| Series | Cash flow `t` | Return |
|---|---|---|
| Nominal | `CF_t` in property currency | IRR of nominal flows |
| Inflation-adjusted (real) | `CF_t / (1 + inflation)^t` | IRR of real flows = (1 + nominal IRR)/(1 + inflation) − 1 |
| Currency-adjusted | `CF_t × FX₀ × (1 + FX change)^t` | IRR in the reporting currency |

`FX₀` is units of reporting currency per unit of property currency, as
supplied by the user or a data provider (with date). `FX change` is the
user's assumption for the property currency's annual change against the
reporting currency. Without `FX₀` the currency-adjusted return is unavailable
(`missing_fx_rate`).

## 8. IRR and XIRR

The IRR is the rate `r > −100 %` with NPV(r) = 0. It is solved numerically:

1. If cash flows never change sign → `no_sign_change`.
2. NPV is scanned on a fine log-spaced grid of rates from −99.99 % to
   +10,000 % per period to find every sign change. The scan uses a scaled form
   that cannot overflow, even for 360 monthly flows.
3. Exactly one root → refined by bisection in decimal arithmetic to 1e-12.
   More than one root → `multiple_solutions` (the IRR is ambiguous, so none is
   returned). No root in range → `no_solution`.

Cash flows with more than one sign change that still have a unique root carry
the note `non_conventional_cash_flows`.

**XIRR** applies the same solver to dated cash flows with Actual/365 timing
(`t = days since first flow / 365`), matching common spreadsheet XIRR/XNPV.

## 9. Scenarios

Pessimistic and optimistic scenarios shift the base assumptions by fixed rate
points (users can edit them):

| Assumption | Pessimistic | Optimistic |
|---|---|---|
| Rent growth | −1.0 pt | +1.0 pt |
| Expense growth | +1.0 pt | −0.5 pt |
| Appreciation | −2.0 pt | +1.0 pt |
| Vacancy | +5.0 pt | −2.0 pt |
| Interest rate (variable-rate loans only) | +1.0 pt | −0.5 pt |

Vacancy stays within 0–100 %, growth rates stay above −99 %, and a loan quoted
at a non-negative rate is never stressed below 0 %. Scenarios are stress
tests, not forecasts.

## 10. Data quality

Each key input can be tagged as a **confirmed** fact, an **estimate** or an
**assumption**. Values copied from a property listing are tagged **listing**:
they are what the seller or agent states, not independently checked, so they
rank between confirmed facts and estimates. Untagged values count as estimates.

| Field | Weight |
|---|---|
| Purchase price, monthly rent | 3 each |
| Acquisition costs, operating expenses | 2 each |
| Vacancy, market value, area, financing (when leveraged) | 1 each |

```
Completeness = Σ weight of provided fields / Σ weight of expected fields
Reliability  = Σ (weight × factor) / Σ weight of provided fields
factor: confirmed 1.0, listing 0.8, estimate 0.6, assumption 0.3
```

Price kinds (asking / offer / agreed / transaction) and valuation kinds
(appraisal / comparable sales / owner estimate / automated estimate) are stored
and shown with every figure, so an asking price is never presented as a
transaction price.

## 11. Comparison scoring

1. For each weighted criterion, collect every candidate's value.
2. Min–max normalise across the compared candidates: best = 1, worst = 0,
   respecting direction (e.g. lower price is better). If all candidates are
   equal, every one gets 0.5.
3. Score = 100 × Σ(weight × normalised value) / Σ(weight of criteria the
   candidate has data for).
4. Coverage = share of the total weight for which the candidate had data.
   Missing values are excluded, never treated as zero, and the coverage is shown.
5. Mixed currencies: money criteria (purchase price, total acquisition cost,
   price per m², monthly rent, monthly cash flow, initial cash, projected exit
   value) are converted to the user's reporting currency before normalising,
   using the user's own dated exchange rate, or else the rate saved with that
   analysis. If neither exists, those criteria count as missing for that
   candidate. Ratios (yields, IRR, DSCR, payback) are currency-free and are
   never converted.

Preset weights (users can change any of them):

| Preset | Weights |
|---|---|
| Balanced | net yield 3, IRR 3, cash-on-cash 2, payback 1, DSCR 1, completeness 1, reliability 1 |
| Income | net yield 4, monthly cash flow 3, cash-on-cash 3, DSCR 2, completeness 1, reliability 1 |
| Growth | IRR 4, projected exit value 3, price/m² 1, net yield 1, completeness 1, reliability 1 |
| Low capital | initial cash 4, total acquisition cost 2, cash-on-cash 2, DSCR 1, completeness 1 |

The score ranks properties **relative to each other within one comparison**.
It is not a forecast, and no property is ever labelled a guaranteed or
recommended investment.

## 12. Risk flags (not a risk score)

| Flag | Rule | Severity |
|---|---|---|
| `negative_cash_flow` | year-one pre-tax cash flow < 0 | high |
| `dscr_below_one` | DSCR < 1.00 | high |
| `dscr_thin` | 1.00 ≤ DSCR < 1.25 | warning |
| `high_ltv` | LTV > 80 % | warning |
| `high_break_even_occupancy` | break-even > 90 % (high if > 100 %) | warning / high |
| `no_payback` | NOI ≤ 0 | high |
| `long_payback` | payback > 25 years | warning |
| `high_vacancy_assumption` | vacancy > 15 % | info |
| `currency_mismatch` | property currency ≠ reporting currency | info |
| `low_data_completeness` | completeness < 60 % | warning |
| `rent_not_confirmed` | rent tagged as estimate or assumption | info |
| `price_is_asking` | price is an asking price | info |
| `irr_unavailable` | IRR cannot be determined | info |
| `negative_exit_equity` | net sale proceeds < 0 | high |

The thresholds are common underwriting rules of thumb, not guarantees.

## 13. Worked example (from the test suite)

All-cash purchase in EUR: price 200,000; 80 m²; rent 1,000/month; vacancy 5 %;
purchase tax 4 %, legal 1,500, agent 2 %, renovation 5,000, furnishing 3,000;
maintenance 1,200/yr, insurance 400/yr, property tax 0.2 % of value,
management 8 % of collected rent.

| Item | Value |
|---|---|
| Total acquisition cost | 221,500 |
| Effective rent | 11,400 |
| Operating expenses | 2,912 |
| NOI | 8,488 |
| Gross yield | 6.00 % |
| Net yield | 3.83 % |
| Cap rate (on price) | 4.24 % |
| Payback | 26.1 years |
| Break-even occupancy | 18.1 % |

With a 75 % loan at 5 % over 25 years and a 1 % fee: monthly payment 876.89,
annual debt service 10,522.62, initial cash 73,000, cash flow −2,034.62,
cash-on-cash −2.79 %, DSCR 0.81, break-even occupancy 113.4 %.

## 14. Disclaimer shown in the product

Projections are estimates based on the user's inputs and assumptions. They are
not guarantees of future rental income, appreciation or returns, and they are
not financial, tax or legal advice.
