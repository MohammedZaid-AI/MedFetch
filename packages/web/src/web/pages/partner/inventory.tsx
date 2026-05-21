import { useState, useEffect, useCallback, useRef, memo } from "react";
import { useLocation } from "wouter";
import { PartnerLayout } from "../../components/partner-layout";
import { partnerFetch } from "../../lib/partner-auth";
import { Plus, Pencil, Trash2, Search, X, Loader, Package, ChevronDown, ChevronUp, Save, Zap, CheckCircle } from "lucide-react";

const CATEGORIES = [
  "Antibiotic", "Painkiller", "Antidiabetic", "Antihypertensive",
  "Antacid", "Vitamin", "Antiallergic", "Cardiac", "Dermatology", "Other",
];

const EMPTY_FORM = {
  medicineName: "", genericName: "", dosage: "", category: "",
  mrp: "", sellingPrice: "", stock: "", minStockAlert: "10", expiryDate: "",
};

// ─── Stable field components defined at MODULE LEVEL ──────────────────────────
// Defining them inside any component — even a memoized one — creates a new
// component *type* on every render, causing React to unmount+remount the input
// and lose focus after every keystroke.
//
// Focus styling uses CSS classes (.partner-input:focus) — NOT React useState —
// so typing never triggers a state update inside TextField itself.

const labelStyle: React.CSSProperties = {
  fontSize: 10, fontWeight: 700, color: "#888",
  textTransform: "uppercase", letterSpacing: "0.05em",
};

interface TextFieldProps {
  label: string;
  name: string;
  value: string;
  onChange: (name: string, value: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
  highlighted?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

// No useState inside — focus style handled purely by CSS :focus pseudo-class
function TextField({ label, name, value, onChange, type = "text", placeholder, required, highlighted, inputRef }: TextFieldProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <label style={labelStyle}>{label}{required ? " *" : ""}</label>
      <input
        ref={inputRef}
        className={highlighted ? "partner-input partner-input-prefill" : "partner-input"}
        type={type}
        value={value}
        placeholder={placeholder}
        required={required}
        onChange={e => onChange(name, e.target.value)}
        style={highlighted ? { background: "#FEFCE8", borderColor: "#FACC15" } : undefined}
      />
    </div>
  );
}

interface SelectFieldProps {
  label: string;
  name: string;
  value: string;
  onChange: (name: string, value: string) => void;
  options: string[];
}

function SelectField({ label, name, value, onChange, options }: SelectFieldProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <label style={labelStyle}>{label}</label>
      <select
        className="partner-input"
        value={value}
        onChange={e => onChange(name, e.target.value)}
        style={{ cursor: "pointer" }}
      >
        <option value="">Select category</option>
        {options.map(c => <option key={c} value={c}>{c}</option>)}
      </select>
    </div>
  );
}

// ─── Medicine form — memoized so it never remounts from parent state changes ──
interface MedicineFormProps {
  initial: Record<string, any>;
  onSave: (form: Record<string, any>) => void;
  onCancel: () => void;
  saving: boolean;
}

