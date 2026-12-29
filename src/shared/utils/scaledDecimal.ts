/** Parse an exact decimal into scaled integers, accepting a Russian decimal comma. */
export function parseScaledDecimal(raw: string, places: number, maximum: number, maximumLength = 16): number | null {
  const text = raw.trim().replace(',', '.');
  if (!new RegExp(`^(?:\\d+(?:\\.\\d{1,${places}})?|\\.\\d{1,${places}})$`).test(text) || text.length > maximumLength) return null;
  const [whole, fraction = ''] = text.split('.');
  const value = BigInt(whole || '0') * 10n ** BigInt(places) + BigInt(fraction.padEnd(places, '0'));
  return value <= BigInt(maximum) ? Number(value) : null;
}
