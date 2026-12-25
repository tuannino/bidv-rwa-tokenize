export type ProjectStatus = 'OPERATING' | 'COMMISSIONING' | 'MAINTENANCE';

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  OPERATING: 'Đang phát điện',
  COMMISSIONING: 'Chạy thử nghiệm thu',
  MAINTENANCE: 'Bảo trì',
};

export type ProjectRegion = 'ONSHORE_HIGHLAND' | 'ONSHORE_COASTAL' | 'NEARSHORE';

export const REGION_LABELS: Record<ProjectRegion, string> = {
  ONSHORE_HIGHLAND: 'Trên bờ, Cao nguyên',
  ONSHORE_COASTAL: 'Trên bờ, Ven biển',
  NEARSHORE: 'Gần bờ',
};

export interface WindProject {
  id: string;
  code: string;
  name: string;
  location: string;
  region: ProjectRegion;
  capacityMw: number;
  turbines: number;
  wptIssued: number;
  generationMwh: number;
  capacityFactorPct: number;
  ppaPricePerKwh: number;
  status: ProjectStatus;
  commissionedAt: string;
  operatorAddress: string;
  txHash: string;
  tokenSymbol: string;
  onChain: boolean;
}

export const MOCK_PROJECTS: WindProject[] = [
  {
    id: 'WIND-AVN-01',
    code: 'WIND-AVN-01',
    name: 'Điện gió An Viên',
    location: 'An Viên',
    region: 'NEARSHORE',
    capacityMw: 99.2,
    turbines: 62,
    wptIssued: 185_000,
    generationMwh: 214_600,
    capacityFactorPct: 38.4,
    ppaPricePerKwh: 1_927,
    status: 'OPERATING',
    commissionedAt: '18/03/2025',
    operatorAddress: 'operator.bidv.eth',
    txHash: '0xed3e4ec1...7d66',
    tokenSymbol: 'WPT',
    onChain: true,
  },
  {
    id: 'WIND-PQY-02',
    code: 'WIND-PQY-02',
    name: 'Điện gió Phú Quý',
    location: 'Phú Quý (Bình Thuận)',
    region: 'ONSHORE_COASTAL',
    capacityMw: 30.0,
    turbines: 12,
    wptIssued: 100_000,
    generationMwh: 128_450,
    capacityFactorPct: 33.1,
    ppaPricePerKwh: 1_813,
    status: 'OPERATING',
    commissionedAt: '02/11/2025',
    operatorAddress: 'operator.bidv.eth',
    txHash: '0xfca87b5e...33af',
    tokenSymbol: 'WPT-PQY',
    onChain: false,
  },
  {
    id: 'WIND-NTH-03',
    code: 'WIND-NTH-03',
    name: 'Điện gió Ninh Thuận',
    location: 'Ninh Thuận',
    region: 'ONSHORE_COASTAL',
    capacityMw: 19.0,
    turbines: 8,
    wptIssued: 50_000,
    generationMwh: 69_630,
    capacityFactorPct: 35.7,
    ppaPricePerKwh: 1_813,
    status: 'MAINTENANCE',
    commissionedAt: '25/06/2026',
    operatorAddress: 'operator.bidv.eth',
    txHash: '0xc3bef42f...1b1b',
    tokenSymbol: 'WPT-NTH',
    onChain: false,
  },
];

export interface GenerationPoint {
  period: string;
  generationMwh: number;
  profitVndBn: number;
}

export const MOCK_GENERATION_SERIES: GenerationPoint[] = [
  { period: '02/2026', generationMwh: 24_180, profitVndBn: 11.2 },
  { period: '03/2026', generationMwh: 27_640, profitVndBn: 13.1 },
  { period: '04/2026', generationMwh: 31_900, profitVndBn: 15.4 },
  { period: '05/2026', generationMwh: 29_450, profitVndBn: 14.0 },
  { period: '06/2026', generationMwh: 34_720, profitVndBn: 16.8 },
  { period: '07/2026', generationMwh: 33_180, profitVndBn: 15.9 },
];

export function findProjectBySymbol(symbol: string): WindProject | undefined {
  return MOCK_PROJECTS.find(
    (project) => project.tokenSymbol.toLowerCase() === symbol.toLowerCase(),
  );
}

export const MOCK_WIND_STATS = {
  projects: MOCK_PROJECTS.length,
  totalCapacityMw: 148.2,
  wptIssued: 335_000,
  whitelistedInvestors: 128,
  cumulativeGenerationMwh: 412_680,
  profitDistributedVndBn: 5.8,
  distributionPeriods: 6,
  pendingReconciliations: 0,
} as const;
