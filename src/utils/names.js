export function splitName(full = '') {
  const parts = full.trim().split(/\s+/);
  if (parts.length < 2) return { first: '', last: full };
  // Keep suffixes with the last name: "Marvin Harrison Jr."
  const suffix = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(parts[parts.length - 1]);
  const lastCount = suffix && parts.length > 2 ? 2 : 1;
  return { first: parts.slice(0, -lastCount).join(' '), last: parts.slice(-lastCount).join(' ') };
}
