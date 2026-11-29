# Budget Bot

A free budgeting app for your phone. Log what you spend, see where your money goes, save up for things, and ask "can I buy this?"

## How to use it (the 1-minute version)

- **Yellow + button:** add money you spent or got. Pick a category, type the amount, done.
- **Home:** the big number is how much you have **left to spend** this month. "Free to spend" is what's left after bills that are still coming.
- **Activity:** every purchase. Tap one to change or delete it. **Calendar** shows which days you spent the most. **Reports** shows the bigger picture.
- **Chat:** text it like a friend, e.g. "spent $12 on lunch" or "can I buy $60 shoes?" Tap **Help** to see everything it understands.
- **Plan:** set your monthly budget, savings goals, and bills that repeat (like Spotify).
- **⚙ Settings:** sign in, hide amounts, backups.
- **Don't know your monthly income?** In setup, tap **🤔 I'm not sure**. Enter your allowance, job hours and side money, and it works out a monthly number. Or pick a starter budget, log what you get for a few weeks, then tap **⚙ → Run setup again** and it fills in your real average.
- **Made a mistake?** Tap **Undo** on the message at the bottom, or text "undo".

It's free (no subscriptions), works offline, and your data stays private.

---

## Publish it on GitHub (about 10 minutes, works from a phone or computer)

1. **Make a GitHub account** at github.com if you don't have one.
2. **Create a repository:** tap **+ → New repository**.
   - Name: `budget-bot`
   - Set it to **Public** (free GitHub Pages needs a public repo; your *data* still stays on your phone, only the app code is public).
   - Tap **Create repository**.
3. **Upload the files:** on the new repo page, tap **Add file → Upload files** (or "uploading an existing file"). Unzip `budget-bot.zip` first, then select **all the files inside it**:
   `index.html`, `app.js`, `brain.js`, `sync.js`, `firebase-config.js`, `sw.js`, `manifest.webmanifest`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `README.md`
   Make sure they sit at the top level of the repo, not inside a folder. Tap **Commit changes**.
4. **Turn on GitHub Pages:** go to the repo's **Settings → Pages**.
   - Source: **Deploy from a branch**
   - Branch: **main**, folder **/ (root)** → **Save**
5. Wait 1–2 minutes and refresh the Pages settings. Your app's address appears at the top:
   `https://YOUR-USERNAME.github.io/budget-bot/`

## Turn on login & sync (optional, free, about 15 minutes)

This lets you sign in with email (or Google) and see the same data on any phone. It uses Firebase, Google's app backend, on its free **Spark plan** (no credit card).

1. Go to **console.firebase.google.com** and sign in with a Google account. Tap **Create a project**, name it `budget-bot`, and turn **off** Google Analytics.
2. **Turn on sign-in:** left menu **Build → Authentication → Get started**.
   - Under *Sign-in method*, enable **Email/Password** (just the first switch) → Save.
   - Optional: also enable **Google** → pick your support email → Save.
