export interface GemPackage {
  id: string;
  name: string;
  amountVnd: number;
  baseGems: number;
  bonusGems: number;
  totalGems: number;
  bonusPercent: number;
  description: string;
  isPopular?: boolean;
}

export const GEM_PACKAGES: GemPackage[] = [
  {
    id: 'GEM_50',
    name: 'Túi Gems Nhỏ',
    amountVnd: 10000,
    baseGems: 50,
    bonusGems: 0,
    totalGems: 50,
    bonusPercent: 0,
    description: 'Nạp 10.000đ nhận 50 Gems',
  },
  {
    id: 'GEM_110',
    name: 'Túi Gems Vừa',
    amountVnd: 20000,
    baseGems: 100,
    bonusGems: 10,
    totalGems: 110,
    bonusPercent: 10,
    description: 'Nạp 20.000đ nhận 110 Gems (+10% Bonus)',
    isPopular: true,
  },
  {
    id: 'GEM_300',
    name: 'Rương Gems Đồng',
    amountVnd: 50000,
    baseGems: 250,
    bonusGems: 50,
    totalGems: 300,
    bonusPercent: 20,
    description: 'Nạp 50.000đ nhận 300 Gems (+20% Bonus)',
  },
  {
    id: 'GEM_650',
    name: 'Rương Gems Bạc',
    amountVnd: 100000,
    baseGems: 500,
    bonusGems: 150,
    totalGems: 650,
    bonusPercent: 30,
    description: 'Nạp 100.000đ nhận 650 Gems (+30% Bonus)',
    isPopular: true,
  },
  {
    id: 'GEM_1400',
    name: 'Rương Gems Vàng',
    amountVnd: 200000,
    baseGems: 1000,
    bonusGems: 400,
    totalGems: 1400,
    bonusPercent: 40,
    description: 'Nạp 200.000đ nhận 1400 Gems (+40% Bonus)',
  },
  {
    id: 'GEM_4000',
    name: 'Kho Báu Gems Hoàng Gia',
    amountVnd: 500000,
    baseGems: 2500,
    bonusGems: 1500,
    totalGems: 4000,
    bonusPercent: 60,
    description: 'Nạp 500.000đ nhận 4000 Gems (+60% SIÊU KHUYẾN MÃI)',
  },
];

// Tỷ lệ nạp tiền tùy biến mặc định: 1.000 VND = 5 Gems
export const DEFAULT_GEMS_PER_1000_VND = 5;

export function calculateGemsFromAmount(amountVnd: number): {
  baseGems: number;
  bonusGems: number;
  totalGems: number;
} {
  // Tìm gói tương ứng nếu có
  const matchedPackage = GEM_PACKAGES.find((p) => p.amountVnd === amountVnd);
  if (matchedPackage) {
    return {
      baseGems: matchedPackage.baseGems,
      bonusGems: matchedPackage.bonusGems,
      totalGems: matchedPackage.totalGems,
    };
  }

  // Nếu nạp số tiền khác, tính theo tỷ lệ 1.000 VND = 5 Gems
  const baseGems = Math.floor((amountVnd / 1000) * DEFAULT_GEMS_PER_1000_VND);
  let bonusPercent = 0;
  if (amountVnd >= 500000) bonusPercent = 0.5;
  else if (amountVnd >= 200000) bonusPercent = 0.4;
  else if (amountVnd >= 100000) bonusPercent = 0.3;
  else if (amountVnd >= 50000) bonusPercent = 0.2;
  else if (amountVnd >= 20000) bonusPercent = 0.1;

  const bonusGems = Math.floor(baseGems * bonusPercent);
  return {
    baseGems,
    bonusGems,
    totalGems: baseGems + bonusGems,
  };
}
