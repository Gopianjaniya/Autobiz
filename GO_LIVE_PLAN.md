# AutoBiz — Production Go-Live Plan & Mistake Prevention Checklist

Ye document **AutoBiz** project (`backend/` + `frontend/`) ko local development se **production (live)** le jaane ka complete step-by-step plan hai. Isme exact code changes, environment variables, deployment steps, aur wo saari jagah jahan galti ho sakti hai cover ki gayi hain.

---

## 1. Current Project Stack & Live Architecture

- **Frontend (`frontend/`)**: React 18 + Vite 6 + React Router (`createBrowserRouter`) + Socket.IO client -> Deploy on **Vercel** ya **Netlify** (Static SPA).
- **Backend (`backend/`)**: Node.js (ESM) + Express + Socket.IO + `node-cron` + `sharp` + `ffmpeg-static` -> Deploy on **Render**, **Railway**, ya **VPS (Ubuntu + Nginx + PM2)**.
- **Database**: **MongoDB Atlas** (Production managed MongoDB).
- **Media Storage**: **Cloudinary** (Product images, Auto-Story JPG, Auto-Reel MP4).
- **AI**: **Google Gemini API** (`AI_PROVIDER=gemini`).
- **Email**: **Resend API** (`RESEND_API_KEY`) ya real **SMTP** (Brevo / AWS SES / Mailgun).
- **Messaging / Social**: **Meta Graph API** (Instagram Stories/Reels/Auto-DM) & **WhatsApp Cloud API**.

> **Important Architecture Note:** Abhi backend me `workflowQueue` (`backend/src/queues/workflow.queue.js`) in-memory hai (`REDIS_URL` abhi code me use nahi ho raha), `autoStoryService` (`backend/src/modules/autostory/autoStory.service.js`) `node-cron` se in-process chalta hai, aur Socket.IO (`backend/src/sockets/socketServer.js`) single-instance hai. Isliye **production me backend ko sirf 1 always-on instance par chalayein** (multiple replicas mat chalayein warna hourly AutoStory duplicate chalega aur Socket events drop honge).

---

## 2. Code Changes Jo Live Karne Se Pehle Zaroori Hain

Live deploy karne se pehle ye verified code fixes karna zaroori hai:

### Change 1: `trust proxy` enable karein (`backend/src/app.js`)

- **Problem:** `backend/src/app.js` me global `rateLimiter` (`express-rate-limit`) `/api` par laga hai, lekin `app.set('trust proxy', 1)` set nahi hai. Render, Railway, Cloudflare, ya Nginx ke peeche `express-rate-limit` `X-Forwarded-For` header ki wajah se validation error de sakta hai ya sabhi users ko ek hi proxy IP maankar block kar sakta hai.
- **Fix (`backend/src/app.js`):** `const app = express();` ke turant baad add karein:
  ```js
  app.set('trust proxy', 1);
  ```

### Change 2: Story Image Static URL Mismatch fix karein (`backend/src/modules/store/store.service.js` vs `backend/src/app.js`)

- **Problem:**
  - `backend/src/app.js` (line 31) me static route `/api/v1/store/assets` ko `STORY_ASSETS_DIR` (`backend/uploads/stories`) par mount kiya gaya hai.
  - `backend/src/modules/store/store.service.js` (line 186, 206) me story JPG file `STORY_ASSETS_DIR/<workspaceId>/<productId>.jpg` par save hoti hai, lekin `absoluteUrl` me `/api/v1/store/assets/stories/<workspaceId>/<productId>.jpg` return ho raha hai (extra `/stories/` folder ki wajah se local fallback URL **404** dega!).
  - Reels (`line 231, 249`) `STORY_ASSETS_DIR/reels/...` aur `/api/v1/store/assets/reels/...` use karte hain jo sahi match karta hai.
- **Fix:** Ya to `store.service.js` line 206 me `/stories/` hatayein (`/api/v1/store/assets/${workspace._id.toString()}/${product._id}.jpg`), ya `stories` subfolder me save karein taaki path aur URL 100% match karein.

