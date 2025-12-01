import { useState } from "react";
import { motion } from "framer-motion";
import { useVerificationStore } from "../store/useVerificationStore";
import { exportAnalytics } from "../services/api";

const statusCopy = {
  idle: "Awaiting submission.",
  loading: "Running cross-checks against registries…",
  error: "Verification service unavailable.",
  success: "Verification completed.",
};

export function VerificationSummary() {
  const { result, status, error } = useVerificationStore();
  const payload = useVerificationStore((state) => state.lastPayload);
  const setError = useVerificationStore((state) => state.setError);
  const [exporting, setExporting] = useState(false);

  const riskPercent = result ? Math.round(result.risk_score * 100) : 0;
  const riskColor = riskPercent > 60 ? "text-red-500" : riskPercent > 30 ? "text-amber-500" : "text-emerald-500";
  const metrics = result?.analysis_metrics ?? {};
  const profile = result?.submitted_profile ?? {};
  const checks = Object.entries(result?.checks_summary ?? {});

  const formatCurrency = (value?: number | null) => {
    if (value === undefined || value === null || Number.isNaN(value)) {
      return "—";
    }
    return `₹${Number(value).toLocaleString("en-IN")}`;
  };

  const handleExport = async () => {
    if (!payload) {
      return;
    }
    try {
      setExporting(true);
      const blob = await exportAnalytics(payload);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      link.download = `authenticity_analytics_${timestamp}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      setError("Failed to export analytics. Please retry.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <motion.section
      layout
      className="glass-panel p-6 space-y-6 text-slate-900 min-h-[500px]"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div>
        <h2 className="text-2xl font-semibold">Decision Console</h2>
        <p className="text-sm text-slate-500">{statusCopy[status]}</p>
        {error && <p className="text-sm text-red-500 mt-2">{error}</p>}
        {result && (
          <button
            type="button"
            onClick={handleExport}
            disabled={!payload || exporting}
            className="mt-3 rounded-full bg-slate-900 text-white px-4 py-2 text-sm disabled:opacity-50"
          >
            {exporting ? "Preparing export…" : "Download analytics CSV"}
          </button>
        )}
      </div>

      {result ? (
        <>
          <div className="flex items-center gap-4">
            <div className="relative w-28 h-28 rounded-full border-4 border-slate-100 grid place-items-center">
              <div className={`text-3xl font-bold ${riskColor}`}>{riskPercent}%</div>
              <p className="text-xs text-slate-500 absolute bottom-2">risk</p>
            </div>
            <div>
              <p className="text-sm uppercase tracking-widest text-slate-500">Eligibility</p>
              <p className={`text-3xl font-semibold ${result.eligible ? "text-emerald-600" : "text-red-500"}`}>
                {result.eligible ? "Eligible" : "Ineligible"}
              </p>
              <p className="text-xs text-slate-500">
                Generated at {new Date(result.generated_at).toLocaleString()}
              </p>
            </div>
          </div>

          <section>
            <h3 className="text-sm uppercase tracking-widest text-slate-500 mb-2">Applicant Snapshot</h3>
            <div className="grid grid-cols-2 gap-3 text-sm text-slate-700">
              <p>
                <span className="text-xs uppercase text-slate-400 block">Name</span>
                {profile.full_name ?? "—"}
              </p>
              <p>
                <span className="text-xs uppercase text-slate-400 block">Institution</span>
                {profile.institution ?? "—"}
              </p>
              <p>
                <span className="text-xs uppercase text-slate-400 block">Qualification</span>
                {profile.qualification_level ?? "—"}
              </p>
              <p>
                <span className="text-xs uppercase text-slate-400 block">Employment</span>
                {profile.employment_status ?? "—"}
              </p>
            </div>
          </section>

          <section>
            <h3 className="text-sm uppercase tracking-widest text-slate-500 mb-2">Decision Stats</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-slate-100 p-3">
                <p className="text-xs uppercase text-slate-400">Declared Income</p>
                <p className="text-lg font-semibold">{formatCurrency(metrics.declared_income as number)}</p>
              </div>
              <div className="rounded-2xl border border-slate-100 p-3">
                <p className="text-xs uppercase text-slate-400">Certified Income</p>
                <p className="text-lg font-semibold">{formatCurrency(metrics.certificate_income as number)}</p>
              </div>
              <div className="rounded-2xl border border-slate-100 p-3">
                <p className="text-xs uppercase text-slate-400">Income Gap</p>
                <p className="text-lg font-semibold">{formatCurrency(metrics.income_gap as number)}</p>
              </div>
              <div className="rounded-2xl border border-slate-100 p-3">
                <p className="text-xs uppercase text-slate-400">Documents Uploaded</p>
                <p className="text-lg font-semibold">{metrics.document_count ?? 0}</p>
              </div>
            </div>
          </section>

          <section>
            <h3 className="text-sm uppercase tracking-widest text-slate-500 mb-2">Rule Checklist</h3>
            <div className="space-y-2">
              {checks.map(([key, value]) => (
                <div key={key} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-sm">
                  <span className="capitalize text-slate-600">{key.replace(/_/g, " ")}</span>
                  <span className={value ? "text-emerald-600 font-semibold" : "text-red-500 font-semibold"}>
                    {value ? "PASS" : "FAIL"}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-sm uppercase tracking-widest text-slate-500 mb-2">Policy Flags</h3>
            {result.flags.length === 0 ? (
              <p className="text-sm text-emerald-600">No policy violations found.</p>
            ) : (
              <ul className="space-y-2">
                {result.flags.map((flag) => (
                  <li key={flag} className="text-sm text-red-500 flex items-start gap-2">
                    <span>•</span>
                    <span>{flag}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {result.warnings.length > 0 && (
            <section>
              <h3 className="text-sm uppercase tracking-widest text-slate-500 mb-2">Warnings / Watchlist Hits</h3>
              <ul className="space-y-2">
                {result.warnings.map((warning) => (
                  <li key={warning} className="text-sm text-amber-600 flex items-start gap-2">
                    <span>•</span>
                    <span>{warning}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="text-sm uppercase tracking-widest text-slate-500 mb-2">Document Intelligence</h3>
            <div className="space-y-2">
              {result.document_results.map((doc) => (
                <div key={`${doc.docType}-${doc.identifier}`} className="rounded-2xl border border-slate-100 p-3">
                  <div className="flex justify-between text-sm font-medium">
                    <span className="capitalize">{doc.docType.replace("_", " ")}</span>
                    <span className="text-xs text-slate-500">{doc.status}</span>
                  </div>
                  <p className="text-xs text-slate-500 break-all">{doc.identifier}</p>
                  {doc.notes?.length > 0 && (
                    <ul className="mt-2 text-xs text-slate-600 list-disc pl-4">
                      {doc.notes.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-sm uppercase tracking-widest text-slate-500 mb-2">Reference Dataset Match</h3>
            {result.reference_matches.length === 0 ? (
              <p className="text-sm text-slate-500">No Aadhaar match found in curated dataset.</p>
            ) : (
              result.reference_matches.map((match, index) => (
                <div key={index} className="rounded-2xl border border-slate-200 p-3 text-sm text-slate-600 space-y-1">
                  {Object.entries(match).map(([key, value]) => (
                    <p key={key}>
                      <span className="uppercase text-[10px] tracking-widest text-slate-400 mr-2">{key}</span>
                      <span>{Array.isArray(value) ? value.join(", ") || "—" : String(value)}</span>
                    </p>
                  ))}
                </div>
              ))
            )}
          </section>
        </>
      ) : (
        <div className="text-sm text-slate-500">
          Submit a candidate to visualize policy compliance, document registry status, and cross-check results.
        </div>
      )}
    </motion.section>
  );
}

