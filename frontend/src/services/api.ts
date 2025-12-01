import axios from "axios";
import type { CandidatePayload, VerificationSummary } from "../types";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:8000",
  timeout: 8000,
});

export async function verifyCandidate(payload: CandidatePayload): Promise<VerificationSummary> {
  const { data } = await api.post<VerificationSummary>("/verify", payload);
  return data;
}

export async function fetchReferenceStats(): Promise<Record<string, number>> {
  const { data } = await api.get<Record<string, number>>("/reference-stats");
  return data;
}

export async function exportAnalytics(payload: CandidatePayload): Promise<Blob> {
  const response = await api.post("/export-analytics", payload, {
    responseType: "blob",
  });
  return response.data as Blob;
}