### Change 3: Multiple Production Origins ke liye CORS update (`backend/src/config/cors.js`)

- **Problem:** `backend/src/config/cors.js` me `env.CORS_ORIGIN` single string hai, aur localhost/LAN IP (`192.168.29.29:5173`) hardcoded hain. Agar aapki site `https://yourdomain.com` aur `https://www.yourdomain.com` dono par khulegi, to single string CORS ek domain ko block kar degi (aur Socket.IO bhi fail hoga kyunki `socketServer.js` yahi `corsOptions` use karta hai).
- **Fix:** `env.CORS_ORIGIN` ko comma-separated list ki tarah parse karein:
  ```js
  const envOrigins = (env.CORS_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  ```
  Aur production me `localhost` / `192.168.*` origins ko sirf non-production (`env.NODE_ENV !== 'production'`) ke liye allow karein.

### Change 4: Demo Social Login button remove/disable karein (`frontend/src/features/auth/pages/RegisterPage.jsx`)

- **Problem:** `frontend/src/features/auth/pages/RegisterPage.jsx` (lines 37–49) me `handleSocialAuth` client-side fake token (`demo_token_...`) set karke `/onboarding` par bhej deta hai. Live site par koi user social button dabayega to har backend API call `401 Unauthorized` se fail hogi.
- **Fix:** Production me Google/Social auth buttons ko hide karein jab tak real OAuth implement na ho, ya clearly "Coming Soon" mark karein.

### Change 5: Frontend SPA Rewrite Config add karein (Vercel / Netlify / Nginx)

- **Problem:** `frontend/src/app/router.jsx` `createBrowserRouter` use karta hai. Live static host par agar koi user `/store/my-shop`, `/login`, ya `/employee/join?token=...` ko direct open ya refresh karega, to server **404 Not Found** dega.
- **Fix:**
  - **Vercel:** `frontend/vercel.json` banayein:
    ```json
    {
      "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
    }
    ```
  - **Netlify:** `frontend/public/_redirects` banayein:
    ```text
    /* /index.html 200
    ```
  - **Nginx:** `try_files $uri $uri/ /index.html;` add karein.

### Change 6: AutoStory Cron Timezone fix (`backend/src/modules/autostory/autoStory.service.js`)

- **Problem:** `autoStory.service.js` (line 470) `new Date().getHours()` use karta hai. Cloud servers (Render/Railway/AWS) **UTC** timezone par chalte hain, jabki Indian shops `postHour` **IST (UTC+5:30)** ke hisab se expect karti hain (e.g. `10` = 10 AM IST, jo UTC me 4:30 AM hota hai).
- **Fix:** Ya to server env `TZ=Asia/Kolkata` set karein, ya code me `Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false })` use karein.

### Change 7: Database Indexes Script complete karein (`backend/scripts/createIndexes.js`)

- **Problem:** `backend/src/config/database.js` (line 78) me `autoIndex: env.NODE_ENV !== 'production'` hai. Yani production me Mongoose khud indexes nahi banayega. Lekin `backend/scripts/createIndexes.js` abhi sirf `User`, `Workspace`, `Workflow`, `Execution` ke indexes banata hai — `Product`, `Enquiry`, `Membership`, `AutoStoryLog`, `Notification`, `Invitation` etc. missing hain.
- **Fix:** Sabhi Mongoose models ko `createIndexes.js` me import karke `.createIndexes()` run karein deploy se pehle.

### Change 8: Meta & WhatsApp Webhook Signature Verification (Security Recommended)

- **Problem:** `backend/src/modules/webhooks/webhook.controller.js` aur `whatsapp.controller.js` GET verification to karte hain, lekin incoming `POST` webhooks par Meta ka `X-Hub-Signature-256` HMAC (`META_APP_SECRET`) verify karna chahiye taaki koi fake webhook payload na bhej sake.

### Change 9: Repo Hygiene (`.gitignore` & unused files)

