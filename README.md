# KaamWala

Customer and worker marketplace with an Expo mobile client and FastAPI backend.

Support: kaamwala.online@gmail.com

## Backend deployment

Python 3.12.14, root directory `backend`. Install `requirements-production.txt` and start `uvicorn server:app --host 0.0.0.0 --port $PORT`.

Set APP_ENV=production, AUTH_MODE=password, USE_MOCK_DB=false, STORAGE_MODE=mongo, DB_NAME=kaamwala and MONGO_HOST, MONGO_USERNAME, MONGO_PASSWORD in the hosting dashboard. Alternatively, set MONGO_URL. Passwords and connection secrets must never be committed. Password characters are URL-encoded by the server. Use a MongoDB user restricted to readWrite in kaamwala and allow only the hosting outbound network. Health check: /api/health.

Privacy, terms and deletion pages: /privacy, /terms, /delete-account. Phone identifiers are not SMS verified. Payments and premium purchases are disabled. Production AdMob banner, interstitial and rewarded ads are enabled; rewarded ads can unlock a temporary ad-free period.

## Validation

Run backend/tests/password_security.py and backend/tests/neon_regression.py using the backend environment; tests start isolated test servers. Run TypeScript checking and Expo export from frontend. Native signing, real device checks, live database persistence and store publication must be separately verified before release.
