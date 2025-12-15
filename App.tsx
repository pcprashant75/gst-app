import React, { useState, useEffect } from 'react';
import { Upload, FileText, CheckCircle, BrainCircuit, X, RefreshCw } from 'lucide-react';
import { Invoice, ReconResult, ReconStatus, DashboardStats } from './types';
import { parseCSV, runReconciliation } from './utils/reconciliation';
import Dashboard from './components/Dashboard';
import ReconciliationTable from './components/ReconciliationTable';
import { generateEmailDraft, generateManagementSummary } from './services/geminiService';

enum AppView {
  UPLOAD = 'UPLOAD',
  DASHBOARD = 'DASHBOARD',
  DETAILS = 'DETAILS'
}

const App: React.FC = () => {
  const [view, setView] = useState<AppView>(AppView.UPLOAD);
  
  // Data State
  const [purchaseFile, setPurchaseFile] = useState<File | null>(null);
  const [gstFile, setGstFile] = useState<File | null>(null);
  const [purchaseData, setPurchaseData] = useState<Invoice[]>([]);
  const [gstData, setGstData] = useState<Invoice[]>([]);
  const [results, setResults] = useState<ReconResult[]>([]);
  
  // UI State
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiContent, setAiContent] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiTitle, setAiTitle] = useState('');

  // Derived Stats
  const getStats = (): DashboardStats => {
    return {
      totalInvoices: results.length,
      matchedCount: results.filter(r => r.status === ReconStatus.MATCHED).length,
      mismatchCount: results.filter(r => r.status === ReconStatus.MISMATCH).length,
      missing2BCount: results.filter(r => r.status === ReconStatus.MISSING_IN_2B).length,
      missingPurchaseCount: results.filter(r => r.status === ReconStatus.MISSING_IN_PURCHASE).length,
      totalTaxMismatch: results.reduce((acc, curr) => acc + Math.abs(curr.diffTax), 0),
    };
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'PURCHASE' | 'GST') => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (type === 'PURCHASE') setPurchaseFile(file);
      else setGstFile(file);
    }
  };

  const processFiles = async () => {
    if (!purchaseFile || !gstFile) {
      setError("Please upload both CSV files.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const readPurchase = purchaseFile.text();
      const readGst = gstFile.text();

      const [pText, gText] = await Promise.all([readPurchase, readGst]);

      const pInvoices = parseCSV(pText, 'PURCHASE');
      const gInvoices = parseCSV(gText, 'GSTR2B');

      if (pInvoices.length === 0 || gInvoices.length === 0) {
        throw new Error("Could not parse invoices. Please check CSV format.");
      }

      setPurchaseData(pInvoices);
      setGstData(gInvoices);

      const reconResults = runReconciliation(pInvoices, gInvoices);
      setResults(reconResults);
      setView(AppView.DASHBOARD);

    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "An error occurred during processing.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadReport = () => {
    if (results.length === 0) return;

    const headers = ['Status', 'GSTIN', 'Invoice No', 'Invoice Date', 'My Taxable', '2B Taxable', 'My Tax', '2B Tax', 'Difference'];
    const csvContent = [
      headers.join(','),
      ...results.map(r => [
        r.status,
        r.gstin,
        r.invoiceNumber,
        r.invoiceDate,
        r.purchaseEntry?.taxableValue || 0,
        r.gstEntry?.taxableValue || 0,
        r.purchaseEntry?.taxAmount || 0,
        r.gstEntry?.taxAmount || 0,
        r.diffTax
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'reconciliation_report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDraftEmail = async (item: ReconResult) => {
    setAiTitle(`Drafting email for Invoice ${item.invoiceNumber}...`);
    setAiContent("");
    setAiModalOpen(true);
    setAiLoading(true);

    const draft = await generateEmailDraft(item);
    setAiContent(draft);
    setAiLoading(false);
  };

  const handleGenerateSummary = async () => {
    setAiTitle("Generating Executive Summary...");
    setAiContent("");
    setAiModalOpen(true);
    setAiLoading(true);

    const stats = getStats();
    const topDiscrepancies = results
      .filter(r => r.status !== ReconStatus.MATCHED)
      .sort((a, b) => Math.abs(b.diffTax) - Math.abs(a.diffTax))
      .slice(0, 5);

    const summary = await generateManagementSummary(stats, topDiscrepancies);
    setAiContent(summary);
    setAiLoading(false);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Navbar */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2" onClick={() => setView(AppView.UPLOAD)} role="button">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-bold">R</div>
            <h1 className="text-xl font-bold text-gray-900 tracking-tight">GST Recon Pro</h1>
          </div>
          {view !== AppView.UPLOAD && (
            <div className="flex items-center gap-4">
               <button 
                onClick={handleGenerateSummary}
                className="text-sm font-medium text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
               >
                 <BrainCircuit size={16}/> AI Summary
               </button>
               <div className="h-6 w-px bg-gray-300"></div>
               <nav className="flex space-x-4">
                 <button 
                    onClick={() => setView(AppView.DASHBOARD)}
                    className={`px-3 py-2 text-sm font-medium rounded-md ${view === AppView.DASHBOARD ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:text-gray-900'}`}
                 >
                    Dashboard
                 </button>
                 <button 
                    onClick={() => setView(AppView.DETAILS)}
                    className={`px-3 py-2 text-sm font-medium rounded-md ${view === AppView.DETAILS ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:text-gray-900'}`}
                 >
                    Detailed Data
                 </button>
               </nav>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-grow bg-gray-50 p-4 sm:p-8">
        <div className="max-w-7xl mx-auto">
          
          {/* UPLOAD VIEW */}
          {view === AppView.UPLOAD && (
            <div className="max-w-2xl mx-auto mt-10">
              <div className="text-center mb-10">
                <h2 className="text-3xl font-bold text-gray-900 mb-2">Upload Data to Begin</h2>
                <p className="text-gray-600">Reconcile your Purchase Registers with GSTR-2B in seconds.</p>
              </div>

              <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-200 space-y-8">
                {/* Purchase File */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Purchase Register (CSV)</label>
                  <div className={`border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center transition-colors ${purchaseFile ? 'border-green-400 bg-green-50' : 'border-gray-300 hover:border-indigo-400'}`}>
                    {purchaseFile ? (
                      <div className="flex items-center text-green-700">
                        <CheckCircle className="mr-2" />
                        <span className="font-medium">{purchaseFile.name}</span>
                      </div>
                    ) : (
                      <>
                        <Upload className="text-gray-400 mb-2" size={32} />
                        <p className="text-sm text-gray-500">Click to upload or drag & drop</p>
                      </>
                    )}
                    <input 
                      type="file" 
                      accept=".csv"
                      className="absolute opacity-0 w-full h-full cursor-pointer"
                      onChange={(e) => handleFileUpload(e, 'PURCHASE')}
                      style={{height: '100px', position: 'relative', top: '-60px'}}
                    />
                  </div>
                </div>

                {/* GST File */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">GSTR-2B (CSV)</label>
                  <div className={`border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center transition-colors ${gstFile ? 'border-green-400 bg-green-50' : 'border-gray-300 hover:border-indigo-400'}`}>
                    {gstFile ? (
                      <div className="flex items-center text-green-700">
                        <CheckCircle className="mr-2" />
                        <span className="font-medium">{gstFile.name}</span>
                      </div>
                    ) : (
                      <>
                        <FileText className="text-gray-400 mb-2" size={32} />
                        <p className="text-sm text-gray-500">Click to upload or drag & drop</p>
                      </>
                    )}
                    <input 
                      type="file" 
                      accept=".csv"
                      className="absolute opacity-0 w-full h-full cursor-pointer"
                      onChange={(e) => handleFileUpload(e, 'GST')}
                      style={{height: '100px', position: 'relative', top: '-60px'}}
                    />
                  </div>
                </div>
                
                {error && (
                    <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm flex items-center">
                        <X size={16} className="mr-2" /> {error}
                    </div>
                )}

                <button
                  onClick={processFiles}
                  disabled={loading || !purchaseFile || !gstFile}
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl shadow-md transition-all disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center"
                >
                  {loading ? <RefreshCw className="animate-spin mr-2" /> : null}
                  {loading ? 'Processing...' : 'Start Reconciliation'}
                </button>
              </div>
              
              <div className="mt-8 text-center text-sm text-gray-500">
                <p>Ensure your CSV files contain headers like <b>GSTIN</b>, <b>Invoice No</b>, <b>Date</b>, <b>Taxable Value</b>, and <b>Tax Amount</b>.</p>
              </div>
            </div>
          )}

          {/* DASHBOARD VIEW */}
          {view === AppView.DASHBOARD && (
            <Dashboard 
              stats={getStats()} 
              results={results}
              onGenerateReport={handleDownloadReport}
              onViewDetails={() => setView(AppView.DETAILS)}
            />
          )}

          {/* DETAILS VIEW */}
          {view === AppView.DETAILS && (
            <ReconciliationTable 
              data={results}
              onDraftEmail={handleDraftEmail}
            />
          )}

        </div>
      </main>

      {/* AI Modal */}
      {aiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <BrainCircuit className="text-indigo-600" />
                {aiTitle}
              </h3>
              <button onClick={() => setAiModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X size={24} />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-grow">
                {aiLoading ? (
                    <div className="flex flex-col items-center justify-center py-12 text-gray-500">
                        <RefreshCw className="animate-spin mb-4 text-indigo-600" size={32} />
                        <p>Consulting Gemini AI...</p>
                    </div>
                ) : (
                    <div className="prose prose-sm max-w-none text-gray-700 whitespace-pre-wrap">
                        {aiContent}
                    </div>
                )}
            </div>
            <div className="p-6 border-t border-gray-100 bg-gray-50 rounded-b-2xl flex justify-end gap-3">
                <button onClick={() => setAiModalOpen(false)} className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium">Close</button>
                <button onClick={() => {navigator.clipboard.writeText(aiContent)}} className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium">Copy Text</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