- Root me `frontend.zip` (~33 MB) pada hai — isko git repo me push na karein (delete ya `.gitignore` me daalein).
- `backend/.jwt` file exist karti hai aur `.gitignore` me nahi hai — isko delete karein aur `.gitignore` me `.jwt` add karein.
- `backend/.env` aur `frontend/.env` ko **kabhi git me commit na karein** (`.gitignore` me already `.env` hai, `git status` se verify zaroor karein).

---

## 3. Environment Variables Setup (Local vs Production)

> **CRITICAL SECURITY WARNING:** Aapke current local `backend/.env` me `GEMINI_API_KEY` aur `CLOUDINARY_*` keys likhi hui hain, aur `OPENAI_API_KEY` line 9 & 21 par duplicate hai. Live jaane se pehle **purani keys rotate/regenerate** karein (agar kisi ke saath code share hua hai) aur hosting dashboard me fresh keys daalein.

### A. Backend Production Environment Variables (`backend`)

| Variable                               | Kya Set Karein (Production)                                                             | Notes / Warning                                                                                         |
| -------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                             | `production`                                                                            | Must be `production`                                                                                    |
| `PORT`                                 | `5000` (ya host auto-inject karega)                                                     | Render/Railway khud `PORT` dete hain                                                                    |
| `MONGODB_URI`                          | `mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/AutoBiz?retryWrites=true&w=majority` | Local `localhost:27017` bilkul na chhodein                                                              |
| `JWT_SECRET`                           | Random 64+ char secret                                                                  | `super-secret-jwt-token-key...` jaisa weak secret change karein                                         |
| `JWT_EXPIRES_IN`                       | `7d`                                                                                    | Standard session lifetime                                                                               |
| `ENCRYPTION_KEY`                       | Exact **64 hex characters** (32 bytes)                                                  | **Ek baar set karke kabhi change na karein!** Warna saved Meta tokens decrypt nahi honge                |
| `CORS_ORIGIN`                          | `https://yourdomain.com,https://www.yourdomain.com`                                     | Trailing slash `/` mat lagayein                                                                         |
| `FRONTEND_URL`                         | `https://yourdomain.com`                                                                | **Zaroori!** Varna `env.js` default `https://autobiz.ai` emails & Instagram Auto-DM me chala jayega     |
| `SERVER_BASE_URL`                      | `https://api.yourdomain.com` (ya Render URL)                                            | Story/Reel fallback URLs ke liye; `localhost` fallback se bachata hai                                   |
| `AI_PROVIDER`                          | `gemini`                                                                                |                                                                                                         |
| `GEMINI_API_KEY`                       | Fresh Google AI Studio API Key                                                          | Quota & billing check karein                                                                            |
| `GEMINI_MODEL`                         | `gemini-2.5-flash`                                                                      | Note: `env.js` fallback `gemini-3.1-flash-lite-preview` hai, isliye explicit set karein                 |
| `AI_DAILY_LIMIT_PER_WORKSPACE`         | `50` (ya plan ke hisab se)                                                              |                                                                                                         |
| `CLOUDINARY_CLOUD_NAME`                | Your Cloudinary cloud name                                                              | Ephemeral disk par files udne se bachane ke liye **highly recommended**                                 |
| `CLOUDINARY_API_KEY`                   | Your Cloudinary API key                                                                 |                                                                                                         |
| `CLOUDINARY_API_SECRET`                | Your Cloudinary API secret                                                              |                                                                                                         |
| `RESEND_API_KEY`                       | `re_...` (verified domain ke saath)                                                     | Agar empty hoga aur `SMTP_USER=mock_user` raha to emails **sirf simulate hongi**, asli me nahi jayengi! |
| `FROM_EMAIL`                           | `noreply@yourdomain.com`                                                                | Resend/SMTP verified sender domain hona chahiye                                                         |
| `SMTP_HOST` / `PORT` / `USER` / `PASS` | Real SMTP creds (agar Resend use nahi kar rahe)                                         | `smtp.mailtrap.io` / `mock_user` production me hata dein                                                |
| `META_WEBHOOK_VERIFY_TOKEN`            | Custom strong random string                                                             | Meta App Dashboard me same token daalein                                                                |
| `META_APP_SECRET`                      | Meta App Secret                                                                         | Signature verification ke liye                                                                          |
| `WHATSAPP_TOKEN`                       | Permanent System User Token (Meta)                                                      | Temporary 24-hour token mat use karein!                                                                 |
| `WHATSAPP_PHONE_NUMBER_ID`             | Meta WhatsApp Business Phone Number ID                                                  |                                                                                                         |
| `WHATSAPP_VERIFY_TOKEN`                | Custom strong random string                                                             | Meta WhatsApp Webhook me same daalein                                                                   |
| `TZ`                                   | `Asia/Kolkata`                                                                          | Taaki `node-cron` `postHour` IST me chale                                                               |

