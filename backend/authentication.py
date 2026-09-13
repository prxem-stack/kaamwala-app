"""Opaque sessions, password hashing and request ownership checks."""
import asyncio
import hashlib
import hmac
import secrets
import time
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pymongo import ReturnDocument

PASSWORD_ROUNDS = 600_000
PASSWORD_WORK = asyncio.Semaphore(4)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def hash_password(password):
    salt = secrets.token_bytes(16)
    value = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PASSWORD_ROUNDS)
    return f"pbkdf2_sha256${PASSWORD_ROUNDS}${salt.hex()}${value.hex()}"


def verify_password(password, encoded):
    try:
        algorithm, rounds, salt, expected = encoded.split("$")
        if algorithm != "pbkdf2_sha256" or int(rounds) != PASSWORD_ROUNDS:
            return False
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(rounds))
        return hmac.compare_digest(actual.hex(), expected)
    except (ValueError, TypeError):
        return False


async def password_work(function, *args):
    async with PASSWORD_WORK:
        return await run_in_threadpool(function, *args)


class Authentication:
    def __init__(self, db, mock=False):
        self.db, self.mock = db, mock

    async def initialize(self):
        await self.db.users.create_index("phone", unique=True)
        await self.db.users.create_index("id", unique=True)
        await self.db.credentials.create_index("user_id", unique=True)
        await self.db.sessions.create_index("expires_at", expireAfterSeconds=0)
        await self.db.auth_limits.create_index("expires_at", expireAfterSeconds=0)

    async def limit(self, request, phone):
        # Only trust the server-resolved peer, not a client-supplied forwarded header.
        peer = request.client.host if request.client else "unknown"
        bucket = int(time.time()) // 900
        for key, limit in [("ip:" + peer, 50), ("phone:" + phone, 12)]:
            record = await self.db.auth_limits.find_one_and_update(
                {"_id": digest(f"{key}:{bucket}")},
                {"$inc": {"count": 1}, "$setOnInsert": {
                    "expires_at": datetime.now(timezone.utc) + timedelta(minutes=30)}},
                upsert=True, return_document=ReturnDocument.AFTER)
            if record["count"] > limit:
                raise HTTPException(429, "Too many attempts. Try again in 15 minutes.", headers={"Retry-After": "900"})

    async def issue_session(self, user_id):
        token = secrets.token_urlsafe(32)
        await self.db.sessions.insert_one({"_id": digest(token), "user_id": user_id,
            "expires_at": datetime.now(timezone.utc) + timedelta(days=7)})
        return token

    async def guard(self, request: Request):
        request.state.account = None
        if self.mock:
            return
        path = request.url.path.removeprefix("/api")
        if path in {"/", "/health", "/categories", "/auth/login", "/auth/register", "/auth/recover"}:
            return
        authorization = request.headers.get("authorization", "")
        token = authorization[7:] if authorization.startswith("Bearer ") else ""
        if not token or len(token) > 200:
            raise HTTPException(401, "Please sign in", headers={"WWW-Authenticate": "Bearer"})
        session = await self.db.sessions.find_one({"_id": digest(token), "expires_at": {"$gt": datetime.now(timezone.utc)}})
        user = await self.db.users.find_one({"id": session["user_id"]}) if session else None
        if not user:
            raise HTTPException(401, "Session expired. Please sign in again")
        request.state.account = user
        request.state.session_hash = digest(token)
        uid = user["id"]
        params, query, method = request.path_params, request.query_params, request.method
        if user.get("suspended") and not (path == "/auth/logout" or path == f"/users/{uid}" and method in {"GET", "DELETE"}):
            raise HTTPException(403, "Account restricted. Contact kaamwala.online@gmail.com. You can still delete your account.")
        admin_route = path.startswith("/admin/") or path.endswith(("/verify/approve", "/verify/reject"))
        if admin_route:
            if not user.get("is_admin") or query.get("admin_id") != uid:
                raise HTTPException(403, "Admin access required")
            return
        if path == "/seed":
            raise HTTPException(403, "Demo seeding is disabled")
        target = params.get("user_id")
        if target and (method != "GET" or path.endswith(("/posts", "/bids", "/blocks"))) and target != uid:
            raise HTTPException(403, "You can only access your own account")
        body = {}
        if method in {"POST", "PUT", "PATCH", "DELETE"} and request.headers.get("content-type", "").startswith("application/json") and await request.body():
            try:
                body = await request.json()
            except ValueError:
                raise HTTPException(400, "Invalid JSON")
            if not isinstance(body, dict):
                raise HTTPException(400, "JSON object required")
        actor = {"/posts": "user_id", "/bids": "worker_id", "/messages": "from_user_id",
                 "/reviews": "from_user_id", "/reports": "reporter_id"}.get(path)
        if path.startswith("/posts/") and path.endswith("/status"):
            actor = "actor_id"
        if method == "POST" and actor and body.get(actor) != uid:
            raise HTTPException(403, "Account does not match the action")
        if path == "/upload" and query.get("user_id") != uid:
            raise HTTPException(403, "Upload to your own account")
        if path.endswith(("/accept", "/complete")) and query.get("customer_id") != uid:
            raise HTTPException(403, "Customer account required")
        if path == "/messages":
            a, b = (body.get("from_user_id"), body.get("to_user_id")) if method == "POST" else (query.get("user_a"), query.get("user_b"))
            post_id = body.get("post_id") if method == "POST" else query.get("post_id")
            if uid not in {a, b} or a == b:
                raise HTTPException(403, "This conversation is private")
            if await self.blocked(a, b):
                raise HTTPException(403, "This conversation is blocked. Manage blocked accounts from your profile.")
            post = await self.db.posts.find_one({"id": post_id})
            if not post or post["user_id"] not in {a, b}:
                raise HTTPException(403, "Conversation must include the job customer")
            peer = b if a == post["user_id"] else a
            worker = await self.db.users.find_one({"id": peer, "role": "worker"})
            if not worker:
                raise HTTPException(403, "Worker account required")
            if post.get("status") != "active" and post.get("accepted_worker_id") != peer:
                raise HTTPException(403, "Only the hired worker can access this job conversation")

    async def blocked(self, a, b):
        return bool(await self.db.blocks.find_one({"$or": [
            {"user_id": a, "blocked_id": b}, {"user_id": b, "blocked_id": a}]}))

    async def hidden_users(self, uid):
        rows = await self.db.blocks.find({"$or": [{"user_id": uid}, {"blocked_id": uid}]}).to_list(None)
        blocked = {r["blocked_id"] if r["user_id"] == uid else r["user_id"] for r in rows}
        suspended = await self.db.users.find({"suspended": True}, {"id": 1}).to_list(None)
        return list(blocked | {r["id"] for r in suspended})

    def public_user(self, doc, request):
        if self.mock or not doc:
            return doc
        viewer = request.state.account
        if viewer and (viewer["id"] == doc["id"] or viewer.get("is_admin")):
            return doc
        return dict(doc, phone="", verification_docs=[], saved_addresses=[], favorite_workers=[],
                    lead_credits=0, total_earnings=0, is_admin=False)

    def public_post(self, doc, request):
        if self.mock or not doc:
            return doc
        viewer = request.state.account
        if viewer and viewer["id"] in {doc["user_id"], doc.get("accepted_worker_id")}:
            return doc
        address = doc.get("address") or {}
        return dict(doc, phone=doc.get("phone", "") if doc.get("contact_pref") == "call" else "",
                    address={"city": address.get("city"), "state": address.get("state"), "area": address.get("area")},
                    lat=round(doc["lat"], 2) if doc.get("lat") is not None else None,
                    lng=round(doc["lng"], 2) if doc.get("lng") is not None else None)

    async def own_upload(self, url, owner, purpose=None):
        if self.mock:
            return
        prefix = "/api/files/"
        metadata = await self.db.files.find_one({"path": url[len(prefix):], "owner_id": owner}) if url.startswith(prefix) else None
        if not metadata or (metadata.get("purpose") == "verification" and purpose != "verification"):
            raise HTTPException(403, "Use an image uploaded to your own account")
        if purpose:
            if purpose == "verification" and metadata.get("purpose") not in {None, "verification"}:
                raise HTTPException(400, "Upload a separate verification document")
            await self.db.files.update_one({"path": metadata["path"]}, {"$set": {"purpose": purpose}})

    async def can_read_file(self, path, viewer):
        if self.mock:
            return True
        file = await self.db.files.find_one({"path": path}, {"data": 0})
        if not file or not viewer:
            return False
        if viewer["id"] == file["owner_id"] or viewer.get("is_admin"):
            return True
        owner = await self.db.users.find_one({"id": file["owner_id"]})
        if not owner or owner.get("suspended") or await self.blocked(viewer["id"], file["owner_id"]):
            return False
        if file.get("purpose") == "verification":
            return False
        url = "/api/files/" + path
        if await self.db.users.find_one({"portfolio": url}):
            return True
        if await self.db.posts.find_one({"photos": url, "$or": [{"status": "active"}, {"user_id": viewer["id"]}, {"accepted_worker_id": viewer["id"]}]}):
            return True
        if await self.db.service_listings.find_one({"photos": url, "user_id": file["owner_id"]}):
            return True
        return bool(await self.db.messages.find_one({"image_url": url, "$or": [{"from_user_id": viewer["id"]}, {"to_user_id": viewer["id"]}]}))
