from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Response, Request, Depends
from fastapi.concurrency import run_in_threadpool
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import DuplicateKeyError
from authentication import Authentication, digest, hash_password, verify_password, password_work
from account_deletion import remove_account
from moderation import register_moderation
from service_listings import register_services
import secrets
import os
import logging
import re
import requests
import mimetypes
from pathlib import Path
from urllib.parse import quote_plus
from pydantic import BaseModel, Field
from typing import Any, List, Optional
import uuid
from datetime import datetime, timezone, timedelta


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

APP_ENV = os.environ.get("APP_ENV", "development")
AUTH_MODE = os.environ.get("AUTH_MODE", "password")
if AUTH_MODE not in {"password", "mock"}:
    raise RuntimeError("Invalid AUTH_MODE")
if AUTH_MODE == "mock" and APP_ENV != "test":
    raise RuntimeError("Public release blocked: mock authentication is permitted only in tests")

USE_MOCK_DB = os.environ.get("USE_MOCK_DB", "false").lower() == "true"
if USE_MOCK_DB:
    if APP_ENV == "production":
        raise RuntimeError("Public release blocked: a persistent database is required")
    from mongomock_motor import AsyncMongoMockClient

    client = AsyncMongoMockClient()
else:
    mongo_url = os.environ.get("MONGO_URL")
    if not mongo_url and os.environ.get("MONGO_PASSWORD"):
        host = os.environ.get("MONGO_HOST", "")
        username = os.environ.get("MONGO_USERNAME", "")
        if not re.fullmatch(r"[a-zA-Z0-9.-]+\.mongodb\.net", host) or not username:
            raise RuntimeError("Configure a valid Atlas MONGO_HOST and MONGO_USERNAME")
        mongo_url = f"mongodb+srv://{quote_plus(username)}:{quote_plus(os.environ['MONGO_PASSWORD'])}@{host}/?retryWrites=true&w=majority&appName=KaamWala"
    if not mongo_url:
        raise RuntimeError("Configure MONGO_PASSWORD with MONGO_HOST and MONGO_USERNAME, or provide MONGO_URL")
    client = AsyncIOMotorClient(mongo_url)
db = client[os.environ.get("DB_NAME", "kaamwala")]
authentication = Authentication(db, mock=AUTH_MODE == "mock")

# ---------- Emergent Object Storage ----------
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
EMERGENT_KEY = os.environ.get("EMERGENT_LLM_KEY")
APP_NAME = "kaamwala"
storage_key: Optional[str] = None
STORAGE_MODE = os.environ.get("STORAGE_MODE", "emergent" if EMERGENT_KEY else "local").lower()
if APP_ENV == "production" and STORAGE_MODE != "mongo":
    raise RuntimeError("Production requires persistent MongoDB file storage")
LOCAL_STORAGE_DIR = Path(os.environ.get("LOCAL_STORAGE_DIR", ROOT_DIR / "uploads")).resolve()


def init_storage():
    global storage_key
    if storage_key:
        return storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_KEY}, timeout=30)
    resp.raise_for_status()
    storage_key = resp.json()["storage_key"]
    return storage_key


def _local_object_path(path: str) -> Path:
    target = (LOCAL_STORAGE_DIR / path).resolve()
    if LOCAL_STORAGE_DIR != target and LOCAL_STORAGE_DIR not in target.parents:
        raise ValueError("Invalid storage path")
    return target


def put_object(path: str, data: bytes, content_type: str) -> dict:
    if STORAGE_MODE == "local":
        target = _local_object_path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return {"path": path, "content_type": content_type}
    key = init_storage()
    resp = requests.put(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key, "Content-Type": content_type},
        data=data,
        timeout=120,
    )
    resp.raise_for_status()
    return resp.json()


def get_object(path: str):
    global storage_key
    if STORAGE_MODE == "local":
        target = _local_object_path(path)
        if not target.is_file():
            raise FileNotFoundError(path)
        return target.read_bytes(), mimetypes.guess_type(target.name)[0] or "application/octet-stream"
    key = init_storage()
    resp = requests.get(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key},
        timeout=60,
    )
    if resp.status_code == 503:
        storage_key = None
        key = init_storage()
        resp = requests.get(
            f"{STORAGE_URL}/objects/{path}",
            headers={"X-Storage-Key": key},
            timeout=60,
        )
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")


app = FastAPI(title="KaamWala API")
app.mount("/legal-assets", StaticFiles(directory=ROOT_DIR / "public"), name="legal-assets")
app.mount("/admin-assets", StaticFiles(directory=ROOT_DIR / "public" / "admin"), name="admin-assets")


@app.get("/", include_in_schema=False)
async def admin_home():
    return RedirectResponse("/admin")


@app.get("/admin", include_in_schema=False)
async def admin_website():
    return FileResponse(ROOT_DIR / "public" / "admin" / "index.html", headers={
        "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow",
        "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
        "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer"})


@app.get("/app-ads.txt", include_in_schema=False)
async def advertising_sellers():
    return FileResponse(ROOT_DIR / "public" / "app-ads.txt", media_type="text/plain",
                        headers={"Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff"})


@app.get("/privacy", include_in_schema=False)
@app.get("/terms", include_in_schema=False)
@app.get("/delete-account", include_in_schema=False)
@app.get("/support", include_in_schema=False)
@app.get("/community-guidelines", include_in_schema=False)
@app.get("/legal", include_in_schema=False)
async def public_information(request: Request):
    name = request.url.path.strip("/")
    return FileResponse(ROOT_DIR / "public" / f"{name}.html", headers={
        "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
        "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer"})


@app.on_event("startup")
async def startup_storage():
    await authentication.initialize()
    await db.files.create_index("path", unique=True)
    await db.storage_limits.update_one({"_id": "uploads"}, {"$setOnInsert": {"bytes": 0}}, upsert=True)
    if STORAGE_MODE == "mongo":
        return
    if STORAGE_MODE == "local":
        LOCAL_STORAGE_DIR.mkdir(parents=True, exist_ok=True)
        return
    try:
        init_storage()
    except Exception as e:
        logging.warning(f"Storage init failed (will retry lazily): {e}")


