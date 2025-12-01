"""
FastAPI backend that exposes authenticity and eligibility verification APIs
for internship applicants. All business logic lives in this file to comply
with the requirement of routing application decisions through main.py.
"""

from __future__ import annotations

import base64
import csv
import io
import json
import re
from datetime import date, datetime
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional, Tuple

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, EmailStr, Field, field_validator

DATA_DIR = Path(__file__).parent / "data"
REFERENCE_FILE = DATA_DIR / "reference_profiles.json"
DOCUMENT_FILE = DATA_DIR / "document_registry.json"

MAX_ALLOWED_INCOME = 800_000  # INR

RESTRICTED_INSTITUTIONS = {
    "iit",
    "indian institute of technology",
    "iim",
    "indian institute of management",
    "iiit",
    "indian institute of information technology",
    "iis",
    "indian institute of science education and research",
    "nid",
    "national institute of design",
    "nlu",
    "national law university",
}

RESTRICTED_QUALIFICATIONS = {
    "ca",
    "chartered accountant",
    "cma",
    "certified management accountant",
    "cs",
    "company secretary",
    "mbbs",
    "bachelor of medicine",
    "bachelor of surgery",
    "bos",
    "bachelor of science",
    "mba",
    "masters of business administration",
}

RESTRICTED_SCHEMES = {
    "nats",
    "national apprenticeship training scheme",
    "naps",
    "national apprenticeship promotion scheme",
    "state skill mission",
    "central skill development",
    "startup india seed",
    "atal incubation",
    "tourism skill council",
}

AADHAAR_PATTERN = re.compile(r"^\d{12}$")
PASSPORT_PATTERN = re.compile(r"^[A-Z][0-9]{7}$")
EDU_CERT_PATTERN = re.compile(r"^EDU-[A-Z]{2,3}-\d{4}-\d{3}$")
INCOME_CERT_PATTERN = re.compile(r"^INC-[A-Z]{2,3}-\d{4}-\d{3}$")


def _load_json(path: Path) -> List[Dict] | Dict:
    try:
        with path.open("r", encoding="utf-8") as handle:
            return json.load(handle)
    except FileNotFoundError as exc:
        raise RuntimeError(f"Missing required data file: {path}") from exc


REFERENCE_PROFILES: List[Dict] = _load_json(REFERENCE_FILE)
DOCUMENT_REGISTRY: Dict = _load_json(DOCUMENT_FILE)


class DocumentPayload(BaseModel):
    """Represents a supporting document shared by the applicant."""

    doc_type: Literal[
        "aadhar", "passport", "education_certificate", "income_certificate", "address_proof", "other"
    ]
    identifier: str = Field(..., min_length=5, max_length=32)
    file_name: Optional[str] = None
    content_b64: Optional[str] = None
    issuing_authority: Optional[str] = None

    @field_validator("identifier", mode="before")
    @classmethod
    def normalize_identifier(cls, value: str) -> str:  # noqa: D401
        """Trim whitespace from identifiers."""
        if isinstance(value, str):
            return value.strip()
        raise ValueError("Identifier must be text.")


class CandidatePayload(BaseModel):
    """Payload representing all data required to vet a candidate."""

    full_name: str
    email: EmailStr
    phone: str = Field(..., pattern=r"^\+?\d{10,13}$")
    date_of_birth: date
    institution: str
    qualification_level: str
    income: int = Field(..., ge=0, lt=5_000_000)
    employment_status: Literal["unemployed", "employed", "self-employed"]
    currently_in_central_or_state_scheme: bool
    has_completed_nats_or_naps: bool
    scheme_names: List[str] = Field(default_factory=list)
    documents: List[DocumentPayload]
    undergoing_training_program: bool = False
    skills_or_training: Optional[str] = Field(
        default=None,
        description="Details about any ongoing training that could make the candidate ineligible",
    )

    @field_validator("scheme_names", mode="before")
    @classmethod
    def normalize_scheme(cls, value):  # noqa: D401
        """Normalize scheme names to lower-case for comparison."""
        if value is None:
            return []
        if isinstance(value, str):
            return [value.strip().lower()]
        return [str(item).strip().lower() for item in value]

    @field_validator("full_name", "institution", "qualification_level", mode="before")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip() if isinstance(value, str) else value

    @field_validator("documents")
    @classmethod
    def require_documents(cls, docs: List[DocumentPayload]) -> List[DocumentPayload]:
        if len(docs) < 3:
            raise ValueError("At least three documents (Aadhaar, passport, education certificate) required")
        doc_types = {doc.doc_type for doc in docs}
        missing = {"aadhar", "passport", "education_certificate"} - doc_types
        if missing:
            raise ValueError(f"Missing critical documents: {', '.join(sorted(missing))}")
        return docs


