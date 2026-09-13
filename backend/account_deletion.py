"""Remove account data together; MongoDB transactions prevent partial deletion."""
async def remove_account(db, uid, session=None):
    options = {"session": session} if session else {}
    posts = await db.posts.find({"user_id": uid}, {"id": 1}, **options).to_list(None)
    post_ids = [p["id"] for p in posts]
    reviews = await db.reviews.find({"from_user_id": uid}, {"to_user_id": 1}, **options).to_list(None)
    targets = {r["to_user_id"] for r in reviews} - {uid}
    await db.messages.delete_many({"$or": [{"from_user_id": uid}, {"to_user_id": uid}, {"post_id": {"$in": post_ids}}]}, **options)
    await db.bids.delete_many({"$or": [{"worker_id": uid}, {"post_id": {"$in": post_ids}}]}, **options)
    await db.reviews.delete_many({"$or": [{"from_user_id": uid}, {"to_user_id": uid}, {"post_id": {"$in": post_ids}}]}, **options)
    await db.reports.delete_many({"$or": [{"reporter_id": uid}, {"reported_user_id": uid}, {"post_id": {"$in": post_ids}}]}, **options)
    await db.blocks.delete_many({"$or": [{"user_id": uid}, {"blocked_id": uid}]}, **options)
    await db.service_listings.delete_many({"user_id": uid}, **options)
    await db.posts.delete_many({"user_id": uid}, **options)
    await db.posts.update_many({"accepted_worker_id": uid, "status": {"$in": ["in_progress", "work_started"]}},
        {"$set": {"status": "cancelled", "cancellation_reason": "Worker account deleted"}}, **options)
    await db.posts.update_many({"accepted_worker_id": uid}, {"$set": {"accepted_worker_id": None}}, **options)
    usage = await db.storage_limits.find_one({"_id": uid}, **options)
    if usage:
        await db.storage_limits.update_one({"_id": "uploads"}, {"$inc": {"bytes": -usage.get("bytes", 0)}}, **options)
        await db.storage_limits.delete_one({"_id": uid}, **options)
    for collection in ["files", "credentials", "sessions"]:
        await db[collection].delete_many({"owner_id" if collection == "files" else "user_id": uid}, **options)
    await db.users.update_many({"favorite_workers": uid}, {"$pull": {"favorite_workers": uid}}, **options)
    for target in targets:
        remaining = await db.reviews.find({"to_user_id": target}, {"rating": 1}, **options).to_list(None)
        average = round(sum(r["rating"] for r in remaining) / len(remaining), 1) if remaining else 0
        await db.users.update_one({"id": target}, {"$set": {"rating": average, "reviews_count": len(remaining)}}, **options)
    await db.users.delete_one({"id": uid}, **options)
