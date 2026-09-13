"""Account blocking and authenticated, auditable report review."""
from datetime import datetime, timezone
from typing import Literal
from fastapi import HTTPException, Request
from pydantic import BaseModel, Field


class Decision(BaseModel):
    action: Literal["dismiss", "suspend", "remove_post"]
    note: str = Field(min_length=5, max_length=1000)


def register_moderation(router, db):
    @router.get("/users/{user_id}/blocks")
    async def list_blocks(user_id: str):
        rows = await db.blocks.find({"user_id": user_id}, {"_id": 0}).to_list(500)
        for row in rows:
            peer = await db.users.find_one({"id": row["blocked_id"]})
            row["name"] = peer.get("name", "Deleted account") if peer else "Deleted account"
        return rows

    @router.put("/users/{user_id}/blocks/{blocked_id}")
    async def block(user_id: str, blocked_id: str):
        if user_id == blocked_id:
            raise HTTPException(400, "You cannot block yourself")
        if not await db.users.find_one({"id": blocked_id}):
            raise HTTPException(404, "Account not found")
        await db.blocks.update_one({"_id": user_id + ":" + blocked_id}, {"$set": {
            "user_id": user_id, "blocked_id": blocked_id}}, upsert=True)
        return {"blocked": True}

    @router.delete("/users/{user_id}/blocks/{blocked_id}")
    async def unblock(user_id: str, blocked_id: str):
        await db.blocks.delete_one({"user_id": user_id, "blocked_id": blocked_id})
        return {"blocked": False}

    @router.get("/admin/reports")
    async def reports():
        rows = await db.reports.find({"status": "open"}, {"_id": 0}).sort("created_at", 1).to_list(50)
        for row in rows:
            target = await db.users.find_one({"id": row["reported_user_id"]}, {"_id": 0, "name": 1, "portfolio": 1})
            row["account"] = target
            row["post"] = await db.posts.find_one({"id": row.get("post_id")}, {"_id": 0, "description": 1, "photos": 1})
            row["messages"] = await db.messages.find({"post_id": row.get("post_id"), "$or": [
                {"from_user_id": row["reporter_id"], "to_user_id": row["reported_user_id"]},
                {"from_user_id": row["reported_user_id"], "to_user_id": row["reporter_id"]}]},
                {"_id": 0}).sort("created_at", -1).to_list(20)
        return rows

    @router.post("/admin/reports/{report_id}/decision")
    async def decide(report_id: str, payload: Decision, request: Request):
        report = await db.reports.find_one({"id": report_id})
        if not report:
            raise HTTPException(404, "Report not found")
        if report.get("status") != "open":
            raise HTTPException(409, "This report was already reviewed")
        target = await db.users.find_one({"id": report["reported_user_id"]})
        if payload.action == "suspend":
            if not target or target.get("is_admin"):
                raise HTTPException(400, "This account cannot be suspended here")
            await db.users.update_one({"id": target["id"]}, {"$set": {"suspended": True}})
            await db.sessions.delete_many({"user_id": target["id"]})
        if payload.action == "remove_post":
            post = await db.posts.find_one({"id": report.get("post_id")})
            if not post or post["user_id"] != report["reported_user_id"]:
                raise HTTPException(400, "Report does not identify this user's job post")
            await db.posts.update_one({"id": post["id"]}, {"$set": {"moderation_hidden": True,
                "status": "cancelled", "cancellation_reason": "Removed following a safety review"}})
        # Close only after the chosen action succeeds. Actions are idempotent on retry.
        result = await db.reports.update_one({"id": report_id, "status": "open"}, {"$set": {
            "status": "reviewed", "decision": payload.action, "review_note": payload.note,
            "reviewed_by": request.state.account["id"],
            "reviewed_at": datetime.now(timezone.utc).isoformat()}})
        if not result.modified_count:
            raise HTTPException(409, "Another review already closed this report")
        return {"reviewed": True}