class VerificationResponse(BaseModel):
    eligible: bool
    risk_score: float
    flags: List[str]
    warnings: List[str]
    document_results: List[Dict]
    reference_matches: List[Dict]
    checks_summary: Dict[str, bool]
    generated_at: datetime
    analysis_metrics: Dict[str, Any]
    submitted_profile: Dict[str, Any]


app = FastAPI(
    title="Authenticity & Eligibility API",
    description="API that validates student background data for national-level internships.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _score_documents(documents: List[DocumentPayload]) -> Tuple[List[Dict], List[str]]:
    """Validate each document against structure and registry data."""
    doc_results: List[Dict] = []
    doc_flags: List[str] = []
    registry = DOCUMENT_REGISTRY

    for doc in documents:
        status = {"docType": doc.doc_type, "identifier": doc.identifier, "status": "unchecked", "notes": []}

        if doc.doc_type == "aadhar":
            if not AADHAAR_PATTERN.match(doc.identifier):
                status["status"] = "invalid"
                status["notes"].append("Aadhaar must be a 12 digit number.")
                doc_flags.append("Aadhaar number format invalid.")
            else:
                record = registry["aadhar"].get(doc.identifier)
                if record:
                    status["status"] = record["status"]
                    status["notes"].append(
                        f"Issuing state: {record['issuing_state']}, last verified: {record['last_verified']}"
                    )
                    if record["fraud_reports"] > 0:
                        flag = (
                            f"Aadhaar {doc.identifier} has {record['fraud_reports']} fraud report(s) "
                            "in the registry."
                        )
                        doc_flags.append(flag)
                        status["notes"].append(flag)
                elif doc.identifier in registry["blacklisted_numbers"]["aadhar"]:
                    status["status"] = "blacklisted"
                    doc_flags.append("Aadhaar found in blacklist registry.")
                else:
                    status["status"] = "unregistered"
                    status["notes"].append("Aadhaar number not found in registry snapshot.")

        elif doc.doc_type == "passport":
            if not PASSPORT_PATTERN.match(doc.identifier):
                status["status"] = "invalid"
                status["notes"].append("Passport must follow the pattern A1234567.")
                doc_flags.append("Passport number format invalid.")
            else:
                record = registry["passport"].get(doc.identifier)
                if record:
                    status["status"] = record["status"]
                    expiry = datetime.fromisoformat(record["expiry"])
                    if expiry < datetime.now():
                        doc_flags.append("Passport has expired.")
                        status["notes"].append("Passport expired.")
                elif doc.identifier in registry["blacklisted_numbers"]["passport"]:
                    status["status"] = "blacklisted"
                    doc_flags.append("Passport number is blacklisted.")
                else:
                    status["status"] = "unregistered"

        elif doc.doc_type == "education_certificate":
            if not EDU_CERT_PATTERN.match(doc.identifier):
                status["status"] = "invalid"
                status["notes"].append("Education certificate format mismatch (EDU-STATE-YYYY-###).")
                doc_flags.append("Education certificate format invalid.")
            else:
                record = registry["education_certificate"].get(doc.identifier)
                if record:
                    status["status"] = record["status"]
                    status["notes"].append(
                        f"Institution: {record['institution']}, graduation year: {record['graduation_year']}"
                    )
                    if record["status"] == "flagged":
                        doc_flags.append("Education certificate is flagged in registry.")
                elif doc.identifier in registry["blacklisted_numbers"]["education_certificate"]:
                    status["status"] = "blacklisted"
                    doc_flags.append("Education certificate is blacklisted.")
                else:
                    status["status"] = "unregistered"

        elif doc.doc_type == "income_certificate":
            if not INCOME_CERT_PATTERN.match(doc.identifier):
                status["status"] = "invalid"
                status["notes"].append("Income certificate must follow INC-STATE-YYYY-### pattern.")
                doc_flags.append("Income certificate format invalid.")
            else:
                record = registry.get("income_certificate", {}).get(doc.identifier)
                if record:
                    status["status"] = record["status"]
                    status["notes"].append(
                        f"Issued by {record['issuing_authority']} ({record['district']}) on {record['issued_on']}. "
                        f"Assessed income INR {record['assessed_income']:,}."
                    )
                    if record["status"] in {"flagged", "watchlist"}:
                        doc_flags.append("Income certificate is not fully verified in registry snapshot.")
                else:
                    status["status"] = "unregistered"
                    doc_flags.append("Income certificate not found in registry snapshot.")

        else:
            status["status"] = "uploaded"
            if doc.content_b64:
                try:
                    base64.b64decode(doc.content_b64, validate=True)
                    status["notes"].append("Document payload decoded successfully.")
                except base64.binascii.Error:
                    doc_flags.append(f"Document {doc.doc_type} could not be decoded; possible tampering.")
                    status["status"] = "corrupted"

        if doc.content_b64 and len(doc.content_b64) < 32:
            status["notes"].append("Document payload is unexpectedly small.")
            doc_flags.append(f"{doc.doc_type} attachment is too small to be authentic.")

        doc_results.append(status)

    return doc_results, doc_flags


def _compare_with_reference(payload: CandidatePayload) -> Tuple[List[Dict], List[str]]:
    """Cross-reference applicant data with curated registry snapshots."""
    matches: List[Dict] = []
    ref_flags: List[str] = []

    aadhaar = next((doc.identifier for doc in payload.documents if doc.doc_type == "aadhar"), None)

    for record in REFERENCE_PROFILES:
        if aadhaar and record["aadhar_number"] != aadhaar:
            continue

        match = {
            "full_name": record["full_name"],
            "institution": record["institution"],
            "employment_status": record["employment_status"],
            "income": record["income"],
            "documents_verified": record["documents_verified"],
            "scheme_history": record["scheme_history"],
            "blacklist_flag": record["blacklist_flag"],
        }
        matches.append(match)

        if record["income"] >= MAX_ALLOWED_INCOME:
            ref_flags.append("Reference income exceeds allowed threshold.")
        if record["employment_status"] != "unemployed":
            ref_flags.append("Reference employment status contradicts requirement.")
        if record["blacklist_flag"]:
            ref_flags.append("Reference dataset marks applicant as blacklisted.")
        if record["scheme_history"]:
            ref_flags.append("Reference dataset shows prior participation in government schemes.")
        criminal_records = record.get("criminal_records") or []
        if criminal_records:
            ref_flags.append(f"Criminal record hit: {', '.join(criminal_records)}")
        break

    if not matches:
        ref_flags.append("Applicant Aadhaar not present in curated dataset; manual review advised.")

    return matches, ref_flags


def _check_rules(payload: CandidatePayload) -> Tuple[List[str], Dict[str, bool]]:
    """Evaluate business rules from policy document."""
    flags: List[str] = []
    summary = {
        "income_within_limit": True,
        "employment_clear": True,
        "institution_allowed": True,
        "qualification_allowed": True,
        "scheme_clear": True,
        "training_clear": True,
    }

    if payload.income > MAX_ALLOWED_INCOME:
        flags.append(f"Reported income {payload.income} exceeds INR {MAX_ALLOWED_INCOME}.")
        summary["income_within_limit"] = False

    if payload.employment_status != "unemployed":
        flags.append("Candidate must be currently unemployed.")
        summary["employment_clear"] = False

    institution_value = payload.institution.lower()
    if any(block in institution_value for block in RESTRICTED_INSTITUTIONS):
        flags.append("Institution falls under ineligible institutes (IIT/IIM/IIIT/NID/NLU/IISER).")
        summary["institution_allowed"] = False

    qualification_value = payload.qualification_level.lower()
    if any(block in qualification_value for block in RESTRICTED_QUALIFICATIONS):
        flags.append("Qualification level corresponds to restricted higher professional degrees.")
        summary["qualification_allowed"] = False

    scheme_hit = payload.currently_in_central_or_state_scheme or payload.has_completed_nats_or_naps
    if scheme_hit:
        flags.append("Candidate is active in/has completed NATS/NAPS or other government schemes.")
        summary["scheme_clear"] = False

    if payload.scheme_names:
        lowered = set(payload.scheme_names)
        blocked = RESTRICTED_SCHEMES.intersection(lowered)
        if blocked:
            flags.append(f"Participation found in blocked schemes: {', '.join(sorted(blocked))}")
            summary["scheme_clear"] = False

    if payload.undergoing_training_program:
        summary["training_clear"] = False
        if payload.skills_or_training:
            flags.append(f"Candidate reported ongoing training: {payload.skills_or_training}.")
        else:
            flags.append("Training program checkbox selected but details missing.")

    return flags, summary


def _income_certificate_analysis(payload: CandidatePayload) -> Tuple[List[str], Dict[str, Any]]:
    """Cross-match declared income with certificate data."""
    metrics: Dict[str, Any] = {
        "declared_income": payload.income,
        "certificate_income": None,
        "income_gap": None,
    }
    doc = next((doc for doc in payload.documents if doc.doc_type == "income_certificate"), None)
    if not doc:
        return ["Income certificate missing; unable to validate household income."], metrics

    registry = DOCUMENT_REGISTRY.get("income_certificate", {})
    record = registry.get(doc.identifier)
    metrics["income_certificate_id"] = doc.identifier
    if not record:
        return ["Income certificate identifier not present in registry snapshot."], metrics

    metrics["certificate_income"] = record["assessed_income"]
    gap = abs(record["assessed_income"] - payload.income)
    metrics["income_gap"] = gap
    metrics["certificate_status"] = record["status"]
    metrics["certificate_issued_on"] = record["issued_on"]

    income_flags: List[str] = []
    tolerance = 50_000
    if record["status"] in {"flagged", "watchlist"}:
        income_flags.append("Income certificate is under watchlist/flagged status.")
    if gap > tolerance:
        income_flags.append(
            f"Declared income INR {payload.income:,} mismatches assessed INR {record['assessed_income']:,}."
        )
    if record["assessed_income"] > MAX_ALLOWED_INCOME:
        income_flags.append("Certified income breaches the INR 0.8M ceiling.")

    return income_flags, metrics


def _calculate_risk(
    rule_flags: List[str], doc_flags: List[str], reference_flags: List[str]
) -> Tuple[float, bool]:
    """Translate findings into a score and eligibility decision."""
    total_flags = len(rule_flags) + len(doc_flags) + len(reference_flags)
    score = min(1.0, 0.15 * len(rule_flags) + 0.1 * len(doc_flags) + 0.05 * len(reference_flags))
    is_eligible = total_flags == 0
    return round(score, 2), is_eligible


@app.get("/health")
def health() -> Dict[str, str]:
    """Readiness probe for infrastructure."""
    return {"status": "ok", "timestamp": datetime.utcnow().isoformat()}


@app.get("/reference-stats")
def reference_stats() -> Dict[str, int]:
    """Count snapshot data for dashboards."""
    return {
        "reference_records": len(REFERENCE_PROFILES),
        "documented_aadhaar": len(DOCUMENT_REGISTRY["aadhar"]),
        "documented_passports": len(DOCUMENT_REGISTRY["passport"]),
    }


@app.post("/verify", response_model=VerificationResponse)
def _run_verification(payload: CandidatePayload) -> VerificationResponse:
    document_results, document_flags = _score_documents(payload.documents)
    matches, reference_flags = _compare_with_reference(payload)
    rule_flags, summary = _check_rules(payload)
    income_flags, income_metrics = _income_certificate_analysis(payload)
    rule_flags.extend(income_flags)
    risk_score, eligible = _calculate_risk(rule_flags, document_flags, reference_flags)

    warnings = document_flags + reference_flags

    analysis_metrics = {
        **income_metrics,
        "document_count": len(payload.documents),
        "scheme_entries": len(payload.scheme_names),
        "employment_status": payload.employment_status,
        "reference_hits": len(matches),
    }

    submitted_profile = {
        "full_name": payload.full_name,
        "institution": payload.institution,
        "qualification_level": payload.qualification_level,
        "reported_income": payload.income,
        "employment_status": payload.employment_status,
        "scheme_names": payload.scheme_names,
        "documents": {doc.doc_type: doc.identifier for doc in payload.documents},
    }

    return VerificationResponse(
        eligible=eligible,
        risk_score=risk_score,
        flags=rule_flags,
        warnings=warnings,
        document_results=document_results,
        reference_matches=matches,
        checks_summary=summary,
        generated_at=datetime.utcnow(),
        analysis_metrics=analysis_metrics,
        submitted_profile=submitted_profile,
    )


@app.post("/verify", response_model=VerificationResponse)
def verify(payload: CandidatePayload) -> VerificationResponse:
    """Primary endpoint that aggregates all authenticity checks."""
    return _run_verification(payload)


def _build_export_csv(result: VerificationResponse) -> bytes:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["section", "key", "value"])
    writer.writerow(["summary", "eligibility", "PASS" if result.eligible else "FAIL"])
    writer.writerow(["summary", "risk_score", result.risk_score])

    for key, value in result.checks_summary.items():
        writer.writerow(["checklist", key, "PASS" if value else "FAIL"])

    for key, value in (result.submitted_profile or {}).items():
        if isinstance(value, dict):
            writer.writerow(["profile", key, json.dumps(value)])
        elif isinstance(value, list):
            writer.writerow(["profile", key, "; ".join(map(str, value))])
        else:
            writer.writerow(["profile", key, value])

    for key, value in (result.analysis_metrics or {}).items():
        writer.writerow(["analysis_metrics", key, value])

    for flag in result.flags:
        writer.writerow(["flags", "", flag])

    for warning in result.warnings:
        writer.writerow(["warnings", "", warning])

    for doc in result.document_results:
        writer.writerow(["document", doc.get("docType"), doc.get("status")])
        notes = doc.get("notes") or []
        if notes:
            writer.writerow(["document_notes", doc.get("docType"), " | ".join(notes)])

    for match in result.reference_matches:
        writer.writerow(["reference_match", "", json.dumps(match)])

    buffer.seek(0)
    return buffer.getvalue().encode("utf-8")


def _safe_filename(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or "candidate"


@app.post("/export-analytics")
def export_analytics(payload: CandidatePayload) -> StreamingResponse:
    """Return a CSV export summarising the verification analytics."""
    result = _run_verification(payload)
    csv_bytes = _build_export_csv(result)
    timestamp = datetime.utcnow().strftime("%Y%m%d%H%M%S")
    filename = f"analytics_{_safe_filename(payload.full_name)}_{timestamp}.csv"
    headers = {
        "Content-Disposition": f'attachment; filename="{filename}"',
        "X-Generated-At": datetime.utcnow().isoformat(),
    }
    return StreamingResponse(iter([csv_bytes]), media_type="text/csv", headers=headers)


@app.exception_handler(HTTPException)
def http_exception_handler(_, exc: HTTPException):
    """Ensure FastAPI returns structured errors even when validation fails."""
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail, "timestamp": datetime.utcnow().isoformat()},
    )

