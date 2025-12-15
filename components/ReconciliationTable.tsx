import React, { useState } from 'react';
import { ReconResult, ReconStatus } from '../types';
import { Mail, Search, AlertTriangle, Check, ArrowRight } from 'lucide-react';

interface Props {
  data: ReconResult[];
  onDraftEmail: (item: ReconResult) => void;
}

const ROWS_PER_PAGE = 10;

const ReconciliationTable: React.FC<Props> = ({ data, onDraftEmail }) => {
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const filteredData = data.filter(item => {
    const matchesFilter = filter === 'ALL' || item.status === filter;
    const matchesSearch = item.invoiceNumber.toLowerCase().includes(search.toLowerCase()) || 
                          item.gstin.toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const totalPages = Math.ceil(filteredData.length / ROWS_PER_PAGE);
  const paginatedData = filteredData.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE);

  const getStatusBadge = (status: ReconStatus) => {
    switch (status) {
      case ReconStatus.MATCHED:
        return <span className="px-2 py-1 text-xs font-semibold bg-green-100 text-green-800 rounded-full flex items-center w-fit gap-1"><Check size={12}/> Matched</span>;
      case ReconStatus.MISMATCH:
        return <span className="px-2 py-1 text-xs font-semibold bg-amber-100 text-amber-800 rounded-full flex items-center w-fit gap-1"><AlertTriangle size={12}/> Mismatch</span>;
      case ReconStatus.MISSING_IN_2B:
        return <span className="px-2 py-1 text-xs font-semibold bg-red-100 text-red-800 rounded-full flex items-center w-fit gap-1"><ArrowRight size={12}/> Missing in 2B</span>;
      case ReconStatus.MISSING_IN_PURCHASE:
        return <span className="px-2 py-1 text-xs font-semibold bg-blue-100 text-blue-800 rounded-full flex items-center w-fit gap-1"><ArrowRight size={12}/> Not in Books</span>;
      default:
        return null;
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
      {/* Controls */}
      <div className="p-4 border-b border-gray-100 flex flex-col md:flex-row gap-4 justify-between items-center bg-gray-50">
        <div className="flex gap-2 items-center">
            <h3 className="font-semibold text-gray-700">Invoices</h3>
            <div className="flex gap-1 ml-4 bg-white p-1 rounded-lg border border-gray-200">
                <button onClick={() => {setFilter('ALL'); setPage(1)}} className={`px-3 py-1 text-sm rounded-md transition-all ${filter === 'ALL' ? 'bg-indigo-100 text-indigo-700 font-medium' : 'text-gray-500 hover:bg-gray-100'}`}>All</button>
                <button onClick={() => {setFilter(ReconStatus.MISSING_IN_2B); setPage(1)}} className={`px-3 py-1 text-sm rounded-md transition-all ${filter === ReconStatus.MISSING_IN_2B ? 'bg-red-100 text-red-700 font-medium' : 'text-gray-500 hover:bg-gray-100'}`}>Missing in 2B</button>
                <button onClick={() => {setFilter(ReconStatus.MISMATCH); setPage(1)}} className={`px-3 py-1 text-sm rounded-md transition-all ${filter === ReconStatus.MISMATCH ? 'bg-amber-100 text-amber-700 font-medium' : 'text-gray-500 hover:bg-gray-100'}`}>Mismatch</button>
            </div>
        </div>
        <div className="relative w-full md:w-64">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={16} />
          <input
            type="text"
            placeholder="Search GSTIN or Invoice..."
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            value={search}
            onChange={(e) => {setSearch(e.target.value); setPage(1)}}
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-gray-50 text-gray-600 font-medium uppercase text-xs">
            <tr>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">GSTIN / Vendor</th>
              <th className="px-4 py-3">Invoice No</th>
              <th className="px-4 py-3 text-right">My Taxable</th>
              <th className="px-4 py-3 text-right">2B Taxable</th>
              <th className="px-4 py-3 text-right">My Tax</th>
              <th className="px-4 py-3 text-right">2B Tax</th>
              <th className="px-4 py-3 text-right">Difference</th>
              <th className="px-4 py-3 text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {paginatedData.length > 0 ? paginatedData.map((item) => (
              <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3">{getStatusBadge(item.status)}</td>
                <td className="px-4 py-3">
                    <div className="font-medium text-gray-900">{item.gstin}</div>
                    <div className="text-xs text-gray-500 truncate max-w-[150px]">{item.vendorName}</div>
                </td>
                <td className="px-4 py-3 text-gray-700">{item.invoiceNumber}</td>
                <td className="px-4 py-3 text-right text-gray-600">{item.purchaseEntry ? item.purchaseEntry.taxableValue.toFixed(2) : '-'}</td>
                <td className="px-4 py-3 text-right text-gray-600">{item.gstEntry ? item.gstEntry.taxableValue.toFixed(2) : '-'}</td>
                <td className="px-4 py-3 text-right font-medium text-gray-800">{item.purchaseEntry ? item.purchaseEntry.taxAmount.toFixed(2) : '-'}</td>
                <td className="px-4 py-3 text-right font-medium text-gray-800">{item.gstEntry ? item.gstEntry.taxAmount.toFixed(2) : '-'}</td>
                <td className={`px-4 py-3 text-right font-bold ${Math.abs(item.diffTax) > 1 ? 'text-red-600' : 'text-green-600'}`}>
                    {Math.abs(item.diffTax) > 0 ? item.diffTax.toFixed(2) : '-'}
                </td>
                <td className="px-4 py-3 text-center">
                    {(item.status === ReconStatus.MISSING_IN_2B || item.status === ReconStatus.MISMATCH) && (
                        <button 
                            onClick={() => onDraftEmail(item)}
                            title="Draft Email"
                            className="p-2 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100 transition-colors"
                        >
                            <Mail size={16} />
                        </button>
                    )}
                </td>
              </tr>
            )) : (
                <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-gray-500">No records found matching your filters.</td>
                </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="p-4 border-t border-gray-100 flex justify-between items-center bg-white">
        <span className="text-xs text-gray-500">Showing {(page - 1) * ROWS_PER_PAGE + 1} to {Math.min(page * ROWS_PER_PAGE, filteredData.length)} of {filteredData.length} entries</span>
        <div className="flex gap-2">
            <button 
                disabled={page === 1}
                onClick={() => setPage(p => p - 1)}
                className="px-3 py-1 text-sm border rounded hover:bg-gray-50 disabled:opacity-50"
            >
                Previous
            </button>
            <button 
                disabled={page === totalPages}
                onClick={() => setPage(p => p + 1)}
                className="px-3 py-1 text-sm border rounded hover:bg-gray-50 disabled:opacity-50"
            >
                Next
            </button>
        </div>
      </div>
    </div>
  );
};

export default ReconciliationTable;