api_router = APIRouter(prefix="/api", dependencies=[Depends(authentication.guard)])


# ---------- Utils ----------
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _clean(doc: dict) -> dict:
    if not doc:
        return doc
    doc.pop("_id", None)
    return doc


# ---------- Categories (static) ----------
CATEGORIES = [
    {"id": "plumber", "name": "Plumber", "image": "https://images.pexels.com/photos/6419128/pexels-photo-6419128.jpeg"},
    {"id": "electrician", "name": "Electrician", "image": "https://images.pexels.com/photos/10699355/pexels-photo-10699355.jpeg"},
    {"id": "carpenter", "name": "Carpenter", "image": "https://images.pexels.com/photos/37178416/pexels-photo-37178416.jpeg"},
    {"id": "painter", "name": "Painter", "image": "https://images.pexels.com/photos/7218579/pexels-photo-7218579.jpeg"},
    {"id": "labour", "name": "Labour", "image": "https://images.pexels.com/photos/31112186/pexels-photo-31112186.jpeg"},
    {"id": "mechanic", "name": "Mechanic", "image": "https://images.pexels.com/photos/8478228/pexels-photo-8478228.jpeg"},
    {"id": "technician", "name": "Technician", "image": "https://images.pexels.com/photos/33958627/pexels-photo-33958627.jpeg"},
    {"id": "sign_board", "name": "Sign Board", "image": "https://images.pexels.com/photos/9643243/pexels-photo-9643243.jpeg"},
    {"id": "others", "name": "Others", "image": "https://images.pexels.com/photos/1216589/pexels-photo-1216589.jpeg"},
]


# ---------- Models ----------
class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    phone: str
    role: str = "customer"  # customer | worker
    city: Optional[str] = None
    services: List[str] = []
    experience_years: Optional[int] = None
    bio: Optional[str] = None
    avatar_url: Optional[str] = None
    portfolio: List[str] = []
    is_premium: bool = False
    premium_until: Optional[str] = None
    verification_status: str = "none"  # none | pending | verified | rejected
    verification_docs: List[str] = []
    is_admin: bool = False
    rating: float = 0.0
    reviews_count: int = 0
    is_available: bool = True
    work_radius_km: int = 10
    daily_rate: Optional[int] = None
    available_days: List[str] = []
    work_start_time: str = "09:00"
    work_end_time: str = "18:00"
    saved_addresses: List[dict] = []
    favorite_workers: List[str] = []
    lead_credits: int = 10
    total_earnings: int = 0
    jobs_completed: int = 0
    created_at: str = Field(default_factory=now_iso)


class LoginIn(BaseModel):
    name: str = ""
    phone: str = Field(pattern=r"^[0-9]{10}$")
    role: Optional[str] = None
    password: Optional[str] = Field(default=None, max_length=128)


class RegisterIn(LoginIn):
    name: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=12, max_length=128)


class RecoveryIn(BaseModel):
    phone: str = Field(pattern=r"^[0-9]{10}$")
    recovery_code: str = Field(min_length=20, max_length=100)
    new_password: str = Field(min_length=12, max_length=128)


class UpdateProfileIn(BaseModel):
    name: Optional[str] = None
    city: Optional[str] = None
    services: Optional[List[str]] = None
    experience_years: Optional[int] = None
    bio: Optional[str] = None
    avatar_url: Optional[str] = None
    role: Optional[str] = None
    is_available: Optional[bool] = None
    work_radius_km: Optional[int] = None
    daily_rate: Optional[int] = None
    available_days: Optional[List[str]] = None
    work_start_time: Optional[str] = None
    work_end_time: Optional[str] = None
    saved_addresses: Optional[List[dict]] = None


class Address(BaseModel):
    pincode: Optional[str] = None
    house_no: Optional[str] = None
    area: Optional[str] = None
    landmark: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None


