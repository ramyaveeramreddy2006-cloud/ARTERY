"""Advanced clinical decision-support, interoperability, and integrity helpers.

All AI-FFR, SYNTAX, and uncertainty values are research decision-support
estimates only and require qualified clinician confirmation before diagnosis
or treatment.
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional


SEGMENT_WEIGHTS: Dict[str, float] = {
    "Left Main (LM)": 5.0,
    "LAD - Proximal": 3.5,
    "LAD - Mid": 2.5,
    "LAD - Distal": 1.0,
    "LAD - Main Stem": 3.5,
    "LCx - Proximal": 1.5,
    "LCx - Mid": 1.0,
    "LCx - Distal": 0.5,
    "RCA - Proximal": 1.0,
    "RCA - Mid": 1.0,
    "RCA - Distal": 1.0,
    "Posterior Descending (PDA)": 1.0,
}


def compute_sha256_integrity(payload: Dict[str, Any]) -> str:
    """Return a deterministic SHA-256 hex digest for a clinical report payload."""
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def estimate_ai_ffr(narrowing_percent: Optional[float], lesion_length_mm: Optional[float] = None) -> Dict[str, Any]:
    """Compute a research-only geometry-based FFR heuristic (0.50 to 1.00)."""
    pct = 45.0 if narrowing_percent is None else max(0.0, min(99.0, float(narrowing_percent)))
    length = 12.0 if lesion_length_mm is None else max(1.0, min(80.0, float(lesion_length_mm)))
    # Smooth monotonic heuristic reflecting diameter stenosis + lesion length drag
    stenosis_drop = ((pct / 100.0) ** 2.15) * 0.48
    length_drop = min(0.08, (length / 100.0) * 0.12)
    ffr = round(max(0.50, min(0.99, 0.99 - stenosis_drop - length_drop)), 2)
    if ffr <= 0.75:
        status = "Hemodynamically Significant (<= 0.75)"
        urgency = "High"
    elif ffr <= 0.80:
        status = "Borderline / Gray Zone (0.76 - 0.80)"
        urgency = "Moderate"
    else:
        status = "Non-Significant (> 0.80)"
        urgency = "Low"
    return {
        "estimated_ffr": ffr,
        "status": status,
        "urgency": urgency,
        "input_narrowing_percent": round(pct, 1),
        "input_lesion_length_mm": round(length, 1),
        "disclaimer": "Research-only geometric heuristic; not a substitute for invasive FFR or validated FFR-CT.",
    }


def calculate_syntax_draft(
    segment: str = "LAD - Mid",
    narrowing_percent: Optional[float] = None,
    calcified: bool = False,
    bifurcation: bool = False,
    length_over_20mm: bool = False,
    total_occlusion: bool = False,
) -> Dict[str, Any]:
    """Compute a transparent draft SYNTAX score contribution for clinician review."""
    weight = SEGMENT_WEIGHTS.get(segment, 1.5)
    multiplier = 5 if total_occlusion else 2
    base_score = weight * multiplier
    additions = 0
    factors: List[str] = []
    if calcified:
        additions += 2
        factors.append("Heavy calcification (+2)")
    if bifurcation:
        additions += 1
        factors.append("Bifurcation involvement (+1)")
    if length_over_20mm:
        additions += 1
        factors.append("Lesion length > 20 mm (+1)")
    if narrowing_percent is not None and narrowing_percent >= 70:
        factors.append(f"Severe narrowing factor ({narrowing_percent:.1f}%)")
    total = round(base_score + additions, 1)
    if total >= 33:
        tier = "High Complexity (>= 33)"
    elif total >= 23:
        tier = "Intermediate Complexity (23 - 32)"
    else:
        tier = "Low Complexity (<= 22)"
    return {
        "segment": segment,
        "segment_weight": weight,
        "lesion_multiplier": multiplier,
        "base_score": round(base_score, 1),
        "complexity_additions": additions,
        "draft_syntax_score": total,
        "complexity_tier": tier,
        "factors": factors,
        "disclaimer": "Draft SYNTAX estimate for clinician review only.",
    }


def calibrate_measurements_mm(
    ref_radius_px: Optional[float],
    min_radius_px: Optional[float],
    pixel_spacing_mm: Optional[float] = None,
) -> Dict[str, Any]:
    """Convert pixel radii into mm when DICOM PixelSpacing or catheter calibration is supplied."""
    spacing = float(pixel_spacing_mm) if pixel_spacing_mm and pixel_spacing_mm > 0 else 0.30
    calibrated = bool(pixel_spacing_mm and pixel_spacing_mm > 0)
    ref_mm = round(ref_radius_px * 2.0 * spacing, 2) if ref_radius_px else None
    min_mm = round(min_radius_px * 2.0 * spacing, 2) if min_radius_px else None
    return {
        "calibrated": calibrated,
        "pixel_spacing_mm": round(spacing, 4),
        "reference_diameter_mm": ref_mm,
        "min_lumen_diameter_mm": min_mm,
        "source": "DICOM PixelSpacing / Manual Catheter Calibration" if calibrated else "Estimated 0.30 mm/px (Uncalibrated Preview)",
    }


def build_fhir_diagnostic_report(report: Dict[str, Any], integrity_hash: str) -> Dict[str, Any]:
    """Build an HL7 FHIR R4 DiagnosticReport resource JSON."""
    issued = report.get("date") or datetime.now(timezone.utc).isoformat()
    narrowing = report.get("narrowing_percentage")
    severity = report.get("severity") or "Pending clinician review"
    return {
        "resourceType": "DiagnosticReport",
        "id": report.get("id", "unknown"),
        "meta": {
            "profile": ["http://hl7.org/fhir/StructureDefinition/DiagnosticReport"],
            "tag": [
                {"system": "urn:arteryvision:integrity", "code": "sha256", "display": integrity_hash}
            ],
        },
        "status": "final" if str(report.get("status", "")).lower() in ("finalized", "approved") else "preliminary",
        "category": [
            {
                "coding": [
                    {"system": "http://terminology.hl7.org/CodeSystem/v2-0074", "code": "RAD", "display": "Radiology"}
                ]
            }
        ],
        "code": {
            "coding": [
                {"system": "http://loinc.org", "code": "24627-2", "display": "Coronary angiography"}
            ],
            "text": "Coronary Angiography AI Analysis Report",
        },
        "subject": {"reference": f"Patient/{report.get('patientId', 'unknown')}"},
        "effectiveDateTime": issued,
        "issued": issued,
        "performer": [{"display": report.get("author", "ArteryVision AI Clinical System")}],
        "conclusion": report.get("summary") or f"Severity: {severity}. Narrowing: {narrowing}%.",
        "extension": [
            {"url": "urn:arteryvision:narrowing-percent", "valueDecimal": narrowing},
            {"url": "urn:arteryvision:severity", "valueString": str(severity)},
            {"url": "urn:arteryvision:sha256-integrity", "valueString": integrity_hash},
        ],
    }


def multilingual_patient_summary(
    severity: Optional[str],
    narrowing_percent: Optional[float],
    region: str = "Coronary Arteries",
) -> Dict[str, str]:
    """Return plain-language patient summaries in 5 Indian & global languages."""
    sev = severity or "under review"
    pct = f"{narrowing_percent:.1f}%" if narrowing_percent is not None else "being evaluated"
    return {
        "en": f"Your {region} scan has been analyzed. Preliminary status: {sev} (estimated narrowing: {pct}). Please review this report with your cardiologist before taking any medical action.",
        "hi": f"आपकी {region} स्कैन का विश्लेषण पूरा हो गया है। प्रारंभिक स्थिति: {sev} (अनुमानित सिकुड़न: {pct})। किसी भी उपचार से पहले कृपया अपने हृदय रोग विशेषज्ञ से इस रिपोर्ट पर चर्चा करें।",
        "te": f"మీ {region} స్కాన్ విశ్లేషణ పూర్తయింది. ప్రాథమిక స్థితి: {sev} (అంచనా వేసిన సంకుచితం: {pct}). దయచేసి ఏదైనా చికిత్సకు ముందు మీ కార్డియాలజిస్ట్‌తో ఈ నివేదికను సమీక్షించండి।",
        "ta": f"உங்கள் {region} ஸ்கேன் ஆய்வு முடிந்தது. ஆரம்ப நிலை: {sev} (மதிப்பிடப்பட்ட குறுக்கம்: {pct}). மருத்துவ நடவடிக்கைக்கு முன் உங்கள் இதய மருத்துவரிடம் கலந்தாலோசிக்கவும்.",
        "kn": f"ನಿಮ್ಮ {region} ಸ್ಕ್ಯಾನ್ ವಿಶ್ಲೇಷಣೆ ಪೂರ್ಣಗೊಂಡಿದೆ. ಪ್ರಾಥಮಿಕ ಸ್ಥಿತಿ: {sev} (ಅಂದಾಜು ಕಿರಿದಾಗುವಿಕೆ: {pct}). ದಯವಿಟ್ಟು ಯಾವುದೇ ಚಿಕಿತ್ಸೆಗೆ ಮುನ್ನ ನಿಮ್ಮ ಹೃದಯ ತಜ್ಞರೊಂದಿಗೆ ಚರ್ಚಿಸಿ.",
    }


def triage_priority(narrowing_percent: Optional[float], status: str) -> Dict[str, Any]:
    """Assign smart clinical triage priority and SLA target."""
    pct = float(narrowing_percent) if narrowing_percent is not None else 0.0
    if pct >= 70:
        return {"priority": "CRITICAL", "rank": 1, "sla_minutes": 15, "badge": "Urgent Cath Lab Review"}
    if pct >= 50:
        return {"priority": "HIGH", "rank": 2, "sla_minutes": 60, "badge": "Priority Cardiologist Review"}
    if str(status).lower() in ("pending", "processing"):
        return {"priority": "MEDIUM", "rank": 3, "sla_minutes": 240, "badge": "Awaiting Analysis"}
    return {"priority": "ROUTINE", "rank": 4, "sla_minutes": 1440, "badge": "Standard Follow-Up"}
