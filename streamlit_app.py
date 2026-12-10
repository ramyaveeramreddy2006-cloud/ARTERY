"""Streamlit UI for the ArteryVision FastAPI service."""
from __future__ import annotations

import os
from typing import Any

import requests
import streamlit as st
from streamlit.errors import StreamlitSecretNotFoundError

DEFAULT_API_URL = "https://artery-api.onrender.com/api"
REQUEST_TIMEOUT = (5, 120)

st.set_page_config(page_title="ArteryVision", page_icon="🫀", layout="wide")


def get_api_url() -> str:
    try:
        configured = st.secrets.get("ARTERY_API_URL", "")
    except StreamlitSecretNotFoundError:
        configured = ""
    return str(configured or os.getenv("ARTERY_API_URL") or DEFAULT_API_URL).rstrip("/")


def api_request(
    path: str,
    *,
    method: str = "GET",
    payload: dict | None = None,
    params: dict | None = None,
    files: dict | None = None,
) -> Any:
    headers = {"Accept": "application/json"}
    token = st.session_state.get("token")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    try:
        response = requests.request(
            method,
            f"{st.session_state.api_url}{path}",
            headers=headers,
            json=payload,
            params=params,
            files=files,
            timeout=REQUEST_TIMEOUT,
        )
    except requests.RequestException as exc:
        raise RuntimeError(
            "Cannot reach FastAPI. Set ARTERY_API_URL to the API base URL ending in /api. "
            f"Connection detail: {exc}"
        ) from exc
    if response.status_code >= 400:
        try:
            details = response.json().get("detail", response.text)
        except (ValueError, AttributeError):
            details = response.text
        raise RuntimeError(f"API returned HTTP {response.status_code}: {details}")
    if not response.content:
        return None
    try:
        return response.json()
    except ValueError as exc:
        raise RuntimeError(f"API returned non-JSON content for {path}.") from exc


def connection_status() -> bool:
    st.caption(f"FastAPI endpoint: `{st.session_state.api_url}`")
    try:
        response = requests.get(f"{st.session_state.api_url}/health", timeout=(5, 15))
        response.raise_for_status()
        health = response.json()
    except requests.RequestException as exc:
        st.error(f"FastAPI is unreachable: {exc}")
        st.info(
            "For local use, start FastAPI on port 8000. For Streamlit Community Cloud, "
            "set ARTERY_API_URL in app Secrets to a public HTTPS API URL ending in /api. "
            "Cloud-hosted localhost does not point to your PC."
        )
        return False
    except ValueError:
        st.error("FastAPI health endpoint did not return JSON. Check the API URL and reverse proxy.")
        return False
    st.success(f"FastAPI connected · {health.get('service', 'service')} · {health.get('status', 'unknown')}")
    return True


def login_page() -> None:
    st.title("ArteryVision")
    st.caption("Research imaging workspace · authenticated FastAPI backend")
    if not connection_status():
        return
    login_tab, register_tab = st.tabs(["Sign in", "Register"])
    with login_tab:
        with st.form("login"):
            email = st.text_input("Email")
            password = st.text_input("Password", type="password")
            submitted = st.form_submit_button("Sign in", type="primary")
        if submitted:
            try:
                result = api_request("/auth/login", method="POST", payload={"email": email, "password": password})
                st.session_state.token = result["token"]
                st.session_state.user = result["user"]
                st.rerun()
            except RuntimeError as exc:
                st.error(str(exc))
    with register_tab:
        with st.form("register"):
            full_name = st.text_input("Full name")
            email = st.text_input("Email", key="register_email")
            password = st.text_input("Password", type="password", key="register_password")
            phone = st.text_input("Phone")
            role = st.selectbox("Role", ("Patient", "Doctor", "Radiologist / Clinician", "Medical Researcher", "Data Scientist / ML Engineer"))
            invite_code = st.text_input("Hospital invitation code", help="Required for clinician and researcher roles.")
            submitted = st.form_submit_button("Create account", type="primary")
        if submitted:
            try:
                result = api_request(
                    "/auth/register",
                    method="POST",
                    payload={
                        "fullName": full_name,
                        "email": email,
                        "password": password,
                        "phone": phone,
                        "role": role,
                        "hospitalInviteCode": invite_code,
                    },
                )
                st.success(result.get("message", "Registration complete. Sign in to continue."))
            except RuntimeError as exc:
                st.error(str(exc))


