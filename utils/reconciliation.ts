import { Invoice, ReconResult, ReconStatus } from "../types";

// Helper to clean currency strings
// Handles '1,23,456.00', '₹ 1000', etc.
const parseCurrency = (val: string | undefined): number => {
  if (!val) return 0;
  // Keep only digits, dots, and negative signs
  const clean = val.replace(/[^0-9.-]/g, '');
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : num;
};

// Helper to normalize strings for comparison
const normalize = (val: string | undefined) => val ? val.trim().toLowerCase().replace(/[-/\s]/g, '') : '';

// Robust CSV Line Splitter that handles commas inside quotes
const splitCSVLine = (line: string): string[] => {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.replace(/^"|"$/g, '').trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.replace(/^"|"$/g, '').trim());
  return result;
};

export const parseCSV = (content: string, source: 'PURCHASE' | 'GSTR2B'): Invoice[] => {
  const lines = content.split(/\r?\n/).filter(line => line.trim() !== '');
  if (lines.length === 0) return [];

  // 1. Identify Header Row
  // Scan first 20 lines to find a row containing key headers.
  // This handles files with metadata at the top (common in Tally/GST Portal).
  let headerRowIndex = -1;
  // Keywords that definitely appear in a header row
  const requiredKeywords = ['gstin', 'invoice']; 

  for (let i = 0; i < Math.min(lines.length, 25); i++) {
    const rowLower = lines[i].toLowerCase();
    // We check if the row contains BOTH 'gstin' and 'invoice' to be confident it's the header
    if (requiredKeywords.every(k => rowLower.includes(k))) {
        headerRowIndex = i;
        break;
    }
  }

  // Fallback: If heuristic fails, assume first row
  if (headerRowIndex === -1) headerRowIndex = 0;

  // Parse headers using robust splitter
  const rawHeaders = splitCSVLine(lines[headerRowIndex]).map(h => h.toLowerCase());
  
  // Helper to find column index based on possible keywords
  const findCol = (keywords: string[]) => rawHeaders.findIndex(h => keywords.some(k => h.includes(k)));

  // Mappings
  const idxInvNo = findCol(['invoice number', 'inv no', 'document no', 'invoice_no', 'invoice no']);
  const idxDate = findCol(['invoice date', 'inv dt', 'date', 'doc date', 'invoice_date']);
  const idxGstin = findCol(['gstin', 'gst no', 'gst number', 'ctin', 'supplier gst']);
  
  // Value Columns
  const idxTaxable = findCol(['taxable value', 'taxable amount', 'taxable_value']);
  
  // Tax Columns: Look for split taxes (IGST, CGST, SGST) or a Total Tax column
  const idxIgst = findCol(['igst', 'integrated tax']);
  const idxCgst = findCol(['cgst', 'central tax']);
  const idxSgst = findCol(['sgst', 'state/ut tax', 'state tax']);
  const idxTotalTax = findCol(['total tax', 'tax amount', 'total_tax']);

  const idxVendor = findCol(['party', 'vendor', 'supplier', 'trade/legal name', 'trade name', 'name']);

  const invoices: Invoice[] = [];

  for (let i = headerRowIndex + 1; i < lines.length; i++) {
    const row = splitCSVLine(lines[i]);
    
    // Skip completely empty rows or rows that are too short to be valid
    if (row.length < 2) continue;

    const getVal = (idx: number) => idx > -1 && idx < row.length ? row[idx] : '';

    const gstin = getVal(idxGstin);
    // Skip summary rows (often contain "Total" in first col or GSTIN col)
    if (!gstin || gstin.toLowerCase().includes('total') || gstin.toLowerCase().includes('grand')) continue;

    const invoiceNumber = getVal(idxInvNo);
    // If we don't have an invoice number, it's likely bad data or a continuation row
    if (!invoiceNumber) continue;

    const invoiceDate = getVal(idxDate);
    const taxableValue = parseCurrency(getVal(idxTaxable));

    let taxAmount = 0;
    
    // Priority: Calculate from components if available, otherwise use total
    const valIgst = parseCurrency(getVal(idxIgst));
    const valCgst = parseCurrency(getVal(idxCgst));
    const valSgst = parseCurrency(getVal(idxSgst));
    
    if (idxIgst > -1 || idxCgst > -1 || idxSgst > -1) {
        taxAmount = valIgst + valCgst + valSgst;
    } else if (idxTotalTax > -1) {
        taxAmount = parseCurrency(getVal(idxTotalTax));
    }
    
    // Sanity check: If 0 tax but taxable value exists, maybe tax is included or not parsed? 
    // For now we trust the parse.

    invoices.push({
      id: `${source}-${i}`,
      gstin: gstin.toUpperCase().replace(/[^A-Z0-9]/g, ''), // Clean GSTIN
      invoiceNumber: invoiceNumber, 
      invoiceDate,
      taxableValue,
      taxAmount,
      vendorName: getVal(idxVendor),
      source,
      rawData: {}, // Can store full row if needed
    });
  }

  return invoices;
};

