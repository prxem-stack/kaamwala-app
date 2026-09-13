"""Isolated localhost regression suite. Never targets a live database or service."""
import base64
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import uuid

import requests

ROOT = Path(__file__).resolve().parents[1]


class MarketplaceRegression(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory(prefix="kaamwala-qa-")
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        cls.base = f"http://127.0.0.1:{port}/api"
        env = dict(os.environ, USE_MOCK_DB="true", DB_NAME="neon_regression",
                   STORAGE_MODE="local", LOCAL_STORAGE_DIR=cls.tmp.name,
                   ENABLE_DEMO_SEED="false", APP_ENV="test", AUTH_MODE="mock")
        cls.server = subprocess.Popen([sys.executable, "-m", "uvicorn", "server:app",
                                      "--host", "127.0.0.1", "--port", str(port)],
                                     cwd=ROOT, env=env, stdout=subprocess.DEVNULL,
                                     stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                if requests.get(cls.base + "/", timeout=1).ok:
                    return
            except requests.RequestException:
                pass
            time.sleep(.1)
        cls.server.terminate()
        raise RuntimeError("Isolated test API did not start")

    @classmethod
    def tearDownClass(cls):
        cls.server.terminate()
        cls.server.wait(timeout=10)
        cls.tmp.cleanup()

    def call(self, method, path, status=200, **kwargs):
        response = requests.request(method, self.base + path, timeout=10, **kwargs)
        self.assertEqual(response.status_code, status, response.text[:500])
        return response.json() if response.content else None

    def user(self, role):
        return self.call("POST", "/auth/login", json={"name": "QA " + role,
                         "phone": str(uuid.uuid4().int)[:10], "role": role})

    def post(self, customer):
        return self.call("POST", "/posts", json={"user_id": customer["id"],
                         "category_id": "plumber", "description": "QA leaking kitchen tap",
                         "price": 600, "phone": customer["phone"],
                         "address": {"city": "Patna", "area": "QA area"},
                         "urgency": "urgent", "scheduled_date": "2026-10-01"})

    def hired(self):
        customer, worker = self.user("customer"), self.user("worker")
        post = self.post(customer)
        bid = self.call("POST", "/bids", json={"post_id": post["id"],
                        "worker_id": worker["id"], "amount": 500})
        self.call("POST", f'/bids/{bid["id"]}/accept', params={"customer_id": customer["id"]})
        return customer, worker, post, bid

    def test_categories_and_exact_city_filter(self):
        self.assertGreaterEqual(len(self.call("GET", "/categories")), 6)
        self.post(self.user("customer"))
        self.assertEqual(self.call("GET", "/posts", params={"city": ".*"}), [])

    def test_role_validation(self):
        self.call("POST", "/auth/login", status=400, json={"name": "QA", "phone": "9000000000", "role": "admin"})

    def test_production_refuses_mock_authentication(self):
        result = subprocess.run([sys.executable, "-c", "import server"], cwd=ROOT,
                                env=dict(os.environ, APP_ENV="production", USE_MOCK_DB="true"),
                                capture_output=True, text=True, timeout=10)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Public release blocked", result.stderr)

    def test_worker_cannot_post(self):
        worker = self.user("worker")
        self.call("POST", "/posts", status=403, json={"user_id": worker["id"], "category_id": "plumber",
                  "description": "QA", "price": 500, "phone": worker["phone"]})

    def test_customer_cannot_bid(self):
        customer = self.user("customer")
        post = self.post(customer)
        self.call("POST", "/bids", status=403, json={"post_id": post["id"], "worker_id": customer["id"], "amount": 500})

    def test_unavailable_worker_cannot_bid(self):
        post, worker = self.post(self.user("customer")), self.user("worker")
        self.call("PATCH", f'/users/{worker["id"]}', json={"is_available": False})
        self.call("POST", "/bids", status=403, json={"post_id": post["id"], "worker_id": worker["id"], "amount": 500})

    def test_duplicate_bid_does_not_charge_twice(self):
        post, worker = self.post(self.user("customer")), self.user("worker")
        payload = {"post_id": post["id"], "worker_id": worker["id"], "amount": 500}
        self.call("POST", "/bids", json=payload)
        self.call("POST", "/bids", status=409, json=payload)
        self.assertEqual(self.call("GET", f'/users/{worker["id"]}')["lead_credits"], 9)

    def test_negative_bid_rejected(self):
        post, worker = self.post(self.user("customer")), self.user("worker")
        self.call("POST", "/bids", status=422, json={"post_id": post["id"], "worker_id": worker["id"], "amount": -500})

    def test_cannot_bid_on_hired_job(self):
        _, _, post, _ = self.hired()
        worker = self.user("worker")
        self.call("POST", "/bids", status=409, json={"post_id": post["id"], "worker_id": worker["id"], "amount": 400})

    def test_unrelated_customer_cannot_hire(self):
        _, _, _, bid = self.hired()
        outsider = self.user("customer")
        self.call("POST", f'/bids/{bid["id"]}/accept', status=403, params={"customer_id": outsider["id"]})

    def test_full_lifecycle_and_no_double_earnings(self):
        customer, worker, post, bid = self.hired()
        path = f'/posts/{post["id"]}/status'
        self.call("POST", path, status=403, json={"actor_id": customer["id"], "status": "work_started"})
        self.call("POST", path, json={"actor_id": worker["id"], "status": "work_started"})
        self.call("POST", path, status=403, json={"actor_id": worker["id"], "status": "completed"})
        self.call("POST", "/messages", json={"post_id": post["id"], "from_user_id": worker["id"],
                  "to_user_id": customer["id"], "text": "QA work done"})
        messages = self.call("GET", "/messages", params={"post_id": post["id"], "user_a": customer["id"], "user_b": worker["id"]})
        self.assertEqual(messages[0]["text"], "QA work done")
        for _ in range(2):
            self.call("POST", path, json={"actor_id": customer["id"], "status": "completed"})
        result = self.call("GET", f'/users/{worker["id"]}')
        self.assertEqual((result["total_earnings"], result["jobs_completed"]), (500, 1))
        review = {"post_id": post["id"], "from_user_id": customer["id"], "to_user_id": worker["id"], "rating": 5}
        self.call("POST", "/reviews", json=review)
        self.call("POST", "/reviews", status=409, json=review)

    def test_completed_job_cannot_restart(self):
        customer, worker, post, _ = self.hired()
        path = f'/posts/{post["id"]}/status'
        self.call("POST", path, json={"actor_id": customer["id"], "status": "completed"})
        self.call("POST", path, status=409, json={"actor_id": worker["id"], "status": "work_started"})

    def test_complete_requires_customer(self):
        _, _, post, _ = self.hired()
        self.call("POST", f'/posts/{post["id"]}/complete', status=422)

    def test_unrelated_person_cannot_review(self):
        _, worker, post, _ = self.hired()
        outsider = self.user("customer")
        self.call("POST", "/reviews", status=403, json={"post_id": post["id"],
                  "from_user_id": outsider["id"], "to_user_id": worker["id"], "rating": 1})

    def test_verification_requires_admin(self):
        worker = self.user("worker")
        self.call("POST", f'/users/{worker["id"]}/verify/approve', status=403)

    def test_upload_and_portfolio(self):
        worker = self.user("worker")
        png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=")
        result = self.call("POST", "/upload", params={"user_id": worker["id"]}, files={"file": ("qa.png", png, "image/png")})
        image = requests.get(self.base.removesuffix("/api") + result["url"], timeout=10)
        self.assertEqual(image.content, png)
        profile = self.call("POST", f'/users/{worker["id"]}/portfolio', json={"url": result["url"]})
        self.assertIn(result["url"], profile["portfolio"])
        self.call("DELETE", f'/users/{worker["id"]}/portfolio', params={"url": result["url"]})
        self.call("POST", "/upload", status=400, params={"user_id": worker["id"]}, files={"file": ("bad.txt", b"hello", "text/plain")})

    def test_favorite_and_report(self):
        customer, worker = self.user("customer"), self.user("worker")
        path = f'/users/{customer["id"]}/favorites'
        profile = self.call("POST", path, json={"worker_id": worker["id"]})
        self.assertIn(worker["id"], profile["favorite_workers"])
        self.call("DELETE", path + "/" + worker["id"])
        self.call("POST", "/reports", json={"reporter_id": customer["id"], "reported_user_id": worker["id"], "reason": "QA test report"})


if __name__ == "__main__":
    unittest.main(verbosity=2)
