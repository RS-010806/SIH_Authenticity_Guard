import { create } from "zustand";
import type { CandidatePayload, VerificationSummary } from "../types";

type Status = "idle" | "loading" | "success" | "error";

interface VerificationState {
  result?: VerificationSummary;
  status: Status;
  error?: string;
  lastPayload?: CandidatePayload;
  setStatus: (status: Status) => void;
  setResult: (result?: VerificationSummary) => void;
  setError: (message?: string) => void;
  setPayload: (payload?: CandidatePayload) => void;
}

export const useVerificationStore = create<VerificationState>((set) => ({
  status: "idle",
  setStatus: (status) => set({ status }),
  setResult: (result) => set({ result, status: result ? "success" : "idle" }),
  setError: (message) => set({ error: message, status: message ? "error" : "idle" }),
  setPayload: (payload) => set({ lastPayload: payload }),
}));

