"""Tests for Clinician and Administrator portals and RBAC enforcement."""


def test_seed_accounts_and_login(client):
    # 1. Doctor login
    resp_doc = client.post("/api/v1/auth/login", data={"username": "doctor@dermai.com", "password": "DoctorPass123"})
    assert resp_doc.status_code == 200, resp_doc.text
    doc_token = resp_doc.json()["access_token"]
    me_doc = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {doc_token}"}).json()
    assert me_doc["role"] == "clinician"
    assert me_doc["email"] == "doctor@dermai.com"

    # 2. Admin login
    resp_admin = client.post("/api/v1/auth/login", data={"username": "admin@dermai.com", "password": "AdminPass123"})
    assert resp_admin.status_code == 200, resp_admin.text
    admin_token = resp_admin.json()["access_token"]
    me_admin = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {admin_token}"}).json()
    assert me_admin["role"] == "admin"
    assert me_admin["email"] == "admin@dermai.com"

    # 3. Patient login
    resp_pat = client.post("/api/v1/auth/login", data={"username": "patient@dermai.com", "password": "PatientPass123"})
    assert resp_pat.status_code == 200, resp_pat.text
    pat_token = resp_pat.json()["access_token"]
    me_pat = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {pat_token}"}).json()
    assert me_pat["role"] == "patient"


def test_rbac_clinician_endpoints(client):
    # Patient and Doctor tokens
    pat_tok = client.post("/api/v1/auth/login", data={"username": "patient@dermai.com", "password": "PatientPass123"}).json()["access_token"]
    doc_tok = client.post("/api/v1/auth/login", data={"username": "doctor@dermai.com", "password": "DoctorPass123"}).json()["access_token"]

    # Patient cannot access clinician stats
    res_pat_stat = client.get("/api/v1/clinician/stats", headers={"Authorization": f"Bearer {pat_tok}"})
    assert res_pat_stat.status_code == 403

    # Clinician can access stats
    res_doc_stat = client.get("/api/v1/clinician/stats", headers={"Authorization": f"Bearer {doc_tok}"})
    assert res_doc_stat.status_code == 200
    stats = res_doc_stat.json()
    assert "total_cases" in stats
    assert "high_risk_cases" in stats
    assert "disease_distribution" in stats

    # Patient creates a case
    case_res = client.post("/api/v1/cases", headers={"Authorization": f"Bearer {pat_tok}"})
    assert case_res.status_code == 201
    case_id = case_res.json()["case_id"]

    # Clinician lists cases and sees the patient case
    res_cases = client.get("/api/v1/clinician/cases", headers={"Authorization": f"Bearer {doc_tok}"})
    assert res_cases.status_code == 200
    case_data = res_cases.json()
    assert case_data["total"] >= 1
    found_case = next((c for c in case_data["cases"] if c["case_id"] == case_id), None)
    assert found_case is not None
    assert found_case["patient_email"] == "patient@dermai.com"

    # Clinician adds review notes
    note_res = client.post(
        f"/api/v1/clinician/cases/{case_id}/notes",
        headers={"Authorization": f"Bearer {doc_tok}"},
        json={"notes": "Lesion examined. Biopsy recommended.", "verdict": "Biopsy Recommended"},
    )
    assert note_res.status_code == 200
    assert note_res.json()["status"] == "ok"


def test_rbac_admin_endpoints(client):
    pat_tok = client.post("/api/v1/auth/login", data={"username": "patient@dermai.com", "password": "PatientPass123"}).json()["access_token"]
    doc_tok = client.post("/api/v1/auth/login", data={"username": "doctor@dermai.com", "password": "DoctorPass123"}).json()["access_token"]
    admin_tok = client.post("/api/v1/auth/login", data={"username": "admin@dermai.com", "password": "AdminPass123"}).json()["access_token"]

    # Patient and Doctor cannot access admin endpoints
    assert client.get("/api/v1/admin/stats", headers={"Authorization": f"Bearer {pat_tok}"}).status_code == 403
    assert client.get("/api/v1/admin/stats", headers={"Authorization": f"Bearer {doc_tok}"}).status_code == 403

    # Admin can access stats
    res_admin_stat = client.get("/api/v1/admin/stats", headers={"Authorization": f"Bearer {admin_tok}"})
    assert res_admin_stat.status_code == 200
    stats = res_admin_stat.json()
    assert stats["health"]["database"] == "ok"
    assert stats["users"]["total"] >= 3
    assert "patient" in stats["users"]["by_role"]
    assert "clinician" in stats["users"]["by_role"]
    assert "admin" in stats["users"]["by_role"]
    assert "model" in stats

    # Admin lists users
    res_users = client.get("/api/v1/admin/users", headers={"Authorization": f"Bearer {admin_tok}"})
    assert res_users.status_code == 200
    users_list = res_users.json()["users"]
    assert len(users_list) >= 3

    # Admin updates role
    target_user = next(u for u in users_list if u["email"] == "patient@dermai.com")
    patch_res = client.patch(
        f"/api/v1/admin/users/{target_user['id']}/role",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"role": "researcher"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["new_role"] == "researcher"

    # Check me for that user now has updated role
    me_updated = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {pat_tok}"}).json()
    assert me_updated["role"] == "researcher"
