/**
 * Formats an INR amount with Indian digit grouping (e.g. ₹1,24,000).
 * Omits decimals when the value is whole (BR-11).
 */
export function formatInr(amount: number | string): string {
  const numeric = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(numeric)) {
    return '₹0';
  }
  const rounded = Math.round(numeric * 100) / 100;
  const isWhole = Math.abs(rounded - Math.trunc(rounded)) < 1e-9;

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  }).format(rounded);
}
