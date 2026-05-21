import { useState, useEffect, useCallback } from "react";
import { Search, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, RefreshCw } from "lucide-react";

export interface Column<T> {
  key: keyof T | string;
  label: string;
  sortable?: boolean;
  render?: (row: T) => React.ReactNode;
  width?: string;
}

interface Props<T> {
  columns: Column<T>[];
  fetchUrl: string;
  title: string;
  subtitle?: string;
  rowKey: keyof T;
  badge?: { label: string; color: string };
}

const S = {
  page: {
    minHeight: "100vh", background: "#0A0A0A", color: "#E5E5E5",
    fontFamily: "'Space Grotesk', system-ui, sans-serif", padding: "0",
  } as React.CSSProperties,
  header: {
    borderBottom: "1px solid #222", padding: "28px 36px 24px",
    display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap" as const, gap: 16,
  } as React.CSSProperties,
  title: { fontSize: 26, fontWeight: 800, color: "#fff", letterSpacing: "-0.03em", marginBottom: 4 } as React.CSSProperties,
  subtitle: { fontSize: 13, color: "#666" } as React.CSSProperties,
  body: { padding: "24px 36px" } as React.CSSProperties,
  card: { background: "#111", border: "1px solid #222", borderRadius: 8 } as React.CSSProperties,
  toolbar: {
    display: "flex", alignItems: "center", gap: 12, padding: "16px 20px",
    borderBottom: "1px solid #1A1A1A", flexWrap: "wrap" as const,
  } as React.CSSProperties,
  searchWrap: { position: "relative" as const, flex: 1, minWidth: 220 },
  searchInput: {
    width: "100%", padding: "9px 12px 9px 36px", background: "#0A0A0A",
    border: "1px solid #2A2A2A", borderRadius: 6, color: "#E5E5E5",
    fontSize: 13, outline: "none", fontFamily: "inherit", boxSizing: "border-box" as const,
  } as React.CSSProperties,
  searchIcon: { position: "absolute" as const, left: 11, top: "50%", transform: "translateY(-50%)", color: "#555" },
  table: { width: "100%", borderCollapse: "collapse" as const, fontSize: 13 } as React.CSSProperties,
  th: {
    padding: "10px 16px", textAlign: "left" as const, fontSize: 11,
    fontWeight: 700, color: "#555", textTransform: "uppercase" as const, letterSpacing: "0.06em",
    borderBottom: "1px solid #1A1A1A", whiteSpace: "nowrap" as const,
    cursor: "pointer", userSelect: "none" as const,
  } as React.CSSProperties,
  td: {
    padding: "11px 16px", borderBottom: "1px solid #161616",
    color: "#CCC", verticalAlign: "middle" as const,
  } as React.CSSProperties,
  footer: {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    padding: "12px 20px", borderTop: "1px solid #1A1A1A",
    flexWrap: "wrap" as const, gap: 8,
  } as React.CSSProperties,
  pageBtn: {
    padding: "6px 10px", background: "transparent", border: "1px solid #2A2A2A",
    borderRadius: 5, color: "#888", cursor: "pointer", display: "flex", alignItems: "center",
  } as React.CSSProperties,
  chip: (color: string) => ({
    display: "inline-block", padding: "2px 8px", borderRadius: 4,
    fontSize: 11, fontWeight: 700, background: color + "22", color,
    border: `1px solid ${color}44`,
  }) as React.CSSProperties,
};

