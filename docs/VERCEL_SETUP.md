# Vercel settings

The API needs three settings per environment. The owner enters them in
Vercel; they are never written in this repository, a chat or an email.

| Name | Preview | Production |
|---|---|---|
| `APP_ENV` | `demo` | `live` |
| `DATABASE_URL` | transaction pooler string of **tc-tacos-demo** (`chjxhlkqzhbslwaivphn`) | transaction pooler string of **tc-tacos** (`ucqtwzywzspwkgsiqmgz`) |
| `APP_ORIGINS` | `https://ttc-tony-git-section-09-mooneydzander-dels-projects.vercel.app` | `https://ttc-tony.vercel.app` |

- **`APP_ENV`** says which environment the deployment is. Each database is
  stamped `demo` or `live`; if the two disagree the API answers 503 and reads
  nothing. Mixing them up cannot leak data, but it does switch the API off.
- **`DATABASE_URL`** is the only secret. Only the server function reads it.
- **`APP_ORIGINS`** lists the site addresses that may send sign-ins and
  changes. Public pages work without it. No trailing slash; separate several
  with commas. When a custom domain is added, add it here. For another
  branch's preview, add that branch's address.

## 1. Copy the connection string (Supabase)

1. Open the project in the Supabase dashboard. **Check the name at the top:**
   `tc-tacos-demo` for Preview.
2. Click **Connect**, choose **Transaction pooler** and copy the string. It
   looks like this (the `aws-…` part can differ, so copy it, don't type it):
   `postgresql://postgres.<project-ref>:[YOUR-PASSWORD]@aws-…-us-west-1.pooler.supabase.com:6543/postgres`
   The port must be **6543**. The "direct connection" string does not work
   from Vercel without IPv6.
3. Replace `[YOUR-PASSWORD]`, brackets included, with the database password.
   Supabase does not show it again after creation. If it is not saved
   anywhere, use **Reset database password** in the same window; nothing uses
   the current one yet. A generated password with letters and digits only
   avoids the need to percent-encode characters such as `#`, `?`, `&`, `/`, `@`.
4. Leave out `?sslmode=…`. The server always verifies the certificate and
   ignores TLS options in the string.

## 2. Enter the settings (Vercel)

1. Vercel → project **ttc-tony** → **Settings** → **Environment Variables**.
2. Add each name twice, once per environment with its own value. For the Preview
   values tick **Preview only**; for the Production values **Production only**.
   Never tick both for the same value. For Preview leave the branch choice on
   all preview branches: picking branches creates a separate entry for each.
3. Mark `DATABASE_URL` as **Sensitive / Secret**, so it cannot be read back.
4. Do not add a `NEXT_PUBLIC_` or similar prefix to any name.

Enter Preview first. Production can wait until migration 0009 has been
approved and applied to live; until then production has no API.

## 3. Redeploy and check

Settings only apply to new deployments: Deployments → latest `section-09` →
**⋯** → **Redeploy**.

| `/api/health` on the preview | Meaning |
|---|---|
| 200, `"ok":true`, header `X-App-Environment: demo` | Connected to the demo database |
| 503 `environment_not_configured` | `APP_ENV` missing or misspelled, or not redeployed |
| 503 `environment_mismatch` | `DATABASE_URL` points at the other database |
| 503 without a reason | `DATABASE_URL` missing |
| 500 | `DATABASE_URL` is wrong or the database is unreachable; code `28P01` in the logs means wrong password |

If everything is entered correctly and it still answers 500, the free Supabase
project may be asleep: open it in the Supabase dashboard and wait until the
Table Editor loads.

Vercel → Logs shows the technical code, never the connection string.