def dashboard_page() -> None:
    st.title("Dashboard")
    cases = api_request("/cases").get("cases", [])
    model = api_request("/model/status")
    statuses = [str(case.get("status", "")).lower() for case in cases]
    columns = st.columns(4)
    columns[0].metric("Patients", len({case.get("patientId") for case in cases if case.get("patientId")}))
    columns[1].metric("Cases", len(cases))
    columns[2].metric("Pending cases", sum(value.startswith("pending") for value in statuses))
    columns[3].metric("Completed cases", sum(value == "completed" for value in statuses))
    st.subheader("Model runtime")
    st.write({
        "status": model.get("status"),
        "segmentation_model": model.get("segmentation_model"),
        "deep_segmentation_loaded": model.get("deep_segmentation_loaded"),
        "cadica_detector_loaded": model.get("cadica_lesion_detector_loaded"),
    })
    st.subheader("Recent cases")
    st.dataframe(
        [{key: case.get(key) for key in ("id", "patientId", "scanDate", "modality", "anatomicalRegion", "status")} for case in cases[:20]],
        hide_index=True,
        alt="Most recent cases in the current hospital",
    )


def cases_page() -> None:
    st.title("Cases")
    cases = api_request("/cases").get("cases", [])
    query = st.text_input("Filter cases", placeholder="Case ID, patient ID, modality, or anatomy")
    filtered = [case for case in cases if query.lower() in " ".join(str(case.get(key) or "") for key in ("id", "patientId", "modality", "anatomicalRegion")).lower()]
    st.dataframe(
        [{key: case.get(key) for key in ("id", "patientId", "scanDate", "modality", "anatomicalRegion", "status")} for case in filtered],
        hide_index=True,
        alt="Cases visible to the signed-in clinician",
    )
    with st.form("create_case"):
        st.subheader("Create a case")
        patient_id = st.text_input("Patient ID")
        age = st.number_input("Patient age", min_value=1, max_value=120, value=55)
        gender = st.selectbox("Gender", ("Not Specified", "Female", "Male", "Other"))
        modality = st.selectbox("Modality", ("X-ray angiogram", "DICOM", "CT Angiography", "MRI"))
        region = st.selectbox("Anatomical region", ("Coronary Arteries", "Left Anterior Descending", "Left Circumflex", "Right Coronary Artery"))
        notes = st.text_area("Clinical notes")
        submitted = st.form_submit_button("Create case")
    if submitted:
        result = api_request(
            "/cases",
            method="POST",
            payload={
                "patientId": patient_id,
                "age": int(age),
                "gender": gender,
                "modality": modality,
                "anatomicalRegion": region,
                "clinicalNotes": notes,
            },
        )
        st.success(f"Created case {result.get('id')}.")
        st.rerun()
    if not cases:
        return
    case_id = st.selectbox("Case to review", [case["id"] for case in cases])
    uploaded = st.file_uploader("Upload a scan", type=["dcm", "nii", "png", "jpg", "jpeg", "mp4", "avi", "mov"])
    if uploaded and st.button("Upload scan"):
        result = api_request(
            f"/cases/{case_id}/upload",
            method="POST",
            files={"file": (uploaded.name, uploaded.getvalue(), uploaded.type or "application/octet-stream")},
        )
        st.success(result.get("message", "Scan uploaded."))
    if st.button("Run analysis", type="primary"):
        result = api_request(f"/cases/{case_id}/analyze", method="POST")
        st.success(f"Analysis completed for case {result.get('caseId')}.")
        st.caption("Research decision support only; not a diagnosis or calibrated clinical measurement.")
        st.json({key: value for key, value in result.get("analysis", {}).items() if key != "visualizations"})


def reports_page(patient: bool = False) -> None:
    st.title("My reports" if patient else "Reports")
    reports = api_request("/patient/reports" if patient else "/reports")
    st.dataframe(
        [{
            "id": report.get("id"),
            "caseId": report.get("caseId"),
            "patientId": report.get("patientId"),
            "date": report.get("date"),
            "modality": report.get("modality"),
            "region": report.get("region"),
            "status": report.get("status", "Approved" if patient else None),
            "severity": report.get("severity"),
            "narrowing": report.get("narrowing_percentage", report.get("narrowingPercentage")),
        } for report in reports],
        hide_index=True,
        alt="Reports available to the signed-in account",
    )
    if not reports:
        st.info("No reports are available.")


