const integer = new Intl.NumberFormat("fi-FI", { maximumFractionDigits: 0 });

export function formatNumber(value: number) {
  return integer.format(value);
}

/** "1 kävijä", "2 kävijää" */
export function visitorsText(value: number) {
  return `${formatNumber(value)} ${value === 1 ? "kävijä" : "kävijää"}`;
}

export function pageviewsText(value: number) {
  return `${formatNumber(value)} ${value === 1 ? "sivunkatselu" : "sivunkatselua"}`;
}

/** "46 %", "<1 %" */
export function formatShare(share: number) {
  if (share > 0 && share < 0.005) return "<1 %";
  return `${Math.round(share * 100)} %`;
}
