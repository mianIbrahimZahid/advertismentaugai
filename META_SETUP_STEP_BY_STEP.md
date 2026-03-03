# Meta Marketing API – Step by Step Setup

Yeh guide **Use cases** wale screen se start hoti hai. Step follow karke aap: Connect Meta account → Upload products → Run campaigns, sab theek se chalwa sakte ho.

---

## Overview

| Step | Kya karna hai |
|------|----------------|
| 1 | **Create & manage ads with Marketing API** use case **Customize** karo |
| 2 | **Facebook Login for Business** mein Redirect URI aur config set karo |
| 3 | **App Review → Permissions and Features** se permissions request karo |
| 4 | **App roles** mein apna account **Tester** add karo (development test ke liye) |
| 5 | **Required actions** complete karo (agar koi pending ho) |
| 6 | App se **Connect Meta** test karo; approval ke baad **Publish** (optional) |

---

## Agar dono use cases ek hi app mein nahi hain (ye pehle karo)

Agar aapke paas **do alag apps** hain – ek mein sirf **Marketing API**, doosri mein sirf **Facebook Login** – to ek hi app mein dono chahiye. **Important:** "Create & manage ads with Marketing API" wali app **Business type** hoti hai – usme **Add use cases** ki list mein **Facebook Login** ka option **nahi aata**. Isliye Option B use karna padta hai.

### Pehle ye check karo (Marketing API app mein)

**Marketing API APP** open karo → **left sidebar** poora scroll karo. Kya **"Facebook Login for Business"** (ya **"Facebook Login"**) kahi dikh raha hai?  
- **Agar haan:** Uspe click karo → **Settings** → **Valid OAuth Redirect URIs** set karo (Step 2). Phir Option A ki zaroorat nahi.  
- **Agar nahi:** Neeche **Option B** follow karo (purani app use karo).

### Option A: Sirf tab use karo jab Facebook Login sidebar mein dikhe

Agar Marketing API app ki **sidebar** mein hi **Facebook Login for Business** dikh jaye (Add use cases se nahi, seedha menu mein), to:

1. **Facebook Login for Business** pe click karo → **Settings**.
2. **Valid OAuth Redirect URIs** mein apna callback URL add karo (Step 2).
3. **.env** mein isi Marketing API app ka **App ID** aur **App Secret** use karo.

### Option B: Purani app use karo (jab Facebook Login list mein na dikhe) — **ye use karo**

Jab Marketing API app mein "Add use cases" list mein **Facebook Login wala use case show hi na ho**, to **jis app mein pehle se Facebook Login hai** usi app ko use karo aur usme **Marketing API** use case add karo. **"Create & manage ads with Marketing API"** usually **Add use cases** ki list mein **dikhta hai** (consumer/normal app mein).

1. **Purani app** open karo (jis mein Facebook Login / Redirect URI pehle se set hai).
2. **Use cases** page pe jao → **"Add use cases"** pe click karo.
3. List mein **"Create & manage ads with Marketing API"** dhoondo aur **Add** karo.
4. Add ke baad **Customize** karo → permissions (ads_management, ads_read, business_management, catalog_management, pages_show_list) set karo (Step 1, Step 1.1).
5. **.env** mein **isi purani app** ka **App ID** aur **App Secret** daalo (App settings → Basic se).

Ab **ek hi app** mein Facebook Login (redirect URI) + Marketing API (ads, catalog) dono honge.

### Summary

| Situation | Kya karna hai |
|-----------|----------------|
| Marketing API app ki **sidebar** mein "Facebook Login for Business" dikh raha hai | Wahi app use karo, Settings se Redirect URI set karo (Option A). |
| "Add use cases" mein Facebook Login **nahi** dikh raha | **Purani app** use karo, usme **"Create & manage ads with Marketing API"** **Add use cases** se add karo (Option B). |

**Important:** Connect Meta / OAuth ke liye **ek hi app** ka App ID + App Secret use hota hai. Jis app mein redirect URI set hai **aur** jis mein Marketing API use case hai, usi app ka **App ID** aur **App Secret** apni **.env** mein daalo.

---

## Step 1: Use case "Create & manage ads with Marketing API" customize karo

**Jahan ho:** Use cases page (jo screenshot mein hai).

1. **"Create & manage ads with Marketing API"** wale card pe **Customize** button pe click karo.  
   *(Ye wahi use case hai jo ads create/manage aur product catalog ke liye chahiye.)*

2. Jo bhi fields maange (e.g. Business, Ad accounts, platforms):
   - **Business / Ad account:** Apna Meta Business Manager ya ad account link karo (jis pe aap admin ho).
   - **Platforms:** Website / Web add karo; agar app hai to platform accordingly choose karo.

