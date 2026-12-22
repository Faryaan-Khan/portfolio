// The regular-month payslip from OfferLens MY (YA 2025 rates), cut down to basic salary only.
// Full engine: https://github.com/Faryaan-Khan/offerlens-my/blob/main/src/lib/payroll.ts
const BANDS: [number, number, number][] = [
  [0, 5_000, 0], [5_000, 20_000, 0.01], [20_000, 35_000, 0.03], [35_000, 50_000, 0.06], [50_000, 70_000, 0.11],
  [70_000, 100_000, 0.19], [100_000, 400_000, 0.25], [400_000, 600_000, 0.26], [600_000, 2_000_000, 0.28], [2_000_000, Infinity, 0.3],
];
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const sen5 = (n: number) => Math.round(n * 20) / 20;

export function payslip(gross: number) {
  const epf = Math.ceil(round2(gross * 0.11));
  const insured = Math.min(gross, 6_000);
  const socso = sen5(insured * 0.005), eis = sen5(insured * 0.002);
  const reliefs = 9_000 + Math.min(epf * 12, 4_000) + Math.min(round2(socso * 12) + round2(eis * 12), 350);
  const income = Math.max(0, round2(gross * 12 - reliefs));
  let tax = 0;
  for (const [from, to, rate] of BANDS) if (income > from) tax += (Math.min(income, to) - from) * rate;
  if (income <= 35_000) tax -= Math.min(400, tax);
  const monthlyTax = round2(round2(tax) / 12);
  return { net: round2(gross - epf - socso - eis - monthlyTax), epf, insurance: round2(socso + eis), tax: monthlyTax };
}
