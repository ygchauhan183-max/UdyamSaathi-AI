import { AlertTriangle, Check, Copy, MessageSquare, Package, Plus, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import ReadAloudButton from "../components/ReadAloudButton";

export default function RunTab({ lang, t }) {
  const [ledger, setLedger] = useState([]);
  const [totals, setTotals] = useState({ total_income: 0, total_expense: 0, net_balance: 0 });
  const [inventory, setInventory] = useState([]);
  const [tasks, setTasks] = useState([]);

  // Ledger form
  const [entryType, setEntryType] = useState("income");
  const [entryTitle, setEntryTitle] = useState("");
  const [entryAmount, setEntryAmount] = useState("");

  // Inventory form
  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("10");
  const [itemUnit, setItemUnit] = useState(t.run.defaultUnit || "pcs");
  const [itemThreshold, setItemThreshold] = useState("3");

  // WhatsApp Draft Helper
  const [draftType, setDraftType] = useState("customer_message");
  const [draftDetails, setDraftDetails] = useState("");
  const [generatedDraft, setGeneratedDraft] = useState("");
  const [copied, setCopied] = useState(false);

  // Daily Tasks form
  const [taskTitle, setTaskTitle] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/api/run/summary")
      .then((data) => {
        if (!active) return;
        setLedger(data.ledger_entries || []);
        setTotals(data.ledger_totals || { total_income: 0, total_expense: 0, net_balance: 0 });
        setInventory(data.inventory_items || []);
        setTasks(data.daily_tasks || []);
      })
      .catch((err) => {
        if (active) setErrorMsg(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAddLedger = async (e) => {
    e.preventDefault();
    if (!entryTitle.trim() || entryAmount === "") return;
    setErrorMsg("");
    try {
      const res = await apiRequest("/api/run/ledger", {
        method: "POST",
        body: {
          entry_type: entryType,
          title: entryTitle.trim(),
          amount_inr: Number(entryAmount),
        },
      });
      setLedger((prev) => [res.entry, ...prev]);
      setTotals(res.ledger_totals);
      setEntryTitle("");
      setEntryAmount("");
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleDeleteLedger = async (id) => {
    try {
      const res = await apiRequest(`/api/run/ledger/${id}`, { method: "DELETE" });
      setLedger((prev) => prev.filter((x) => x.id !== id));
      setTotals(res.ledger_totals);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleAddInventory = async (e) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    setErrorMsg("");
    try {
      const res = await apiRequest("/api/run/inventory", {
        method: "POST",
        body: {
          item_name: itemName.trim(),
          quantity: Number(itemQty) || 0,
          unit: itemUnit.trim() || "pcs",
          reorder_threshold: Number(itemThreshold) || 0,
        },
      });
      setInventory((prev) => [...prev, res.item]);
      setItemName("");
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleAdjustStock = async (item, delta) => {
    const nextQty = Math.max(0, Number(item.quantity) + delta);
    try {
      const res = await apiRequest(`/api/run/inventory/${item.id}`, {
        method: "PATCH",
        body: { quantity: nextQty },
      });
      setInventory((prev) => prev.map((x) => (x.id === item.id ? res.item : x)));
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleDeleteInventory = async (id) => {
    try {
      await apiRequest(`/api/run/inventory/${id}`, { method: "DELETE" });
      setInventory((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleGenerateDraft = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    try {
      const res = await apiRequest("/api/run/whatsapp-draft", {
        method: "POST",
        body: {
          draft_type: draftType,
          details: draftDetails,
          language: lang,
        },
      });
      setGeneratedDraft(res.draft_text);
      setCopied(false);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleCopyDraft = async () => {
    if (!generatedDraft) return;
    try {
      await navigator.clipboard.writeText(generatedDraft);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleAddTask = async (e) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    try {
      const res = await apiRequest("/api/run/tasks", {
        method: "POST",
        body: { title: taskTitle.trim() },
      });
      setTasks((prev) => [res.task, ...prev]);
      setTaskTitle("");
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleToggleTask = async (task) => {
    try {
      const res = await apiRequest(`/api/run/tasks/${task.id}`, {
        method: "PATCH",
        body: { is_done: !task.is_done },
      });
      setTasks((prev) => prev.map((x) => (x.id === task.id ? res.task : x)));
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleDeleteTask = async (id) => {
    try {
      await apiRequest(`/api/run/tasks/${id}`, { method: "DELETE" });
      setTasks((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-4 phone-scrollbar">
      {errorMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Daily Income / Expense Ledger */}
      <section className="rounded-2xl bg-white border border-surface-border p-3.5 shadow-sm space-y-3">
        <h2 className="text-xs font-bold text-slate-900">{t.run.ledgerTitle}</h2>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-primary-soft border border-primary-border p-2">
            <p className="text-[10px] text-accent-dark font-bold">{t.run.income}</p>
            <p className="text-xs font-bold text-espresso">₹{totals.total_income}</p>
          </div>
          <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-2">
            <p className="text-[10px] text-[#DC2626] font-bold">{t.run.expense}</p>
            <p className="text-xs font-bold text-[#991B1B]">₹{totals.total_expense}</p>
          </div>
          <div className="rounded-xl bg-espresso border border-espresso p-2">
            <p className="text-[10px] text-primary-border font-medium">{t.run.netBalance}</p>
            <p
              className={`text-xs font-bold ${
                totals.net_balance >= 0 ? "text-primary-dot" : "text-red-300"
              }`}
            >
              ₹{totals.net_balance}
            </p>
          </div>
        </div>

        <form onSubmit={handleAddLedger} className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setEntryType("income")}
              className={`tap-target rounded-xl text-xs font-bold border ${
                entryType === "income"
                  ? "bg-primary text-primary-on border-primary"
                  : "bg-surface-bg text-surface-ink border-surface-border"
              }`}
            >
              + {t.run.income}
            </button>
            <button
              type="button"
              onClick={() => setEntryType("expense")}
              className={`tap-target rounded-xl text-xs font-bold border ${
                entryType === "expense"
                  ? "bg-[#DC2626] text-white border-[#DC2626]"
                  : "bg-surface-bg text-surface-ink border-surface-border"
              }`}
            >
              - {t.run.expense}
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              required
              value={entryTitle}
              onChange={(e) => setEntryTitle(e.target.value)}
              placeholder={t.run.entryTitlePh}
              className="flex-1 tap-target rounded-xl border border-surface-border px-3 py-2 text-xs"
            />
            <input
              type="number"
              min="0"
              step="any"
              required
              value={entryAmount}
              onChange={(e) => setEntryAmount(e.target.value)}
              placeholder={t.run.amountPh}
              className="w-24 tap-target rounded-xl border border-surface-border px-2.5 py-2 text-xs"
            />
          </div>

          <button
            type="submit"
            className="w-full tap-target rounded-xl bg-primary text-primary-on text-xs font-bold py-2 hover:bg-primary-hover"
          >
            {t.run.addEntry}
          </button>
        </form>

        {ledger.length > 0 && (
          <div className="space-y-1.5 max-h-44 overflow-y-auto">
            {ledger.map((e) => (
              <div
                key={e.id}
                className="flex items-center justify-between rounded-xl bg-surface-bg px-3 py-2 text-xs"
              >
                <div className="min-w-0 pr-2">
                  <p className="font-medium text-slate-800 truncate">{e.title}</p>
                  <p className="text-[10px] text-slate-500">{e.entry_date}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`font-bold ${
                      e.entry_type === "income" ? "text-accent-dark" : "text-[#DC2626]"
                    }`}
                  >
                    {e.entry_type === "income" ? "+" : "-"}₹{e.amount_inr}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteLedger(e.id)}
                    className="text-slate-400 hover:text-red-600 p-1"
                    aria-label={t.delete}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Inventory / Stock Tracker */}
      <section className="rounded-2xl bg-white border border-surface-border p-3.5 shadow-sm space-y-3">
        <h2 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
          <Package className="w-4 h-4 text-brand-700" />
          <span>{t.run.inventoryTitle}</span>
        </h2>

        <form onSubmit={handleAddInventory} className="space-y-2">
          <input
            type="text"
            required
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder={t.run.itemNamePh}
            className="w-full tap-target rounded-xl border border-surface-border px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              min="0"
              step="any"
              value={itemQty}
              onChange={(e) => setItemQty(e.target.value)}
              placeholder={t.run.qtyPh}
              className="tap-target rounded-xl border border-surface-border px-2.5 py-2 text-xs"
            />
            <input
              type="text"
              value={itemUnit}
              onChange={(e) => setItemUnit(e.target.value)}
              placeholder={t.run.unitPh}
              className="tap-target rounded-xl border border-surface-border px-2.5 py-2 text-xs"
            />
            <input
              type="number"
              min="0"
              step="any"
              value={itemThreshold}
              onChange={(e) => setItemThreshold(e.target.value)}
              placeholder={t.run.thresholdPh}
              className="tap-target rounded-xl border border-surface-border px-2.5 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="w-full tap-target rounded-xl bg-espresso text-espresso-cream text-xs font-bold py-2"
          >
            {t.run.addItem}
          </button>
        </form>

        <div className="space-y-2">
          {inventory.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${
                item.low_stock ? "bg-amber-50 border-amber-300" : "bg-surface-bg border-surface-border"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-bold text-slate-900 truncate">{item.item_name}</p>
                  {item.low_stock && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-900 shrink-0">
                      <AlertTriangle className="w-3 h-3" />
                      {t.run.lowStockAlert}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-600">
                  {item.quantity} {item.unit} ({t.run.alertAtLabel} ≤ {item.reorder_threshold})
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleAdjustStock(item, -1)}
                  className="tap-target h-9 w-9 rounded-lg bg-white border border-surface-border font-bold text-sm"
                >
                  -
                </button>
                <button
                  type="button"
                  onClick={() => handleAdjustStock(item, 1)}
                  className="tap-target h-9 w-9 rounded-lg bg-white border border-surface-border font-bold text-sm"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteInventory(item.id)}
                  className="text-slate-400 hover:text-red-600 p-1.5"
                  aria-label={t.delete}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* WhatsApp Customer Message & Product Description Helper (Draft + Copy Only) */}
      <section className="rounded-2xl bg-white border border-surface-border p-3.5 shadow-sm space-y-2.5">
        <div>
          <h2 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-brand-700" />
            <span>{t.run.whatsappTitle}</span>
          </h2>
          <p className="text-[11px] text-slate-600 mt-0.5">{t.run.whatsappSubtitle}</p>
        </div>

        <form onSubmit={handleGenerateDraft} className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDraftType("customer_message")}
              className={`tap-target rounded-xl text-xs font-bold border ${
                draftType === "customer_message"
                  ? "bg-primary text-primary-on border-primary"
                  : "bg-surface-bg text-surface-ink border-surface-border"
              }`}
            >
              {t.run.customerMsgType}
            </button>
            <button
              type="button"
              onClick={() => setDraftType("product_description")}
              className={`tap-target rounded-xl text-xs font-bold border ${
                draftType === "product_description"
                  ? "bg-primary text-primary-on border-primary"
                  : "bg-surface-bg text-surface-ink border-surface-border"
              }`}
            >
              {t.run.productDescType}
            </button>
          </div>
          <input
            type="text"
            value={draftDetails}
            onChange={(e) => setDraftDetails(e.target.value)}
            placeholder={t.run.detailsPh}
            className="w-full tap-target rounded-xl border border-surface-border px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="w-full tap-target inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-50 border border-brand-200 text-brand-800 text-xs font-semibold py-2"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.run.generateDraft}</span>
          </button>
        </form>

        {generatedDraft && (
          <div className="rounded-xl bg-surface-bg border border-surface-border p-3 space-y-2">
            <p className="text-xs text-slate-800 whitespace-pre-wrap">{generatedDraft}</p>
            <div className="flex items-center justify-between pt-1">
              <ReadAloudButton
                text={generatedDraft}
                lang={lang}
                label={t.readAloud}
                stopLabel={t.stopListening}
                startingLabel={t.startingSpeech}
              />
              <button
                type="button"
                onClick={handleCopyDraft}
                className="tap-target inline-flex items-center gap-1 rounded-xl bg-espresso text-espresso-cream px-3 py-1.5 text-xs font-bold"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? t.copied : t.copy}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Daily Tasks Checklist */}
      <section className="rounded-2xl bg-white border border-surface-border p-3.5 shadow-sm space-y-2.5">
        <h2 className="text-xs font-bold text-slate-900">{t.run.tasksTitle}</h2>
        <form onSubmit={handleAddTask} className="flex gap-2">
          <input
            type="text"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder={t.run.taskPh}
            className="flex-1 tap-target rounded-xl border border-surface-border px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="tap-target rounded-xl bg-primary text-primary-on px-3.5 text-xs font-bold inline-flex items-center gap-1 hover:bg-primary-hover"
          >
            <Plus className="w-4 h-4" />
            <span>{t.add}</span>
          </button>
        </form>

        <div className="space-y-1.5">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="flex items-center justify-between rounded-xl bg-surface-bg px-3 py-2 text-xs"
            >
              <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(task.is_done)}
                  onChange={() => handleToggleTask(task)}
                  className="h-4 w-4 rounded text-brand-700"
                />
                <span className={`truncate ${task.is_done ? "line-through text-slate-400" : "text-slate-800"}`}>
                  {task.title}
                </span>
              </label>
              <button
                type="button"
                onClick={() => handleDeleteTask(task.id)}
                className="text-slate-400 hover:text-red-600 p-1"
                aria-label={t.delete}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