3. **Save** karke bahar aao.

### 1.1 Agar "Permissions and features" wala page khula hai (Customize ke andar)

Jab **Customize** click karne ke baad left sidebar mein **Permissions and features** dikhe aur table mein permissions ki list ho:

| Permission | Status | Kya karna hai |
|------------|--------|----------------|
| **Ads Management Standard Access** | Ready for testing | Kuch mat karo – already on hai. |
| **ads_management** | Ready for testing | Kuch mat karo – already on hai. |
| **ads_read** | Ready for testing | Kuch mat karo – already on hai. |
| **business_management** | Ready for testing | Kuch mat karo – already on hai. |
| **catalog_management** | (blank) | **"+ Add"** pe click karo – product catalog mein products add karne ke liye zaroori hai. |
| **pages_show_list** (agar list mein ho) | (blank) | **"+ Add"** karo – Facebook Pages list ke liye. |

- **catalog_management** ke saamne **+ Add** zaroor click karo (products upload ke liye).
- Add ke baad agar **Save** / **Confirm** dikhe to kar do.
- Phir **Step 2** (Facebook Login → Redirect URI) pe chale jao.

**Note:** "Create & manage app ads with Meta Ads Manager" use case **mat** use karo ads/catalog ke liye – usme likha hai "Does not include access to Marketing API".

---

## Step 2: Facebook Login for Business – Redirect URI aur config

OAuth login ke liye redirect URI set karna zaroori hai. Ye setting **kahan** hai:

### 2.1 Redirect URI kahan milta hai

**Option A – Use cases ke andar (sabse common):**

1. **Left sidebar** mein **Use cases** pe click karo.
2. **Facebook Login for Business** (ya **Facebook Login**) pe click karo – agar dropdown ho to use cases list se ye choose karo.
3. Andar **Settings** (ya **Configurations**) open karo.
4. Page pe **Valid OAuth Redirect URIs** (ya **Redirect URIs**) ka section milega – wahan URLs add karo.

**Option B – Seedha sidebar se:**

1. **Left sidebar** scroll karo; **Facebook Login for Business** (ya **Facebook Login**) dikhega.
2. Uspe click karo → **Settings** (ya **Configurations**) open karo.
3. **Valid OAuth Redirect URIs** wala box dhoondo.

**Option C – Agar yahan nahi mile:**

- **App settings** → **Basic** open karo. Kabhi-kabhi **App Domains** / **Website** yahan hota hai; **Valid OAuth Redirect URIs** zyadatar **Facebook Login** / **Facebook Login for Business** ke **Settings** mein hi hota hai.

### 2.2 Kya add karna hai

**Valid OAuth Redirect URIs** mein ye dono URLs add karo (ek line pe ek, ya comma se alag – jo UI allow kare):

- Local: `http://localhost:3000/api/auth/meta-ads/callback`
- Production: `https://advertismentaugai.netlify.app/api/auth/meta-ads/callback`

*(Trailing slash optional; agar error aaye to bina slash wala try karo.)*

**Save** karo.

### 2.3 Extra (agar option dikhe)

- **Client OAuth Login** ya **Web OAuth Login** → **Yes** enable karo (browser se login ke liye).

---

## Step 3: App Review → Permissions and Features (sabse important)

**Invalid Scopes** error isliye aata hai kyunki ye permissions abhi app ke liye **approved (Advanced Access)** nahi hain. Inhe yahan se request karna padta hai.

### 3.1 Permissions page kholna

**Option A – Sidebar se:**  
Left sidebar → **App Review** (ya Review → App Review) → **Permissions and Features** tab.

**Option B – Direct URL (reliable):**  
Browser mein open karo (apna **App ID** daal kar):

```
https://developers.facebook.com/apps/YOUR_APP_ID/app-review/permissions-and-features/
```

Example: `https://developers.facebook.com/apps/888501623927426/app-review/permissions-and-features/`

### 3.2 Ye permissions dhoondo aur Request karo

Page pe **Ctrl+F** (ya Cmd+F) se search karo aur har ek ke saamne **Request** / **Request advanced access** pe click karo:

| Permission | Kaam |
|------------|------|
| **ads_management** | Ads create, edit, manage |
| **ads_read** | Ad accounts aur reports read |
| **business_management** | Business / Ad accounts access |
| **pages_show_list** | User ki Facebook Pages list |
| **catalog_management** | Product catalog mein products add/update (catalog ads ke liye) |

### 3.3 Submission form kya bharna hai

Har permission (ya group) ke liye Meta typically ye maangta hai:

