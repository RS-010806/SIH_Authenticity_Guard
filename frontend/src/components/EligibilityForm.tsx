import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { verifyCandidate } from "../services/api";
import type { CandidatePayload, DocumentPayload, DocumentType } from "../types";
import { DocumentUploadCard } from "./DocumentUploadCard";
import { useVerificationStore } from "../store/useVerificationStore";

interface Props {
  referenceStats?: Record<string, number>;
}

const employmentOptions = [
  { label: "Unemployed (required)", value: "unemployed" },
  { label: "Employed", value: "employed" },
  { label: "Self Employed", value: "self-employed" },
];

const initialDocuments: Record<DocumentType, DocumentPayload> = {
  aadhar: { doc_type: "aadhar", identifier: "", content_b64: "" },
  passport: { doc_type: "passport", identifier: "", content_b64: "" },
  education_certificate: { doc_type: "education_certificate", identifier: "", content_b64: "" },
  income_certificate: { doc_type: "income_certificate", identifier: "", content_b64: "" },
  address_proof: { doc_type: "address_proof", identifier: "", content_b64: "" },
  other: { doc_type: "other", identifier: "", content_b64: "" },
};

const defaultForm: CandidatePayload = {
  full_name: "",
  email: "",
  phone: "+91",
  date_of_birth: "",
  institution: "",
  qualification_level: "",
  income: 0,
  employment_status: "unemployed",
  currently_in_central_or_state_scheme: false,
  has_completed_nats_or_naps: false,
  undergoing_training_program: false,
  scheme_names: [],
  documents: [],
  skills_or_training: "",
};

const SAMPLE_PASS: Partial<CandidatePayload> = {
  full_name: "Deepa Nair",
  email: "deepa.nair@example.com",
  phone: "+919876543210",
  date_of_birth: "2001-06-11",
  institution: "Government Engineering College Thrissur",
  qualification_level: "BTech",
  income: 380000,
  employment_status: "unemployed",
  currently_in_central_or_state_scheme: false,
  has_completed_nats_or_naps: false,
  undergoing_training_program: false,
};

const SAMPLE_FLAGGED: Partial<CandidatePayload> = {
  full_name: "Kabir Malhotra",
  email: "kabir.malhotra@example.com",
  phone: "+919111223344",
  date_of_birth: "1999-02-18",
  institution: "Punjab University",
  qualification_level: "MSc",
  income: 920000,
  employment_status: "employed",
  currently_in_central_or_state_scheme: true,
  has_completed_nats_or_naps: true,
  undergoing_training_program: true,
  skills_or_training: "Advanced FinTech Apprenticeship (Central scheme)",
};

const SAMPLE_DOCS_PASS: Record<DocumentType, Partial<DocumentPayload>> = {
  aadhar: { identifier: "301230123012" },
  passport: { identifier: "K1122334" },
  education_certificate: { identifier: "EDU-KER-2022-120" },
  income_certificate: { identifier: "INC-KER-2024-120" },
  address_proof: {},
  other: {},
};

const SAMPLE_DOCS_FLAGGED: Record<DocumentType, Partial<DocumentPayload>> = {
  aadhar: { identifier: "765476547654" },
  passport: { identifier: "H8765432" },
  education_certificate: { identifier: "EDU-PUN-2020-056" },
  income_certificate: { identifier: "INC-PUN-2019-050" },
  address_proof: {},
  other: {},
};

