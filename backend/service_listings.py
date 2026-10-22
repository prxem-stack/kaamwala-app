"""Worker-owned service listings, separate from customer job requests."""
from datetime import datetime, timezone
from uuid import uuid4
from typing import Optional
from fastapi import HTTPException, Request
from pydantic import BaseModel, Field

class ServiceIn(BaseModel):
    id: Optional[str] = None
    category_id: str
    description: str = Field(min_length=10, max_length=2000)
    rate: int = Field(gt=0, le=1000000)
    city: str = Field(min_length=2, max_length=80)
    area: str = Field(min_length=2, max_length=100)
    photos: list[str] = Field(default_factory=list, max_length=3)

def register_services(router, db, auth, categories):
    @router.post('/services')
    async def create_service(payload: ServiceIn, request: Request):
        user = request.state.account
        if not user or user.get('role') != 'worker':
            raise HTTPException(403, 'Only workers can post services')
        if payload.id:
            existing = await db.service_listings.find_one({'id': payload.id})
            if existing:
                if existing.get('user_id') != user['id']:
                    raise HTTPException(409, 'This offline service ID is already in use')
                existing.pop('_id', None)
                return existing
        category = next((c for c in categories if c['id'] == payload.category_id), None)
        if not category or len(payload.description.strip()) < 10 or len(payload.city.strip()) < 2 or len(payload.area.strip()) < 2:
            raise HTTPException(400, 'Choose a category and enter service details, city and area')
        for photo in payload.photos:
            await auth.own_upload(photo, user['id'], 'service')
        doc = dict(id=payload.id or str(uuid4()), user_id=user['id'], category_name=category['name'], **payload.model_dump(exclude={'id'}))
        doc.update(description=payload.description.strip(), city=payload.city.strip(), area=payload.area.strip(), created_at=datetime.now(timezone.utc).isoformat())
        await db.service_listings.insert_one(doc.copy())
        return doc

    @router.get('/services')
    async def list_services(request: Request, mine: bool = False):
        user = request.state.account
        if not user: raise HTTPException(401, 'Please sign in')
        hidden = await auth.hidden_users(user['id'])
        query = {'user_id': user['id']} if mine else {'user_id': {'$nin': hidden}}
        rows = await db.service_listings.find(query).sort('created_at', -1).to_list(100)
        result = []
        for row in rows:
            owner = await db.users.find_one({'id': row['user_id']})
            if not owner or owner.get('suspended'): continue
            row.pop('_id', None)
            row.update(user_name=owner['name'], rating=owner.get('rating', 0), reviews_count=owner.get('reviews_count', 0))
            result.append(row)
        return result

    @router.delete('/services/{service_id}')
    async def delete_service(service_id: str, request: Request):
        user = request.state.account
        if not user: raise HTTPException(401, 'Please sign in')
        result = await db.service_listings.delete_one({'id': service_id, 'user_id': user['id']})
        if not result.deleted_count: raise HTTPException(404, 'Your service post was not found')
        return {'deleted': True}
