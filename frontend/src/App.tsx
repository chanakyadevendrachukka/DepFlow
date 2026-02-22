import { useState, useEffect } from 'react';
import { 
  DndContext, 
  closestCenter, 
  KeyboardSensor, 
  PointerSensor, 
  useSensor, 
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core';
import { 
  arrayMove, 
  SortableContext, 
  sortableKeyboardCoordinates, 
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DiffTable } from './components/DiffTable';
import './App.css';

interface ResolutionResult {
  changes: {
    name: string;
    old_version: string;
    new_version: string;
    status: string;
    parents?: string[];
    parent_constraints?: Record<string, string>;
    conflicting_constraints?: string[];
    is_transitive?: boolean;
  }[];
  summary: string;
}

interface PackageWithVersions {
  name: string;
  current_version: string;
  available_versions: string[];
}

type View = 'resolver' | 'about';

interface SortableItemProps {
  pkg: PackageWithVersions;
  selectedUpgrades: Record<string, string>;
  updateSelection: (name: string, version: string) => void;
}

const SortableItemPro = ({ pkg, selectedUpgrades, updateSelection }: SortableItemProps) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: pkg.name });
  
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : 0,
  };

  return (
    <div 
      ref={setNodeRef} 
      style={style} 
      className={`group flex items-center gap-6 px-6 py-5 bg-white hover:bg-gray-50 border border-gray-200 transition-all rounded-lg relative ${isDragging ? 'shadow-lg scale-[1.02] z-50 border-blue-300' : 'shadow-sm'}`}
    >
      <div {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing p-1.5 hover:bg-gray-100 rounded transition-colors">
        <div className="grid grid-cols-2 gap-0.5">
          <div className="w-0.5 h-0.5 rounded-full bg-gray-400" />
          <div className="w-0.5 h-0.5 rounded-full bg-gray-400" />
          <div className="w-0.5 h-0.5 rounded-full bg-gray-400" />
          <div className="w-0.5 h-0.5 rounded-full bg-gray-400" />
          <div className="w-0.5 h-0.5 rounded-full bg-gray-400" />
          <div className="w-0.5 h-0.5 rounded-full bg-gray-400" />
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <div>
          <div className="flex items-center gap-2 mb-1">
             <span className="text-[15px] font-semibold text-gray-900">{pkg.name}</span>
             <div className="px-2 py-0.5 rounded bg-gray-100 border border-gray-200 text-[10px] font-semibold text-gray-600 uppercase">Node</div>
          </div>
          <div className="text-[13px] text-gray-500 font-medium">
            Current: <span className="text-gray-700 font-semibold">{pkg.current_version}</span> • {pkg.available_versions.length} available
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
           <label className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">Target Version</label>
           <div className="relative group/select w-48">
              <select
                value={selectedUpgrades[pkg.name] || pkg.current_version}
                onChange={(e) => updateSelection(pkg.name, e.target.value)}
                className="w-full appearance-none bg-white border border-gray-300 rounded-lg px-4 py-2.5 text-[13px] font-medium text-gray-700 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all cursor-pointer hover:border-gray-400"
              >
                {pkg.available_versions.map(v => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
              <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                <svg width="10" height="6" viewBox="0 0 10 6" fill="none" xmlns="http://www.w3.org/2000/svg" className="text-gray-400">
                  <path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
           </div>
        </div>
      </div>
    </div>
  );
};

function App() {
  const [currentView, setCurrentView] = useState<View>('resolver');
  const [requirements, setRequirements] = useState<string>(
    "fastapi==0.95.0\npydantic==1.10.7\nstarlette==0.27.0\nuvicorn==0.22.0"
  );
  const [parsedPackages, setParsedPackages] = useState<PackageWithVersions[]>([]);
  const [selectedUpgrades, setSelectedUpgrades] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ResolutionResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [parsing, setParsing] = useState<boolean>(false);
  const [status, setStatus] = useState<string>("Offline");

  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await fetch("http://localhost:8000/api/status");
        if (response.ok) setStatus("ok");
      } catch {
        setStatus("Offline");
      }
    };
    fetchData();
    const interval = setInterval(fetchData, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleParse = async () => {
    setParsing(true);
    setResult(null);
    try {
      const response = await fetch("http://localhost:8000/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requirements }),
      });
      const data = await response.json();
      setParsedPackages(data);
      const upgrades: Record<string, string> = {};
      data.forEach((pkg: PackageWithVersions) => {
        upgrades[pkg.name] = pkg.current_version;
      });
      setSelectedUpgrades(upgrades);
    } catch (err) {
      console.error(err);
    } finally {
      setParsing(false);
    }
  };

  const handleResolve = async () => {
    setLoading(true);
    setResult(null);
    try {
      // Priority-based sorting - Reconstruct upgrades object in UI order
      const orderedUpgrades: Record<string, string> = {};
      parsedPackages.forEach(pkg => {
        orderedUpgrades[pkg.name] = selectedUpgrades[pkg.name];
      });

      const response = await fetch("http://localhost:8000/api/resolve-multi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requirements,
          upgrades: orderedUpgrades
        }),
      });
      if (!response.ok) throw new Error("Resolution failed");
      const data = await response.json();
      setResult(data);
    } catch (error) {
      console.error("Error resolving dependencies:", error);
    } finally {
      setLoading(false);
    }
  };

  const updateSelection = (name: string, version: string) => {
    setSelectedUpgrades(prev => ({ ...prev, [name]: version }));
    setResult(null); // Reset report when selection changes to force re-computation
  };

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setParsedPackages((items) => {
        const oldIndex = items.findIndex((i) => i.name === active.id);
        const newIndex = items.findIndex((i) => i.name === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
      // Clear reporting state when reordering nodes to ensure the user re-resolves
      // with the new priority weight hierarchy.
      setResult(null);
    }
  };

  return (
    <div className="min-h-screen bg-white text-gray-900 font-sans antialiased selection:bg-blue-100 selection:text-blue-900">
      {/* Loading Overlay */}
      {loading && (
        <div className="fixed inset-0 bg-gray-900/20 backdrop-blur-sm z-[150] flex items-center justify-center animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl p-8 flex flex-col items-center gap-4 animate-in zoom-in-95 duration-300">
            <svg className="animate-spin h-12 w-12 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <div className="text-center">
              <h3 className="text-lg font-bold text-gray-900 mb-1">Resolving Dependencies</h3>
              <p className="text-sm text-gray-600">Analyzing dependency graph...</p>
            </div>
          </div>
        </div>
      )}
      
      {/* Floating Navbar */}
      <nav className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] w-full max-w-4xl px-4">
        <div className="glass rounded-xl px-6 py-3 flex items-center justify-between oz-nav-shadow">
          <button 
            onClick={() => setCurrentView('resolver')}
            className="flex items-center gap-3 group cursor-pointer"
          >
            <img src="/logo.svg" alt="DepFlow Logo" className="w-6 h-6" />
            <span className="text-lg font-bold text-gray-900">DepFlow</span>
          </button>
          
          <div className="flex items-center gap-6">
            <button 
              onClick={() => setCurrentView('resolver')}
              className={`text-sm font-medium transition-all ${currentView === 'resolver' ? 'text-blue-600' : 'text-gray-600 hover:text-gray-900'}`}
            >
              Resolver
            </button>
            <button 
              onClick={() => setCurrentView('about')}
              className={`text-sm font-medium transition-all ${currentView === 'about' ? 'text-blue-600' : 'text-gray-600 hover:text-gray-900'}`}
            >
              About
            </button>
          </div>
        </div>
      </nav>

      <main className="relative pt-24 pb-20">
        {currentView === 'resolver' ? (
          /* Main Engine Logic (Home Page) */
          <div className="animate-in fade-in duration-700">
            <section className="max-w-6xl mx-auto px-6">
              <div className="mb-10 text-center">
                <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-3">Execute Resolution</h1>
                <p className="text-lg text-gray-600">Automated dependency conflict resolution</p>
              </div>

              <div className="space-y-8">
                <div className="bg-white border border-gray-200 rounded-2xl p-8 shadow-sm relative overflow-hidden group">
                    <div className="absolute top-0 right-0 w-[300px] h-[300px] bg-blue-500/3 blur-[100px] rounded-full translate-x-1/2 -translate-y-1/2" />
                    <div className="relative z-10">
                      <div className="mb-6 flex items-center justify-between">
                        <div>
                           <h2 className="text-xl font-bold text-gray-900">Source Manifest</h2>
                           <p className="text-gray-600 mt-1 text-sm">Input your requirements.txt definitions below</p>
                        </div>
                         <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border ${status === 'ok' ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}`}>
                            <div className={`w-1.5 h-1.5 rounded-full ${status === 'ok' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                            <span className="text-xs font-semibold ${status === 'ok' ? 'text-emerald-700' : 'text-red-700'} uppercase">
                              {status === 'ok' ? 'Live' : 'Offline'}
                            </span>
                         </div>
                      </div>
                      
                      <div className="bg-gray-50 border border-gray-200 rounded-xl overflow-hidden focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 transition-all">
                         <textarea
                            value={requirements}
                            onChange={(e) => setRequirements(e.target.value)}
                            className="w-full h-56 px-6 py-4 bg-transparent outline-none font-mono text-sm leading-relaxed text-gray-800 placeholder:text-gray-400 resize-none"
                            placeholder="fastapi==0.95.0..."
                         />
                      </div>
                      
                      <div className="mt-6 flex justify-end">
                         <button
                            onClick={handleParse}
                            disabled={parsing}
                            className="px-6 py-2.5 bg-gray-900 hover:bg-gray-800 text-white text-sm font-semibold rounded-lg transition-all active:scale-[0.98] disabled:opacity-50 shadow-sm"
                         >
                            {parsing ? "Parsing..." : "Analyze Architecture"}
                         </button>
                      </div>
                    </div>
                </div>

                {parsedPackages.length > 0 && (
                    <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm animate-in slide-in-from-bottom-8 duration-700">
                       <div className="px-8 py-6 border-b border-gray-200 flex items-center justify-between bg-gray-50">
                          <div>
                             <h2 className="text-xl font-bold text-gray-900">Node Topology</h2>
                             <p className="text-gray-600 mt-1 text-sm">Select target versions and drag to set priority order</p>
                          </div>
                          <button
                             onClick={handleResolve}
                             disabled={loading}
                             className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-all active:scale-[0.98] shadow-sm disabled:opacity-70 flex items-center gap-2"
                          >
                             {loading && (
                               <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                 <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                 <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                               </svg>
                             )}
                             {loading ? "Resolving Dependencies..." : "Execute Resolve"}
                          </button>
                       </div>
                       <DndContext 
                          sensors={sensors}
                          collisionDetection={closestCenter}
                          onDragEnd={handleDragEnd}
                       >
                          <SortableContext 
                             items={parsedPackages.map(p => p.name)}
                             strategy={verticalListSortingStrategy}
                          >
                             <div className="p-6 flex flex-col gap-3">
                                {parsedPackages.map((pkg) => (
                                   <SortableItemPro 
                                      key={pkg.name} 
                                      pkg={pkg} 
                                      selectedUpgrades={selectedUpgrades}
                                      updateSelection={updateSelection}
                                    />
                                ))}
                             </div>
                          </SortableContext>
                       </DndContext>
                    </div>
                )}

                {result && (
                   <div className="animate-in fade-in slide-in-from-bottom-8 duration-700 mt-8 pb-16">
                      <div className="mb-6 pl-2">
                        <h2 className="text-xl font-bold text-gray-900">Resolution Report</h2>
                        <p className="text-gray-600 mt-1 text-sm">{result.summary}</p>
                      </div>
                      <DiffTable changes={result.changes} summary={result.summary} />
                   </div>
                )}
              </div>
            </section>
          </div>
        ) : (
          /* About & How to Use Section */
          <div className="animate-in slide-in-from-right-8 duration-700">
            <section className="max-w-4xl mx-auto px-6 pt-8 mb-20">
              <h1 className="text-3xl font-bold text-gray-900 mb-8">How to Use</h1>
              
              <div className="space-y-6 mb-16">
                <div className="bg-white p-6 rounded-xl border border-gray-200">
                  <div className="flex items-start gap-4">
                    <div className="w-8 h-8 bg-blue-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">1</div>
                    <div>
                      <h3 className="font-bold text-gray-900 mb-2">Input Requirements</h3>
                      <p className="text-sm text-gray-600">Paste your <code className="px-1.5 py-0.5 bg-gray-100 rounded text-xs">requirements.txt</code> content into the source manifest textarea. Each line should follow the format: <code className="px-1.5 py-0.5 bg-gray-100 rounded text-xs">package==version</code></p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl border border-gray-200">
                  <div className="flex items-start gap-4">
                    <div className="w-8 h-8 bg-blue-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">2</div>
                    <div>
                      <h3 className="font-bold text-gray-900 mb-2">Parse Dependencies</h3>
                      <p className="text-sm text-gray-600">Click "Analyze Architecture" to parse your input. The system will fetch available versions for each package from PyPI and display them in the Node Topology section.</p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl border border-gray-200">
                  <div className="flex items-start gap-4">
                    <div className="w-8 h-8 bg-blue-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">3</div>
                    <div>
                      <h3 className="font-bold text-gray-900 mb-2">Set Priority Order</h3>
                      <p className="text-sm text-gray-600">Drag and drop packages to define which dependencies have higher priority. Packages at the top have higher priority during conflict resolution.</p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl border border-gray-200">
                  <div className="flex items-start gap-4">
                    <div className="w-8 h-8 bg-blue-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">4</div>
                    <div>
                      <h3 className="font-bold text-gray-900 mb-2">Select Target Versions</h3>
                      <p className="text-sm text-gray-600">Use the "Target Version" dropdown for each package to select which version to resolve. Select a newer version to upgrade, or keep the current version unchanged. The system will only upgrade packages you explicitly select.</p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl border border-gray-200">
                  <div className="flex items-start gap-4">
                    <div className="w-8 h-8 bg-blue-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">5</div>
                    <div>
                      <h3 className="font-bold text-gray-900 mb-2">Execute Resolution</h3>
                      <p className="text-sm text-gray-600">Click "Execute Resolve" to run the dependency resolution algorithm. The system will resolve all transitive dependencies and show the final resolution report with version changes.</p>
                    </div>
                  </div>
                </div>
              </div>

              <h2 className="text-3xl font-bold text-gray-900 mb-6">Algorithm</h2>
              
              <div className="bg-white p-8 rounded-xl border border-gray-200 space-y-6">
                <div>
                  <h3 className="text-lg font-bold text-gray-900 mb-3">Priority-Based BFS Resolution</h3>
                  <p className="text-sm text-gray-600 leading-relaxed mb-4">
                    DepFlow uses a <strong>Breadth-First Search (BFS)</strong> algorithm with priority-based constraint propagation to resolve dependencies:
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="pl-4 border-l-2 border-blue-600">
                    <h4 className="font-semibold text-gray-900 mb-2">1. Priority Protection</h4>
                    <p className="text-sm text-gray-600">Higher-priority packages (those positioned at the top of the list) have their version constraints locked first. These versions cannot be downgraded by lower-priority dependencies.</p>
                  </div>

                  <div className="pl-4 border-l-2 border-blue-600">
                    <h4 className="font-semibold text-gray-900 mb-2">2. Transitive Discovery</h4>
                    <p className="text-sm text-gray-600">Starting from your direct dependencies, the algorithm discovers all transitive dependencies by querying PyPI for each package's dependency tree. This continues breadth-first until all dependencies are mapped.</p>
                  </div>

                  <div className="pl-4 border-l-2 border-blue-600">
                    <h4 className="font-semibold text-gray-900 mb-2">3. Constraint Propagation</h4>
                    <p className="text-sm text-gray-600">When multiple packages require the same dependency, the algorithm finds a version that satisfies all constraints. If conflicts arise, higher-priority package constraints take precedence.</p>
                  </div>

                  <div className="pl-4 border-l-2 border-blue-600">
                    <h4 className="font-semibold text-gray-900 mb-2">4. Version Selection</h4>
                    <p className="text-sm text-gray-600">For each package, the algorithm selects the highest compatible version that satisfies all constraints from parent dependencies, respecting the priority order you defined.</p>
                  </div>
                </div>

                <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-600">
                    <strong>Note:</strong> The algorithm ensures that all resolved versions are compatible with each other, preventing runtime conflicts. Locked dependencies (those with <code className="px-1 py-0.5 bg-gray-200 rounded text-xs">==</code> specifiers) from higher-priority packages are never changed.
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
