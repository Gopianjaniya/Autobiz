# AutoBiz — Manual Setup & Go-Live Guide (Step-by-Step)

Ye guide un sabhi kaamon ke liye hai jo **aapko khud manually** karne hain (accounts, API keys, hosting dashboards, DB index command, aur live testing).
Code ke jo changes dual-mode (`development` + `production`) ke liye zaroori the, wo already apply kar diye gaye hain.

---

## Part A: Code Changes Jo Already Apply Ho Chuke Hain (Both Dev + Prod Safe)

1. **Reverse Proxy Support (`backend/src/app.js`):** `app.set('trust proxy', 1)` aur raw body capture (`req.rawBody`) add kiya gaya — local dev aur Render proxy dono par sahi chalega.
2. **Dual-Mode CORS (`backend/src/config/cors.js`):**
   - `NODE_ENV=development` me sabhi local origins (`localhost:5173`, `127.0.0.1:5173`, `192.168.29.29:5173`, etc.) bina rukawat chalenge.
   - `NODE_ENV=production` me comma-separated `CORS_ORIGIN` (e.g. `https://aapka-app.vercel.app`) strictly validate hoga.
3. **Story Asset Fallback URL Fix (`backend/src/modules/store/store.service.js`):** Extra `/stories/` path hata kar `/api/v1/store/assets/<workspaceId>/<productId>.jpg` fix kiya gaya.
4. **AutoStory IST Timezone (`backend/src/modules/autostory/autoStory.service.js`):** `postHour` ab `TZ` (default `Asia/Kolkata`) me calculate hota hai — chahe laptop par chalayein ya UTC cloud server par.
5. **Optional Webhook Signature Guard (`backend/src/modules/webhooks/metaSignature.js`):**
   - **Dev/test:** agar `META_APP_SECRET` empty hai to webhook signature check skip hota hai (local testing mein sab kaam karta hai).
   - **Production:** agar `META_APP_SECRET` empty hai to verification **fail-closed** hota hai (401) — isliye live me `META_APP_SECRET` set karna zaroori hai (jab tak Meta connect na karo, webhook endpoint hit hi nahi hoga). Jab set ho, `X-Hub-Signature-256` verify hota hai.
6. **Complete DB Index Script (`backend/scripts/createIndexes.js`):** Sabhi 18 Mongoose models add kiye gaye.
7. **Frontend Production Safety:**
   - `frontend/src/features/auth/pages/RegisterPage.jsx`: Fake `demo_token_` wale social buttons sirf `DEV` mode (`npm run dev`) me dikhenge; production build (`npm run build`) me automatically hide rahenge.
   - `frontend/vercel.json` aur `frontend/public/_redirects`: Page refresh par SPA 404 rokne ke liye rewrite rules add kiye gaye.
8. **Git Ignore Protection (`d:\Autobiz\.gitignore`):** `.jwt`, `*.jwt`, aur `frontend.zip` ko `.gitignore` me add kiya gaya taaki sensitive/heavy files push na hon.
9. **Env Examples (`backend/.env.example`, `frontend/.env.example`):** Dev-safe defaults ke saath `FRONTEND_URL`, `SERVER_BASE_URL`, `TZ`, `META_APP_SECRET`, `RESEND_API_KEY`, `VITE_PUBLIC_APP_URL` add kiye gaye — local copy-paste karte hi sab chalta hai, production me sirf values override karni hain.
10. **Tests:** `qrJoinRequests.test.js` ko updated role rule (`role: 'employee'`, department `category` me) ke hisab se fix kiya — ab poore **60/60 backend tests pass** hote hain.

---

## Part B: Local Developer Mode Kaise Chalayein (Always Safe!)

Aap jab bhi apne laptop par **Developer Mode** me kaam karein, bilkul pehle ki tarah chalayein:
- `backend/.env` me `NODE_ENV=development` hi rakhein, local `MONGODB_URI=mongodb://localhost:27017/AutoBiz`, aur local `CORS_ORIGIN`.
- `frontend/.env` me local/LAN URL (`http://localhost:5000/api/v1` ya `http://192.168.29.29:5000/api/v1`) rakhein.
- Terminal 1: `cd d:\Autobiz\backend; npm run dev`
- Terminal 2: `cd d:\Autobiz\frontend; npm run dev`
- Production ke saare settings sirf **Render** aur **Vercel** ke dashboards me rahenge — aapke local `.env` files ko touch nahi karenge!

---

## Part C: Aapke Manual Steps (Exact Order me Follow Karein)

### Step 1: Local Repo Clean Karke GitHub Push Karein
1. Agar `d:\Autobiz\frontend.zip` ya `d:\Autobiz\backend\.jwt` ki zaroorat nahi hai to delete kar dein (`.gitignore` already inhe ignore karta hai).
2. Check karein ki koi `.env` git me track nahi ho rahi:
   ```powershell
   cd d:\Autobiz
   git status
   ```
   *(Verify karein ki list me `backend/.env` ya `frontend/.env` na dikhe).*
