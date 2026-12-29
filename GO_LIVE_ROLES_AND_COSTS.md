# AutoBiz — Kaam Ka Batwara (AI vs Manual) & API/Hosting Cost Breakdown

Ye file `GO_LIVE_PLAN.md` ke saath ka doosra part hai. Isme clearly bataya gaya hai:
1. Main (AI Assistant) production ke kaun-kaun se changes kar sakta hoon
2. Aapko manually kya-kya karna padega
3. Project me use hone wali har API/service me paise lagenge ya nahi
4. Jo cheezein paid hain, unhe free (ya zero-cost workaround) me kaise use karein

---

## 1. Main (AI Assistant) Kya-Kya Kar Sakta Hoon?

`GO_LIVE_PLAN.md` ke **code, config, aur build verification** se jude lagbhag saare technical kaam main yahin workspace me directly kar sakta hoon:

1. **Backend Proxy & Security Fix (`backend/src/app.js`)**
   - `app.set('trust proxy', 1)` add karna taaki Render/Railway/Nginx ke peeche `express-rate-limit` sahi IP detect kare.
2. **Story Image Static URL Mismatch Fix (`backend/src/modules/store/store.service.js`)**
   - `getStoryImageUrl` ke `absoluteUrl` me extra `/stories/` segment fix karna taaki `/api/v1/store/assets/...` 404 na de.
3. **Production CORS Fix (`backend/src/config/cors.js`)**
   - Comma-separated multiple `CORS_ORIGIN` support add karna aur production me dev LAN IPs (`192.168.x.x`, `localhost`) restrict karna.
4. **Fake Social Login Cleanup (`frontend/src/features/auth/pages/RegisterPage.jsx`)**
   - `handleSocialAuth` (`demo_token_...`) ko production build me disable/hide karna taaki real users ko fake login se `401` errors na aayein.
5. **SPA Routing Rewrite Files (`frontend/`)**
   - `frontend/vercel.json` (Vercel ke liye) aur `frontend/public/_redirects` (Netlify ke liye) create karna taaki refresh par 404 na aaye.
6. **AutoStory Timezone Fix (`backend/src/modules/autostory/autoStory.service.js`)**
   - `new Date().getHours()` ko IST (`Asia/Kolkata`) timezone-safe banana taaki cloud UTC server par bhi `postHour` sahi India time par chale.
7. **Complete DB Indexes Script (`backend/scripts/createIndexes.js`)**
   - Missing models (`Product`, `Enquiry`, `Membership`, `AutoStoryLog`, `Notification`, `Invitation`, etc.) ko index creation script me add karna.
8. **Meta/WhatsApp Webhook Signature Verification**
   - `backend/src/modules/webhooks/webhook.controller.js` / `whatsapp.controller.js` me `X-Hub-Signature-256` (`META_APP_SECRET`) verification add karna.
9. **Repo & Config Cleanup**
   - `.gitignore` me `.jwt` aur `frontend.zip` rules add karna, `backend/.env` se duplicate `OPENAI_API_KEY` line hatana, aur optional `Dockerfile` / `render.yaml` banana (Linux font packages `fontconfig` + `fonts-dejavu-core` ke saath).
10. **Local Verification**
    - `backend` tests (`npm test`) aur `frontend` production build (`npm run build`) chala kar verify karna ki sab error-free compile ho raha hai.

---

## 2. Aapko Manually Kya-Kya Karna Padega?

Jo kaam external websites, accounts, logins, billing, DNS, ya personal keys se jude hain — wo aapko khud karne honge:

1. **GitHub Repository Push:**
   - GitHub par private repo banana aur cleaned code push karna (aur `frontend.zip` / `.jwt` ko delete karke).
2. **Accounts Create Karna & API Keys Nikalna:**
   - **MongoDB Atlas:** Cluster banana, DB user/password set karna, Network Access me `0.0.0.0/0` allow karna, aur `MONGODB_URI` copy karna.
   - **Google AI Studio:** Fresh `GEMINI_API_KEY` generate karna (purani key rotate karein).
   - **Cloudinary:** Account se fresh `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` nikalna (purani keys rotate karein).
   - **Email Provider:** Resend / Brevo / Gmail App Password setup karna + custom domain use karein to DNS me SPF/DKIM records dalna.
   - **Meta Developer Portal:** Facebook App, Instagram Business account linking, WhatsApp Business phone number, aur Permanent System User Token (`WHATSAPP_TOKEN`) generate karna.
3. **Hosting Platform Setup & Env Variables Paste Karna:**
   - **Frontend (Vercel / Netlify):** GitHub repo connect karke `frontend` folder deploy karna aur `VITE_API_BASE_URL`, `VITE_SOCKET_URL`, `VITE_PUBLIC_APP_URL` dalna.
   - **Backend (Render / Railway / VPS):** GitHub repo connect karke `backend` folder deploy karna aur saare env vars (`NODE_ENV=production`, `JWT_SECRET`, `ENCRYPTION_KEY`, `FRONTEND_URL`, `SERVER_BASE_URL`, etc.) paste karna.