1. **Use case / description (short):**  
   *"Users connect their Meta ad account to our dashboard to manage ad campaigns, upload products to their catalog, and run campaigns."*

2. **Step-by-step instructions (English):**
   - User logs into our app.
   - From dashboard they click "Connect Meta" / "Connect account".
   - They sign in with Facebook and grant the requested permissions.
   - They are redirected back with their ad account connected; they can then add products and create campaigns.

3. **Privacy Policy URL:**  
   `https://advertismentaugai.netlify.app/privacy` (ya apna live URL).

4. **App icon:** Agar maanga ho to **App settings → Basic** se 1024×1024 icon upload karo.

5. **Screen recording (agar maanga):**  
   Login → Connect Meta → permission grant → redirect tak poora flow, 1080p, clear English UI.

Phir **Submit for Review** / **Continue** karo.  
Review 2–3 din (kabhi 1 hafta) lag sakta hai. **Jab tak approval nahi aati, normal users ko "Invalid Scopes" dikhega** – isliye Step 4 zaroori hai.

---

## Step 4: App roles – Apna account Tester add karo (development ke liye)

App **Unpublished / Development** mode mein hai to **sirf wohi users** permissions grant kar sakte hain jo app pe **role** rakhte hain (Admin, Developer, Tester). Isliye apna Facebook account **Tester** bana lo taake aap khud Connect Meta test kar sako.

1. **Left sidebar** → **App roles** (ya **Roles**) open karo.

2. **Testers** (ya **Add Testers**) section mein jao.

3. Apna **Facebook account** add karo jis se aap app pe login karke "Connect Meta" try karoge:
   - Email ya Facebook profile se invite bhej sakte ho, ya
   - Agar option ho to direct **Tester** add karo.

4. Invitation accept karo (agar email aaya ho) – usi account se ab Connect Meta try karo.

**Result:** Development mode mein **Tester/Admin/Developer** wale account ko ye scopes allow honi chahiye, **Invalid Scopes** nahi aana chahiye.  
Jab App Review approve ho jaye, tab **bina role wale users** bhi connect kar paayenge (app Live hone ke baad).

---

## Step 5: Required actions check karo

1. **Left sidebar** → **Required actions** open karo.

2. Jo bhi pending items hon (e.g. Privacy Policy, App icon, Business verification) – unhe complete karo.

3. Agar **Business verification** maanga ho aur aap production mein sab users ke liye connect karna chahte ho to woh bhi submit karna padega (docs: [Business Verification](https://developers.facebook.com/docs/apps/business-verification)).

---

## Step 6: Connect flow test karo

1. **Usi Facebook account** se app login karo jo aapne **Tester** (ya Admin) banaya hai.

2. Dashboard se **Connect Meta** / **Connect account** pe click karo.

3. Facebook login + permission screen aani chahiye; **Continue** / **Allow** karo.

4. Redirect ke baad ad account connected dikhna chahiye.

5. Agar ab bhi **Invalid Scopes** aaye to check karo:
   - Kya aap **Tester** wale account se login ho?
   - **Permissions and Features** pe request **submit** ki thi? (Approval se pehle bhi Tester ko allow hota hai.)

---

## Checklist (quick reference)

- [ ] **Step 1:** "Create & manage ads with Marketing API" use case → **Customize** kiya, Save.
- [ ] **Step 2:** Facebook Login for Business → **Valid OAuth Redirect URIs** add kiye (localhost + production).
- [ ] **Step 3:** App Review → Permissions and Features se **ads_management, ads_read, business_management, pages_show_list, catalog_management** request kiye, form bhara, Submit.
- [ ] **Step 4:** App roles → apna account **Tester** add kiya.
- [ ] **Step 5:** Required actions complete kiye.
- [ ] **Step 6:** Tester account se Connect Meta test kiya – redirect tak poora flow chal raha hai.

---

## Approval ke baad (optional: app public karna)

- **App Review** approve hone ke baad **Permissions and Features** pe status **Approved** dikhega.
- Jab app **Live / Published** karna ho to **Publish** (sidebar) se app public kar sakte ho – uske baad koi bhi user (bina app role ke) Connect Meta use kar sakta hai, jab tak aap requested permissions maintain karte ho.

---

## Useful links

- [Marketing API – Get Started](https://developers.facebook.com/docs/marketing-api/get-started/)
- [Marketing API – Authorization](https://developers.facebook.com/docs/marketing-api/get-started/authorization)
- [App Review](https://developers.facebook.com/docs/app-review)
- [App modes (Development vs Live)](https://developers.facebook.com/docs/development/build-and-test/app-modes/)
- [App roles (Testers)](https://developers.facebook.com/docs/development/build-and-test/app-roles/)