const MedicineForm = memo(function MedicineForm({ initial, onSave, onCancel, saving }: MedicineFormProps) {
  const [form, setForm] = useState(() => ({ ...EMPTY_FORM, ...initial }));

  // Stable setter — same function reference every render
  const handleChange = useCallback((name: string, value: string) => {
    setForm(prev => ({ ...prev, [name]: value }));
  }, []);

  const discount = form.mrp && form.sellingPrice && parseFloat(form.mrp) > parseFloat(form.sellingPrice)
    ? { saving: (parseFloat(form.mrp) - parseFloat(form.sellingPrice)).toFixed(2), pct: Math.round((1 - parseFloat(form.sellingPrice) / parseFloat(form.mrp)) * 100) }
    : null;

  const isPrefill = !!initial?._prefill;
  const prefillKeys = isPrefill ? ["medicineName", "genericName", "category", "dosage"] : [];
  const mrpRef = useRef<HTMLInputElement>(null);

  // Auto-focus MRP field (first empty required field) when prefilling
  useEffect(() => {
    if (isPrefill) {
      setTimeout(() => mrpRef.current?.focus(), 80);
    }
  }, [isPrefill]);

  return (
    <div style={{
      background: "#fff",
      border: isPrefill ? "2.5px solid #FACC15" : "2.5px solid #111",
      boxShadow: isPrefill ? "6px 6px 0 #FACC15" : "6px 6px 0 #111",
      padding: "24px",
      transition: "border-color 0.2s, box-shadow 0.2s",
      animation: "prefillSlide 0.2s ease",
    }}>
      <style>{`@keyframes prefillSlide{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:translateY(0)}}`}</style>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: isPrefill ? 10 : 20 }}>
        <div>
          <h3 style={{ fontSize: 15, fontWeight: 900, color: "#111", margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
            {isPrefill && <Zap size={15} color="#FACC15" />}
            {initial?.id && !isPrefill ? "Edit Medicine" : "Add New Medicine"}
          </h3>
          {isPrefill && (
            <div style={{ fontSize: 11, color: "#888", marginTop: 3 }}>
              Fields pre-filled from trending · Set price &amp; stock to save
            </div>
          )}
        </div>
        <button onClick={onCancel} style={{ background: "none", border: "none", cursor: "pointer", padding: 4, display: "flex" }}>
          <X size={18} color="#888" />
        </button>
      </div>

      {isPrefill && (
        <div style={{ padding: "8px 12px", background: "#FEFCE8", border: "1.5px solid #FACC15", marginBottom: 16, fontSize: 11, color: "#78350F", fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
          <Zap size={11} color="#FACC15" />
          Trending medicine — name, generic &amp; category auto-filled. Just set price &amp; stock.
        </div>
      )}

      <form onSubmit={e => { e.preventDefault(); onSave(form); }}>
        <div className="form-grid-2" style={{ gap: "14px 20px", marginBottom: 20 }}>
          <TextField label="Medicine Name" name="medicineName" value={form.medicineName} onChange={handleChange} placeholder="e.g. Paracetamol 500mg" required highlighted={prefillKeys.includes("medicineName")} />
          <TextField label="Generic Name" name="genericName" value={form.genericName} onChange={handleChange} placeholder="e.g. Acetaminophen" highlighted={prefillKeys.includes("genericName")} />
          <TextField label="Dosage / Form" name="dosage" value={form.dosage} onChange={handleChange} placeholder="e.g. 500mg Tablet" highlighted={prefillKeys.includes("dosage")} />
          <SelectField label="Category" name="category" value={form.category} onChange={handleChange} options={CATEGORIES} />
          <TextField label="MRP (₹)" name="mrp" type="number" value={form.mrp} onChange={handleChange} placeholder="0.00" required inputRef={mrpRef} />
          <TextField label="Your Selling Price (₹)" name="sellingPrice" type="number" value={form.sellingPrice} onChange={handleChange} placeholder="0.00" required />
          <TextField label="Current Stock" name="stock" type="number" value={form.stock} onChange={handleChange} placeholder="0" required />
          <TextField label="Low Stock Alert At" name="minStockAlert" type="number" value={form.minStockAlert} onChange={handleChange} placeholder="10" />
          <TextField label="Expiry Date" name="expiryDate" type="month" value={form.expiryDate} onChange={handleChange} />
        </div>

        {discount && (
          <div style={{ padding: "8px 12px", background: "#F0FDF4", border: "1.5px solid #22C55E", marginBottom: 16, fontSize: 11, color: "#14532D", fontWeight: 700 }}>
            ✓ Saving ₹{discount.saving} per unit vs MRP ({discount.pct}% off)
          </div>
        )}

        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="submit" disabled={saving}
            style={{
              flex: 1, padding: "12px", background: saving ? "#888" : "#111", color: "#FACC15",
              border: "2.5px solid #111", fontSize: 13, fontWeight: 800,
              cursor: saving ? "default" : "pointer", fontFamily: "inherit",
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              transition: "background 0.12s",
            }}
          >
            {saving
              ? <><Loader size={14} style={{ animation: "spin 1s linear infinite" }} /> Saving…</>
              : <><Save size={14} /> {initial?.id && !isPrefill ? "Update Medicine" : "Add to Inventory"}</>
            }
          </button>
          <button
            type="button" onClick={onCancel}
            style={{ padding: "12px 20px", background: "#fff", border: "2.5px solid #111", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
});

// ─── Table row — memoized so inventory list doesn't rerender on search/filter ─
interface RowProps {
  item: any;
  onEdit: (item: any) => void;
  onDelete: (id: number) => void;
  isDeleting: boolean;
  isLast: boolean;
}

const InventoryRow = memo(function InventoryRow({ item, onEdit, onDelete, isDeleting, isLast }: RowProps) {
  const [hovered, setHovered] = useState(false);
  const stockStatus = (item.stock ?? 0) === 0 ? "out" : (item.stock ?? 0) <= (item.minStockAlert ?? 10) ? "low" : "ok";

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "2fr 1.2fr 0.8fr 0.8fr 0.8fr 0.7fr 100px",
        padding: "12px 18px",
        borderBottom: isLast ? "none" : "1px solid #f0f0f0",
        alignItems: "center",
        background: hovered ? "#fafafa" : "#fff",
        transition: "background 0.1s",
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#111" }}>{item.medicineName}</div>
        <div style={{ fontSize: 11, color: "#888" }}>{item.dosage || item.genericName || "—"}</div>
      </div>
      <div style={{ fontSize: 11, color: "#666" }}>{item.category || "—"}</div>
      <div style={{ fontSize: 13, color: "#888" }}>₹{item.mrp}</div>
      <div style={{ fontSize: 13, fontWeight: 700, color: "#111" }}>₹{item.sellingPrice}</div>
      <div style={{ fontSize: 13, color: "#111" }}>{item.stock ?? 0}</div>
      <div>
        <span style={{
          fontSize: 9, fontWeight: 800, padding: "3px 7px", textTransform: "uppercase",
          background: stockStatus === "out" ? "#FEE2E2" : stockStatus === "low" ? "#FFFBEB" : "#F0FDF4",
          color: stockStatus === "out" ? "#EF4444" : stockStatus === "low" ? "#92400E" : "#16A34A",
        }}>
          {stockStatus === "out" ? "Out of Stock" : stockStatus === "low" ? "Low Stock" : "In Stock"}
        </span>
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        <button
          onClick={() => onEdit(item)}
          style={{ padding: "6px 8px", background: "#fff", border: "2px solid #e5e7eb", cursor: "pointer", display: "flex" }}
          title="Edit"
        >
          <Pencil size={12} color="#555" />
        </button>
        <button
          onClick={() => onDelete(item.id)}
          disabled={isDeleting}
          style={{ padding: "6px 8px", background: "#fff", border: "2px solid #e5e7eb", cursor: "pointer", display: "flex" }}
          title="Delete"
        >
          {isDeleting
            ? <Loader size={12} color="#EF4444" style={{ animation: "spin 1s linear infinite" }} />
            : <Trash2 size={12} color="#EF4444" />
          }
        </button>
      </div>
    </div>
  );
});

// ─── Search input — isolated so typing doesn't touch the inventory list ────────
interface SearchBarProps {
  value: string;
  onChange: (v: string) => void;
}

function SearchBar({ value, onChange }: SearchBarProps) {
  return (
    <div style={{ flex: 1, minWidth: 220, position: "relative" }}>
      <Search size={13} color="#aaa" style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
      <input
        className="partner-input"
        placeholder="Search medicines…"
        value={value}
        onChange={e => onChange(e.target.value)}
        style={{ paddingLeft: 32, background: "#fff" }}
      />
    </div>
  );
}

// ─── Toast ────────────────────────────────────────────────────────────────────
function Toast({ message, type = "success", onDone }: { message: string; type?: "success" | "info"; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3200);
    return () => clearTimeout(t);
  }, []);
  return (
    <div style={{
      position: "fixed", bottom: 28, right: 28, zIndex: 9999,
      background: type === "success" ? "#111" : "#2563EB",
      color: type === "success" ? "#FACC15" : "#fff",
      padding: "12px 18px", border: "2.5px solid #111",
      boxShadow: "4px 4px 0 #11133",
      display: "flex", alignItems: "center", gap: 10,
      fontSize: 13, fontWeight: 700,
      animation: "toastIn 0.25s ease",
    }}>
      <CheckCircle size={15} />
      {message}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function PartnerInventoryPage() {
  const [, navigate] = useLocation();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState<any>(null);
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("");
  const [sortKey, setSortKey] = useState<"name" | "stock" | "price">("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [deleting, setDeleting] = useState<number | null>(null);
  const [toast, setToast] = useState<{ message: string; type?: "success" | "info" } | null>(null);
  const prefillHandled = useRef(false);

  useEffect(() => {
    // Auth guard handled by PartnerProtectedRoute in app.tsx
    partnerFetch("/api/partner/inventory")
      .then(r => r.json())
      .then(d => {
        const fetchedItems = d.items ?? [];
        setItems(fetchedItems);

        // Handle URL params from Trending panel (only once)
        if (prefillHandled.current) return;
        prefillHandled.current = true;

        const params = new URLSearchParams(window.location.search);

        // editId: open existing item for editing
        const editId = params.get("editId");
        if (editId) {
          const target = fetchedItems.find((i: any) => String(i.id) === editId);
          if (target) {
            setEditItem(target);
            setShowForm(false);
            setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 100);
          }
          // Clean URL
          window.history.replaceState({}, "", "/partner/inventory");
          return;
        }

        // prefill: open add form with pre-populated fields
        if (params.get("prefill") === "1") {
          const prefilled = {
            medicineName: params.get("medicineName") ?? "",
            genericName: params.get("genericName") ?? "",
            category: params.get("category") ?? "",
            dosage: params.get("dosage") ?? "",
            mrp: "", sellingPrice: "", stock: "",
            minStockAlert: "10", expiryDate: "",
          };
          setEditItem(null);
          setShowForm(true);
          // Pass prefill to form via editItem with isPrefill flag
          setEditItem({ ...prefilled, _prefill: true });
          setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 100);
          window.history.replaceState({}, "", "/partner/inventory");
        }
      })
      .finally(() => setLoading(false));
  }, []);

  // Stable callbacks so InventoryRow doesn't remount
  const handleEdit = useCallback((item: any) => {
    setEditItem(item);
    setShowForm(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleDelete = useCallback(async (id: number) => {
    if (!confirm("Delete this medicine from inventory?")) return;
    setDeleting(id);
    await partnerFetch(`/api/partner/inventory/${id}`, { method: "DELETE" });
    setItems(prev => prev.filter(i => i.id !== id));
    setDeleting(null);
  }, []);

  const handleSave = useCallback(async (form: any) => {
    setSaving(true);
    try {
      const isEdit = editItem?.id && !editItem?._prefill;
      const method = isEdit ? "PUT" : "POST";
      const url = isEdit ? `/api/partner/inventory/${editItem.id}` : "/api/partner/inventory";
      const res = await partnerFetch(url, { method, body: JSON.stringify(form) });
      const data = await res.json();
      const medicineName = form.medicineName || "Medicine";
      if (isEdit) {
        setItems(prev => prev.map(i => i.id === editItem.id ? data.item : i));
        setToast({ message: `${medicineName} updated successfully.` });
      } else {
        setItems(prev => [data.item, ...prev]);
        setToast({ message: `${medicineName} added successfully.` });
      }
      setShowForm(false);
      setEditItem(null);
    } finally {
      setSaving(false);
    }
  }, [editItem]);

  const handleCancelForm = useCallback(() => {
    setShowForm(false);
    setEditItem(null);
  }, []);

  const toggleSort = useCallback((k: typeof sortKey) => {
    if (sortKey === k) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortKey(k); setSortDir("asc"); }
  }, [sortKey]);

  const filtered = items
    .filter(i => {
      const q = search.toLowerCase();
      return (!q || i.medicineName.toLowerCase().includes(q) || (i.genericName ?? "").toLowerCase().includes(q))
        && (!filterCat || i.category === filterCat);
    })
    .sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortKey === "name") return a.medicineName.localeCompare(b.medicineName) * dir;
      if (sortKey === "stock") return ((a.stock ?? 0) - (b.stock ?? 0)) * dir;
      if (sortKey === "price") return (a.sellingPrice - b.sellingPrice) * dir;
      return 0;
    });

  const getSortIcon = (k: typeof sortKey) =>
    sortKey === k
      ? sortDir === "asc" ? <ChevronUp size={11} /> : <ChevronDown size={11} />
      : <ChevronDown size={11} color="#ccc" />;

  if (loading) return (
    <PartnerLayout>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 400, flexDirection: "column", gap: 14 }}>
        <Loader size={28} style={{ animation: "spin 1s linear infinite" }} />
        <div style={{ fontSize: 14, color: "#888" }}>Loading inventory…</div>
      </div>
    </PartnerLayout>
  );

  return (
    <PartnerLayout>
      <style>{`
        @keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
        @keyframes toastIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
      `}</style>
      {toast && <Toast message={toast.message} type={toast.type} onDone={() => setToast(null)} />}

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 900, color: "#111", letterSpacing: "-0.03em", margin: "0 0 4px" }}>Inventory</h1>
          <p style={{ fontSize: 13, color: "#888", margin: 0 }}>
            {items.length} medicines · {items.filter(i => i.availability).length} in stock
          </p>
        </div>
        <button
          onClick={() => { setShowForm(true); setEditItem(null); }}
          style={{
            display: "flex", alignItems: "center", gap: 8, padding: "10px 18px",
            background: "#111", color: "#FACC15", border: "2.5px solid #111",
            fontSize: 13, fontWeight: 800, cursor: "pointer", fontFamily: "inherit",
            boxShadow: "4px 4px 0 #11111133",
          }}
        >
          <Plus size={15} /> Add Medicine
        </button>
      </div>

      {/* Add / Edit form */}
      {(showForm || editItem) && (
        <div style={{ marginBottom: 24 }}>
          <MedicineForm
            initial={editItem ?? {}}
            onSave={handleSave}
            onCancel={handleCancelForm}
            saving={saving}
          />
        </div>
      )}

      {/* Filters */}
      <div style={{ display: "flex", gap: 12, marginBottom: 18, flexWrap: "wrap" }}>
        <SearchBar value={search} onChange={setSearch} />
        <select
          value={filterCat}
          onChange={e => setFilterCat(e.target.value)}
          style={{ padding: "9px 14px", border: "2px solid #e5e7eb", fontSize: 13, fontFamily: "inherit", outline: "none", background: "#fff", cursor: "pointer", borderRadius: 0 }}
        >
          <option value="">All categories</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <div style={{ display: "flex" }}>
          {(["name", "stock", "price"] as const).map((k, idx) => (
            <button
              key={k}
              onClick={() => toggleSort(k)}
              style={{
                padding: "9px 14px", border: "2px solid #e5e7eb", fontSize: 11, fontWeight: 700,
                cursor: "pointer", fontFamily: "inherit",
                background: sortKey === k ? "#111" : "#fff",
                color: sortKey === k ? "#fff" : "#888",
                display: "flex", alignItems: "center", gap: 4,
                textTransform: "capitalize",
                borderLeft: idx > 0 ? "none" : "2px solid #e5e7eb",
                borderRadius: 0,
              }}
            >
              {k} {getSortIcon(k)}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div style={{ border: "2.5px solid #e5e7eb", padding: "60px 20px", textAlign: "center", background: "#fff" }}>
          <Package size={32} color="#e5e7eb" style={{ marginBottom: 12 }} />
          <div style={{ fontSize: 14, color: "#aaa" }}>
            {search || filterCat ? "No medicines match your filters" : "No medicines in inventory yet"}
          </div>
          {!search && !filterCat && (
            <button
              onClick={() => setShowForm(true)}
              style={{ marginTop: 14, padding: "10px 20px", background: "#111", color: "#FACC15", border: "2.5px solid #111", fontSize: 13, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}
            >
              Add First Medicine
            </button>
          )}
        </div>
      ) : (
        <div className="resp-table-wrap" style={{ border: "2.5px solid #111", background: "#fff", boxShadow: "4px 4px 0 #111" }}>
          <div style={{ minWidth: 680 }}>
          {/* Table header */}
          <div style={{
            display: "grid", gridTemplateColumns: "2fr 1.2fr 0.8fr 0.8fr 0.8fr 0.7fr 100px",
            padding: "10px 18px", borderBottom: "2px solid #111", background: "#FACC15",
            fontSize: 10, fontWeight: 800, color: "#111", textTransform: "uppercase", letterSpacing: "0.06em",
          }}>
            <div>Medicine</div>
            <div>Category</div>
            <div>MRP</div>
            <div>Price</div>
            <div>Stock</div>
            <div>Status</div>
            <div>Actions</div>
          </div>

          {filtered.map((item, idx) => (
            <InventoryRow
              key={item.id}
              item={item}
              onEdit={handleEdit}
              onDelete={handleDelete}
              isDeleting={deleting === item.id}
              isLast={idx === filtered.length - 1}
            />
          ))}
          </div>{/* end minWidth wrapper */}
        </div>
      )}
    </PartnerLayout>
  );
}
