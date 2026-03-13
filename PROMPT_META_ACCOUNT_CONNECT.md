# Prompt: Meta (Facebook) Account Connect — same logic implement karo

**Ye prompt do us project ko jahan tum Meta account connect wahi logic lagana chahte ho. Jo bhi language/framework ho (PHP, Python, Next.js, etc.), pehle us project ki language pehchano, phir sab kuch usi mein implement karo.**

---

## Kya banana hai

User/seller jab "Connect Meta" (ya "Connect Facebook Ads") pe click kare to:

1. Backend ek **Meta OAuth URL** de (state = encrypted current user id).
2. Frontend user ko **is URL pe redirect** kare → Facebook pe login/permissions.
3. Facebook **callback URL** pe wapas bhejega (code + state).
4. Backend **state verify** kare, **code se token** le, **ad account + Pages** Meta se fetch karke **DB mein save** kare (token encrypted). Phir success page pe redirect.

---

## Step 1: Connect (initiate) endpoint

**Method:** GET (ya POST, apne app ke hisaab se)  
**Example path:** `/api/auth/meta-ads/connect` (ya apna route)

**Logic:**

1. **Auth check:** Current user/seller logged in ho (session ya JWT). User id nikaalo. Agar nahi → 401 Unauthorized.
2. **Config:** `META_ADS_APP_ID`, `META_ADS_REDIRECT_URI` env se lo. Na ho to 500.
3. **OAuth URL banao:**
   - Base: `https://www.facebook.com/{api_version}/dialog/oauth`  
     (api_version = env se, e.g. `v24.0`)
   - Query params set karo:
     - `client_id` = META_ADS_APP_ID
     - `redirect_uri` = META_ADS_REDIRECT_URI (exact wahi jo Meta app mein "Valid OAuth Redirect URIs" mein add hai)
     - `scope` = `public_profile,pages_show_list,ads_management,ads_read,catalog_management,business_management`
     - `response_type` = `code`
     - **`state`** = encrypted payload (see Step 4). **Kabhi bhi plain user id state mein mat bhejo** — hamesha encrypt/sign karo taake tampering na ho.
4. Response: JSON `{ "authUrl": "..." }` (ya direct redirect). Frontend is authUrl pe user ko redirect karega.

---

## Step 2: Callback endpoint

**Method:** GET  
**Example path:** `/api/auth/meta-ads/callback`  
**Ye wahi URL hai jo Meta app mein "Valid OAuth Redirect URIs" mein add karna hai.**

**Query se:** `code`, `state` (Facebook redirect ke waqt bhejega).

**Logic:**

1. **Code check:** Agar `code` nahi hai → redirect to error page (e.g. `?error=oauth_failed`).
2. **State validate:** `state` ko decrypt/verify karo; andar se `userId` nikaalo. Agar invalid/expired/tampered → redirect error (e.g. `?error=invalid_state`). State mein userId + timestamp + nonce hona chahiye; timestamp zyada purana ho (e.g. 10 min se zyada) to "expired" maan ke reject karo.
3. **Token exchange:**  
   `GET https://graph.facebook.com/{api_version}/oauth/access_token`  
   Params: `client_id`, `client_secret` (env), `redirect_uri`, `code`.  
   Response mein `access_token` (aur optional `refresh_token`, `expires_in`) aayega. Na aaye to redirect error (e.g. `?error=token_exchange_failed`).
4. **User info (optional but useful):**  
   `GET https://graph.facebook.com/{api_version}/me?access_token=...&fields=id,name`  
   Agar error aaye to redirect error; warna `id`, `name` save kar sakte ho metadata mein.
5. **Ad account:**  
   `GET https://graph.facebook.com/{api_version}/me/adaccounts?access_token=...&fields=id,name,account_status`  
   - Agar `data` array mein at least ek account hai to pehla lo. `id` format `act_123` hai — numeric part (123) ya poora `act_123` store karo, baaki APIs mein use karna hai.  
   - Agar error (e.g. permission) ya khali array to fallback: user id (me.id) use karo, lekin campaign create baad mein fail ho sakta hai — user ko batana ke "Ad account not found, create in Business Manager".
6. **Facebook Pages:**  
   `GET https://graph.facebook.com/{api_version}/me/accounts?access_token=...&fields=id,name,access_token`  
   - Agar `data` array hai to har item se `id` (pageId), `name` (pageName) lo. Pehli ko primary mark karo (is page_id ko baad mein ad creative mein use karte hain).  
   - Error ya khali to pages = [] rakhna; user baad mein manually page add kar sakta hai.