_(Note: `REDIS_URL` abhi codebase me active queue ke liye use nahi ho raha, isliye jab tak BullMQ add na karein tab tak Redis server khareedne ki zaroorat nahi hai.)_

### B. Frontend Production Environment Variables (`frontend`)

| Variable              | Kya Set Karein (Production)         | Notes                                                                                           |
| --------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL`   | `https://api.yourdomain.com/api/v1` | `192.168.29.29` hata dein; `useWhatsAppSocket.js` isi ka `.origin` Socket ke liye use karta hai |
| `VITE_SOCKET_URL`     | `https://api.yourdomain.com`        | Base backend URL (bina `/api/v1`)                                                               |
| `VITE_PUBLIC_APP_URL` | `https://yourdomain.com`            | Customer-facing storefront links / QR ke liye                                                   |

---

## 4. Step-by-Step Live Deployment Guide (Kaise Karein)

### Step 1: Pre-Deploy Code & Repo Cleanup

1. Section 2 wale code fixes apply karein (`app.js`, `store.service.js`, `cors.js`, `RegisterPage.jsx`, `vercel.json`/`_redirects`, `createIndexes.js`).
2. `d:\Autobiz\frontend.zip` aur `d:\Autobiz\backend\.jwt` ko repo se delete karein.
3. Check karein `git status` me koi `.env` file tracked na ho.
4. `backend` tests & `frontend` production build locally verify karein:
   ```powershell
   cd d:\Autobiz\backend
   npm test
   cd d:\Autobiz\frontend
   npm run build
   ```
5. Clean code GitHub private repository me push karein.

### Step 2: MongoDB Atlas Setup

