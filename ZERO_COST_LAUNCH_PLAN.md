# AutoBiz — ₹0 (Zero-Cost) Live Launch Plan (Step-by-Step)

Ye aapka **final, customized ₹0 Launch Plan** hai — bina custom domain, bina paid WhatsApp Cloud API, aur Gmail SMTP (free) + Vercel + Render + MongoDB Atlas Free + Gemini Free + Cloudinary Free ke saath.

---

## Part 1: Aapke Saare Sawaalon ke Seedhe Jawab

### 1. Git Push
- Aap khud GitHub par push kar denge.
- **Bas push se pehle 2 cheezein check karein:**
  - `d:\Autobiz\frontend.zip` aur `d:\Autobiz\backend\.jwt` ko delete kar dein (ya `.gitignore` me daal dein).
  - `git status` me koi `.env` file nahi aani chahiye.

### 2. Gmail SMTP (Email Provider) — Kahan se milega aur kaise banayein? (100% Free)
Haan, **Gmail SMTP 100% free hai** (roz ~500 emails tak free, bina kisi custom domain ke).
Aapke codebase (`backend/src/integrations/email.provider.js`) me `SMTP_PORT=465` par `secure: true` automatic chalta hai, aur `RESEND_API_KEY` khali chhodne par Gmail SMTP seedha kaam karega.

**Google App Password kaise nikalein (3 minutes):**
1. Apne Gmail browser me kholein: `https://myaccount.google.com/security`
2. **"2-Step Verification"** ko **ON** karein (agar pehle se ON nahi hai).
3. Security page par search karein **"App passwords"** (ya `https://myaccount.google.com/apppasswords` kholein).
4. App name me `AutoBiz` likh kar **Create** dabayein.
5. Google aapko **16-character ka password** dega (jaise `abcd efgh ijkl mnop`) — spaces hata kar (`abcdefghijklmnop`) save kar lein.
6. Backend environment variables me ye daalein:
   ```env
   RESEND_API_KEY=
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_USER=aapkagmail@gmail.com
   SMTP_PASS=abcdefghijklmnop
   FROM_EMAIL=aapkagmail@gmail.com
   ```
> **Note:** Agar kisi free cloud host par kabhi Gmail port `465` slow/block ho, to free backup option **Brevo (brevo.com)** ka free SMTP (`smtp-relay.brevo.com`, port `587`) bhi bilkul free milta hai.

### 3. Meta Developer Portal — Kahan se milega? (Aur abhi zaroori hai ya nahi?)
- **Website:** `https://developers.facebook.com/` (apne Facebook account se login karke "My Apps -> Create App").
- **Important Baat (₹0 Launch ke liye):**
  - Kyunki aap **WhatsApp Simulator Mode** + **Storefront `wa.me` direct links** use kar rahe hain, aapko **WhatsApp ke liye Meta Developer Portal ki abhi koi zaroorat nahi hai!**
  - Meta Developer Portal **sirf tab chahiye** jab aapko live **Instagram Auto-Story / Auto-Reel / Comment Auto-DM** chalana ho.
  - Agar pehle core app (Storefront, Enquiries, Products, Team, Employee Dashboard, AI Assistant, Gmail Invites, `wa.me` WhatsApp chat) live karna hai, to **Meta Developer Portal ko aap Phase-2 (baad me) bhi kar sakte hain.**

### 4. Custom Domain & DNS — Nahi lenge to chalega?
**Haan, 100% chalega!**
- **Frontend URL:** Vercel aapko free me `https://autobiz-xyz.vercel.app` dega (free SSL/HTTPS ke saath).
- **Backend URL:** Render aapko free me `https://autobiz-api.onrender.com` dega (free SSL/HTTPS ke saath).
- Koi domain kharidne ya DNS settings karne ki zaroorat nahi hai.

### 5. Production DB Index Script (`createIndexes.js`) — Kahan, Kaise aur Kab run karein?
- **Kab run karein:** MongoDB Atlas cluster banane ke baad aur backend deploy karne ke **pehle ya turant baad** — sirf **1 baar** chalana hota hai (kyunki `backend/src/config/database.js` me production me `autoIndex: false` hota hai).
- **Kahan run karein:** Render Free Tier par interactive shell nahi milta, isliye **apne hi laptop ke VS Code / PowerShell terminal se** run karein!
- **Kaise run karein (PowerShell):**
  ```powershell
  cd d:\Autobiz\backend
  $env:MONGODB_URI="mongodb+srv://<db_user>:<db_password>@<cluster-url>/AutoBiz?retryWrites=true&w=majority"
  node scripts/createIndexes.js
  ```
  Jab output aaye `"All database indexes created successfully."`, to kaam ho gaya!
  > **Warning:** Production DB par `npm run seed` **bilkul mat chalana** (warna demo/fake data live DB me chala jayega).