export function EligibilityForm({ referenceStats }: Props) {
  const [form, setForm] = useState(defaultForm);
  const [schemeInput, setSchemeInput] = useState("");
  const [documents, setDocuments] = useState(initialDocuments);
  const [submitted, setSubmitted] = useState(false);

  const setStatus = useVerificationStore((state) => state.setStatus);
  const setResult = useVerificationStore((state) => state.setResult);
  const setError = useVerificationStore((state) => state.setError);
  const setPayload = useVerificationStore((state) => state.setPayload);

  useEffect(() => {
    setForm((prev) => ({ ...prev, documents: Object.values(documents) }));
  }, [documents]);

  const handleChange = (field: keyof CandidatePayload, value: string | number | boolean) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleDocumentIdentifier = (docType: DocumentType, identifier: string) => {
    setDocuments((prev) => ({
      ...prev,
      [docType]: { ...prev[docType], identifier },
    }));
  };

  const handleDocumentUpload = (payload: { docType: DocumentType; base64?: string; fileName?: string }) => {
    setDocuments((prev) => ({
      ...prev,
      [payload.docType]: { ...prev[payload.docType], content_b64: payload.base64, file_name: payload.fileName },
    }));
  };

  const addSchemeTag = () => {
    const value = schemeInput.trim();
    if (!value) {
      return;
    }
    setForm((prev) => {
      const unique = Array.from(new Set([...prev.scheme_names, value.toLowerCase()]));
      return { ...prev, scheme_names: unique };
    });
    setSchemeInput("");
  };

  const removeSchemeTag = (tag: string) => {
    setForm((prev) => ({
      ...prev,
      scheme_names: prev.scheme_names.filter((item) => item !== tag),
    }));
  };

  const applySample = (type: "pass" | "flagged") => {
    const sampleForm = type === "pass" ? SAMPLE_PASS : SAMPLE_FLAGGED;
    const sampleDocs = type === "pass" ? SAMPLE_DOCS_PASS : SAMPLE_DOCS_FLAGGED;
    setForm((prev) => ({
      ...prev,
      ...sampleForm,
      scheme_names: type === "flagged" ? ["pradhan mantri kaushal vikas"] : [],
      documents: Object.values(documents),
    }));
    setDocuments((prev) => {
      const nextDocs = { ...prev };
      (Object.keys(sampleDocs) as DocumentType[]).forEach((docType) => {
        nextDocs[docType] = {
          ...nextDocs[docType],
          identifier: sampleDocs[docType].identifier ?? "",
        };
      });
      return nextDocs;
    });
  };

  const handleSubmit: React.FormEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    setStatus("loading");
    setError(undefined);

    const mandatoryDocs: DocumentType[] = ["aadhar", "passport", "education_certificate"];
    const missing = mandatoryDocs.filter((type) => !documents[type].identifier);
    if (missing.length > 0) {
      setStatus("error");
      setError(`Please add identifiers for: ${missing.join(", ")}`);
      return;
    }

    const shouldCaptureSchemes = form.currently_in_central_or_state_scheme || form.has_completed_nats_or_naps;
    const shouldCaptureTraining = form.undergoing_training_program;

    const payload: CandidatePayload = {
      ...form,
      documents: Object.values(documents).filter((doc) => doc.identifier),
      scheme_names: shouldCaptureSchemes ? form.scheme_names : [],
      skills_or_training: shouldCaptureTraining ? form.skills_or_training : "",
      undergoing_training_program: shouldCaptureTraining,
    };
    setPayload(payload);

    try {
      const response = await verifyCandidate(payload);
      setResult(response);
    } catch (error) {
      setError("Unable to reach verification service. Please check backend.");
    }
  };

  return (
    <motion.section
      layout
      className="glass-panel p-6 space-y-6 text-slate-900"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div>
          <h2 className="text-2xl font-semibold">Candidate Intake</h2>
          <p className="text-sm text-slate-500">Enter applicant details and upload proofs.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => applySample("pass")}
            className="rounded-full bg-emerald-600 text-white px-4 py-2 text-sm hover:bg-emerald-500"
          >
            Load eligible sample
          </button>
          <button
            type="button"
            onClick={() => applySample("flagged")}
            className="rounded-full bg-red-600 text-white px-4 py-2 text-sm hover:bg-red-500"
          >
            Load flagged sample
          </button>
        </div>
      </div>

      {referenceStats && (
        <dl className="grid grid-cols-3 gap-4 rounded-2xl bg-slate-100 p-4 text-center">
          {Object.entries(referenceStats).map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs uppercase tracking-widest text-slate-500">{label}</dt>
              <dd className="text-xl font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <form className="space-y-6" onSubmit={handleSubmit}>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-slate-500 font-medium">Full Name</label>
            <input
              required
              className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:ring-2 focus:ring-brand-500"
              value={form.full_name}
              onChange={(event) => handleChange("full_name", event.target.value)}
              placeholder="Applicant legal name"
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 font-medium">Email</label>
            <input
              required
              type="email"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:ring-2 focus:ring-brand-500"
              value={form.email}
              onChange={(event) => handleChange("email", event.target.value)}
              placeholder="applicant@domain.in"
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 font-medium">Phone (10-13 digits)</label>
            <input
              required
              className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:ring-2 focus:ring-brand-500"
              value={form.phone}
              onChange={(event) => handleChange("phone", event.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 font-medium">Date of Birth</label>
            <input
              required
              type="date"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:ring-2 focus:ring-brand-500"
              value={form.date_of_birth}
              onChange={(event) => handleChange("date_of_birth", event.target.value)}
            />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-slate-500 font-medium">Institution (non IIT / IIIT / IIM etc.)</label>
            <input
              required
              className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:ring-2 focus:ring-brand-500"
              value={form.institution}
              onChange={(event) => handleChange("institution", event.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 font-medium">Qualification</label>
            <input
              required
              className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:ring-2 focus:ring-brand-500"
              value={form.qualification_level}
              onChange={(event) => handleChange("qualification_level", event.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 font-medium">Annual Household Income (INR)</label>
            <input
              required
              type="number"
              min={0}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:ring-2 focus:ring-brand-500"
              value={form.income}
              onChange={(event) => handleChange("income", Number(event.target.value))}
            />
          </div>
          <div>
            <label className="text-xs text-slate-500 font-medium">Employment Status</label>
            <select
              value={form.employment_status}
              onChange={(event) => handleChange("employment_status", event.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:ring-2 focus:ring-brand-500"
            >
              {employmentOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-3">
          <label className="flex items-center gap-2 bg-slate-100 rounded-2xl px-4 py-3">
            <input
              type="checkbox"
              checked={form.currently_in_central_or_state_scheme}
              onChange={(event) => handleChange("currently_in_central_or_state_scheme", event.target.checked)}
            />
            <span className="text-sm text-slate-600">Currently in Central / State scheme</span>
          </label>
          <label className="flex items-center gap-2 bg-slate-100 rounded-2xl px-4 py-3">
            <input
              type="checkbox"
              checked={form.has_completed_nats_or_naps}
              onChange={(event) => handleChange("has_completed_nats_or_naps", event.target.checked)}
            />
            <span className="text-sm text-slate-600">Completed NATS / NAPS</span>
          </label>
          <label className="flex items-center gap-2 bg-slate-100 rounded-2xl px-4 py-3">
            <input
              type="checkbox"
              checked={form.undergoing_training_program}
              onChange={(event) => handleChange("undergoing_training_program", event.target.checked)}
            />
            <span className="text-sm text-slate-600">Undergoing training/apprenticeship</span>
          </label>
        </div>

        <div className="bg-slate-100 rounded-2xl px-4 py-3 text-sm text-slate-600">
          Income threshold: <strong>INR 0.8M</strong>
        </div>

        {(form.currently_in_central_or_state_scheme || form.has_completed_nats_or_naps) && (
          <div>
            <label className="text-xs font-medium text-slate-500">Mention schemes/training (comma separated)</label>
            <div className="flex gap-2 mt-1">
              <input
                value={schemeInput}
                onChange={(event) => setSchemeInput(event.target.value)}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 focus:ring-2 focus:ring-brand-500"
                placeholder="ex: Pradhan Mantri Kaushal Vikas"
              />
              <button
                type="button"
                onClick={addSchemeTag}
                className="rounded-xl bg-brand-500 text-white px-4 py-2 text-sm hover:bg-brand-600"
              >
                Add
              </button>
            </div>
            {form.scheme_names.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {form.scheme_names.map((tag) => (
                  <span
                    key={tag}
                    className="px-3 py-1 rounded-full text-xs bg-slate-200 text-slate-700 cursor-pointer"
                    onClick={() => removeSchemeTag(tag)}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {form.undergoing_training_program && (
          <div>
            <label className="text-xs font-medium text-slate-500">Ongoing training details</label>
            <textarea
              value={form.skills_or_training}
              onChange={(event) => handleChange("skills_or_training", event.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:ring-2 focus:ring-brand-500 min-h-[100px]"
            />
          </div>
        )}

        <div className="space-y-4">
          <p className="text-sm font-semibold text-slate-600">Upload mandatory documents</p>
          <div className="grid md:grid-cols-2 gap-4">
            <DocumentUploadCard
              docType="aadhar"
              label="Aadhaar"
              description="12-digit Aadhaar number scanned copy."
              identifier={documents.aadhar.identifier}
              onIdentifierChange={(value) => handleDocumentIdentifier("aadhar", value)}
              onUpload={handleDocumentUpload}
            />
            <DocumentUploadCard
              docType="passport"
              label="Passport"
              description="Use format A1234567."
              identifier={documents.passport.identifier}
              onIdentifierChange={(value) => handleDocumentIdentifier("passport", value)}
              onUpload={handleDocumentUpload}
            />
            <DocumentUploadCard
              docType="education_certificate"
              label="Education Certificate"
              description="Use format EDU-STATE-YYYY-###."
              identifier={documents.education_certificate.identifier}
              onIdentifierChange={(value) => handleDocumentIdentifier("education_certificate", value)}
              onUpload={handleDocumentUpload}
            />
            <DocumentUploadCard
              docType="income_certificate"
              label="Income Certificate"
              description="Supports PDF or images issued by SDM/Tehsildar."
              identifier={documents.income_certificate.identifier}
              onIdentifierChange={(value) => handleDocumentIdentifier("income_certificate", value)}
              onUpload={handleDocumentUpload}
            />
          </div>
        </div>

        <motion.button
          type="submit"
          whileTap={{ scale: 0.98 }}
          className="w-full rounded-2xl bg-brand-500 text-white py-3 font-medium text-lg hover:bg-brand-600"
        >
          Run authenticity check
        </motion.button>

        {submitted && (
          <p className="text-xs text-slate-500">
            By submitting you confirm consent to verify the shared documents against national registries.
          </p>
        )}
      </form>
    </motion.section>
  );
}

