export type DvTypeKey =
  | "GOODS_VAT"
  | "GOODS_NON_VAT"
  | "SERVICE_VAT"
  | "SERVICE_NON_VAT";

export interface DvTypeConfig {
  key: DvTypeKey;
  label: string;
  shortLabel: string;
  category: "GOODS" | "SERVICE";
  isVatable: boolean;
  rate1: number;
  rate2: number;
  rate1Label: string;
  rate2Label: string;
  description: string;
}

export const DV_TYPE_CONFIGS: Record<DvTypeKey, DvTypeConfig> = {
  GOODS_VAT: {
    key: "GOODS_VAT",
    label: "Goods - Vatable (1% & 5%)",
    shortLabel: "Goods (VAT)",
    category: "GOODS",
    isVatable: true,
    rate1: 0.01,
    rate2: 0.05,
    rate1Label: "1%",
    rate2Label: "5%",
    description: "Tax base = Gross / 1.12; EWT 1% + GMP-VAT 5%",
  },
  GOODS_NON_VAT: {
    key: "GOODS_NON_VAT",
    label: "Goods - Non-VAT (1% & 3%)",
    shortLabel: "Goods (Non-VAT)",
    category: "GOODS",
    isVatable: false,
    rate1: 0.01,
    rate2: 0.03,
    rate1Label: "1%",
    rate2Label: "3%",
    description: "Tax base = Gross; EWT 1% + Percentage Tax 3%",
  },
  SERVICE_VAT: {
    key: "SERVICE_VAT",
    label: "Service - Vatable (2% & 5%)",
    shortLabel: "Service (VAT)",
    category: "SERVICE",
    isVatable: true,
    rate1: 0.02,
    rate2: 0.05,
    rate1Label: "2%",
    rate2Label: "5%",
    description: "Tax base = Gross / 1.12; EWT 2% + GMP-VAT 5%",
  },
  SERVICE_NON_VAT: {
    key: "SERVICE_NON_VAT",
    label: "Service - Non-VAT (2% & 3%)",
    shortLabel: "Service (Non-VAT)",
    category: "SERVICE",
    isVatable: false,
    rate1: 0.02,
    rate2: 0.03,
    rate1Label: "2%",
    rate2Label: "3%",
    description: "Tax base = Gross; EWT 2% + Percentage Tax 3%",
  },
};

export const DV_TYPE_LIST: DvTypeConfig[] = [
  DV_TYPE_CONFIGS.GOODS_VAT,
  DV_TYPE_CONFIGS.GOODS_NON_VAT,
  DV_TYPE_CONFIGS.SERVICE_VAT,
  DV_TYPE_CONFIGS.SERVICE_NON_VAT,
];

export interface DvTaxBreakdown {
  dvType: DvTypeKey;
  config: DvTypeConfig;
  grossAmount: number;
  taxBase: number;
  tax1Rate: number;
  tax2Rate: number;
  tax1Amount: number;
  tax2Amount: number;
  totalDeduction: number;
  netAmount: number;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function normalizeDvType(value?: string | null): DvTypeKey {
  if (
    value === "GOODS_VAT" ||
    value === "GOODS_NON_VAT" ||
    value === "SERVICE_VAT" ||
    value === "SERVICE_NON_VAT"
  ) {
    return value;
  }
  return "GOODS_VAT";
}

/**
 * Computes the withholding tax breakdown for a Disbursement Voucher
 * based on the 4 LGU DV types:
 * - Goods Vatable: (Gross / 1.12) * 1% and 5%
 * - Goods Non-VAT: Gross * 1% and 3%
 * - Service Vatable: (Gross / 1.12) * 2% and 5%
 * - Service Non-VAT: Gross * 2% and 3%
 */
export function calculateDvTaxes(
  grossAmountInput: number,
  dvTypeInput?: string | null
): DvTaxBreakdown {
  const dvType = normalizeDvType(dvTypeInput);
  const config = DV_TYPE_CONFIGS[dvType];
  const grossAmount = Math.max(0, round2(Number(grossAmountInput) || 0));
  const taxBase = config.isVatable ? grossAmount / 1.12 : grossAmount;

  const tax1Amount = round2(taxBase * config.rate1);
  const tax2Amount = round2(taxBase * config.rate2);
  const totalDeduction = round2(tax1Amount + tax2Amount);
  const netAmount = round2(grossAmount - totalDeduction);

  return {
    dvType,
    config,
    grossAmount,
    taxBase: round2(taxBase),
    tax1Rate: config.rate1,
    tax2Rate: config.rate2,
    tax1Amount,
    tax2Amount,
    totalDeduction,
    netAmount,
  };
}

export const DEFAULT_DV_SIGNATORIES = {
  certAName: "PRINCESS PORCHE E. DAYPUYART",
  certAPosition: "Municipal Accountant",
  certBName: "EDSEL J. AMBUBUYOG",
  certBPosition: "Municipal Treasurer",
  certCName: "HON. TOMAS U. ESTOPEREZ JR.",
  certCPosition: "Municipal Mayor",
};

export const DEFAULT_OBR_SIGNATORIES = {
  certAName: "HON. TOMAS U. ESTOPEREZ JR.",
  certAPosition: "Municipal Mayor",
  certASubPosition: "Head, Requesting Office/Authorized Representative",
  certBName: "ANDREA MARIE P. ISBERTO",
  certBPosition: "Municipal Budget Officer",
  certBSubPosition: "Head, Budget/Authorized /Representative",
};

export function formatNumberPlain(amount: number | null | undefined): string {
  const num = Number(amount) || 0;
  return num.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
