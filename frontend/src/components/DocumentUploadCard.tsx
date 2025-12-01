import { useState } from "react";
import type { DocumentType } from "../types";
import { fileToBase64 } from "../utils/file";

interface Props {
  docType: DocumentType;
  label: string;
  description: string;
  identifier: string;
  onIdentifierChange: (value: string) => void;
  onUpload: (payload: { docType: DocumentType; base64?: string; fileName?: string }) => void;
}

export function DocumentUploadCard({ docType, label, description, identifier, onIdentifierChange, onUpload }: Props) {
  const [localFileName, setLocalFileName] = useState<string>();
  const [uploading, setUploading] = useState(false);

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setUploading(true);
    try {
      const base64 = await fileToBase64(file);
      setLocalFileName(file.name);
      onUpload({ docType, base64, fileName: file.name });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="glass-panel p-4 flex flex-col gap-3">
      <div>
        <p className="font-semibold text-slate-900">{label}</p>
        <p className="text-sm text-slate-500">{description}</p>
      </div>
      <label className="text-xs font-medium text-slate-500">Unique Identifier</label>
      <input
        value={identifier}
        onChange={(event) => onIdentifierChange(event.target.value)}
        placeholder="Enter identifier"
        className="rounded-xl border border-slate-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-500"
      />
      <label className="text-xs font-medium text-slate-500">Secure Upload</label>
      <input
        type="file"
        accept=".pdf,.jpg,.jpeg,.png"
        onChange={handleFile}
        className="text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-brand-500 file:text-white hover:file:bg-brand-600"
      />
      {localFileName && <p className="text-xs text-slate-500 truncate">Attached: {localFileName}</p>}
      {uploading && <p className="text-xs text-amber-500">Encoding document…</p>}
    </div>
  );
}

