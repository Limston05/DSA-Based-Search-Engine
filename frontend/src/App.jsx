import React, { useState, useEffect } from 'react';
import { 
  Search, 
  ExternalLink, 
  RefreshCw, 
  Cpu, 
  Database, 
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Zap
} from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

function App() {
  // State variables
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState(["Codeforces", "LeetCode"]);
  const [selectedDifficulties, setSelectedDifficulties] = useState(["Easy", "Medium", "Hard"]);
  
  const [results, setResults] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [queryTime, setQueryTime] = useState(0);
  const [isCached, setIsCached] = useState(false);
  const [error, setError] = useState(null);
  
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  
  const [reindexing, setReindexing] = useState(false);
  const [reindexMsg, setReindexMsg] = useState("");

  // 300ms Query Debounce Logic
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(query);
    }, 300);
    return () => clearTimeout(handler);
  }, [query]);

  // Reset page when filters or query change
  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, selectedPlatforms, selectedDifficulties]);

  // Fetch search results from backend
  const fetchResults = async () => {
    setLoading(true);
    setError(null);
    try {
      const platformsCSV = selectedPlatforms.join(",");
      const difficultyCSV = selectedDifficulties.join(",");
      const offset = (page - 1) * limit;
      
      const params = new URLSearchParams();
      if (debouncedQuery.trim()) {
        params.append("query", debouncedQuery.trim());
      }
      if (platformsCSV) {
        params.append("platforms", platformsCSV);
      }
      if (difficultyCSV) {
        params.append("difficulty", difficultyCSV);
      }
      params.append("limit", limit.toString());
      params.append("offset", offset.toString());

      const res = await fetch(`${API_URL}/api/search?${params.toString()}`);
      if (!res.ok) {
        throw new Error("Backend response error");
      }
      
      const data = await res.json();
      setResults(data.results || []);
      setTotal(data.total || 0);
      setQueryTime(data.query_time_ms || 0);
      setIsCached(data.cached || false);
    } catch (err) {
      console.error(err);
      setError("Unable to connect to the search API. Is the server running?");
    } finally {
      setLoading(false);
    }
  };

  // Trigger search on parameter updates
  useEffect(() => {
    fetchResults();
  }, [debouncedQuery, selectedPlatforms, selectedDifficulties, page]);

  // Trigger custom in-memory reindex from DB
  const handleReindex = async () => {
    setReindexing(true);
    setReindexMsg("");
    try {
      const res = await fetch(`${API_URL}/api/reindex`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setReindexMsg(`Indexed ${data.problems_indexed} items in ${data.duration_ms.toFixed(1)}ms!`);
        fetchResults(); // Refresh search results
      } else {
        setReindexMsg("Reindexing failed on backend.");
      }
    } catch (err) {
      setReindexMsg("Error connecting to server.");
    } finally {
      setReindexing(false);
      setTimeout(() => setReindexMsg(""), 5000);
    }
  };

  // Helper toggle functions
  const togglePlatform = (platform) => {
    if (selectedPlatforms.includes(platform)) {
      if (selectedPlatforms.length > 1) {
        setSelectedPlatforms(selectedPlatforms.filter(p => p !== platform));
      }
    } else {
      setSelectedPlatforms([...selectedPlatforms, platform]);
    }
  };

  const toggleDifficulty = (diff) => {
    if (selectedDifficulties.includes(diff)) {
      if (selectedDifficulties.length > 1) {
        setSelectedDifficulties(selectedDifficulties.filter(d => d !== diff));
      }
    } else {
      setSelectedDifficulties([...selectedDifficulties, diff]);
    }
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 md:py-16">
      {/* Premium Header */}
      <header className="mb-12 text-center relative">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-primary/20 rounded-full blur-[100px] pointer-events-none -z-10"></div>
        <div className="flex items-center justify-center gap-3 mb-4">
          <Zap className="w-8 h-8 text-secondary animate-pulse" />
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-primary-light via-indigo-200 to-secondary-light">
            DSA Search Engine
          </h1>
        </div>
        <p className="text-dark-muted max-w-xl mx-auto text-sm md:text-base">
          High-performance DSA aggregator powered by a custom in-memory inverted index and BM25 ranking algorithm.
        </p>
      </header>

      {/* Control Actions / Reindexing Panel */}
      <div className="flex justify-end mb-6">
        <button 
          onClick={handleReindex}
          disabled={reindexing}
          className="flex items-center gap-2 px-4 py-2 text-xs md:text-sm font-semibold rounded-lg bg-dark-card border border-dark-border text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-50 transition-all duration-200"
        >
          <RefreshCw className={`w-4 h-4 ${reindexing ? 'animate-spin' : ''}`} />
          {reindexing ? 'Reindexing In-Memory...' : 'Rebuild Search Index'}
        </button>
        {reindexMsg && (
          <span className="ml-3 text-xs md:text-sm text-secondary self-center font-medium animate-pulse">
            {reindexMsg}
          </span>
        )}
      </div>

      {/* Main Aggregator Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        
        {/* Left Side: Filter Options */}
        <aside className="lg:col-span-1 space-y-6">
          <div className="glass-panel rounded-2xl p-6 space-y-6">
            <div className="flex items-center gap-2 pb-4 border-b border-dark-border">
              <SlidersHorizontal className="w-4 h-4 text-primary-light" />
              <h2 className="font-semibold text-sm uppercase tracking-wider text-slate-300">Filters</h2>
            </div>

            {/* Platform Toggles */}
            <div className="space-y-3">
              <label className="text-xs font-semibold text-dark-muted uppercase tracking-wider">Platforms</label>
              <div className="flex flex-col gap-2">
                {["Codeforces", "LeetCode"].map(plat => {
                  const isActive = selectedPlatforms.includes(plat);
                  return (
                    <button
                      key={plat}
                      onClick={() => togglePlatform(plat)}
                      className={`flex items-center justify-between px-4 py-2.5 rounded-xl border text-xs md:text-sm font-medium transition-all duration-200 ${
                        isActive 
                        ? 'bg-primary/10 border-primary text-primary-light font-semibold' 
                        : 'bg-dark-input/50 border-dark-border text-slate-400 hover:bg-dark-input hover:text-slate-300'
                      }`}
                    >
                      <span>{plat}</span>
                      {isActive && <span className="w-1.5 h-1.5 rounded-full bg-primary-light"></span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Difficulty Toggles */}
            <div className="space-y-3">
              <label className="text-xs font-semibold text-dark-muted uppercase tracking-wider">Difficulty</label>
              <div className="flex flex-col gap-2">
                {["Easy", "Medium", "Hard"].map(diff => {
                  const isActive = selectedDifficulties.includes(diff);
                  return (
                    <button
                      key={diff}
                      onClick={() => toggleDifficulty(diff)}
                      className={`flex items-center justify-between px-4 py-2.5 rounded-xl border text-xs md:text-sm font-medium transition-all duration-200 ${
                        isActive 
                        ? 'bg-secondary/10 border-secondary text-secondary-light font-semibold' 
                        : 'bg-dark-input/50 border-dark-border text-slate-400 hover:bg-dark-input hover:text-slate-300'
                      }`}
                    >
                      <span>{diff}</span>
                      {isActive && <span className="w-1.5 h-1.5 rounded-full bg-secondary-light"></span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>

        {/* Right Side: Search and Results */}
        <main className="lg:col-span-3 space-y-6">
          {/* Debounced Search Bar */}
          <div className="relative w-full focus-within:z-10">
            <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
              <Search className="w-5 h-5 text-dark-muted" />
            </div>
            <input
              type="text"
              placeholder="Search algorithm, tags, titles (e.g. dfs, knapsack, Two Sum)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3.5 bg-dark-card border border-dark-border rounded-2xl text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all duration-300 shadow-glass"
            />
          </div>

          {/* Engine Metrics & Stats */}
          <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 bg-dark-card/30 border border-dark-border/40 rounded-xl text-xs md:text-sm text-dark-muted">
            <div className="flex items-center gap-5">
              <div className="flex items-center gap-1.5">
                <Database className="w-4 h-4 text-primary" />
                <span>Found: <strong className="text-slate-200 font-semibold">{total.toLocaleString()}</strong> problems</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-secondary" />
                <span>Engine query: <strong className="text-slate-200 font-semibold">{queryTime.toFixed(2)}ms</strong></span>
              </div>
            </div>

            {isCached && (
              <span className="flex items-center gap-1 px-2.5 py-1 text-[10px] md:text-xs font-bold uppercase tracking-wider text-green-400 bg-green-950/40 border border-green-500/30 rounded-full animate-pulse">
                <Sparkles className="w-3.5 h-3.5" />
                Redis Cache Hit
              </span>
            )}
          </div>

          {/* Error Banner */}
          {error && (
            <div className="p-4 bg-red-950/20 border border-red-500/30 rounded-2xl text-red-300 text-xs md:text-sm text-center">
              {error}
            </div>
          )}

          {/* Results List (Prevents layout shift using min-h or structured skeletons) */}
          <div className="min-h-[500px] space-y-4 relative">
            {loading ? (
              // Skeletal Loader to completely match the height of cards, preventing layout shifts
              Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="glass-card rounded-2xl p-5 flex flex-col justify-between gap-3 h-[105px] animate-pulse">
                  <div className="flex items-center justify-between">
                    <div className="h-4 bg-dark-border rounded w-2/5"></div>
                    <div className="h-5 bg-dark-border rounded w-16"></div>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex gap-2">
                      <div className="h-5 bg-dark-border rounded-md w-12"></div>
                      <div className="h-5 bg-dark-border rounded-md w-16"></div>
                    </div>
                    <div className="h-3 bg-dark-border rounded w-20"></div>
                  </div>
                </div>
              ))
            ) : results.length > 0 ? (
              results.map((prob) => (
                <div 
                  key={prob.id} 
                  className="glass-card rounded-2xl p-5 flex flex-col justify-between gap-3 h-[105px]"
                >
                  <div className="flex items-start justify-between gap-4">
                    <h3 className="font-semibold text-slate-100 hover:text-primary-light transition-colors line-clamp-1 text-sm md:text-base">
                      <a href={prob.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5">
                        {prob.title}
                        <ExternalLink className="w-3.5 h-3.5 opacity-40 hover:opacity-100" />
                      </a>
                    </h3>
                    
                    {/* Platform Badge */}
                    <span className={`text-[10px] md:text-xs font-semibold px-2 py-0.5 rounded-full ${
                      prob.platform.toLowerCase() === 'leetcode' 
                      ? 'bg-amber-950/40 text-amber-400 border border-amber-500/20' 
                      : 'bg-blue-950/40 text-blue-400 border border-blue-500/20'
                    }`}>
                      {prob.platform}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    {/* Tags List */}
                    <div className="flex items-center gap-1.5 overflow-hidden flex-wrap max-h-6">
                      {prob.tags.slice(0, 3).map((tag) => (
                        <span 
                          key={tag} 
                          className="text-[10px] md:text-xs bg-dark-input text-slate-400 px-2 py-0.5 rounded border border-dark-border/40 whitespace-nowrap"
                        >
                          {tag}
                        </span>
                      ))}
                      {prob.tags.length > 3 && (
                        <span className="text-[10px] text-dark-muted">
                          +{prob.tags.length - 3}
                        </span>
                      )}
                    </div>

                    {/* Difficulty Indicator */}
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-dark-muted uppercase font-bold tracking-wide">Diff:</span>
                      <span className={`text-[10px] md:text-xs font-bold ${
                        prob.difficulty === 'Easy' 
                        ? 'text-green-400' 
                        : prob.difficulty === 'Medium' 
                        ? 'text-yellow-500' 
                        : 'text-rose-500'
                      }`}>
                        {prob.difficulty}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              !error && (
                <div className="text-center py-20 bg-dark-card/10 border border-dashed border-dark-border/40 rounded-2xl text-dark-muted">
                  <Sparkles className="w-8 h-8 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">No problem results match your query and filter criteria.</p>
                </div>
              )
            )}
          </div>

          {/* Pagination Footer */}
          {totalPages > 1 && !loading && (
            <div className="flex items-center justify-between px-2 pt-4 border-t border-dark-border/40">
              <span className="text-xs text-dark-muted">
                Page <strong className="text-slate-200">{page}</strong> of <strong className="text-slate-200">{totalPages}</strong>
              </span>

              <div className="flex gap-2">
                <button
                  onClick={() => setPage(p => Math.max(p - 1, 1))}
                  disabled={page === 1}
                  className="p-2 rounded-lg bg-dark-card border border-dark-border text-slate-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-all duration-200"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setPage(p => Math.min(p + 1, totalPages))}
                  disabled={page === totalPages}
                  className="p-2 rounded-lg bg-dark-card border border-dark-border text-slate-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-all duration-200"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