export function AdminDataTable<T extends Record<string, any>>({
  columns, fetchUrl, title, subtitle, rowKey, badge,
}: Props<T>) {
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState("");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [loading, setLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(Date.now());

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(limit), search });
      const res = await fetch(`${fetchUrl}?${params}`);
      const data = await res.json();
      setRows(data.rows ?? []);
      setTotal(data.total ?? 0);
    } catch {}
    setLoading(false);
  }, [fetchUrl, page, limit, search]);

  useEffect(() => { fetchData(); }, [fetchData, lastRefresh]);

  const sorted = [...rows].sort((a, b) => {
    if (!sortKey) return 0;
    const av = a[sortKey] ?? "";
    const bv = b[sortKey] ?? "";
    return sortDir === "asc"
      ? String(av).localeCompare(String(bv))
      : String(bv).localeCompare(String(av));
  });

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  return (
    <div style={S.page}>
      <div style={S.header}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
            <h1 style={S.title}>{title}</h1>
            {badge && (
              <span style={{ ...S.chip(badge.color), fontSize: 10, padding: "3px 10px" }}>
                {badge.label}
              </span>
            )}
          </div>
          {subtitle && <p style={S.subtitle}>{subtitle}</p>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ ...S.chip("#4ADE80"), fontSize: 12, padding: "6px 12px" }}>
            {total} rows
          </div>
          <button
            onClick={() => { setLastRefresh(Date.now()); }}
            style={{ ...S.pageBtn, gap: 6, color: "#AAA", padding: "8px 14px" }}
          >
            <RefreshCw size={13} style={{ animation: loading ? "spin 1s linear infinite" : "none" }} />
            Refresh
          </button>
        </div>
      </div>

      <div style={S.body}>
        <div style={S.card}>
          {/* Toolbar */}
          <div style={S.toolbar}>
            <div style={S.searchWrap}>
              <Search size={14} style={S.searchIcon} />
              <input
                style={S.searchInput}
                placeholder={`Search ${title.toLowerCase()}...`}
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1); }}
              />
            </div>
            <div style={{ fontSize: 12, color: "#555", marginLeft: "auto" }}>
              {loading ? "Loading..." : `${total} total`}
            </div>
          </div>

          {/* Table */}
          <div style={{ overflowX: "auto" }}>
            <table style={S.table}>
              <thead>
                <tr>
                  {columns.map(col => (
                    <th
                      key={String(col.key)}
                      style={{ ...S.th, width: col.width }}
                      onClick={() => {
                        if (!col.sortable) return;
                        if (sortKey === String(col.key)) setSortDir(d => d === "asc" ? "desc" : "asc");
                        else { setSortKey(String(col.key)); setSortDir("desc"); }
                      }}
                    >
                      <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        {col.label}
                        {col.sortable && sortKey === String(col.key) && (
                          sortDir === "asc" ? <ChevronUp size={11} /> : <ChevronDown size={11} />
                        )}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.length === 0 && !loading && (
                  <tr>
                    <td colSpan={columns.length} style={{ ...S.td, textAlign: "center", color: "#444", padding: "40px 16px" }}>
                      {search ? `No results for "${search}"` : "No data yet"}
                    </td>
                  </tr>
                )}
                {sorted.map((row, i) => (
                  <tr key={String(row[rowKey as string]) + i}
                    style={{ transition: "background 0.1s" }}
                    onMouseEnter={e => (e.currentTarget.style.background = "#161616")}
                    onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                  >
                    {columns.map(col => (
                      <td key={String(col.key)} style={S.td}>
                        {col.render ? col.render(row) : String(row[col.key as string] ?? "—")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div style={S.footer}>
            <span style={{ fontSize: 12, color: "#555" }}>
              {total > 0 ? `Showing ${from}–${to} of ${total}` : "0 results"}
            </span>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <button style={S.pageBtn} onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
                <ChevronLeft size={14} />
              </button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                const p = Math.max(1, Math.min(totalPages - 4, page - 2)) + i;
                return (
                  <button key={p} onClick={() => setPage(p)} style={{
                    ...S.pageBtn,
                    background: p === page ? "#FACC15" : "transparent",
                    color: p === page ? "#111" : "#888",
                    fontWeight: p === page ? 800 : 400,
                    minWidth: 32, justifyContent: "center",
                  }}>{p}</button>
                );
              })}
              <button style={S.pageBtn} onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>

      <style>{`@keyframes spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}
