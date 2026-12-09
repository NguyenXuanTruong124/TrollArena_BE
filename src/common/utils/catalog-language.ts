// Present legacy built-in catalog text in English without changing saved records.
const packageNames: Readonly<Record<string, string>> = {
  'Túi Gems Nhỏ': 'Small Gem Pouch',
  'Túi Gems Vừa': 'Medium Gem Pouch',
  'Rương Gems Đồng': 'Bronze Gem Chest',
  'Rương Gems Bạc': 'Silver Gem Chest',
  'Rương Gems Vàng': 'Gold Gem Chest',
  'Kho Báu Gems Hoàng Gia': 'Royal Gem Treasury',
};

export function englishGemPackageName(value: string): string {
  return packageNames[value] ?? value;
}

export function legacyGemPackageSearchNames(search: string): string[] {
  const query = search.trim().toLowerCase();
  if (!query) return [];
  return Object.entries(packageNames)
    .filter(([, english]) => english.toLowerCase().includes(query))
    .map(([legacy]) => legacy);
}

export function englishGemPackageDescription(value: string | null): string {
  if (!value) return '';
  const match = /^Nạp ([\d.,]+)đ nhận (\d+) Gems$/.exec(value);
  if (!match) return value;
  const amount = Number(match[1].replace(/[.,]/g, ''));
  return `Get ${match[2]} Gems for ${amount.toLocaleString('en-US')} VND`;
}