export const runReconciliation = (purchaseData: Invoice[], gstData: Invoice[]): ReconResult[] => {
  const results: ReconResult[] = [];
  
  // Key: GSTIN_InvoiceNumber (Normalized)
  const gstMap = new Map<string, Invoice>();
  gstData.forEach(inv => {
    // Normalize invoice number: remove special chars, hyphens, leading zeros if needed
    // Simple normalization: lower case, remove spaces/hyphens
    const key = `${normalize(inv.gstin)}_${normalize(inv.invoiceNumber)}`;
    gstMap.set(key, inv);
  });

  const usedGstIds = new Set<string>();

  // 1. Loop through Purchase Data
  purchaseData.forEach(pInv => {
    const key = `${normalize(pInv.gstin)}_${normalize(pInv.invoiceNumber)}`;
    const gInv = gstMap.get(key);

    if (gInv) {
      usedGstIds.add(gInv.id);
      
      // Compare Values with tolerance
      const diffTaxable = pInv.taxableValue - gInv.taxableValue;
      const diffTax = pInv.taxAmount - gInv.taxAmount;
      
      let status = ReconStatus.MATCHED;
      // Tolerance of 2.00 INR for rounding diffs
      if (Math.abs(diffTaxable) > 2.0 || Math.abs(diffTax) > 2.0) {
        status = ReconStatus.MISMATCH;
      }

      results.push({
        id: `RES-${pInv.id}`,
        invoiceNumber: pInv.invoiceNumber,
        gstin: pInv.gstin,
        vendorName: pInv.vendorName || gInv.vendorName || 'Unknown',
        invoiceDate: pInv.invoiceDate,
        purchaseEntry: pInv,
        gstEntry: gInv,
        status,
        diffTaxable,
        diffTax
      });
    } else {
      // Not found in 2B
      results.push({
        id: `RES-${pInv.id}`,
        invoiceNumber: pInv.invoiceNumber,
        gstin: pInv.gstin,
        vendorName: pInv.vendorName || 'Unknown',
        invoiceDate: pInv.invoiceDate,
        purchaseEntry: pInv,
        gstEntry: undefined,
        status: ReconStatus.MISSING_IN_2B,
        diffTaxable: pInv.taxableValue,
        diffTax: pInv.taxAmount
      });
    }
  });

  // 2. Check for items in 2B that are not in Purchase
  gstData.forEach(gInv => {
    if (!usedGstIds.has(gInv.id)) {
      results.push({
        id: `RES-${gInv.id}`,
        invoiceNumber: gInv.invoiceNumber,
        gstin: gInv.gstin,
        vendorName: gInv.vendorName || 'Unknown',
        invoiceDate: gInv.invoiceDate,
        purchaseEntry: undefined,
        gstEntry: gInv,
        status: ReconStatus.MISSING_IN_PURCHASE,
        diffTaxable: -gInv.taxableValue,
        diffTax: -gInv.taxAmount
      });
    }
  });

  return results;
};
