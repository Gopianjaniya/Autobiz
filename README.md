# AutoBiz (FlowMind AI) — Business Automation Platform

AutoBiz is a multi-tenant MERN business automation, storefront lead capture, department routing, and staff operations platform powered by Google Gemini AI.

## Setup

### 1. Backend Environment (`backend/.env`)
Copy `backend/.env.example` to `backend/.env`:

```bash
cp backend/.env.example backend/.env
```

The example file already contains dev-safe defaults (`NODE_ENV=development`, local MongoDB, `FRONTEND_URL=http://localhost:5173`, `SERVER_BASE_URL=http://localhost:5000`, `TZ=Asia/Kolkata`, email simulated via `mock_user`). In production (Render/Railway/VPS) override these with real values as listed in `GO_LIVE_PLAN.md` section 3.

### 2. Get a Google Gemini API Key
1. Visit **Google AI Studio**: https://aistudio.google.com/apikey
2. Sign in with your Google account and click **Create API key**.
3. Set these variables in `backend/.env`:

```env
AI_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
AI_DAILY_LIMIT_PER_WORKSPACE=50
```

> **Automatic Safe Fallback:** If `GEMINI_API_KEY` is left empty, invalid, rate-limited (`429`), or slow (`> 8s`), AutoBiz automatically falls back to deterministic keyword/rule behavior without blocking or crashing.

### 3. Cloudinary Product & Story Images (Optional)
1. Create a free account at https://cloudinary.com and open **Programmable Media -> Dashboard**.
2. Copy your **Cloud Name**, **API Key**, and **API Secret** into `backend/.env`:

```env
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

> **Fallback Behavior:** If Cloudinary is not configured, you can still add products using an external `imageUrl` JSON field, and auto-story images fall back to the server URL cleanly.

### 4. Install, Seed & Run
```bash
# Backend
cd backend
npm install
npm run seed
npm run dev

# Frontend (new terminal)
cd frontend
npm install
npm run dev
```

### 5. Run Tests
```bash
# Unit & integration tests (no live Gemini or Cloudinary keys required; HTTP/Cloudinary mocked)
node --test backend/tests/unit/aiIntegration.test.js backend/tests/integration/ownerEmployeeScoping.test.js backend/tests/integration/productCloudinary.test.js
```
