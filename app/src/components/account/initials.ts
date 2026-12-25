export function initialsOf(name: string, organization: boolean): string {
  const words = name.split(/\s+/).filter((word) => word !== '');
  if (words.length === 0) return '';
  const picked = words.length === 1 ? words : organization ? words.slice(-2) : [words[0], words[words.length - 1]];
  return picked.map((word) => Array.from(word)[0]).join('').toLocaleUpperCase('vi-VN');
}
