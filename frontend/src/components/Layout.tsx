import { PropsWithChildren } from "react";

export function Layout({ children }: PropsWithChildren) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-slate-100">
      <header className="px-6 py-6 md:px-10">
        <div className="max-w-6xl mx-auto flex flex-col gap-2">
          <p className="uppercase text-xs tracking-[0.3em] text-brand-100">National Program</p>
          <h1 className="text-3xl md:text-4xl font-semibold">Authenticity Guard</h1>
          <p className="text-slate-300 max-w-3xl">
            Real-time background validation aligned with internship ineligibility criteria. Upload
            proofs, cross-check income and scheme history, and flag risky applicants instantly.
          </p>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 md:px-10 pb-12">{children}</main>
    </div>
  );
}

