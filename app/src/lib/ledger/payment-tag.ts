export function inputCarriesTag(input: string, tag: string): boolean {
  const data = input.toLowerCase().replace(/^0x/, '');
  const wanted = tag.toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{64}$/.test(wanted)) return false;
  for (let at = data.indexOf(wanted); at !== -1; at = data.indexOf(wanted, at + 1)) {
    if (at % 2 === 0) return true;
  }
  return false;
}