class WorkPost(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    user_name: str
    category_id: str
    category_name: str
    description: str
    price: int = Field(gt=0, le=10000000)
    negotiable: bool = True
    contact_pref: str = "bid"  # "call" or "bid"
    phone: str
    address: Address = Field(default_factory=Address)
    lat: Optional[float] = None
    lng: Optional[float] = None
    bids_count: int = 0
    status: str = "active"  # active | in_progress | completed | expired
    accepted_worker_id: Optional[str] = None
    reviewed: bool = False
    urgency: str = "normal"  # normal | urgent
    scheduled_date: Optional[str] = None
    scheduled_time: Optional[str] = None
    supplies_info: Optional[str] = None
    photos: List[str] = []
    assigned_at: Optional[str] = None
    started_at: Optional[str] = None
    completed_at: Optional[str] = None
    cancelled_at: Optional[str] = None
    cancellation_reason: Optional[str] = None
    created_at: str = Field(default_factory=now_iso)
    expires_at: str = Field(default_factory=lambda: (datetime.now(timezone.utc) + timedelta(days=2)).isoformat())


class CreateWorkPostIn(BaseModel):
    id: Optional[str] = None
    user_id: str
    category_id: str
    description: str
    price: int = Field(gt=0, le=10000000)
    negotiable: bool = True
    contact_pref: str = "bid"
    phone: str
    address: Address = Field(default_factory=Address)
    lat: Optional[float] = None
    lng: Optional[float] = None
    urgency: str = "normal"
    scheduled_date: Optional[str] = None
    scheduled_time: Optional[str] = None
    supplies_info: Optional[str] = None
    photos: List[str] = []


class Bid(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    post_id: str
    worker_id: str
    worker_name: str
    worker_rating: float = 0.0
    worker_is_premium: bool = False
    worker_verified: bool = False
    amount: int = Field(gt=0, le=10000000)
    message: Optional[str] = None
    status: str = "pending"  # pending | accepted | rejected
    created_at: str = Field(default_factory=now_iso)
    available_date: Optional[str] = None
    available_time: Optional[str] = None


class CreateBidIn(BaseModel):
    id: Optional[str] = None
    post_id: str
    worker_id: str
    amount: int = Field(gt=0, le=10000000)
    message: Optional[str] = None
    available_date: Optional[str] = None
    available_time: Optional[str] = None


class Message(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    post_id: str
    from_user_id: str
    to_user_id: str
    from_name: str
    text: str = ""
    image_url: Optional[str] = None
    created_at: str = Field(default_factory=now_iso)


class SendMessageIn(BaseModel):
    id: Optional[str] = None
    post_id: str
    from_user_id: str
    to_user_id: str
    text: str = ""
    image_url: Optional[str] = None


class Review(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    post_id: Optional[str] = None
    to_user_id: str
    from_user_id: str
    from_name: str
    rating: int
    comment: Optional[str] = None
    created_at: str = Field(default_factory=now_iso)


class CreateReviewIn(BaseModel):
    post_id: Optional[str] = None
    to_user_id: str
    from_user_id: str
    rating: int
    comment: Optional[str] = None


class JobStatusIn(BaseModel):
    actor_id: str
    status: str  # in_progress | work_started | completed | cancelled
    reason: Optional[str] = None


class FavoriteIn(BaseModel):
    worker_id: str


class ReportIn(BaseModel):
    reporter_id: str
    reported_user_id: str
    post_id: Optional[str] = None
    reason: str


class Report(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    reporter_id: str
    reported_user_id: str
    post_id: Optional[str] = None
    reason: str
    status: str = "open"
    created_at: str = Field(default_factory=now_iso)


# ---------- Routes ----------
@api_router.get("/")
async def root():
    return {"message": "KaamWala API"}


@api_router.get("/categories")
async def get_categories():
    return CATEGORIES


# Password authentication; mock mode is restricted to isolated tests.
@api_router.post("/auth/login")
async def login(payload: LoginIn, request: Request):
    if AUTH_MODE == "password":
        await authentication.limit(request, payload.phone)
        user = await db.users.find_one({"phone": payload.phone})
        credentials = await db.credentials.find_one({"user_id": user["id"]}) if user else None
        encoded = credentials["password_hash"] if credentials else "pbkdf2_sha256$600000$" + "00" * 16 + "$" + "00" * 32
        valid = await password_work(verify_password, payload.password or "", encoded)
        if not user or not credentials or not valid:
            raise HTTPException(401, "Phone or password is incorrect")
        return {"user": User(**_clean(user)), "access_token": await authentication.issue_session(user["id"])}
    if payload.role is not None and payload.role not in {"customer", "worker"}:
        raise HTTPException(status_code=400, detail="Invalid profile type")
    existing = await db.users.find_one({"phone": payload.phone})
    if existing:
        updates = {}
        if existing.get("name") != payload.name:
            updates["name"] = payload.name
        if payload.role and not existing.get("role"):
            updates["role"] = payload.role
        if updates:
            await db.users.update_one({"id": existing["id"]}, {"$set": updates})
            existing.update(updates)
        return User(**_clean(existing))
    if not payload.role:
        raise HTTPException(status_code=400, detail="Please choose Customer or Worker")
    user = User(name=payload.name, phone=payload.phone, role=payload.role)
    await db.users.insert_one(user.model_dump())
    return user


@api_router.post("/auth/register")
async def register(payload: RegisterIn, request: Request):
    await authentication.limit(request, payload.phone)
    if payload.role not in {"customer", "worker"} or not payload.name.strip():
        raise HTTPException(400, "Choose Customer or Worker and enter your name")
    hashed = await password_work(hash_password, payload.password)
    user = User(name=payload.name.strip(), phone=payload.phone, role=payload.role)
    recovery = secrets.token_urlsafe(24)
    try:
        await db.users.insert_one(user.model_dump())
    except DuplicateKeyError:
        raise HTTPException(409, "An account already exists for this phone. Please sign in")
    try:
        await db.credentials.insert_one({"user_id": user.id, "password_hash": hashed, "recovery_hash": digest(recovery)})
    except Exception:
        await db.users.delete_one({"id": user.id})
        raise
    return {"user": user, "access_token": await authentication.issue_session(user.id), "recovery_code": recovery}


@api_router.post("/auth/logout")
async def logout(request: Request):
    if AUTH_MODE != "mock":
        await db.sessions.delete_one({"_id": request.state.session_hash})
    return {"ok": True}


@api_router.post("/auth/recover")
async def recover(payload: RecoveryIn, request: Request):
    await authentication.limit(request, payload.phone)
    user = await db.users.find_one({"phone": payload.phone})
    credentials = await db.credentials.find_one({"user_id": user["id"]}) if user else None
    if not credentials or not secrets.compare_digest(credentials.get("recovery_hash", ""), digest(payload.recovery_code)):
        raise HTTPException(401, "Phone or recovery code is incorrect")
    hashed = await password_work(hash_password, payload.new_password)
    recovery = secrets.token_urlsafe(24)
    changed = await db.credentials.update_one({"user_id": user["id"], "recovery_hash": credentials["recovery_hash"]},
        {"$set": {"password_hash": hashed, "recovery_hash": digest(recovery)}})
    if not changed.modified_count:
        raise HTTPException(409, "This recovery code has already been used")
    await db.sessions.delete_many({"user_id": user["id"]})
    return {"user": User(**_clean(user)), "access_token": await authentication.issue_session(user["id"]), "recovery_code": recovery}


@api_router.get("/health")
async def health():
    await db.command("ping") if not USE_MOCK_DB else None
    return {"status": "ok"}


class DeleteAccountIn(BaseModel):
    password: str = Field(min_length=1, max_length=128)


@api_router.delete("/users/{user_id}")
async def delete_account(user_id: str, payload: DeleteAccountIn, request: Request):
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(404, "User not found")
    await authentication.limit(request, user["phone"])
    credentials = await db.credentials.find_one({"user_id": user_id})
    if not credentials or not await password_work(verify_password, payload.password, credentials["password_hash"]):
        raise HTTPException(401, "Password is incorrect")
    local_paths = await db.files.find({"owner_id": user_id}, {"path": 1}).to_list(None) if STORAGE_MODE == "local" else []
    if USE_MOCK_DB:
        await remove_account(db, user_id)
    else:
        async with await client.start_session() as session:
            async with session.start_transaction():
                await remove_account(db, user_id, session)
    for item in local_paths:
        _local_object_path(item["path"]).unlink(missing_ok=True)
    return {"deleted": True}


@api_router.get("/users/{user_id}", response_model=User)
async def get_user(user_id: str, request: Request):
    doc = await db.users.find_one({"id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="User not found")
    viewer = request.state.account
    if viewer and viewer["id"] != user_id and not viewer.get("is_admin") and (doc.get("suspended") or await authentication.blocked(viewer["id"], user_id)):
        raise HTTPException(404, "User unavailable")
    return User(**_clean(authentication.public_user(doc, request)))


@api_router.patch("/users/{user_id}", response_model=User)
async def update_user(user_id: str, payload: UpdateProfileIn):
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if updates.get("role") not in {None, "customer", "worker"}:
        raise HTTPException(status_code=400, detail="Invalid profile type")
    if "role" in updates:
        current = await db.users.find_one({"id": user_id})
        if current and updates["role"] != current.get("role", "customer"):
            raise HTTPException(409, "Profile type cannot be changed after registration")
    if updates:
        await db.users.update_one({"id": user_id}, {"$set": updates})
    doc = await db.users.find_one({"id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="User not found")
    return User(**_clean(doc))


# Work posts
@api_router.post("/posts", response_model=WorkPost)
async def create_post(payload: CreateWorkPostIn):
    if payload.id:
        existing = await db.posts.find_one({"id": payload.id})
        if existing:
            if existing.get("user_id") != payload.user_id:
                raise HTTPException(status_code=409, detail="This offline post ID is already in use")
            return WorkPost(**_clean(existing))
    user = await db.users.find_one({"id": payload.user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.get("role", "customer") != "customer":
        raise HTTPException(status_code=403, detail="Only customers can post work")
    cat = next((c for c in CATEGORIES if c["id"] == payload.category_id), None)
    if not cat:
        raise HTTPException(status_code=400, detail="Invalid category")
    for photo in payload.photos:
        await authentication.own_upload(photo, payload.user_id, "job")
    post = WorkPost(
        id=payload.id or str(uuid.uuid4()),
        user_id=payload.user_id,
        user_name=user["name"],
        category_id=payload.category_id,
        category_name=cat["name"],
        description=payload.description,
        price=payload.price,
        negotiable=payload.negotiable,
        contact_pref=payload.contact_pref,
        phone=payload.phone,
        address=payload.address,
        lat=payload.lat,
        lng=payload.lng,
        urgency=payload.urgency if payload.urgency in {"normal", "urgent"} else "normal",
        scheduled_date=payload.scheduled_date,
        scheduled_time=payload.scheduled_time,
        supplies_info=payload.supplies_info,
        photos=payload.photos,
    )
    await db.posts.insert_one(post.model_dump())
    return post


@api_router.get("/posts", response_model=List[WorkPost])
async def list_posts(request: Request, city: Optional[str] = None, category_id: Optional[str] = None):
    query = {"status": {"$in": ["active", "in_progress", "work_started"]}}
    query["moderation_hidden"] = {"$ne": True}
    if request.state.account:
        query["user_id"] = {"$nin": await authentication.hidden_users(request.state.account["id"])}
    if city:
        query["address.city"] = {"$regex": f"^{re.escape(city)}$", "$options": "i"}
    if category_id:
        query["category_id"] = category_id
    docs = await db.posts.find(query).sort("created_at", -1).to_list(200)
    # Sort premium users' posts to the top
    premium_ids = set()
    if docs:
        user_ids = list({d["user_id"] for d in docs})
        async for u in db.users.find({"id": {"$in": user_ids}, "is_premium": True}, {"id": 1, "_id": 0}):
            premium_ids.add(u["id"])
    docs.sort(key=lambda d: (0 if d["user_id"] in premium_ids else 1))
    return [WorkPost(**_clean(authentication.public_post(d, request))) for d in docs]


@api_router.get("/posts/{post_id}", response_model=WorkPost)
async def get_post(post_id: str, request: Request):
    doc = await db.posts.find_one({"id": post_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Post not found")
    viewer = request.state.account
    if viewer and not viewer.get("is_admin") and viewer["id"] != doc["user_id"]:
        if doc.get("moderation_hidden") or doc["user_id"] in await authentication.hidden_users(viewer["id"]):
            raise HTTPException(404, "Post unavailable")
    return WorkPost(**_clean(authentication.public_post(doc, request)))


@api_router.get("/users/{user_id}/posts", response_model=List[WorkPost])
async def list_user_posts(user_id: str):
    docs = await db.posts.find({"user_id": user_id}).sort("created_at", -1).to_list(200)
    return [WorkPost(**_clean(d)) for d in docs]


# Bids
@api_router.post("/bids", response_model=Bid)
async def create_bid(payload: CreateBidIn):
    if payload.id:
        existing = await db.bids.find_one({"id": payload.id})
        if existing:
            if existing.get("worker_id") != payload.worker_id or existing.get("post_id") != payload.post_id:
                raise HTTPException(status_code=409, detail="This offline bid ID is already in use")
            return Bid(**_clean(existing))
    post = await db.posts.find_one({"id": payload.post_id})
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    if await authentication.blocked(payload.worker_id, post["user_id"]) or post.get("moderation_hidden"):
        raise HTTPException(403, "This job is unavailable")
    if post.get("status") != "active" or datetime.fromisoformat(post["expires_at"]) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=409, detail="This job is no longer accepting bids")
    worker = await db.users.find_one({"id": payload.worker_id})
    if not worker:
        raise HTTPException(status_code=404, detail="Worker not found")
    if worker.get("role", "customer") != "worker":
        raise HTTPException(status_code=403, detail="Only workers can place bids")
    if not worker.get("is_available", True):
        raise HTTPException(status_code=403, detail="Turn availability on before bidding")
    if AUTH_MODE == "mock" and not worker.get("is_premium") and worker.get("lead_credits", 10) <= 0:
        raise HTTPException(status_code=402, detail="No lead credits remaining")
    if await db.bids.find_one({"post_id": payload.post_id, "worker_id": payload.worker_id}):
        raise HTTPException(status_code=409, detail="You already bid on this work")
    bid = Bid(
        id=payload.id or str(uuid.uuid4()),
        post_id=payload.post_id,
        worker_id=payload.worker_id,
        worker_name=worker["name"],
        worker_rating=worker.get("rating", 0.0),
        worker_is_premium=bool(worker.get("is_premium", False)),
        worker_verified=worker.get("verification_status") == "verified",
        amount=payload.amount,
        message=payload.message,
        available_date=payload.available_date,
        available_time=payload.available_time,
    )
    await db.bids.insert_one(bid.model_dump())
    await db.posts.update_one({"id": payload.post_id}, {"$inc": {"bids_count": 1}})
    if AUTH_MODE == "mock" and not worker.get("is_premium"):
        await db.users.update_one({"id": payload.worker_id}, {"$inc": {"lead_credits": -1}})
    return bid


@api_router.get("/posts/{post_id}/bids", response_model=List[Bid])
async def list_post_bids(post_id: str, request: Request):
    query = {"post_id": post_id}
    if AUTH_MODE != "mock":
        post = await db.posts.find_one({"id": post_id})
        if not post:
            raise HTTPException(404, "Post not found")
        if post["user_id"] != request.state.account["id"]:
            query["worker_id"] = request.state.account["id"]
        else:
            query["worker_id"] = {"$nin": await authentication.hidden_users(request.state.account["id"])}
    docs = await db.bids.find(query).sort("created_at", -1).to_list(200)
    return [Bid(**_clean(d)) for d in docs]


@api_router.get("/users/{user_id}/bids", response_model=List[Bid])
async def list_user_bids(user_id: str):
    docs = await db.bids.find({"worker_id": user_id}).sort("created_at", -1).to_list(200)
    return [Bid(**_clean(d)) for d in docs]


@api_router.post("/bids/{bid_id}/accept", response_model=Bid)
async def accept_bid(bid_id: str, customer_id: str):
    bid = await db.bids.find_one({"id": bid_id})
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    post = await db.posts.find_one({"id": bid["post_id"]})
    if not post or post.get("user_id") != customer_id:
        raise HTTPException(status_code=403, detail="Only the customer who posted this work can hire")
    if bid["worker_id"] in await authentication.hidden_users(customer_id):
        raise HTTPException(403, "This worker is unavailable")
    if post.get("accepted_worker_id") == bid["worker_id"] and bid.get("status") == "accepted":
        return Bid(**_clean(bid))
    if bid.get("status") != "pending":
        raise HTTPException(status_code=409, detail="This offer is no longer available")
    claim = await db.posts.update_one(
        {"id": post["id"], "status": "active"},
        {"$set": {"status": "in_progress", "accepted_worker_id": bid["worker_id"], "assigned_at": now_iso()}},
    )
    if not claim.modified_count:
        raise HTTPException(status_code=409, detail="This job has already been assigned or closed")
    await db.bids.update_one({"id": bid_id}, {"$set": {"status": "accepted"}})
    await db.bids.update_many(
        {"post_id": bid["post_id"], "id": {"$ne": bid_id}},
        {"$set": {"status": "rejected"}},
    )
    await db.posts.update_one(
        {"id": bid["post_id"]},
        {"$set": {"status": "in_progress", "accepted_worker_id": bid["worker_id"], "assigned_at": now_iso()}},
    )
    doc = await db.bids.find_one({"id": bid_id})
    return Bid(**_clean(doc))


@api_router.post("/posts/{post_id}/complete", response_model=WorkPost)
async def complete_post(post_id: str, customer_id: str):
    return await update_job_status(post_id, JobStatusIn(actor_id=customer_id, status="completed"))


# Messages
@api_router.post("/messages", response_model=Message)
async def send_message(payload: SendMessageIn):
    if payload.id:
        existing = await db.messages.find_one({"id": payload.id})
        if existing:
            if (existing.get("from_user_id") != payload.from_user_id or
                    existing.get("to_user_id") != payload.to_user_id or
                    existing.get("post_id") != payload.post_id):
                raise HTTPException(status_code=409, detail="This offline message ID is already in use")
            return Message(**_clean(existing))
    sender = await db.users.find_one({"id": payload.from_user_id})
    if not sender:
        raise HTTPException(status_code=404, detail="Sender not found")
    if not payload.text.strip() and not payload.image_url:
        raise HTTPException(400, "Message is empty")
    if len(payload.text) > 4000:
        raise HTTPException(400, "Message is too long")
    if payload.image_url:
        await authentication.own_upload(payload.image_url, payload.from_user_id, "chat")
    msg = Message(
        id=payload.id or str(uuid.uuid4()),
        post_id=payload.post_id,
        from_user_id=payload.from_user_id,
        to_user_id=payload.to_user_id,
        from_name=sender["name"],
        text=payload.text,
        image_url=payload.image_url,
    )
    await db.messages.insert_one(msg.model_dump())
    return msg


@api_router.post("/posts/{post_id}/status", response_model=WorkPost)
async def update_job_status(post_id: str, payload: JobStatusIn):
    post = await db.posts.find_one({"id": post_id})
    actor = await db.users.find_one({"id": payload.actor_id})
    if not post or not actor:
        raise HTTPException(status_code=404, detail="Job or user not found")
    is_customer = post["user_id"] == payload.actor_id
    is_worker = post.get("accepted_worker_id") == payload.actor_id
    if not (is_customer or is_worker):
        raise HTTPException(status_code=403, detail="Not part of this job")
    allowed = {"work_started", "completed", "cancelled"}
    if payload.status not in allowed:
        raise HTTPException(status_code=400, detail="Invalid job status")
    if payload.status == "work_started" and not is_worker:
        raise HTTPException(status_code=403, detail="Only hired worker can start work")
    if payload.status == "completed" and not is_customer:
        raise HTTPException(status_code=403, detail="Customer must confirm completion")
    current_status = post.get("status")
    if current_status == payload.status:
        return WorkPost(**_clean(post))
    transitions = {
        "work_started": {"in_progress"},
        "completed": {"in_progress", "work_started"},
        "cancelled": {"active", "in_progress", "work_started"},
    }
    if current_status not in transitions[payload.status]:
        raise HTTPException(status_code=409, detail="This job cannot move to the requested status")
    values: dict[str, Any] = {"status": payload.status}
    if payload.status == "work_started": values["started_at"] = now_iso()
    if payload.status == "completed": values["completed_at"] = now_iso()
    if payload.status == "cancelled":
        values.update({"cancelled_at": now_iso(), "cancellation_reason": payload.reason})
    changed = await db.posts.update_one({"id": post_id, "status": current_status}, {"$set": values})
    if not changed.modified_count:
        latest = await db.posts.find_one({"id": post_id})
        if latest and latest.get("status") == payload.status:
            return WorkPost(**_clean(latest))
        raise HTTPException(status_code=409, detail="Job changed. Refresh and try again")
    if payload.status == "completed" and post.get("accepted_worker_id"):
        accepted = await db.bids.find_one({"post_id": post_id, "worker_id": post["accepted_worker_id"], "status": "accepted"})
        earned = int(accepted.get("amount", post.get("price", 0))) if accepted else int(post.get("price", 0))
        await db.users.update_one({"id": post["accepted_worker_id"]}, {"$inc": {"total_earnings": earned, "jobs_completed": 1}})
    doc = await db.posts.find_one({"id": post_id})
    return WorkPost(**_clean(doc))


@api_router.post("/users/{user_id}/favorites", response_model=User)
async def add_favorite(user_id: str, payload: FavoriteIn):
    user = await db.users.find_one({"id": user_id})
    worker = await db.users.find_one({"id": payload.worker_id, "role": "worker"})
    if not user or user.get("role", "customer") != "customer":
        raise HTTPException(status_code=403, detail="Customer profile required")
    if not worker:
        raise HTTPException(status_code=404, detail="Worker not found")
    await db.users.update_one({"id": user_id}, {"$addToSet": {"favorite_workers": payload.worker_id}})
    return User(**_clean(await db.users.find_one({"id": user_id})))


@api_router.delete("/users/{user_id}/favorites/{worker_id}", response_model=User)
async def remove_favorite(user_id: str, worker_id: str):
    await db.users.update_one({"id": user_id}, {"$pull": {"favorite_workers": worker_id}})
    doc = await db.users.find_one({"id": user_id})
    if not doc: raise HTTPException(status_code=404, detail="User not found")
    return User(**_clean(doc))


@api_router.post("/reports", response_model=Report)
async def create_report(payload: ReportIn):
    if payload.reporter_id == payload.reported_user_id:
        raise HTTPException(status_code=400, detail="Cannot report yourself")
    if not payload.reason.strip() or len(payload.reason) > 1000:
        raise HTTPException(400, "Enter a report reason (up to 1000 characters)")
    if not await db.users.find_one({"id": payload.reported_user_id}):
        raise HTTPException(404, "Account not found")
    report = Report(**payload.model_dump())
    await db.reports.insert_one(report.model_dump())
    return report


@api_router.get("/messages", response_model=List[Message])
async def list_messages(post_id: str, user_a: str, user_b: str):
    docs = await db.messages.find({
        "post_id": post_id,
        "$or": [
            {"from_user_id": user_a, "to_user_id": user_b},
            {"from_user_id": user_b, "to_user_id": user_a},
        ],
    }).sort("created_at", 1).to_list(500)
    return [Message(**_clean(d)) for d in docs]


@api_router.get("/conversations")
async def list_conversations(request: Request):
    viewer = request.state.account
    if not viewer:
        raise HTTPException(401, "Please sign in")
    uid = viewer["id"]
    rows = await db.messages.find({"$or": [{"from_user_id": uid}, {"to_user_id": uid}]}).sort("created_at", -1).to_list(None)
    seen, result = set(), []
    for message in rows:
        peer_id = message["to_user_id"] if message["from_user_id"] == uid else message["from_user_id"]
        key = (message["post_id"], peer_id)
        if key in seen:
            continue
        seen.add(key)
        peer = await db.users.find_one({"id": peer_id})
        post = await db.posts.find_one({"id": message["post_id"]})
        if not peer or peer.get("suspended") or await authentication.blocked(uid, peer_id) or not post:
            continue
        if post["user_id"] not in {uid, peer_id}:
            continue
        worker_id = peer_id if post["user_id"] == uid else uid
        if post.get("status") != "active" and post.get("accepted_worker_id") != worker_id:
            continue
        result.append({"post_id": post["id"], "peer_id": peer_id, "peer_name": peer["name"],
                       "category_name": post["category_name"], "last_message": message.get("text") or "Photo",
                       "created_at": message["created_at"]})
        if len(result) >= 100:
            break
    return result


# Reviews
@api_router.post("/reviews", response_model=Review)
async def create_review(payload: CreateReviewIn):
    sender = await db.users.find_one({"id": payload.from_user_id})
    if not sender:
        raise HTTPException(status_code=404, detail="Sender not found")
    if payload.rating < 1 or payload.rating > 5:
        raise HTTPException(status_code=400, detail="Rating must be 1-5")
    post = await db.posts.find_one({"id": payload.post_id}) if payload.post_id else None
    if not post or post.get("user_id") != payload.from_user_id or post.get("accepted_worker_id") != payload.to_user_id:
        raise HTTPException(status_code=403, detail="Only the job customer can review the hired worker")
    if post.get("status") != "completed":
        raise HTTPException(status_code=409, detail="Complete the job before reviewing")
    claimed = await db.posts.update_one({"id": post["id"], "reviewed": {"$ne": True}}, {"$set": {"reviewed": True}})
    if not claimed.modified_count:
        raise HTTPException(status_code=409, detail="You already reviewed this job")
    rev = Review(
        post_id=payload.post_id,
        to_user_id=payload.to_user_id,
        from_user_id=payload.from_user_id,
        from_name=sender["name"],
        rating=payload.rating,
        comment=payload.comment,
    )
    await db.reviews.insert_one(rev.model_dump())
    # Recompute rating
    docs = await db.reviews.find({"to_user_id": payload.to_user_id}).to_list(1000)
    avg = sum(r["rating"] for r in docs) / len(docs) if docs else 0.0
    await db.users.update_one(
        {"id": payload.to_user_id},
        {"$set": {"rating": round(avg, 1), "reviews_count": len(docs)}},
    )
    if payload.post_id:
        await db.posts.update_one(
            {"id": payload.post_id},
            {"$set": {"reviewed": True, "status": "completed"}},
        )
    return rev


@api_router.get("/users/{user_id}/reviews", response_model=List[Review])
async def list_user_reviews(user_id: str):
    docs = await db.reviews.find({"to_user_id": user_id}).sort("created_at", -1).to_list(200)
    return [Review(**_clean(d)) for d in docs]


# ---------- Photo Upload / Portfolio ----------
@api_router.post("/upload")
async def upload_image(user_id: str, file: UploadFile = File(...)):
    if file.content_type not in {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"}:
        raise HTTPException(status_code=400, detail="Only images allowed")
    if not await db.users.find_one({"id": user_id}):
        raise HTTPException(status_code=404, detail="User not found")
    contents = await file.read(8 * 1024 * 1024 + 1)
    if len(contents) > 8 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Max 8 MB")
    size = len(contents)
    if not size:
        raise HTTPException(400, "The image is empty")
    await db.storage_limits.update_one({"_id": user_id}, {"$setOnInsert": {"bytes": 0}}, upsert=True)
    reserved = await db.storage_limits.update_one({"_id": "uploads", "bytes": {"$lte": 320 * 1024 * 1024 - size}}, {"$inc": {"bytes": size}})
    if not reserved.modified_count:
        raise HTTPException(503, "Image storage is full. Contact kaamwala.online@gmail.com")
    personal = await db.storage_limits.update_one({"_id": user_id, "bytes": {"$lte": 24 * 1024 * 1024 - size}}, {"$inc": {"bytes": size}})
    if not personal.modified_count:
        await db.storage_limits.update_one({"_id": "uploads"}, {"$inc": {"bytes": -size}})
        raise HTTPException(413, "Your image storage limit is 24 MB. Contact support for help")
    ext = (file.filename or "img.jpg").rsplit(".", 1)[-1].lower()
    if ext not in {"jpg", "jpeg", "png", "webp", "heic"}:
        ext = "jpg"
    obj_path = f"{APP_NAME}/uploads/{user_id}/{uuid.uuid4()}.{ext}"
    try:
        if STORAGE_MODE == "mongo":
            await db.files.insert_one({"path": obj_path, "owner_id": user_id, "data": contents, "size": size, "content_type": file.content_type})
        else:
            await run_in_threadpool(put_object, obj_path, contents, file.content_type or "image/jpeg")
            await db.files.insert_one({"path": obj_path, "owner_id": user_id, "size": size, "content_type": file.content_type})
    except Exception:
        await db.storage_limits.update_one({"_id": "uploads"}, {"$inc": {"bytes": -size}})
        await db.storage_limits.update_one({"_id": user_id}, {"$inc": {"bytes": -size}})
        raise HTTPException(status_code=503, detail="Image upload failed. Try again")
    return {"path": obj_path, "url": f"/api/files/{obj_path}"}


@api_router.get("/files/{path:path}")
async def download_image(path: str, request: Request):
    if not await authentication.can_read_file(path, request.state.account):
        raise HTTPException(404, "Not found")
    try:
        if STORAGE_MODE == "mongo":
            obj = await db.files.find_one({"path": path})
            if not obj: raise FileNotFoundError(path)
            content, ctype = bytes(obj["data"]), obj["content_type"]
        else:
            content, ctype = await run_in_threadpool(get_object, path)
    except (requests.HTTPError, FileNotFoundError, ValueError):
        raise HTTPException(status_code=404, detail="Not found")
    return Response(content=content, media_type=ctype, headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


class AddPortfolioIn(BaseModel):
    url: str


@api_router.post("/users/{user_id}/portfolio", response_model=User)
async def add_portfolio_photo(user_id: str, payload: AddPortfolioIn):
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.get("role", "customer") != "worker":
        raise HTTPException(status_code=403, detail="Worker profile required")
    await authentication.own_upload(payload.url, user_id, "portfolio")
    await db.users.update_one({"id": user_id}, {"$addToSet": {"portfolio": payload.url}})
    doc = await db.users.find_one({"id": user_id})
    return User(**_clean(doc))


@api_router.delete("/users/{user_id}/portfolio", response_model=User)
async def remove_portfolio_photo(user_id: str, url: str):
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.get("role", "customer") != "worker":
        raise HTTPException(status_code=403, detail="Worker profile required")
    await db.users.update_one({"id": user_id}, {"$pull": {"portfolio": url}})
    doc = await db.users.find_one({"id": user_id})
    return User(**_clean(doc))


# ---------- Premium (mock) ----------
class PremiumPlanIn(BaseModel):
    months: int = 1  # 1 or 3 or 12


@api_router.post("/users/{user_id}/premium", response_model=User)
async def upgrade_premium(user_id: str, payload: PremiumPlanIn):
    if AUTH_MODE != "mock":
        raise HTTPException(503, "Premium purchases are not available yet")
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.get("role", "customer") != "worker":
        raise HTTPException(status_code=403, detail="Premium is for workers only")
    now = datetime.now(timezone.utc)
    current = user.get("premium_until")
    base = now
    if current:
        try:
            existing = datetime.fromisoformat(current.replace("Z", "+00:00"))
            if existing > now:
                base = existing
        except Exception:
            pass
    until = base + timedelta(days=30 * max(1, payload.months))
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"is_premium": True, "premium_until": until.isoformat()}},
    )
    doc = await db.users.find_one({"id": user_id})
    return User(**_clean(doc))


@api_router.delete("/users/{user_id}/premium", response_model=User)
async def cancel_premium(user_id: str):
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.get("role", "customer") != "worker":
        raise HTTPException(status_code=403, detail="Premium is for workers only")
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"is_premium": False, "premium_until": None}},
    )
    doc = await db.users.find_one({"id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="User not found")
    return User(**_clean(doc))


# ---------- Verification ----------
class VerifyIn(BaseModel):
    doc_url: str  # url from /api/upload


@api_router.post("/users/{user_id}/verify", response_model=User)
async def submit_verification(user_id: str, payload: VerifyIn):
    await authentication.own_upload(payload.doc_url, user_id, "verification")
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.get("role", "customer") != "worker":
        raise HTTPException(status_code=403, detail="Worker profile required")
    await db.users.update_one(
        {"id": user_id},
        {
            "$set": {"verification_status": "pending"},
            "$push": {"verification_docs": payload.doc_url},
        },
    )
    doc = await db.users.find_one({"id": user_id})
    return User(**_clean(doc))


@api_router.post("/users/{user_id}/verify/approve", response_model=User)
async def approve_verification(user_id: str, admin_id: Optional[str] = None):
    """Approve a user's verification. Requires admin_id of an admin user."""
    if not admin_id:
        raise HTTPException(status_code=403, detail="Admin access required")
    admin = await db.users.find_one({"id": admin_id})
    if not admin or not admin.get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin access required")
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    await db.users.update_one(
        {"id": user_id}, {"$set": {"verification_status": "verified"}}
    )
    doc = await db.users.find_one({"id": user_id})
    return User(**_clean(doc))


@api_router.post("/users/{user_id}/verify/reject", response_model=User)
async def reject_verification(user_id: str, admin_id: str):
    """Reject a user's verification. Admin-only."""
    admin = await db.users.find_one({"id": admin_id})
    if not admin or not admin.get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin access required")
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    await db.users.update_one(
        {"id": user_id}, {"$set": {"verification_status": "rejected"}}
    )
    doc = await db.users.find_one({"id": user_id})
    return User(**_clean(doc))


@api_router.get("/admin/verifications", response_model=List[User])
async def list_pending_verifications(admin_id: str, status: str = "pending"):
    """Admin-only: list users by verification status."""
    admin = await db.users.find_one({"id": admin_id})
    if not admin or not admin.get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin access required")
    docs = await db.users.find({"verification_status": status}).sort("created_at", -1).to_list(200)
    return [User(**_clean(d)) for d in docs]


# Seed sample data
@api_router.post("/seed")
async def seed():
    if os.environ.get("ENABLE_DEMO_SEED", "false").lower() != "true":
        raise HTTPException(status_code=404, detail="Not found")
    # Ensure the admin user exists / is flagged as admin every run (idempotent)
    admin_phone = "9000000001"
    admin_doc = await db.users.find_one({"phone": admin_phone})
    if not admin_doc:
        admin_user = User(name="KaamWala Admin", phone=admin_phone, is_admin=True)
        await db.users.insert_one(admin_user.model_dump())
    else:
        await db.users.update_one({"phone": admin_phone}, {"$set": {"is_admin": True, "name": "KaamWala Admin"}})

    if await db.posts.count_documents({}) > 0:
        return {"message": "already seeded"}

    sample_users = [
        {"name": "Rohit Sharma", "phone": "9876500001", "city": "Rohtak", "role": "customer"},
        {"name": "Arjun Verma", "phone": "9876500002", "city": "Rohtak", "role": "customer"},
        {"name": "Suresh Kumar", "phone": "9876500003", "city": "Rohtak", "role": "worker", "services": ["plumber"], "experience_years": 5, "rating": 4.5, "reviews_count": 12},
        {"name": "Ramesh Singh", "phone": "9876500004", "city": "Rohtak", "role": "worker", "services": ["electrician"], "experience_years": 8, "rating": 4.8, "reviews_count": 20, "verification_status": "pending", "verification_docs": ["/api/files/kaamwala/uploads/sample-aadhaar.jpg"]},
        {"name": "Vikas Yadav", "phone": "9876500005", "city": "Delhi", "role": "worker", "services": ["carpenter"], "experience_years": 6, "rating": 4.3, "reviews_count": 9, "verification_status": "pending", "verification_docs": ["/api/files/kaamwala/uploads/sample-cert.jpg"]},
    ]
    created = []
    for u in sample_users:
        user = User(**u)
        await db.users.insert_one(user.model_dump())
        created.append(user)

    # Approximate coordinates (Rohtak center + slight jitter)
    rohtak_lat, rohtak_lng = 28.8955, 76.6066
    posts_data = [
        (created[0], "plumber", "Fix wc & shower", 500, rohtak_lat + 0.005, rohtak_lng + 0.010),
        (created[1], "painter", "Paint 2BHK walls, white color", 500, rohtak_lat - 0.010, rohtak_lng + 0.005),
        (created[0], "electrician", "Install new ceiling fan and wiring", 700, rohtak_lat + 0.020, rohtak_lng - 0.008),
        (created[1], "carpenter", "Fix bed and wardrobe", 1000, rohtak_lat - 0.015, rohtak_lng - 0.012),
    ]
    for user, cat_id, desc, price, lat, lng in posts_data:
        cat = next(c for c in CATEGORIES if c["id"] == cat_id)
        post = WorkPost(
            user_id=user.id,
            user_name=user.name,
            category_id=cat_id,
            category_name=cat["name"],
            description=desc,
            price=price,
            phone=user.phone,
            address=Address(city="Rohtak", state="Haryana", area="Model Town"),
            lat=lat, lng=lng,
        )
        await db.posts.insert_one(post.model_dump())

    return {"message": "seeded", "users": len(created), "posts": len(posts_data), "admin_phone": admin_phone}


register_moderation(api_router, db)
register_services(api_router, db, authentication, CATEGORIES)
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=False,
    allow_origins=[o.strip() for o in os.environ.get("CORS_ORIGINS", "http://127.0.0.1:8767,http://localhost:8767").split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