def model_comparison_page() -> None:
    st.title("Model comparison")
    st.caption("Displays the saved comparison report. Refreshing starts the existing background evaluation.")
    if st.button("Recompute comparison report", type="primary"):
        result = api_request("/model/segmentation-comparison", method="POST")
        st.success(result.get("message", "Comparison evaluation started."))
    report = api_request("/model/reports").get("segmentation_comparison")
    if report:
        st.json(report)
    else:
        st.info("No comparison report is available. Start the evaluation above, then refresh this page.")


def model_monitoring_page() -> None:
    st.title("Model monitoring")
    st.subheader("Runtime status")
    st.json(api_request("/model/status"))
    registry = api_request("/model/registry")
    st.subheader("Model registry")
    st.caption(registry.get("note", "Artifact availability does not imply clinical validation."))
    st.dataframe(registry.get("models", []), hide_index=True, alt="Model artifact availability and runtime load state")


def pacs_page() -> None:
    st.title("DICOM and PACS")
    status = api_request("/pacs/status")
    st.write(status.get("message", "PACS status returned."))
    st.json(status)
    if not status.get("configured"):
        st.info(f"Configure backend variables with prefix `{status.get('requiredEnvironmentPrefix', 'ARTERY_PACS_HOSP_DEFAULT')}` before searching.")
        return
    with st.form("pacs_search"):
        patient_id = st.text_input("Patient ID filter")
        limit = st.number_input("Maximum studies", min_value=1, max_value=100, value=50)
        submitted = st.form_submit_button("Search studies", type="primary")
    if submitted:
        result = api_request("/pacs/studies", method="POST", payload={"patientId": patient_id, "limit": int(limit)})
        st.session_state.pacs_studies = result.get("studies", [])
    studies = st.session_state.get("pacs_studies", [])
    if not studies:
        st.info("No studies to display. Search the configured DICOMweb endpoint.")
        return
    st.dataframe(studies, hide_index=True, alt="Studies returned by the configured DICOMweb PACS")
    for study in studies:
        uid = study.get("studyInstanceUID")
        if uid and st.button(f"Import study {uid}", key=f"import_pacs_{uid}"):
            result = api_request("/pacs/import", method="POST", payload={"studyInstanceUID": uid})
            st.success(result.get("message", f"Imported case {result.get('case', {}).get('id', 'created')}."))


def hospital_management_page() -> None:
    st.title("Hospital management")
    access = api_request("/enterprise/access")
    if not access.get("canManageHospitals"):
        st.error("Hospital administration is restricted to enterprise administrators.")
        return
    hospitals = api_request("/enterprise/hospitals")
    st.dataframe(hospitals, hide_index=True, alt="Hospitals and tenant record counts")
    with st.form("create_hospital"):
        name = st.text_input("Hospital name")
        address = st.text_input("Hospital address")
        create = st.form_submit_button("Create hospital")
    if create:
        result = api_request("/enterprise/hospitals", method="POST", payload={"name": name, "address": address})
        st.success(f"Created {result.get('name')} ({result.get('id')}).")
        st.rerun()
    if not hospitals:
        st.info("No hospital tenants are available.")
        return
    hospital_id = st.selectbox(
        "Hospital",
        [hospital["id"] for hospital in hospitals],
        format_func=lambda value: next((f"{item['name']} ({item['id']})" for item in hospitals if item["id"] == value), value),
    )
    st.subheader("Members")
    st.dataframe(api_request(f"/enterprise/hospitals/{hospital_id}/members"), hide_index=True, alt="Members of the selected hospital")
    with st.form("create_hospital_invite"):
        role = st.selectbox("Invitation role", ("Patient", "Doctor", "Radiologist / Clinician", "Medical Researcher", "Data Scientist / ML Engineer"))
        days = st.number_input("Invitation validity in days", min_value=1, max_value=30, value=7)
        invite = st.form_submit_button("Create invitation")
    if invite:
        st.session_state.new_hospital_invite = api_request(
            f"/enterprise/hospitals/{hospital_id}/invites",
            method="POST",
            payload={"role": role, "expiresInDays": int(days)},
        )
    invite_result = st.session_state.get("new_hospital_invite")
    if invite_result and invite_result.get("hospitalId") == hospital_id:
        st.warning(invite_result.get("warning", "Copy this one-time code and share it securely."))
        st.code(invite_result.get("inviteCode", ""))
    st.subheader("Invitations")
    st.dataframe(api_request(f"/enterprise/hospitals/{hospital_id}/invites"), hide_index=True, alt="Invitations for the selected hospital")


