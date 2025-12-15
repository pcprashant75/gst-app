import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { DashboardStats, ReconResult, ReconStatus } from '../types';
import { AlertCircle, CheckCircle, FileX, Download, Mail } from 'lucide-react';

interface Props {
  stats: DashboardStats;
  results: ReconResult[];
  onGenerateReport: () => void;
  onViewDetails: () => void;
}

const COLORS = {
  [ReconStatus.MATCHED]: '#10B981', // Green
  [ReconStatus.MISMATCH]: '#F59E0B', // Amber
  [ReconStatus.MISSING_IN_2B]: '#EF4444', // Red
  [ReconStatus.MISSING_IN_PURCHASE]: '#3B82F6', // Blue
};

const Dashboard: React.FC<Props> = ({ stats, results, onGenerateReport, onViewDetails }) => {
  
  const pieData = [
    { name: 'Matched', value: stats.matchedCount },
    { name: 'Mismatch', value: stats.mismatchCount },
    { name: 'Missing in 2B', value: stats.missing2BCount },
    { name: 'Not in Books', value: stats.missingPurchaseCount },
  ];

  // Prepare data for tax discrepancy chart (top 5 vendors by tax difference)
  const vendorDiscrepancies = results
    .filter(r => r.status !== ReconStatus.MATCHED)
    .reduce((acc, curr) => {
      const gstin = curr.gstin;
      acc[gstin] = (acc[gstin] || 0) + Math.abs(curr.diffTax);
      return acc;
    }, {} as Record<string, number>);

  const barData = Object.entries(vendorDiscrepancies)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([gstin, val]) => ({
      name: gstin,
      taxDiff: val
    }));

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-800">Reconciliation Overview</h2>
        <div className="space-x-4">
            <button 
                onClick={onViewDetails}
                className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 font-medium transition-colors"
            >
                View Detailed Table
            </button>
            <button 
                onClick={onGenerateReport}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium transition-colors inline-flex items-center gap-2"
            >
                <Download size={18} />
                Download Report
            </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-medium text-gray-500">Total Invoices</p>
              <h3 className="text-2xl font-bold text-gray-900 mt-1">{stats.totalInvoices}</h3>
            </div>
            <div className="p-2 bg-gray-100 rounded-lg">
                <FileX className="text-gray-600" size={20} />
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-medium text-gray-500">Matched</p>
              <h3 className="text-2xl font-bold text-green-600 mt-1">{stats.matchedCount}</h3>
            </div>
             <div className="p-2 bg-green-50 rounded-lg">
                <CheckCircle className="text-green-600" size={20} />
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-medium text-gray-500">Missing in 2B (Risk)</p>
              <h3 className="text-2xl font-bold text-red-600 mt-1">{stats.missing2BCount}</h3>
            </div>
             <div className="p-2 bg-red-50 rounded-lg">
                <AlertCircle className="text-red-600" size={20} />
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-medium text-gray-500">Tax Diff Value</p>
              <h3 className="text-2xl font-bold text-amber-600 mt-1">₹{stats.totalTaxMismatch.toFixed(2)}</h3>
            </div>
             <div className="p-2 bg-amber-50 rounded-lg">
                <AlertCircle className="text-amber-600" size={20} />
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">Reconciliation Status</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={Object.values(COLORS)[index]} />
                  ))}
                </Pie>
                <RechartsTooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">Top 5 Discrepancies by Vendor (Tax Amount)</h3>
          <div className="h-64">
            {barData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" />
                    <YAxis dataKey="name" type="category" width={100} tick={{fontSize: 12}} />
                    <RechartsTooltip formatter={(value: number) => `₹${value.toFixed(2)}`} />
                    <Bar dataKey="taxDiff" fill="#EF4444" radius={[0, 4, 4, 0]} />
                </BarChart>
                </ResponsiveContainer>
            ) : (
                <div className="h-full flex items-center justify-center text-gray-400">
                    No discrepancies found.
                </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;