### 6. Meta Webhooks Register & Live Test
- Jab tak aap WhatsApp **Simulator Mode** me hain aur Instagram Auto-DM abhi connect nahi kar rahe, **webhooks register karne ki zaroorat nahi hai**.
- Jab baad me Instagram/WhatsApp Cloud API live karein, tab `https://developers.facebook.com/` -> App -> Webhooks me:
  - Meta/IG Callback URL: `https://<your-render-app>.onrender.com/api/v1/webhooks/meta`
  - WhatsApp Callback URL: `https://<your-render-app>.onrender.com/api/v1/webhooks/whatsapp`
  - Verify Token: wahi random string jo backend env me `META_WEBHOOK_VERIFY_TOKEN` / `WHATSAPP_VERIFY_TOKEN` me dali ho.

---

## Part 2: Aapka Final ₹0 Launch Combo (Architecture)

| Component | Free Platform / Mode | Kya Milega | Cost |
|---|---|---|---|
| **Frontend** | **Vercel (Hobby Free)** | `https://<app>.vercel.app` + auto SSL | **₹0** |
| **Backend** | **Render Free Web Service** | `https://<api>.onrender.com` + auto SSL | **₹0** |
| **Keep-Awake** | **UptimeRobot (Free)** | Har 10 min me `/api/v1/health` ping | **₹0** |
| **Database** | **MongoDB Atlas (M0 Free)** | 512 MB Cloud MongoDB (Mumbai region) | **₹0** |
| **Emails** | **Gmail SMTP (App Password)** | Real team invites & reset emails | **₹0** |
| **AI** | **Google Gemini Free Key** | `AI_DAILY_LIMIT_PER_WORKSPACE=50` + auto fallback | **₹0** |
| **Media** | **Cloudinary Free Plan** | Product images, Story JPG, Reel MP4 | **₹0** |
| **WhatsApp** | **Cloud API Simulator Mode + `wa.me` Links** | Backend `WHATSAPP_TOKEN` blank rahega (zero error); Storefront & Employee dashboard par `https://wa.me/...` already built-in hai jo real WhatsApp chat kholta hai | **₹0** |

---

## Part 3: Step-by-Step Execution Plan (Order me Follow Karein)

### Step 1: Code Preparation (Main AI kar sakta hoon)
Deploy se pehle ye chhote fixes code me hone zaroori hain (main abhi kar dunga agar aap bolein):
1. `backend/src/app.js`: `app.set('trust proxy', 1)` add karna (Render proxy ke liye).
2. `backend/src/modules/store/store.service.js`: Story image static fallback URL ka `/stories/` mismatch fix karna.
3. `backend/src/config/cors.js`: Comma-separated `CORS_ORIGIN` support add karna.
4. `frontend/src/features/auth/pages/RegisterPage.jsx`: Fake `demo_token_` social login button hide/remove karna.
5. `frontend/vercel.json`: SPA rewrite rule dalna taaki `/dashboard`, `/store/slug`, `/employee/join` refresh par 404 na dein.
6. `backend/src/modules/autostory/autoStory.service.js`: `TZ=Asia/Kolkata` / IST hour fix.
7. `backend/scripts/createIndexes.js`: Baaki saare Mongoose models ke indexes add karna.
8. `.gitignore` cleanup (`frontend.zip`, `.jwt`).

### Step 2: Free Accounts & Keys Ikhatta Karein (Aapka Manual Kaam)
1. **MongoDB Atlas (`mongodb.com/atlas`):**
   - Free M0 cluster banayein (Region: `Mumbai ap-south-1`).
   - Database user & password banayein.
   - **Network Access -> Add IP Address -> `0.0.0.0/0`** allow karein (Render ki dynamic IPs ke liye zaroori).
   - Connection string copy karein aur end me `/AutoBiz` database name lagayein.