3. **Allow your website:** Authentication → **Settings → Authorized domains → Add domain** → type `YOUR-USERNAME.github.io` (no https://, no /budget-bot).
4. **Create the database:** **Build → Firestore Database → Create database**. Choose a location near you (e.g. `us-west`), and start in **production mode**.
5. **Lock it down so only you can read your data:** open the **Rules** tab, replace everything with this, and tap **Publish**:
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{uid} {
         allow read, write: if request.auth != null && request.auth.uid == uid;
       }
     }
   }
   ```
6. **Get your app's settings:** tap the gear ⚙ → **Project settings** → scroll to *Your apps* → tap the **</>** (Web) icon → nickname `Budget Bot` → **Register app** (skip Hosting). Copy the `firebaseConfig = { ... }` values it shows.
7. **Paste them into `firebase-config.js`:** in your GitHub repo, open `firebase-config.js` → tap the ✏️ pencil → replace `window.FIREBASE_CONFIG = null;` with:
   ```
   window.FIREBASE_CONFIG = {
     apiKey: "…",
     authDomain: "…",
     projectId: "…",
     storageBucket: "…",
     messagingSenderId: "…",
     appId: "…"
   };
   ```
   (Use your real values.) Commit changes. It's fine that these are public — the rules from step 5 are what keep your data private.
8. Wait a minute, open the app, tap the **⚙ gear** (top right) → **Account & sync**, and tap **Create account**. Your existing entries are uploaded automatically.

**On another phone:** install the app the same way. On the welcome screen tap **I already have an account · Sign in**, and sign in with the same email and password. Everything shows up. Changes sync within a couple of seconds whenever you have internet; without internet the app keeps working and syncs next time you open it online.

**Signing out** removes the data from that phone only; it stays safe in your account.

**Google sign-in** opens a pop-up window, which some installed home-screen apps block. If it doesn't work, use email and password.

## Install it on your phone

**iPhone (must use Safari):**
1. Open your app's address in **Safari**.
2. Tap the **Share** button (square with an arrow).
3. Scroll down and tap **Add to Home Screen**, then **Add**.
4. Open **Budget** from your home screen. It opens full-screen like a real app.

**Android (Chrome):**
1. Open the address in **Chrome**.
2. Tap **Install app** when it pops up, or tap **⋮ → Add to Home screen / Install app**.

## What you can text it

| You text | It does |
|---|---|
| `spent $14 on lunch and $6 on boba` | logs both as Food |
| `got paid $90 for tutoring` | logs income |
| `spent 20 on gas yesterday` / `on friday` / `on 11/20` | logs with that date |
| `set food budget to 150` | changes a monthly budget |
| `goal laptop $600` / `I want to save 300 for a bike` | creates a savings goal (you can have several) |
| `add $20 to laptop` / `take $10 from bike` / `goals` | moves money in or out of a goal, lists goals |
| `I already have $150 saved for laptop` | sets how much a goal already has |
| `spotify $10.99 every month` / `netflix 15.49 monthly on the 5th` / `allowance $80 every month on the 1st` | adds a recurring bill or income that logs itself automatically |
| `bills` / `cancel spotify` | lists recurring items, stops one |
| `can I buy $60 shoes?` / `should I get airpods for $129?` / `I want to buy a $250 jacket` | answers "Yes", "Yes, but it's tight" or "No" in two short lines |
| `what's my balance?` | everything you've logged in, minus out, plus this month's numbers |
| `put starbucks in fun` | teaches it a category (it also learns when you change a category while editing) |
| `how much can I spend today?` / `am I on track?` / `how can I save money?` | quick answers from your own numbers |
| `what did I buy today?` / `how much did I spend at starbucks?` | lists or totals your purchases |
| `20% off $50` / `split $60 between 3` / `tip on $40` | quick money math |
| `what is a credit score?` | short explanations of money terms |
| `how much did I spend on food this week?` | adds it up (also: today, last week, last month) |
| `how much is left?` / `how much food left` | money left this month, and safe-to-spend after bills |
| `where am I overspending?` | categories over budget |
| `summary` · `list` · `undo` · `delete last` · `help` | shortcuts |

Categories: Food, Transport, Shopping, Fun, School, Subscriptions, Gifts, Other.

## Backups

Without login & sync, your data lives in the app on one phone. If you clear Chrome's site data or reset the phone, it's gone. So every so often tap **⚙ → Download backup**. To move phones, install the app there and tap **⚙ → Restore from backup**. With login & sync on, just sign in.

**⚙ → Export spreadsheet (CSV)** downloads all your transactions for Google Sheets or Excel.

**Already published an earlier version?** Upload all 11 new files over the old ones (Add file → Upload files). The new `app.js` is required. **Keep your own `firebase-config.js`** if you already filled it in, so don't upload the blank one over it. Your data, including your old savings goal, carries over automatically. Close and reopen the app to see the new version.

## Updating the app

Edit or re-upload files in the GitHub repo, then open `sw.js` and change the version (for example `budget-bot-v7` to `budget-bot-v8`) so phones pick up the new version. The app checks for updates whenever it has internet, and the change shows after you close and reopen it.

## Customizing

- **Default budgets:** edit `DEFAULT_BUDGETS` near the top of `brain.js` (or just text "food budget 150").
- **Setup budget split:** edit `SPLIT` in `app.js` (percent of income per category).
- **Keywords for categories:** edit `KEYWORDS` in `brain.js`, e.g. add `|in-n-out` to Food.