def security_page(include_audit: bool) -> None:
    st.title("Security and audit")
    st.caption("Local/demo security controls; not a compliance certification.")
    st.subheader("Security status")
    st.json(api_request("/security/status"))
    sessions = api_request("/security/sessions")
    st.subheader("Active sessions")
    st.dataframe(sessions, hide_index=True, alt="Login sessions for the signed-in account")
    if st.button("Revoke other sessions", type="primary"):
        result = api_request("/security/sessions/revoke-others", method="POST")
        st.success(f"Revoked {result.get('revoked', 0)} other session(s).")
    if include_audit:
        st.subheader("Hospital audit events")
        events = api_request("/security/audit", params={"limit": 100})
        st.dataframe(events, hide_index=True, alt="Recent audit events in the current hospital")


def operations_page() -> None:
    st.title("Deployment and operations")
    st.caption("Checks the connected API; this page does not deploy or scale infrastructure.")
    health = api_request("/health")
    st.success(f"API status: {health.get('status', 'unknown')}")
    st.json(health)
    st.info("FastAPI, its database, uploads, and backups are hosted separately from Streamlit. The current SQLite setup is intended for a single API instance.")


def main() -> None:
    st.session_state.api_url = get_api_url()
    st.sidebar.title("ArteryVision")
    st.sidebar.caption("Authenticated Streamlit client")
    if not st.session_state.get("token"):
        login_page()
        return
    user = st.session_state.get("user", {})
    if st.sidebar.button("Sign out"):
        logout_error = None
        try:
            api_request("/auth/logout", method="POST")
        except RuntimeError as exc:
            logout_error = f"Could not notify the API to revoke this session: {exc}"
        st.session_state.clear()
        if logout_error:
            st.session_state.logout_error = logout_error
        st.rerun()
    logout_error = st.session_state.pop("logout_error", None)
    if logout_error:
        st.error(logout_error)
    st.sidebar.write(f"Signed in: {user.get('name', user.get('email', 'clinician'))} · {user.get('role', 'role not reported')}")
    is_patient = str(user.get("role", "")).lower() == "patient"
    try:
        if is_patient:
            page = st.navigation({
                "": [
                    st.Page(lambda: reports_page(patient=True), title="My reports", url_path="my_reports", icon=":material/description:", help="View reports approved for your account."),
                    st.Page(lambda: security_page(include_audit=False), title="Security", url_path="patient_security", icon=":material/lock:", help="Review and revoke your login sessions."),
                ]
            })
        else:
            access = api_request("/enterprise/access")
            pages = {
                "": [
                    st.Page(dashboard_page, title="Dashboard", icon=":material/dashboard:", help="Review current-hospital case totals and model runtime."),
                    st.Page(cases_page, title="Cases", icon=":material/folder_open:", help="Search, create, upload, and analyze hospital cases."),
                    st.Page(lambda: reports_page(), title="Reports", url_path="reports", icon=":material/description:", help="Review reports available in the current hospital."),
                ],
                "Evaluation": [
                    st.Page(model_comparison_page, title="Model comparison", icon=":material/compare:", help="Review or recompute the saved segmentation comparison."),
                    st.Page(model_monitoring_page, title="Model monitoring", icon=":material/monitoring:", help="Inspect model runtime and available artifacts."),
                ],
                "Administration": [
                    st.Page(pacs_page, title="DICOM and PACS", icon=":material/database:", help="Search a configured DICOMweb PACS and import studies."),
                    st.Page(lambda: security_page(include_audit=True), title="Security and audit", url_path="security_audit", icon=":material/verified_user:", help="Review security controls, sessions, and hospital audit events."),
                    st.Page(operations_page, title="Deployment and operations", icon=":material/cloud:", help="Check backend health and deployment boundaries."),
                ],
            }
            if access.get("canManageHospitals"):
                pages["Administration"].insert(
                    1,
                    st.Page(hospital_management_page, title="Hospital management", icon=":material/domain:", help="Manage hospital tenants, members, and invitations."),
                )
            page = st.navigation(pages, position="sidebar")
        page.run()
    except RuntimeError as exc:
        st.error(str(exc))


if __name__ == "__main__":
    main()
