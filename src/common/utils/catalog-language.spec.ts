import { describe, expect, it } from 'vitest';
import { englishGemPackageDescription, englishGemPackageName, legacyGemPackageSearchNames } from './catalog-language';

describe('English built-in catalog presentation', () => {
  it('translates legacy built-in labels without changing custom content', () => {
    expect(englishGemPackageName('Túi Gems Nhỏ')).toBe('Small Gem Pouch');
    expect(englishGemPackageName('My custom package')).toBe('My custom package');
    expect(englishGemPackageDescription('Nạp 20.000đ nhận 110 Gems')).toBe('Get 110 Gems for 20,000 VND');
    expect(englishGemPackageDescription('Custom seasonal offer')).toBe('Custom seasonal offer');
    expect(englishGemPackageDescription(null)).toBe('');
    expect(legacyGemPackageSearchNames('small')).toEqual(['Túi Gems Nhỏ']);
    expect(legacyGemPackageSearchNames('')).toEqual([]);
  });
});