4. **Custom Domain & DNS (Optional):**
   - Domain registrar (GoDaddy / Namecheap / Cloudflare) par DNS records add karna.
5. **Production DB Index Script Run Karna:**
   - Live `MONGODB_URI` ke saath ek baar `node backend/scripts/createIndexes.js` run karna.
6. **Meta Webhooks Register & Live Test Karna:**
   - Meta Dashboard me `https://<api-domain>/api/v1/webhooks/meta` aur `/api/v1/webhooks/whatsapp` URLs verify karna aur real phone/browser se live test karna.

---

## 3. Sabhi APIs & Services: Kisme Paise Lagenge aur Kisme Nahi?

| Service / API | Project me Role | Paise Lagenge ya Free? | Free Tier / Zero-Cost Option Hai? |
|---|---|---|---|
| **Google Gemini API** (`GEMINI_API_KEY`) | AI Assistant, enquiry analysis, story caption (`ai.provider.js`) | **Free Tier Available** (limits cross hone par Paid) | **Haan** — AI Studio free key + code me `AI_DAILY_LIMIT_PER_WORKSPACE=50` & auto-fallback |
| **OpenAI API** (`OPENAI_API_KEY`) | Optional alternative AI provider | **Paid** (prepaid credits lagte hain) | **Zaroorat nahi** — isko blank chhod dein aur Gemini use karein |
| **Meta / Instagram & Facebook Graph API** | Auto-Story, Auto-Reel, Comment/Story Auto-DM (`meta.provider.js`) | **100% Free API** (Meta per-post/DM charge nahi karta) | **Haan, Free** (bas Business/Creator IG + linked FB Page + App Review chahiye) |
| **WhatsApp Cloud API** (`WHATSAPP_TOKEN`) | Customer WhatsApp chat & webhook (`whatsapp.provider.js`) | **Mixed** (User-initiated service replies free allowance ke andar, Business-initiated templates **Paid**) | **Partially Free** — niche detailed tarika diya hai |
| **Cloudinary** (`CLOUDINARY_*`) | Product images, Story JPG, Reel MP4 (`cloudinary.js`) | **Free Tier Available** (heavy media par Paid) | **Haan** — Free plan + external `imageUrl` fallback |
| **Email (Resend / SMTP)** (`email.provider.js`) | Employee invite & password reset emails | **Free Tier Available** (high volume par Paid) | **Haan** — Gmail SMTP / Brevo Free / Resend Free |
| **MongoDB Atlas** (`MONGODB_URI`) | Main database | **Free Tier (M0) Available** | **Haan** — 512MB M0 shared cluster free |
| **Frontend Hosting (Vercel / Netlify)** | React Vite website | **Free Hobby Tier** (commercial/team scale par Paid) | **Haan** — `.vercel.app` / `.netlify.app` free SSL ke saath |
| **Backend Hosting (Render / Railway / VPS)** | Node.js API + Socket.IO + `node-cron` | **Paid** (always-on reliable server ke liye) | **Workarounds hain** (niche dekhein) |
| **Redis** (`REDIS_URL`) | Future background queue | **Abhi ₹0 (Unused)** | Code abhi `InMemoryQueue` use karta hai — Redis ki zaroorat nahi |
| **Custom Domain** (`.com` / `.in`) | Branded URL (`yourdomain.com`) | **Paid** (yearly fee) | **Optional** — hosting ke free subdomains use kar sakte hain |

---

## 4. Paid Cheezon ko Free me Kaise Use Karein? (Practical Tarike)