1. [MongoDB Atlas](https://www.mongodb.com/atlas) par free/dedicated cluster banayein (Mumbai `ap-south-1` region choose karein fast India latency ke liye).
2. **Database Access**: Ek strong username/password user banayein (special chars URL-encode karein).
3. **Network Access**: PaaS hosts (Render/Railway) ki dynamic IPs ke liye `0.0.0.0/0` allow karein (ya static outbound IP whitelist karein).
4. Connection string copy karein (database name `/AutoBiz` include karein).
5. Local machine ya CI se ek baar production URI par indexes banayein:
   ```powershell
   # MONGODB_URI set karke
   node backend/scripts/createIndexes.js
   ```
   > **Warning:** `npm run seed` production database par **bilkul mat chalayein** (warna demo/test data live DB me chala jayega).

### Step 3: Third-Party Services Verify Karein

1. **Cloudinary**: Account keys ready rakhein; production folder `autobiz/stories` & products me uploads test karein.
2. **Email (Resend / Brevo)**: Apna domain DNS (SPF/DKIM) verify karein aur `FROM_EMAIL` set karein, warna invite & reset emails spam me jayengi ya fail hongi.
3. **Google Gemini**: Production key generate karein aur AI Studio quota check karein.

### Step 4: Backend Deploy Karein (Recommended: Railway / Render Paid Always-On / Ubuntu VPS)

1. **Platform Choice:**
   - **Avoid Render Free Tier** agar aapko 24-hour AutoStory cron (`node-cron`) aur real-time WhatsApp Socket.IO reliably chahiye, kyunki Render Free Tier **15 min inactivity par sleep** ho jata hai.
   - **Recommended:** Railway (Starter/Hobby), Render Starter (\$7/mo always-on), ya DigitalOcean/Hetzner Ubuntu VPS (PM2 + Nginx + Certbot SSL).
2. **Build & Start Settings:**
   - **Root Directory:** `backend`
   - **Build Command:** `npm ci` (Linux par native `sharp` aur `ffmpeg-static` binaries install honge — Windows ka `node_modules` kabhi upload na karein!)
   - **Start Command:** `npm start` (`node src/server.js`)
   - **Health Check Path:** `/api/v1/health`
3. **Font Check (Reels & Story Images):**
   - `storyImage.generator.js` aur `reelVideo.generator.js` `sharp` ke through SVG text render karte hain. Agar aap Docker/custom Linux VPS use kar rahe hain, to system fonts install karein:
     ```bash
     sudo apt-get update && sudo apt-get install -y fontconfig fonts-dejavu-core
     ```
     Warna Linux par generated story/reel images me text boxes (`□□□`) ban sakte hain!
4. Section 3A ke saare env vars backend service me daalein aur deploy karein.
5. Verify karein: `https://<backend-domain>/api/v1/health` par `{"status":"healthy","database":"connected"}` aana chahiye.

### Step 5: Frontend Deploy Karein (Vercel / Netlify)

1. **Root Directory:** `frontend`
2. **Framework Preset:** Vite
3. **Build Command:** `npm run build`
4. **Output Directory:** `dist`
5. Section 3B ke `VITE_*` env vars daalein (`https://...` ke saath).
6. **Important:** Agar baad me kabhi `VITE_*` env var change karein, to **redeploy (rebuild) zaroori hai** kyunki Vite build ke time env vars bundle me bake karta hai.

### Step 6: Custom Domain, SSL & Meta/WhatsApp Webhooks Connect Karein

1. Frontend par main domain lagayein: `https://yourdomain.com` (aur `www`).
2. Backend par subdomain lagayein: `https://api.yourdomain.com` (HTTPS automatic via Vercel/Render/Cloudflare/Certbot).
3. **Meta Developer Dashboard -> Webhooks:**
   - **Instagram / Meta Webhook URL:** `https://api.yourdomain.com/api/v1/webhooks/meta` + Verify Token = `META_WEBHOOK_VERIFY_TOKEN`
   - **WhatsApp Cloud API Webhook URL:** `https://api.yourdomain.com/api/v1/webhooks/whatsapp` + Verify Token = `WHATSAPP_VERIFY_TOKEN`
4. **WhatsApp Permanent Token:** Meta Business Settings -> System Users se **never-expiring** token generate karke `WHATSAPP_TOKEN` me daalein (Graph API Explorer ka 24h token live me expire ho jata hai).

### Step 7: Post-Deploy Live Smoke Test

1. **Auth & Onboarding:** Real email se register -> logout -> login -> refresh page (`/dashboard` par 404 nahi aana chahiye).
2. **CORS & WebSockets:** Browser Console + Network tab me `WS` connection green (status `101 Switching Protocols`) check karein.
3. **Email:** Team member invite bhejein -> verify real inbox me email aaya aur join link `https://yourdomain.com/employee/join?token=...` par khula.
4. **Cloudinary & Story/Reel:** Product create karein image upload ke saath -> AutoStory preview/generate test karein -> verify image/video text sahi dikh raha hai (boxes nahi) aur Cloudinary URL load ho raha hai.
5. **Public Storefront:** Incognito browser me `https://yourdomain.com/store/<orgSlug>` kholein aur customer enquiry submit karein -> owner dashboard par real-time notification/enquiry check karein.
6. **Meta/WhatsApp Webhook:** Test WhatsApp message aur IG comment (`LINK`) bhejkar auto-reply check karein.

---

## 5. Kahan Kahan Galti Ho Sakti Hai (Top Mistakes to Watch Out For)

| #   | Galti / Failure Point                                          | Asar (Impact)                                                                                                                                          | Kaise Bachein                                                                                           |
| --- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| 1   | **Render Free Tier / Sleeping Server use karna**               | 15 min baad server sota hai -> `node-cron` hourly AutoStory miss hoti hai, WebSockets disconnect hote hain, webhook timeouts aate hain                 | Always-on plan (Railway / Render Paid / VPS) use karein                                                 |
| 2   | **Multiple Backend Replicas chalana**                          | In-memory `workflowQueue` aur `node-cron` har instance par alag chalenge -> duplicate AutoStories & broken Socket rooms                                | Single backend instance rakhein (jab tak Redis BullMQ + Socket.IO Redis Adapter add na ho)              |
| 3   | **`VITE_API_BASE_URL` me `192.168.x.x` ya `http://` reh jana** | HTTPS frontend se HTTP/LAN backend call karne par Browser **Mixed Content Error** se sab APIs block kar dega                                           | Hamesha `https://api.yourdomain.com/api/v1` set karein aur frontend **rebuild** karein                  |
| 4   | **`app.set('trust proxy', 1)` miss karna**                     | Reverse proxy ke peeche `express-rate-limit` validation error deta hai ya sabhi users ek IP se rate-limit ho jate hain                                 | `backend/src/app.js` me `app.set('trust proxy', 1)` add karein                                          |
| 5   | **SPA Rewrite (`vercel.json` / `_redirects`) na dalna**        | `/store/my-shop` ya `/employee/join` link kholne ya refresh karne par **404** aata hai                                                                 | Rewrite rule to `/index.html` zaroor add karein                                                         |
| 6   | **`ENCRYPTION_KEY` launch ke baad badal dena**                 | MongoDB me saved saare Meta Page Access Tokens undecryptable ho jayenge (`credentialVault` silently fail hoga)                                         | Ek 64-hex key banakar safe vault me backup rakhein, kabhi change na karein                              |
| 7   | **`FRONTEND_URL` set karna bhool jana**                        | `env.js` default `'https://autobiz.ai'` le lega -> invite emails aur IG Auto-DM galat domain par bhejenge                                              | `FRONTEND_URL=https://yourdomain.com` explicitly set karein                                             |
| 8   | **Email config me `mock_user` chhod dena**                     | `email.provider.js` error nahi deta, bas `simulated: true` return karta hai -> team invites asli me jaate hi nahi                                      | `RESEND_API_KEY` ya real SMTP credentials set karke live inbox me test karein                           |
| 9   | **Cloudinary configure na karna (Ephemeral disk)**             | PaaS redeploy/restart par `uploads/stories/` delete ho jati hai, aur `SERVER_BASE_URL` missing hone par `http://localhost:5000` Meta API ko bhejta hai | `CLOUDINARY_*` aur `SERVER_BASE_URL` dono set karein + Section 2 Change 2 fix karein                    |
| 10  | **UTC vs IST Timezone mismatch**                               | `postHour: 10` server UTC 10:00 (3:30 PM IST) par post karega                                                                                          | `TZ=Asia/Kolkata` set karein ya code me IST timezone use karein                                         |
| 11  | **Linux par system fonts missing (`sharp` SVG)**               | Story/Reel images me product title aur INR price `□□□` boxes ban jate hain                                                                             | Linux host/Docker me `fontconfig` + `fonts-dejavu-core` install karein aur 1 story render karke dekhein |
| 12  | **Windows `node_modules` server par copy karna**               | `sharp` aur `ffmpeg-static` OS-specific binaries hote hain -> Linux par crash                                                                          | Server par hamesha fresh `npm ci` / `npm install` run karein                                            |
| 13  | **Temporary WhatsApp Token dalna**                             | Meta Graph API Explorer ka token 24 ghante baad expire hoke WhatsApp replies band kar deta hai                                                         | Business Manager -> System User se Permanent Token generate karein                                      |
| 14  | **Production me `autoIndex: false` + missing indexes**         | Slow queries / duplicate email or slug bugs                                                                                                            | Deploy se pehle complete `createIndexes.js` run karein                                                  |
