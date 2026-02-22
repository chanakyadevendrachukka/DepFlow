import { useState } from 'react';

interface DependencyChange {
  name: string;
  old_version: string;
  new_version: string;
  status: string;
  parents?: string[];
  parent_constraints?: Record<string, string>;
  conflicting_constraints?: string[];
  is_transitive?: boolean;
}

export const DiffTable = ({ changes, summary }: { changes: DependencyChange[], summary?: string }) => {
  const [isTransitiveOpen, setIsTransitiveOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState<DependencyChange | null>(null);
  
  if (changes.length === 0) return null;

  const core = changes.filter(c => !c.is_transitive).sort((a,b) => a.name.localeCompare(b.name));
  const transitive = changes.filter(c => c.is_transitive).sort((a,b) => a.name.localeCompare(b.name));

  const RenderRow = ({ change, sub }: { change: DependencyChange, sub?: boolean }) => {
    const hasConflict = change.conflicting_constraints && change.conflicting_constraints.length > 0;
    
    return (
      <tr key={change.name} className={`group hover:bg-gray-50 transition-all duration-200 ${sub ? 'bg-gray-50/50' : 'bg-white'}`}>
        <td className="px-6 py-4 first:rounded-l-lg border-y border-l border-gray-200">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className={`text-sm font-semibold ${sub ? 'text-gray-700' : 'text-gray-900'}`}>{change.name}</span>
              {change.status === 'added' && !sub && <div className="w-1 h-1 rounded-full bg-blue-500" />}
              {sub && change.parents && change.parents.length > 0 && (
                <button
                  onClick={() => setSelectedPackage(change)}
                  className={`ml-1 px-2 py-0.5 text-[10px] rounded font-semibold border transition-colors ${
                    hasConflict
                      ? 'bg-red-100 hover:bg-red-200 text-red-700 border-red-300'
                      : 'bg-blue-100 hover:bg-blue-200 text-blue-700 border-blue-200'
                  }`}
                >
                  {hasConflict ? '\u26a0\ufe0f ' : ''}View {change.parents.length} parent{change.parents.length > 1 ? 's' : ''}
                </button>
              )}
            </div>
          </div>
      </td>
      <td className="px-6 py-4 text-gray-500 font-mono text-xs font-medium border-y border-gray-200">
        {change.old_version}
      </td>
      <td className={`px-6 py-4 font-mono text-sm font-semibold border-y border-gray-200 ${
         change.status === 'upgraded' ? 'text-emerald-600' : 
         change.status === 'added' ? 'text-blue-600' :
         change.status === 'downgraded' ? 'text-red-600' : 'text-gray-500'
      }`}>
        {change.new_version}
      </td>
      <td className="px-6 py-4 text-right last:rounded-r-lg border-y border-r border-gray-200">
        <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold uppercase transition-all duration-300 ${
          change.status === 'upgraded' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' :
          change.status === 'added' ? 'bg-blue-50 border-blue-200 text-blue-700' :
          change.status === 'downgraded' ? 'bg-red-50 border-red-200 text-red-700' : 'bg-gray-50 border-gray-200 text-gray-600'
        }`}>
          {change.status}
        </div>
      </td>
    </tr>
  );
  };

  return (
    <div className="w-full bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm animate-in fade-in slide-in-from-bottom-6 duration-1000">
      <div className="px-6 py-5 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Resolution Insight</h2>
            {summary && <p className="text-sm text-gray-600 mt-0.5">Manifest processed with full transitive recursion</p>}
          </div>
        </div>
        <button 
          onClick={() => {
            const resultText = changes
              .filter(c => !c.is_transitive)
              .map(c => `${c.name}==${c.new_version}`)
              .join('\n');
            navigator.clipboard.writeText(resultText);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className={`flex items-center gap-2 px-5 py-2 ${copied ? 'bg-emerald-600' : 'bg-gray-900 hover:bg-gray-800'} text-white text-sm font-semibold rounded-lg transition-all shadow-sm active:scale-[0.98]`}
        >
          {copied ? 'Copied!' : 'Export Configuration'}
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-gray-50 text-xs font-bold text-gray-600 uppercase border-b border-gray-200">
            <tr>
              <th className="px-6 py-4">Module Analysis</th>
              <th className="px-6 py-4 whitespace-nowrap">Source Version</th>
              <th className="px-6 py-4 whitespace-nowrap">Resolved State</th>
              <th className="px-6 py-4 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {core.length > 0 && (
              <tr className="bg-gray-50">
                <td colSpan={4} className="px-6 py-3 text-xs font-bold text-gray-600 uppercase border-b border-gray-100">
                   Core Manifest
                </td>
              </tr>
            )}
            {core.map((change) => <RenderRow key={change.name} change={change} />)}
          </tbody>

          {transitive.length > 0 && (
            <tbody className="border-t border-gray-200">
              <tr 
                onClick={() => setIsTransitiveOpen(!isTransitiveOpen)}
                className="bg-gray-50 border-y border-gray-100 cursor-pointer hover:bg-gray-100 transition-colors"
              >
                <td colSpan={4} className="px-6 py-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-bold text-gray-900">Sub-Graph Expansion</span>
                        <span className="text-xs text-gray-500 font-medium font-mono">({transitive.length})</span>
                      </div>
                    </div>
                  </div>
                </td>
              </tr>
              {isTransitiveOpen && transitive.map((change) => <RenderRow key={change.name} change={change} sub />)}
            </tbody>
          )}
        </table>
      </div>

      {/* Dependency Info Popup */}
      {selectedPackage && (
        <div 
          className="fixed inset-0 bg-gray-900/30 backdrop-blur-sm z-[200] flex items-center justify-center animate-in fade-in duration-200"
          onClick={() => setSelectedPackage(null)}
        >
          <div 
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full mx-4 animate-in zoom-in-95 duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{selectedPackage.name}</h3>
                <p className="text-sm text-gray-600 mt-0.5">Transitive Dependency Info</p>
              </div>
              <button
                onClick={() => setSelectedPackage(null)}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 transition-colors text-gray-500 hover:text-gray-900"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 4L4 12M4 4L12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                </svg>
              </button>
            </div>
            
            <div className="px-6 py-4 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-gray-500 uppercase">Version</span>
                  <span className="text-sm font-mono font-semibold text-gray-900">{selectedPackage.new_version}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500 uppercase">Status</span>
                  <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold uppercase ${
                    selectedPackage.status === 'upgraded' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' :
                    selectedPackage.status === 'added' ? 'bg-blue-50 border-blue-200 text-blue-700' :
                    selectedPackage.status === 'downgraded' ? 'bg-red-50 border-red-200 text-red-700' : 'bg-gray-50 border-gray-200 text-gray-600'
                  }`}>
                    {selectedPackage.status}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-gray-200">
                <h4 className="text-sm font-bold text-gray-900 mb-3">
                  Required By ({selectedPackage.parents?.length || 0} package{(selectedPackage.parents?.length || 0) > 1 ? 's' : ''})
                  {selectedPackage.conflicting_constraints && selectedPackage.conflicting_constraints.length > 0 && (
                    <span className="ml-2 px-2 py-0.5 bg-red-100 text-red-700 text-xs font-semibold rounded border border-red-200">
                      {selectedPackage.conflicting_constraints.length} conflict{selectedPackage.conflicting_constraints.length > 1 ? 's' : ''}
                    </span>
                  )}
                </h4>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {selectedPackage.parents && selectedPackage.parents.length > 0 ? (
                    selectedPackage.parents.map((parent) => {
                      const constraint = selectedPackage.parent_constraints?.[parent] || 'any';
                      const hasConflict = selectedPackage.conflicting_constraints?.includes(parent);
                      return (
                        <div key={parent} className={`p-3 rounded-lg border ${
                          hasConflict 
                            ? 'bg-red-50 border-red-300' 
                            : 'bg-gray-50 border-gray-200'
                        }`}>
                          <div className="flex items-center gap-3 mb-2">
                            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                              hasConflict ? 'bg-red-500' : 'bg-blue-500'
                            }`} />
                            <span className="text-sm font-semibold text-gray-900">{parent}</span>
                            {hasConflict && (
                              <span className="ml-auto px-2 py-0.5 bg-red-600 text-white text-xs font-bold rounded uppercase">
                                Conflict
                              </span>
                            )}
                          </div>
                          <div className="pl-5 flex items-center gap-2">
                            <span className="text-xs text-gray-500 font-semibold">Constraint:</span>
                            <code className={`text-xs px-2 py-1 rounded border font-mono ${
                              hasConflict
                                ? 'bg-red-100 border-red-300 text-red-800 font-bold'
                                : 'bg-white border-gray-200 text-blue-700'
                            }`}>
                              {constraint === '' || constraint === 'any' ? 'any version' : constraint}
                            </code>
                          </div>
                          {hasConflict && (
                            <div className="pl-5 mt-2 text-xs text-red-700">
                              ⚠️ Version {selectedPackage.new_version} does not satisfy this constraint
                            </div>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <p className="text-sm text-gray-500 italic">No parent dependencies tracked</p>
                  )}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 rounded-b-2xl">
              <p className="text-xs text-gray-600">
                This package was discovered as a transitive dependency during graph resolution.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
