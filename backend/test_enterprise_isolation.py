import gc
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException

from backend import main


class EnterpriseIsolationTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.database = Path(self.temp_dir.name) / "legacy.sqlite"
        with sqlite3.connect(self.database) as connection:
            connection.executescript(
                """
                CREATE TABLE users (
                    id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
                    password_hash TEXT NOT NULL, role TEXT NOT NULL, department TEXT,
                    institution TEXT, phone TEXT, license_number TEXT,
                    preferences_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL
                );
                CREATE TABLE patients (
                    patient_id TEXT PRIMARY KEY, age INTEGER, gender TEXT,
                    medical_history TEXT, risk_factors_json TEXT, created_at TEXT NOT NULL
                );
                CREATE TABLE scans (
                    id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, modality TEXT NOT NULL,
                    anatomical_region TEXT NOT NULL, scan_date TEXT, clinical_notes TEXT,
                    status TEXT NOT NULL, model_version TEXT, file_info_json TEXT,
                    file_path TEXT, created_at TEXT NOT NULL, updated_at TEXT
                );
                CREATE TABLE notifications (
                    id TEXT PRIMARY KEY, type TEXT, title TEXT, message TEXT,
                    case_id TEXT, patient_id TEXT, read INTEGER, created_at TEXT NOT NULL
                );
                CREATE TABLE audit_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, action TEXT NOT NULL,
                    entity_type TEXT, entity_id TEXT, created_at TEXT NOT NULL
                );
                INSERT INTO users VALUES(
                    'admin-user', 'Local Admin', 'admin@example.test', 'unused',
                    'Administrator', 'IT', 'Test', '', '', '{}', '2026-01-01T00:00:00+00:00'
                );
                INSERT INTO patients VALUES(
                    'PAT-LEGACY', 55, 'Not Specified', '', '[]', '2026-01-01T00:00:00+00:00'
                );
                INSERT INTO scans VALUES(
                    'CASE-LEGACY', 'PAT-LEGACY', 'DICOM', 'Coronary Artery',
                    '2026-01-01', '', 'Pending', 'model-1', '{}', '',
                    '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00'
                );
                INSERT INTO notifications VALUES(
                    'NOTIF-LEGACY', 'case', 'Legacy case', '', 'CASE-LEGACY',
                    'PAT-LEGACY', 0, '2026-01-01T00:00:00+00:00'
                );
                INSERT INTO audit_logs(user_id,action,entity_type,entity_id,created_at)
                VALUES('admin-user','legacy_action','scan','CASE-LEGACY','2026-01-01T00:00:00+00:00');
                """
            )
        self.database_patch = patch.object(main, "DB_PATH", self.database)
        self.database_patch.start()
        with patch.object(main, "seed_initial_cases"), patch.object(main, "refresh_legacy_analysis_results"):
            main.init_db()

    def tearDown(self):
        self.database_patch.stop()
        gc.collect()
        self.temp_dir.cleanup()

    def test_existing_records_are_backfilled_to_default_hospital(self):
        with main.connect() as connection:
            for table, record_id in (
                ("users", "admin-user"),
                ("patients", "PAT-LEGACY"),
                ("scans", "CASE-LEGACY"),
                ("notifications", "NOTIF-LEGACY"),
            ):
                row = connection.execute(
                    f"SELECT hospital_id FROM {table} WHERE id=?" if table != "patients"
                    else "SELECT hospital_id FROM patients WHERE patient_id=?",
                    (record_id,),
                ).fetchone()
                self.assertEqual(row["hospital_id"], "HOSP-DEFAULT", table)
            audit = connection.execute("SELECT hospital_id FROM audit_logs WHERE entity_id='CASE-LEGACY'").fetchone()
            self.assertEqual(audit["hospital_id"], "HOSP-DEFAULT")

    def test_case_lookup_rejects_another_hospital(self):
        with main.connect() as connection:
            record = main.require_case_in_hospital(
                connection, "CASE-LEGACY", {"hospital_id": "HOSP-DEFAULT"}
            )
            self.assertEqual(record["id"], "CASE-LEGACY")
            with self.assertRaises(HTTPException) as raised:
                main.require_case_in_hospital(
                    connection, "CASE-LEGACY", {"hospital_id": "HOSP-OTHER"}
                )
            self.assertEqual(raised.exception.status_code, 404)

    def test_invitation_assigns_role_and_hospital_once(self):
        admin = {
            "id": "admin-user",
            "name": "Local Admin",
            "email": "admin@example.test",
            "role": "Administrator",
            "hospital_id": "HOSP-DEFAULT",
        }
        with main.connect() as connection:
            connection.execute(
                "INSERT INTO hospitals(id,name,address,active,created_at,updated_at) VALUES(?,?,?,?,?,?)",
                ("HOSP-OTHER", "Other Hospital", "", 1, main.now_iso(), main.now_iso()),
            )
        invitation = main.create_hospital_invite(
            "HOSP-OTHER", main.HospitalInviteBody(role="Doctor"), user=admin
        )
        result = main.register(main.RegisterBody(
            fullName="New Doctor",
            email="new-doctor@example.test",
            password="Testing1234!",
            hospitalInviteCode=invitation["inviteCode"],
        ))
        self.assertEqual(result["role"], "Doctor")
        with main.connect() as connection:
            member = connection.execute(
                "SELECT role,hospital_id FROM users WHERE email='new-doctor@example.test'"
            ).fetchone()
        self.assertEqual(member["role"], "Doctor")
        self.assertEqual(member["hospital_id"], "HOSP-OTHER")
        with self.assertRaises(HTTPException) as raised:
            main.register(main.RegisterBody(
                fullName="Second Doctor",
                email="second-doctor@example.test",
                password="Testing1234!",
                hospitalInviteCode=invitation["inviteCode"],
            ))
        self.assertEqual(raised.exception.status_code, 400)

    def test_revoked_session_token_stops_authenticating(self):
        token = main.make_token("admin-user")
        self.assertEqual(main.token_user(token), "admin-user")
        user = main.current_user(f"Bearer {token}")
        main.logout(user=user)
        self.assertIsNone(main.token_user(token))

    def test_pacs_search_is_tenant_labeled_and_mockable(self):
        user = {
            "id": "admin-user",
            "role": "Administrator",
            "hospital_id": "HOSP-DEFAULT",
        }
        with patch.object(main, "pacs_json_query", return_value=[]) as query:
            result = main.search_pacs_studies(
                main.PacsStudySearchBody(patientId="SAFE-TEST-ID", limit=10),
                user=user,
            )
        self.assertEqual(result["hospitalId"], "HOSP-DEFAULT")
        self.assertEqual(result["total"], 0)
        self.assertEqual(query.call_args.args[0], "HOSP-DEFAULT")


if __name__ == "__main__":
    unittest.main()