2. **Gmail App Password:** Part 1 (#2) ke steps follow karke 16-char password ready rakhein.
3. **Google AI Studio (`aistudio.google.com/apikey`):** Nayi fresh `GEMINI_API_KEY` banayein.
4. **Cloudinary (`cloudinary.com`):** Fresh `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` note karein.
5. **Secrets Generate Karein (PowerShell me chala kar 2 random keys banayein):**
   ```powershell
   node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
   node -e "console.log('ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
   ```
   > **Note:** In dono keys ko safe notepad/password manager me save kar lein — `ENCRYPTION_KEY` launch ke baad kabhi change nahi karni.

### Step 3: Production DB Indexes Banayein (Local PowerShell se)
```powershell
cd d:\Autobiz\backend
$env:MONGODB_URI="mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/AutoBiz?retryWrites=true&w=majority"
node scripts/createIndexes.js
```

### Step 4: GitHub Push
- Clean code ko apne GitHub private repo me push karein.

### Step 5: Backend Deploy on Render (Free)
1. [render.com](https://render.com) par GitHub se login -> **New + -> Web Service** -> apna repo select karein.
2. Settings:
   - **Root Directory:** `backend`
   - **Build Command:** `npm ci`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
   - **Health Check Path:** `/api/v1/health`
3. **Environment Variables** me ye paste karein:
   ```env
   NODE_ENV=production
   TZ=Asia/Kolkata
   MONGODB_URI=<aapka_atlas_uri>
   JWT_SECRET=<step2_generated_jwt_secret>
   JWT_EXPIRES_IN=7d
   ENCRYPTION_KEY=<step2_generated_64_hex_key>
   CORS_ORIGIN=http://localhost:5173
   FRONTEND_URL=https://autobiz.ai
   AI_PROVIDER=gemini
   GEMINI_API_KEY=<fresh_gemini_key>
   GEMINI_MODEL=gemini-2.5-flash
   AI_DAILY_LIMIT_PER_WORKSPACE=50
   CLOUDINARY_CLOUD_NAME=<cloud_name>
   CLOUDINARY_API_KEY=<api_key>
   CLOUDINARY_API_SECRET=<api_secret>
   RESEND_API_KEY=
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_USER=<aapka_gmail>
   SMTP_PASS=<16_char_app_password>
   FROM_EMAIL=<aapka_gmail>
   WHATSAPP_TOKEN=
   WHATSAPP_PHONE_NUMBER_ID=
   WHATSAPP_VERIFY_TOKEN=
   META_WEBHOOK_VERIFY_TOKEN=
   META_APP_SECRET=
   ```
   *(Abhi `CORS_ORIGIN` aur `FRONTEND_URL` placeholder hain — Step 6 me Vercel URL milte hi update karenge!)*
4. Deploy hone par Render aapko URL dega, jaise: `https://autobiz-api.onrender.com`
5. Render me `SERVER_BASE_URL=https://autobiz-api.onrender.com` add karein (ya Render khud `RENDER_EXTERNAL_URL` deta hai).
6. Browser me `https://autobiz-api.onrender.com/api/v1/health` check karein -> `{"status":"healthy","database":"connected"}` dikhna chahiye.

### Step 6: Frontend Deploy on Vercel (Free)
1. [vercel.com](https://vercel.com) par GitHub se login -> **Add New Project** -> apna repo import karein.
2. Settings:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. **Environment Variables** me daalein (Step 5 wale Render URL ke saath):
   ```env
   VITE_API_BASE_URL=https://autobiz-api.onrender.com/api/v1
   VITE_SOCKET_URL=https://autobiz-api.onrender.com
   VITE_PUBLIC_APP_URL=https://aapka-project.vercel.app
   ```
4. **Deploy** dabayein! Vercel aapko live URL dega, jaise `https://autobiz-web.vercel.app`.
5. *(Agar `VITE_PUBLIC_APP_URL` pehle guess kiya tha aur Vercel ka final URL alag aaya, to Vercel env me update karke ek baar **Redeploy** kar dein).*

### Step 7: Render me Vercel URL Update karein (Most Important!)
Ab Render Backend ke Environment Variables me jaakar ye 2 values update karein (bina trailing `/` ke):
```env
CORS_ORIGIN=https://autobiz-web.vercel.app
FRONTEND_URL=https://autobiz-web.vercel.app
```
Render automatic restart ho jayega.

### Step 8: Server Sleep Rokne ke liye UptimeRobot Setup (Free)
1. [uptimerobot.com](https://uptimerobot.com) par free account banayein.
2. **Add New Monitor:**
   - **Type:** `HTTP(s)`
   - **URL:** `https://autobiz-api.onrender.com/api/v1/health`
   - **Monitoring Interval:** `5 minutes` or `10 minutes`
3. Isse Render Free server 15-min inactivity me soyega nahi aur Socket.IO/cron active rahega.

### Step 9: Live Test Checklist (5 Minutes)
1. `https://autobiz-web.vercel.app` kholein -> Register -> Login -> Page refresh karein (404 nahi aana chahiye).
2. Ek product add karein photo ke saath -> Cloudinary upload check karein.
3. Public storefront `/store/<slug>` incognito me kholein -> Enquiry submit karein & **`wa.me` WhatsApp button** click karke verify karein ki shop ke WhatsApp par pre-filled message khulta hai.
4. Team page se ek employee ko invite karein -> Verify karein ki Gmail se real email aayi aur invite link `https://autobiz-web.vercel.app/employee/join?token=...` par khula.
5. WhatsApp Inbox / Dashboard check karein -> Simulator mode me bina kisi error ke threads & UI load hone chahiye.

---

> **Ready when you are:** Agar aap kahein to main abhi **Step 1 wale saare code changes** (Section 1 ke 8 items) codebase me apply kar doon aur test + build verify karke de doon, taaki aap seedha Step 2 se live deploy shuru kar sakein!