3. Ghalti se koi `.env` track ho gaya ho to:
   ```powershell
   git rm --cached backend/.env frontend/.env
   ```
4. Apne GitHub private repository me code commit & push karein:
   ```powershell
   git add .
   git commit -m "AutoBiz go-live ready"
   git branch -M main
   git remote add origin https://github.com/<your-user>/<your-repo>.git
   git push -u origin main
   ```

---

### Step 2: Free Accounts & Fresh API Keys Banayein

#### 2.1 MongoDB Atlas (Free M0 Database)
1. [https://www.mongodb.com/atlas](https://www.mongodb.com/atlas) par sign up / login karein.
2. **Create -> M0 (Free)** cluster banayein, Provider **AWS**, Region **Mumbai (`ap-south-1`)**.
3. **Database Access:** Ek naya user banayein (e.g. `autobiz_admin`) aur strong password rakhein (password me `@`, `#`, `/` jaise symbols mat rakhein warna URL-encode karna padega).
4. **Network Access:** **Add IP Address -> Allow Access From Anywhere (`0.0.0.0/0`) -> Confirm** (Render ki dynamic IP ke liye zaroori).
5. **Database -> Connect -> Drivers -> Node.js:** Connection string copy karein aur `/` ke baad `AutoBiz` add karein:
   ```text
   mongodb+srv://autobiz_admin:<PASSWORD>@<CLUSTER>.mongodb.net/AutoBiz?retryWrites=true&w=majority
   ```

#### 2.2 Gmail SMTP App Password (Free Real Emails)
1. Browser me kholein: [https://myaccount.google.com/security](https://myaccount.google.com/security)
2. **2-Step Verification** ko **ON** karein.
3. Phir kholein: [https://myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)
4. App name `AutoBiz` likh kar **Create** dabayein -> **16-character password** milega (spaces hata kar save kar lein, e.g. `abcdefghijklmnop`).

#### 2.3 Google Gemini Key & Cloudinary Keys (Rotate Karein!)
- **Google AI Studio:** [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey) par jaakar **nayi** `GEMINI_API_KEY` create karein (kyunki purani key local `.env` me hai, live ke liye fresh key best hoti hai).
- **Cloudinary:** [https://cloudinary.com](https://cloudinary.com) Dashboard -> **Programmable Media -> Settings / API Keys** se naye `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` note karein (purane secret ko regenerate kar lein).

#### 2.4 Production Secrets Generate Karein
Apne PowerShell me ye command chalayein aur output save kar lein:
```powershell
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(32).toString('hex')); console.log('ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
```
> **Warning:** `ENCRYPTION_KEY` ko ek safe jagah save rakhein aur live hone ke baad **kabhi change na karein**.

---

### Step 3: Production Database Indexes Banayein (Sirf 1 Baar)

Apne hi laptop ke PowerShell me `d:\Autobiz\backend` ke andar ye commands chalayein:
```powershell
cd d:\Autobiz\backend
$env:MONGODB_URI="mongodb+srv://autobiz_admin:<PASSWORD>@<CLUSTER>.mongodb.net/AutoBiz?retryWrites=true&w=majority"
node scripts/createIndexes.js
```
**Expected Output:** Har model ke baad `All database indexes created successfully.` dikhega.
> **Note:** `npm run seed` production URI par **kabhi mat chalana**.

---

### Step 4: Backend Deploy Karein (Render Free)

1. [https://render.com](https://render.com) par GitHub se sign in karein.
2. **New + -> Web Service** -> apna GitHub repo select karein.
3. Ye settings bhariye:
   - **Name:** `autobiz-api` (ya koi bhi naam)
   - **Root Directory:** `backend`
   - **Runtime:** `Node`
   - **Build Command:** `npm ci`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
   - **Health Check Path:** `/api/v1/health`
4. **Environment Variables** section me ye saari keys add karein:
   ```env
   NODE_ENV=production
   TZ=Asia/Kolkata
   MONGODB_URI=<Step 2.1 wala Atlas URI>
   JWT_SECRET=<Step 2.4 wala JWT_SECRET>
   JWT_EXPIRES_IN=7d
   ENCRYPTION_KEY=<Step 2.4 wala ENCRYPTION_KEY>
   # Step 6 me Vercel URL milne ke baad ye dono update karein (abhi placeholder)
   CORS_ORIGIN=https://autobiz-web.vercel.app
   FRONTEND_URL=https://autobiz-web.vercel.app
   SERVER_BASE_URL=https://autobiz-api.onrender.com
   AI_PROVIDER=gemini
   GEMINI_API_KEY=<Step 2.3 wali fresh key>
   GEMINI_MODEL=gemini-2.5-flash
   AI_DAILY_LIMIT_PER_WORKSPACE=50
   CLOUDINARY_CLOUD_NAME=<Step 2.3>
   CLOUDINARY_API_KEY=<Step 2.3>
   CLOUDINARY_API_SECRET=<Step 2.3>
   RESEND_API_KEY=
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_USER=<aapka_gmail@gmail.com>
   SMTP_PASS=<16_char_app_password>
   FROM_EMAIL=<aapka_gmail@gmail.com>
   WHATSAPP_TOKEN=
   WHATSAPP_PHONE_NUMBER_ID=
   WHATSAPP_VERIFY_TOKEN=
   META_WEBHOOK_VERIFY_TOKEN=
   META_APP_SECRET=
   ```
5. **Create Web Service** dabayein aur deploy complete hone dein.
6. Render aapko URL dega, jaise `https://autobiz-api.onrender.com`.
   - Browser me kholein: `https://autobiz-api.onrender.com/api/v1/health`
   - Response aana chahiye: `{"status":"healthy","database":"connected",...}`
7. Render Environment me `SERVER_BASE_URL=https://autobiz-api.onrender.com` add karein.

---

### Step 5: Frontend Deploy Karein (Vercel Free)

1. [https://vercel.com](https://vercel.com) par GitHub se sign in karein.
2. **Add New -> Project** -> apna GitHub repo import karein.
3. Configure Project:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `frontend` (Edit par click karke `frontend` select karein!)
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. **Environment Variables** add karein (Step 4 wala apna exact Render URL daalein):
   ```env
   VITE_API_BASE_URL=https://autobiz-api.onrender.com/api/v1
   VITE_SOCKET_URL=https://autobiz-api.onrender.com
   VITE_PUBLIC_APP_URL=https://autobiz-web.vercel.app
   ```
5. **Deploy** dabayein! Deploy hone ke baad Vercel ka exact live URL milega (e.g. `https://autobiz-xyz.vercel.app`).
6. Agar Vercel ka actual URL `VITE_PUBLIC_APP_URL` se alag mila ho, to Vercel -> Project Settings -> Environment Variables me `VITE_PUBLIC_APP_URL` update karke **Deployments -> Redeploy** karein (kyunki Vite env vars build ke time lock hote hain).

---

### Step 6: Render me Vercel URL Update Karein (Sabse Zaroori!)

Render Dashboard -> `autobiz-api` -> **Environment** me jaakar ye 2 variables update karein (bina trailing `/` ke):
```env
CORS_ORIGIN=https://<aapka-exact-vercel-domain>.vercel.app
FRONTEND_URL=https://<aapka-exact-vercel-domain>.vercel.app
```
Save karte hi Render automatically restart hoga aur ab frontend + WebSocket + invite emails sab aapke Vercel domain se jud jayenge.

---

### Step 7: Server Sleep Rokne ke liye UptimeRobot (Free)

1. [https://uptimerobot.com](https://uptimerobot.com) par free account banayein.
2. **Add New Monitor:**
   - **Monitor Type:** `HTTP(s)`
   - **Friendly Name:** `AutoBiz API KeepAlive`
   - **URL:** `https://<aapka-render-app>.onrender.com/api/v1/health`
   - **Monitoring Interval:** `5` or `10` minutes
3. Create Monitor dabayein — ab Render free server 15-min inactivity me sleep nahi hoga.

---

### Step 8: Live Smoke Test Checklist (Deploy ke turant baad)

1. **Auth & SPA Refresh:** `https://<aapka-app>.vercel.app` par Register -> Login -> `/dashboard` par **F5 / Refresh** karein (404 nahi aana chahiye; social login buttons bhi production me hidden dikhne chahiye).
2. **Gmail Invite Test:** Team page se kisi test email par employee invite bhejein -> inbox check karein -> join link `https://<aapka-app>.vercel.app/employee/join?token=...` par khulna chahiye.
3. **Cloudinary Upload Test:** Naya product photo upload ke saath add karein -> verify image load ho rahi hai.
4. **Public Storefront & Free WhatsApp (`wa.me`):** Incognito tab me `https://<aapka-app>.vercel.app/store/<orgSlug>` kholein -> Enquiry submit karein aur WhatsApp (`wa.me`) button test karein.
5. **AI Assistant & WhatsApp Simulator:** AI assistant prompt test karein aur WhatsApp Inbox UI check karein (simulator mode bina error ke chalega).
6. **Story/Reel Font Check:** Agar aap Render par Story/Reel generate karte hain, to preview image check karein ki text saaf padha ja raha hai (`□□□` boxes to nahi aa rahe).

---

## Part D: Future Phase-2 (Jab Baad me Instagram Auto-DM ya Paid WhatsApp Cloud API Chalu Karna Ho)

Abhi aapko iski zaroorat nahi hai, par jab baad me Meta connect karna ho:
1. [https://developers.facebook.com/](https://developers.facebook.com/) par app banayein.
2. Meta App -> Webhooks me register karein:
   - **Instagram/Meta URL:** `https://<aapka-render-app>.onrender.com/api/v1/webhooks/meta`
   - **WhatsApp URL:** `https://<aapka-render-app>.onrender.com/api/v1/webhooks/whatsapp`
3. Render Env me `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, aur permanent System User `WHATSAPP_TOKEN` add karein.