7. **DB save:** Ek "AdAccount" (ya equivalent) record create/update karo:
   - `platform` = `'meta'`
   - `accountId` = step 5 se (act_123 ya 123)
   - `accountName` = ad account name ya user name
   - **`accessToken`** = **encrypt**(tokens.access_token) — **kabhi plain token DB mein mat likho**
   - `refreshToken` = agar aaya to encrypt karke, warna null
   - `expiresAt` = agar expires_in aaya to current time + expires_in seconds
   - `connectedBy` = state se aaya **userId** (jo user connect kar raha hai)
   - `facebookPageIds` = array of `{ pageId, pageName, isPrimary }` (step 6)
   - `isActive` = true
   - `metadata` = optional (e.g. facebookUserId, connectedAt)
   - Find by: platform + accountId + connectedBy; agar mile to update, nahi to create (upsert).
8. **Redirect:** Success page pe redirect (e.g. `?success=meta_connected`). Same domain use karo jo redirect_uri mein hai.

---

## Step 3: State — encrypt / verify

**State kyon:** OAuth callback pe Facebook sirf wohi `state` wapas bhejega jo tumne URL mein bheja tha. Agar state mein "kon connect kar raha hai" (userId) na ho to kisi dusre user ke saath account link ho sakta hai. Isliye state = **encrypted payload**.

**Banate waqt (connect endpoint):**

- Payload: `{ userId: currentUserId, timestamp: Date.now(), nonce: randomString }`
- **Encrypt** is payload ko (AES ya apne app ki encryption). Output string ko `state` param mein bhejo.

**Callback pe (verify):**

- `state` string ko **decrypt** karo. Agar decrypt fail (wrong key / tampered) → reject.
- JSON parse karo. `userId`, `timestamp`, `nonce` hona chahiye.
- **Expiry:** `Date.now() - timestamp` > 10 minutes (ya apna TTL) to "state expired" reject.
- `userId` = yahi woh user hai jiske saath Meta account link karna hai.

**Encryption:** Same key use karo jo app mein sensitive data ke liye use karte ho (e.g. 32-byte key for AES). Key env se aani chahiye (e.g. ENCRYPTION_KEY). Kabhi state mein plain userId mat bhejo.

---

## Step 4: Env variables

```env
META_ADS_APP_ID=your_app_id
META_ADS_APP_SECRET=your_app_secret
META_ADS_REDIRECT_URI=https://yourdomain.com/api/auth/meta-ads/callback
META_ADS_API_VERSION=v24.0
ENCRYPTION_KEY=your_32_byte_hex_key
```

- **META_ADS_REDIRECT_URI** exactly wahi hona chahiye jo Meta for Developers → App → Facebook Login settings → "Valid OAuth Redirect URIs" mein add kiya hai.
- **ENCRYPTION_KEY** state + access token encrypt karne ke liye; kabhi commit mat karo.

---

## Step 5: Frontend (minimal)

1. "Connect Meta" button pe click → backend se GET `/api/auth/meta-ads/connect` (ya tumhara path). Response mein `authUrl` aata hai.
2. `window.location.href = authUrl` (ya server-side redirect) — user Facebook pe chala jayega.
3. User permissions allow karega → Facebook tumhari **callback URL** pe redirect karega with `?code=...&state=...`.
4. Callback server-side handle hoga (Step 2). Phir tum success URL pe redirect karte ho — wahan "Meta account connected" message dikha sakte ho.

---

## Short summary (ek paragraph)

Meta account connect ke liye: (1) Connect endpoint banao jo current user ke liye encrypted state bana ke Meta OAuth URL return kare (client_id, redirect_uri, scope, state). (2) Callback endpoint banao jo code + state receive kare, state decrypt/verify karke userId nikale, code se access_token exchange kare, phir Meta se /me, /me/adaccounts, /me/accounts call karke ad account id + name aur Facebook Pages list le, access token ko **encrypt** karke DB mein AdAccount (platform meta, accountId, accountName, accessToken, connectedBy=userId, facebookPageIds) save kare (upsert), phir success page pe redirect kare. (3) State hamesha encrypted rahe (userId + timestamp + nonce), expiry check karo. (4) Env: META_ADS_APP_ID, META_ADS_APP_SECRET, META_ADS_REDIRECT_URI, META_ADS_API_VERSION, ENCRYPTION_KEY. Sab apne project ki language/framework mein implement karo.
