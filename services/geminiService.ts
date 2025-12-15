import { GoogleGenAI } from "@google/genai";
import { ReconResult, ReconStatus } from "../types";

const apiKey = process.env.API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

export const generateEmailDraft = async (item: ReconResult): Promise<string> => {
  if (!apiKey) return "API Key not configured.";

  const discrepancyDetails = `
    Invoice Number: ${item.invoiceNumber}
    Date: ${item.invoiceDate}
    Vendor GSTIN: ${item.gstin}
    Status: ${item.status}
    
    My Records (Purchase Register):
    Taxable Value: ${item.purchaseEntry?.taxableValue || 0}
    Tax Amount: ${item.purchaseEntry?.taxAmount || 0}
    
    Government Records (GSTR-2B):
    Taxable Value: ${item.gstEntry?.taxableValue || 0}
    Tax Amount: ${item.gstEntry?.taxAmount || 0}
  `;

  let prompt = "";
  if (item.status === ReconStatus.MISSING_IN_2B) {
    prompt = `Write a professional and polite email to the vendor (GSTIN: ${item.gstin}) pointing out that Invoice ${item.invoiceNumber} is missing in their GSTR-1 filing (so it does not appear in my GSTR-2B). Request them to file it immediately so I can claim Input Tax Credit.
    
    Details: ${discrepancyDetails}`;
  } else if (item.status === ReconStatus.MISMATCH) {
    prompt = `Write a professional email to the vendor (GSTIN: ${item.gstin}) highlighting a mismatch in Invoice ${item.invoiceNumber}. Explain the difference in values between my books and their filing. Request a correction via Credit/Debit note or amendment.
    
    Details: ${discrepancyDetails}`;
  } else {
    prompt = `Write a general inquiry email to the vendor about Invoice ${item.invoiceNumber}. Details: ${discrepancyDetails}`;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    return response.text || "Failed to generate email.";
  } catch (error) {
    console.error("Gemini Email Error:", error);
    return "Error generating email. Please check your API key.";
  }
};

export const generateManagementSummary = async (stats: any, topDiscrepancies: ReconResult[]): Promise<string> => {
  if (!apiKey) return "API Key not configured.";

  const prompt = `
    Analyze the following GST Reconciliation Data and provide a brief executive summary for the CFO. 
    Highlight the financial risk (unclaimed ITC) and top vendors causing issues.
    
    Stats: ${JSON.stringify(stats)}
    
    Top 5 Major Discrepancies:
    ${JSON.stringify(topDiscrepancies.map(d => ({
      vendor: d.gstin,
      inv: d.invoiceNumber,
      diffTax: d.diffTax,
      status: d.status
    })))}
    
    Format the output as a Markdown summary.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    return response.text || "Failed to generate summary.";
  } catch (error) {
    console.error("Gemini Summary Error:", error);
    return "Error generating summary.";
  }
};
