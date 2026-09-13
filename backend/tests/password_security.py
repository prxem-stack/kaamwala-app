"""Exercise real password/session authorization against an isolated local API."""
import base64
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
import unittest

import requests

ROOT = Path(__file__).resolve().parents[1]
TEST_PASSWORD = "Only-for-local-QA-2026!"


class PasswordSecurity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        cls.base = f"http://127.0.0.1:{port}/api"
        cls.server = subprocess.Popen([sys.executable, "-m", "uvicorn", "server:app", "--host", "127.0.0.1", "--port", str(port)],
            cwd=ROOT, env=dict(os.environ, APP_ENV="test", AUTH_MODE="password", USE_MOCK_DB="true", STORAGE_MODE="mongo", DB_NAME="password_qa"),
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(600):
            try:
                if requests.get(cls.base + "/health", timeout=1).ok:
                    break
            except requests.RequestException:
                pass
            time.sleep(.1)
        else:
            cls.server.terminate()
            raise RuntimeError("Password QA API did not start")
        cls.accounts = []
        for index, role in enumerate(["customer", "worker", "worker", "customer"]):
            response = requests.post(cls.base + "/auth/register", json={"name": "QA " + role, "phone": "900003100" + str(index),
                                    "role": role, "password": TEST_PASSWORD}, timeout=10)
            if response.status_code != 200:
                raise RuntimeError("QA account registration failed")
            cls.accounts.append(response.json())

    @classmethod
    def tearDownClass(cls):
        cls.server.terminate()
        cls.server.wait(timeout=10)

    def call(self, method, path, actor=None, status=200, **kwargs):
        if actor is not None:
            kwargs["headers"] = {"Authorization": "Bearer " + self.accounts[actor]["access_token"]}
        response = requests.request(method, self.base + path, timeout=10, **kwargs)
        self.assertEqual(response.status_code, status, f"{method} {path}: got {response.status_code}")
        return response

    def post(self):
        user = self.accounts[0]["user"]
        return self.call("POST", "/posts", 0, json={"user_id": user["id"], "category_id": "plumber",
             "description": "Security QA", "price": 600, "phone": user["phone"], "contact_pref": "bid",
             "address": {"city": "Patna", "house_no": "PRIVATE-HOUSE", "landmark": "PRIVATE-LANDMARK"},
             "lat": 25.612345, "lng": 85.123456}).json()

    def image(self, actor=1):
        png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=")
        return self.call("POST", "/upload", actor, params={"user_id": self.accounts[actor]["user"]["id"]},
                         files={"file": ("qa.png", png, "image/png")}).json()["url"].removeprefix("/api")

    def test_account_deletion_requires_password_and_removes_access(self):
        account = self.call("POST", "/auth/register", json={"name": "Disposable QA", "phone": "9000031099", "role": "worker", "password": TEST_PASSWORD}).json()
        self.accounts.append(account)
        actor = len(self.accounts) - 1
        uid = account["user"]["id"]
        uploaded = self.image(actor)
        self.call("DELETE", "/users/" + uid, 0, status=403, json={"password": TEST_PASSWORD})
        self.call("DELETE", "/users/" + uid, actor, status=401, json={"password": "wrong-password"})
        self.call("DELETE", "/users/" + uid, actor, json={"password": TEST_PASSWORD})
        self.call("GET", "/posts", actor, status=401)
        self.call("GET", "/users/" + uid, 0, status=404)
        self.call("GET", uploaded, 0, status=404)
        self.call("POST", "/auth/login", status=401, json={"phone": "9000031099", "password": TEST_PASSWORD})
        self.call("POST", "/auth/recover", status=401, json={"phone": "9000031099", "recovery_code": account["recovery_code"], "new_password": TEST_PASSWORD})

    def test_anonymous_requests_blocked(self):
        self.call("GET", "/posts", status=401)
        self.call("GET", "/users/" + self.accounts[0]["user"]["id"], status=401)

    def test_mobile_client_json_headers_on_bodyless_requests(self):
        headers = {"Authorization": "Bearer " + self.accounts[0]["access_token"], "Content-Type": "application/json"}
        response = requests.get(self.base + "/posts", headers=headers, timeout=10)
        self.assertEqual(response.status_code, 200)
        response = requests.delete(self.base + "/users/" + self.accounts[0]["user"]["id"] + "/favorites/absent", headers=headers, timeout=10)
        self.assertEqual(response.status_code, 200)

    def test_wrong_password_and_valid_login(self):
        self.call("POST", "/auth/login", status=401, json={"phone": "9000031000", "password": "wrong-password"})
        result = self.call("POST", "/auth/login", json={"phone": "9000031000", "password": TEST_PASSWORD, "role": "worker", "name": "Injected name"}).json()
        self.assertEqual(result["user"]["role"], "customer")
        self.assertEqual(result["user"]["name"], "QA customer")

    def test_authenticated_job_chat_hire_complete_and_review(self):
        customer, worker = self.accounts[0]["user"], self.accounts[1]["user"]
        post = self.post()
        before = self.call("GET", "/users/" + worker["id"], 1).json()
        bid = self.call("POST", "/bids", 1, json={"post_id": post["id"], "worker_id": worker["id"], "amount": 500}).json()
        self.call("POST", "/messages", 1, json={"post_id": post["id"], "from_user_id": worker["id"], "to_user_id": customer["id"], "text": "QA: Available today"})
        messages = self.call("GET", "/messages", 0, params={"post_id": post["id"], "user_a": customer["id"], "user_b": worker["id"]}).json()
        self.assertEqual(messages[0]["text"], "QA: Available today")
        self.call("POST", "/bids/" + bid["id"] + "/accept", 0, params={"customer_id": customer["id"]})
        self.assertEqual(self.call("GET", "/posts/" + post["id"], 1).json()["address"]["house_no"], "PRIVATE-HOUSE")
        path = "/posts/" + post["id"] + "/status"
        self.call("POST", path, 1, json={"actor_id": worker["id"], "status": "work_started"})
        self.call("POST", path, 1, status=403, json={"actor_id": worker["id"], "status": "completed"})
        for _ in range(2):
            self.call("POST", path, 0, json={"actor_id": customer["id"], "status": "completed"})
        after = self.call("GET", "/users/" + worker["id"], 1).json()
        self.assertEqual(after["total_earnings"] - before["total_earnings"], 500)
        self.assertEqual(after["jobs_completed"] - before["jobs_completed"], 1)
        self.call("POST", "/reviews", 0, json={"post_id": post["id"], "from_user_id": customer["id"], "to_user_id": worker["id"], "rating": 5})

    def test_forged_session_rejected(self):
        response = requests.get(self.base + "/posts", headers={"Authorization": "Bearer fabricated"}, timeout=10)
        self.assertEqual(response.status_code, 401)

    def test_foreign_profile_update_rejected(self):
        self.call("PATCH", "/users/" + self.accounts[0]["user"]["id"], 1, status=403, json={"name": "Hacked"})

    def test_role_cannot_be_switched(self):
        self.call("PATCH", "/users/" + self.accounts[0]["user"]["id"], 0, status=409, json={"role": "worker"})

    def test_actor_impersonation_rejected(self):
        post = self.post()
        self.call("POST", "/bids", 2, status=403, json={"post_id": post["id"], "worker_id": self.accounts[1]["user"]["id"], "amount": 500})
        self.call("POST", f'/posts/{post["id"]}/status', 2, status=403, json={"actor_id": self.accounts[0]["user"]["id"], "status": "cancelled"})

    def test_public_profile_is_redacted(self):
        user = self.call("GET", "/users/" + self.accounts[0]["user"]["id"], 1).json()
        self.assertEqual(user["phone"], "")
        self.assertEqual(user["saved_addresses"], [])
        self.assertEqual(user["verification_docs"], [])
        self.assertNotIn("password_hash", user)

    def test_job_address_hidden_before_hiring(self):
        post = self.post()
        view = self.call("GET", "/posts/" + post["id"], 1).json()
        self.assertFalse(view["phone"])
        self.assertIsNone(view["address"]["house_no"])
        self.assertIsNone(view["address"]["landmark"])
        self.assertEqual(view["lat"], 25.61)
        own = self.call("GET", "/posts/" + post["id"], 0).json()
        self.assertEqual(own["address"]["house_no"], "PRIVATE-HOUSE")

    def test_other_workers_bids_are_private(self):
        post = self.post()
        self.call("POST", "/bids", 1, json={"post_id": post["id"], "worker_id": self.accounts[1]["user"]["id"], "amount": 500})
        self.assertEqual(self.call("GET", f'/posts/{post["id"]}/bids', 2).json(), [])
        self.assertEqual(len(self.call("GET", f'/posts/{post["id"]}/bids', 0).json()), 1)

    def test_foreign_work_lists_blocked(self):
        user_id = self.accounts[0]["user"]["id"]
        self.call("GET", f'/users/{user_id}/posts', 1, status=403)
        self.call("GET", f'/users/{user_id}/bids', 1, status=403)

    def test_chat_cannot_be_read_or_forged_by_third_party(self):
        post = self.post()
        customer, worker = self.accounts[0]["user"]["id"], self.accounts[1]["user"]["id"]
        data = {"post_id": post["id"], "from_user_id": worker, "to_user_id": customer, "text": "Private QA"}
        self.call("POST", "/messages", 1, json=data)
        self.call("POST", "/messages", 2, status=403, json=data)
        params = {"post_id": post["id"], "user_a": customer, "user_b": worker}
        self.call("GET", "/messages", 2, status=403, params=params)
        self.assertEqual(len(self.call("GET", "/messages", 0, params=params).json()), 1)

    def test_files_are_private_by_default(self):
        path = self.image()
        self.call("GET", path, status=401)
        self.call("GET", path, 2, status=404)
        response = self.call("GET", path, 1)
        self.assertTrue(response.content.startswith(b"\x89PNG"))
        self.assertIn("no-store", response.headers["cache-control"])

    def test_verification_document_never_public(self):
        path = self.image()
        user_id = self.accounts[1]["user"]["id"]
        self.call("POST", f'/users/{user_id}/verify', 1, json={"doc_url": "/api" + path})
        self.call("GET", path, 2, status=404)
        self.call("POST", f'/users/{user_id}/portfolio', 1, status=403, json={"url": "/api" + path})
        profile = self.call("GET", "/users/" + user_id, 2).json()
        self.assertEqual(profile["verification_docs"], [])

    def test_cannot_attach_someone_elses_file(self):
        path = self.image(1)
        self.call("POST", "/users/" + self.accounts[2]["user"]["id"] + "/portfolio", 2, status=403, json={"url": "/api" + path})

    def test_public_portfolio_is_readable_after_publication(self):
        path = self.image(1)
        self.call("POST", "/users/" + self.accounts[1]["user"]["id"] + "/portfolio", 1, json={"url": "/api" + path})
        self.call("GET", path, 2)

    def test_admin_impersonation_and_free_premium_blocked(self):
        user_id = self.accounts[1]["user"]["id"]
        self.call("POST", f'/users/{user_id}/verify/approve', 1, status=403, params={"admin_id": user_id})
        self.call("POST", f'/users/{user_id}/premium', 1, status=503, json={"months": 12})
        self.call("POST", "/seed", 0, status=403)

    def test_password_recovery_revokes_old_session(self):
        account = self.accounts[3]
        result = self.call("POST", "/auth/recover", json={"phone": account["user"]["phone"],
            "recovery_code": account["recovery_code"], "new_password": "Recovered-only-for-QA-2026!"}).json()
        self.call("GET", "/posts", 3, status=401)
        self.call("POST", "/auth/recover", status=401, json={"phone": account["user"]["phone"],
            "recovery_code": account["recovery_code"], "new_password": TEST_PASSWORD})
        self.accounts[3] = result
        self.call("POST", "/auth/logout", 3)
        self.call("GET", "/posts", 3, status=401)


if __name__ == "__main__":
    unittest.main(verbosity=2)
