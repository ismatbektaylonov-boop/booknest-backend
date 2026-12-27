export function isIanaTimezone(value: unknown): boolean {
  if (
    typeof value !== 'string' ||
    value.length > 100 ||
    !/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(value)
  )
    return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
