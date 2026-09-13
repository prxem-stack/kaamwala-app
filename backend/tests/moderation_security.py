"""Real session guards with synthetic accounts in an isolated in-memory database."""
import asyncio
import os
from pathlib import Path
import sys
import unittest

os.environ.update(APP_ENV="test", AUTH_MODE="password", USE_MOCK_DB="true", STORAGE_MODE="mongo", DB_NAME="moderation_qa")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
import server


class ModerationSecurity(unittest.TestCase):
    def test_block_ownership_and_moderation(self):
        with TestClient(server.app) as client:
            accounts = []
            for index, role in enumerate(["customer", "worker", "customer"]):
                r = client.post("/api/auth/register", json={"name": "QA", "phone": f"000000200{index}", "role": role, "password": "Local-test-password-2026!"})
                self.assertEqual(r.status_code, 200)
                accounts.append(r.json())
            ids = [a["user"]["id"] for a in accounts]
            headers = [{"Authorization": "Bearer " + a["access_token"]} for a in accounts]
            asyncio.run(server.db.users.update_one({"id": ids[2]}, {"$set": {"is_admin": True}}))
            r = client.post("/api/posts", headers=headers[0], json={"user_id": ids[0], "category_id": "plumber", "description": "QA job", "price": 500, "phone": "0000002000", "address": {"city": "Patna"}})
            self.assertEqual(r.status_code, 200)
            post = r.json()["id"]
            block = f"/api/users/{ids[0]}/blocks/{ids[1]}"
            self.assertEqual(client.put(block, headers=headers[1]).status_code, 403)
            self.assertEqual(client.put(block, headers=headers[0]).status_code, 200)
            self.assertEqual(client.get(f"/api/users/{ids[0]}/blocks", headers=headers[1]).status_code, 403)
            self.assertEqual(client.get("/api/posts", headers=headers[1]).json(), [])
            self.assertEqual(client.get(f"/api/posts/{post}", headers=headers[1]).status_code, 404)
            message = {"post_id": post, "from_user_id": ids[1], "to_user_id": ids[0], "text": "Blocked message"}
            self.assertEqual(client.post("/api/messages", headers=headers[1], json=message).status_code, 403)
            self.assertEqual(client.post("/api/bids", headers=headers[1], json={"post_id": post, "worker_id": ids[1], "amount": 500}).status_code, 403)
            self.assertEqual(client.delete(block, headers=headers[0]).status_code, 200)
            self.assertEqual(client.post("/api/messages", headers=headers[1], json=message).status_code, 200)
            report = client.post("/api/reports", headers=headers[1], json={"reporter_id": ids[1], "reported_user_id": ids[0], "post_id": post, "reason": "Synthetic report for test"}).json()
            queue = f"/api/admin/reports?admin_id={ids[2]}"
            self.assertEqual(client.get(queue, headers=headers[1]).status_code, 403)
            result = client.get(queue, headers=headers[2])
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.json()[0]["messages"][0]["text"], message["text"])
            decision = f"/api/admin/reports/{report['id']}/decision?admin_id={ids[2]}"
            self.assertEqual(client.post(decision, headers=headers[1], json={"action": "suspend", "note": "Test review"}).status_code, 403)
            self.assertEqual(client.post(decision, headers=headers[2], json={"action": "remove_post", "note": "Test review"}).status_code, 200)
            self.assertEqual(client.get(f"/api/posts/{post}", headers=headers[1]).status_code, 404)
            self.assertEqual(client.post(decision, headers=headers[2], json={"action": "suspend", "note": "Test review"}).status_code, 409)
            report2 = client.post("/api/reports", headers=headers[1], json={"reporter_id": ids[1], "reported_user_id": ids[0], "reason": "Synthetic second report"}).json()
            decision2 = f"/api/admin/reports/{report2['id']}/decision?admin_id={ids[2]}"
            self.assertEqual(client.post(decision2, headers=headers[2], json={"action": "suspend", "note": "Test restriction"}).status_code, 200)
            self.assertEqual(client.get("/api/posts", headers=headers[0]).status_code, 401)
            login = client.post("/api/auth/login", json={"phone": "0000002000", "password": "Local-test-password-2026!"}).json()
            restricted = {"Authorization": "Bearer " + login["access_token"]}
            self.assertEqual(client.get("/api/posts", headers=restricted).status_code, 403)
            self.assertEqual(client.request("DELETE", f"/api/users/{ids[0]}", headers=restricted, json={"password": "Local-test-password-2026!"}).status_code, 200)


if __name__ == "__main__":
    unittest.main()