### A. Google Gemini AI — Free me Kaise Chalayein
- **Kaise:** [Google AI Studio](https://aistudio.google.com/apikey) se **Free Tier Gemini API key** banayein aur `AI_PROVIDER=gemini` + `GEMINI_MODEL=gemini-2.5-flash` rakhein.
- **Cost Control:** Aapke code (`backend/src/integrations/ai.provider.js`) me already:
  - `AI_DAILY_LIMIT_PER_WORKSPACE=50` quota guard laga hai (har shop din me sirf 50 AI calls karegi).
  - Agar quota khatam ho ya `429` rate limit aaye, to code crash nahi hota — automatic deterministic rule-based fallback (`buildFallbackCompletion`) par shift ho jata hai.
- **Limitation:** Free tier me per-minute/per-day request limits hoti hain, jo initial launch aur testing ke liye kaafi hoti hain; jab traffic bahut zyada badhe tabhi billing enable karni padti hai.

### B. WhatsApp Messaging — Free / Zero-Cost Kaise Chalayein
WhatsApp Cloud API me jab customer khud message karta hai (24-hour customer service window), tab service replies free rules me aati hain, **lekin** agar aap business ki taraf se naya template message initiate karte hain to Meta charge karta hai (aur billing card lagana padta hai).
- **Zero-Cost Tarika 1 (Testing / Small Launch):** Meta Developer Portal me **Test Number** milta hai jisme aap 5 verified numbers par **100% free** testing kar sakte hain bina credit card ke.
- **Zero-Cost Tarika 2 (Storefront Direct WhatsApp Redirect — ₹0):** Customer ko Cloud API se template bhejne ke bajay, public storefront (`StorefrontPage`) par `https://wa.me/<shopNumber>?text=...` button use karein. Customer khud shop owner ke WhatsApp par message bhejega — **₹0 cost**!
- **Zero-Cost Tarika 3 (Built-in Simulator Mode — Sirf Demo ke liye):** `whatsapp.provider.js` me `WHATSAPP_TOKEN` blank chhodne par app simulator mode me chalti hai (real phone par message nahi jayega, sirf dashboard UI me demo chat dikhegi).

### C. Email Sending — Bina Paise Kharch Kiye Real Emails Kaise Bhejein
Agar aap `RESEND_API_KEY` aur `SMTP_*` blank chhodenge to `email.provider.js` sirf fake simulation karega. Free me **real emails** bhejne ke 3 tarike hain:
1. **Gmail SMTP (100% Free, No Domain Needed):**
   - Apne Gmail account me 2-Step Verification on karein aur **Google App Password** banayein.
   - Backend env me ye daalein (`RESEND_API_KEY` blank chhod kar):
     ```env
     SMTP_HOST=smtp.gmail.com
     SMTP_PORT=465
     SMTP_USER=yourgmail@gmail.com
     SMTP_PASS=your_16_char_app_password
     FROM_EMAIL=yourgmail@gmail.com
     ```
   - *Note:* Gmail daily ~500 emails tak allow karta hai — startup & team invites ke liye free aur turant kaam karta hai.
2. **Brevo (ex-Sendinblue) Free SMTP:** Free daily limit ke saath aata hai, bina custom domain ke bhi chal jata hai.
3. **Resend Free Tier:** Agar aapke paas custom domain hai to Resend dashboard par DNS verify karke free tier par transactional emails bhej sakte hain.

### D. Media Storage (Cloudinary) — Free me Kaise Rakhein
- **Cloudinary Free Plan** startup ke liye kaafi hota hai (product photos + story images + reels).
- **Backup Free Option:** Agar Cloudinary quota kabhi bhar jaye, to products me direct external image URLs (`imageUrl`) save kar sakte hain (is case me storage cost ₹0 rehti hai).

### E. Backend Hosting — Free Options vs Reality
Backend sabse tricky part hai kyunki isme **WebSockets (Socket.IO)**, **`node-cron` (hourly AutoStory)**, aur **`ffmpeg-static` + `sharp` (video/image processing)** chalta hai:
1. **Vercel par backend kyun nahi?** Vercel serverless functions par chalta hai — wahan persistent Socket.IO aur hourly `node-cron` background loop kaam nahi karte, aur `ffmpeg` size/timeout limits me atak jata hai.
2. **Free Options jo chal sakte hain:**
   - **Render Free Tier + UptimeRobot (₹0):** Render Web Service free hai, par 15 min inactivity par so jata hai. **Hack:** [UptimeRobot](https://uptimerobot.com/) (free) se har 10 min me `https://<your-api>.onrender.com/api/v1/health` ping karwayein taaki server jaagta rahe. *Dhyan dein:* Render free tier ki monthly free hours limit aur ephemeral disk hoti hai (isliye Cloudinary zaroor connect rakhein).
   - **Oracle Cloud Always Free VPS (₹0 Always-On):** Agar credit/debit card verification ho jaye, to Oracle Cloud Always Free VM 24×7 bina sleep ke chalta hai, jisme `ffmpeg`, local disk, `node-cron`, aur Socket.IO sab smoothly free me chal sakte hain.
   - **Recommended Low-Cost Paid (Zero Headache):** Agar real business/customers ke liye live kar rahe hain, to ek small always-on server (Railway / Render Starter / \$4–\$6 VPS) lena sabse reliable rahega.

### F. Domain & SSL — ₹0 Option
- Agar abhi domain nahi kharidna chahte, to Vercel (`autobiz-app.vercel.app`) aur Render (`autobiz-api.onrender.com`) **free HTTPS subdomains** dete hain. Saari APIs, CORS, aur Meta Webhooks in free HTTPS URLs par bhi 100% kaam karti hain.

---

## 5. Short Action Plan (Aapka 0-Rupee Launch Combo)

Agar aap **₹0 kharch** me project ko poori tarah live aur working dekhna chahte hain, to ye stack use karein:
- **Frontend:** Vercel Free (`yourapp.vercel.app`)
- **Backend:** Render Free + UptimeRobot ping (ya Oracle Cloud Free VPS)
- **Database:** MongoDB Atlas M0 Free
- **AI:** Google Gemini Free API Key (`AI_DAILY_LIMIT_PER_WORKSPACE=50`)
- **Images / Reels:** Cloudinary Free Plan
- **Emails:** Gmail App Password SMTP (ya Resend Free agar domain hai)
- **Instagram / FB Auto-Story & Auto-DM:** Meta Graph API (Free)
- **WhatsApp:** Meta Test Number (testing) ya Storefront `wa.me` direct chat links (free)

> **Next Step:** Agar aap bolein to main `GO_LIVE_PLAN.md` ke Section 2 wale saare **code changes** abhi apply kar doon aur `npm test` + `npm run build` run karke verify kar doon!
