export interface Invoice {
  id: string; // Internal unique ID
  gstin: string;
  invoiceNumber: string;
  invoiceDate: string;
  taxableValue: number;
  taxAmount: number; // Sum of IGST + CGST + SGST
  vendorName?: string;
  source: 'PURCHASE' | 'GSTR2B';
  rawData: Record<string, string>;
}

export enum ReconStatus {
  MATCHED = 'MATCHED',
  MISMATCH = 'MISMATCH', // Values differ
  MISSING_IN_2B = 'MISSING_IN_2B', // In Purchase, not in 2B
  MISSING_IN_PURCHASE = 'MISSING_IN_PURCHASE', // In 2B, not in Purchase
}

export interface ReconResult {
  id: string;
  invoiceNumber: string;
  gstin: string;
  vendorName: string;
  invoiceDate: string;
  purchaseEntry?: Invoice;
  gstEntry?: Invoice;
  status: ReconStatus;
  diffTaxable: number;
  diffTax: number;
}

export interface DashboardStats {
  totalInvoices: number;
  matchedCount: number;
  mismatchCount: number;
  missing2BCount: number;
  missingPurchaseCount: number;
  totalTaxMismatch: number;
}
