<div align="center">

<img src="desktop/public/logo.png" alt="Vasantham CRM Logo" width="112" />

# 🏢 Vasantham Tiles & Sanitary Wares — CRM

**Schema-Driven Multi-Platform Showroom CRM, Quotations & Commission Ecosystem**

![Version](https://img.shields.io/badge/Version-1.0.89-2563EB?style=for-the-badge)
![Desktop](https://img.shields.io/badge/Desktop-Electron%20%2B%20React%2018%20%2B%20Vite-06B6D4?style=for-the-badge)
![Mobile](https://img.shields.io/badge/Mobile-React%20Native%20%2B%20Expo%2058-10B981?style=for-the-badge)
![Backend](https://img.shields.io/badge/Backend-Node.js%20%2B%20Express%204-8B5CF6?style=for-the-badge)
![Database](https://img.shields.io/badge/Database-MongoDB%206.0%20Bundled-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![License](https://img.shields.io/badge/License-Proprietary-F59E0B?style=for-the-badge)

[Overview](#-overview) · [Features](#-key-features) · [Architecture](#-system-architecture) · [Quick Start](#-quick-start) · [Shortcuts](#-keyboard-shortcuts) · [Packaging](#-packaging-windows-exe) · [API Reference](#-api-reference-snapshot)

</div>

---

## 🌟 Overview

**Vasantham CRM** is a unified, offline-capable showroom management platform built for **Vasantham Tiles & Sanitary Wares** (and adaptable for tile, bathware, sanitaryware, and building-material showrooms).

It solves real showroom workflows end to end:

- **Walk-in to Confirmed Order** — fast mobile intake on the floor, atomic customer IDs, repeat-phone detection, and duplicate merging.
- **Professional Quotations & E-Signing** — itemized quotes with room grouping, sq.ft → box/wastage math, adhesive/grout estimation, revision threads (`-R1`, `-R2`), custom templates, and digital signatures.
- **Referrer & Commission Ledger** — track architects, engineers, masons, and contractors with automatic commission calculation, approval guards, and PDF statements.
- **Real-Time Multi-Device Sync** — live Server-Sent Events (`/api/events`) keep desktop tabs and connected LAN phones synchronized without heavy polling.
- **Zero-Cloud Windows Deployment** — bundles Electron, Express, and embedded MongoDB 6.0 into one installer with automatic daily local + off-PC mirror backups.

---

## 📑 Table of Contents

- [Key Features](#-key-features)
- [Quotations, Templates & E-Signing](#-quotations-templates--e-signing)
- [Referrers & Commission](#-referrers--commission)
- [System Architecture](#-system-architecture)
- [15 Supported Dynamic Field Types](#-15-supported-dynamic-field-types)
- [Tech Stack](#-tech-stack)
- [Project Directory Structure](#-project-directory-structure)
- [Quick Start](#-quick-start)
- [Keyboard Shortcuts & UX Flow](#-keyboard-shortcuts--ux-flow)
- [Database Seeding & Tests](#-database-seeding--tests)
- [Sign-in & Access Control](#-sign-in--access-control)
- [Environment Configuration](#-environment-configuration)
- [System Requirements & Low-Resource Mode](#-system-requirements--low-resource-mode)
- [Packaging Windows `.exe`](#-packaging-windows-exe)
- [Mobile Device Pairing (LAN / QR)](#-mobile-device-pairing-lan--qr)
- [API Reference Snapshot](#-api-reference-snapshot)
- [License & Copyright](#-license--copyright)

---

## 🚀 Key Features

| Module | What It Does |
|---|---|
| **Executive Dashboard** | Monthly & yearly target pacing, revenue conversion funnels, overdue follow-ups, lost sales summary, and referrer commission totals. Owner sees a live **Target % pill** in the top bar from any tab. |
| **Customers & Leads** | Paginated directory with dynamic columns, sticky headers & actions column, multi-select **BulkActionBar** (bulk reassign staff, bulk reschedule follow-ups, export selected CSV), **Duplicate Phone Merge** modal, and field-level **Change History** (`auditLog`). |
| **Quotations & Catalog** | Product catalog with optional quote rates, itemized quotes, room/area grouping, wastage & adhesive/grout estimator, revision threads, additional charges, order confirmation with advance/balance tracking, PDF/HTML export, and customer e-signing. |
| **Follow-up Sheet** | Time-bucketed tabs (Overdue, Today, Upcoming, Future), `280ms` debounced live search, multi-select bulk actions, live SSE refresh, and status-synced WhatsApp templates. |
| **Lost Sales Intel** | Track competitor wins, price gaps, and lost reasons; reopen deals as Win-Back; jump straight from a **declined quotation** to Log Lost Sale. |
| **Referrers & Commission** | Partner directory, flexible rate rules, automatic order commissions, month filtering, unsettled-balance approval warnings, payout ledger, and PDF statements. |
| **Daily Showroom KPI** | Walk-in → Quote → Order funnel, monthly activity ribbon, live SSE updates, staff breakdown, and RFC 4180 UTF-8 CSV export (excludes lost sales from quote totals). |
| **Reports & Export Center** | Executive Revenue, Leads & Pipeline, Follow-up Logs, Lost Sales Intel, Staff Matrix, **Quotations Pipeline & Conversion**, and **Referrers & Commission Payouts** — all with PDF & CSV parity, plus optional Gemini/OpenAI AI strategic reports. |
| **Showroom Staff** | Role-based menu permissions, per-staff activity stats (`leads`, `quotes`, `orders`, `overdueFollowups`), `lastLoginAt` tracking, CSV export, and owner quick password reset. |
| **Mobile App Scanner** | Live LAN QR code pairing with memoized payload, connected device monitoring, remote disconnect, and live SSE device updates. |
| **Settings & Backups** | Showroom branding, dynamic 15-field Form Builder, atomic ID sequence setup, **Quotation Template Customizer**, **WhatsApp Status Templates** (synced desktop ↔ mobile), and daily auto-backup with **optional off-PC mirror path**. |

---

## 🧾 Quotations, Templates & E-Signing

- **Customizable Template Engine** (*Settings → Quotation Template*, owner-only): choose `classic`, `modern`, or `minimal` layouts, toggle header/metadata/column visibility, customize payment details, bank/UPI info, footer terms, and owner signatory image with a sticky live preview.
- **Optional Catalog Pricing**: add products with or without a fixed rate (`Quote rate`), import CSV catalogs with optional prices, and save custom line items straight back into the catalog inline.
- **Room Grouping & Auto Adhesive/Grout Estimator**: tag lines with a room/area (e.g., *Living Floor*, *Master Bath*), view room subtotals on HTML quotes, and auto-calculate suggested **Tile Adhesive (20 kg bags ≈ 1 / 40 sq.ft)** and **Tile Grout (1 kg packs ≈ 1 / 35 sq.ft)** from entered tile area.
- **Revision Threads & Order Confirmation**: create revisions (`QT-00012` → `QT-00012-R1` → `-R2`) with `vs prev` delta indicators, track `additionalCharges` (delivery, unloading, grouting) outside product discounts/tax, and convert accepted quotes via **Confirm Order & Advance** (recording advance paid, balance due, and payment mode).
- **End-to-End E-Signing**: capture customer signatures directly via desktop Canvas pad, mobile modal, or shareable public signing link (`POST /api/quotations/public/:id/sign`).
- **Quick Lifecycle Actions**: live filters (search, expiring/expired, staff, month), CSV export, inline duplicate/delete/approve/reject, **WhatsApp expiry reminders**, and **Declined → Log Lost Sale** shortcut.

---

## 🤝 Referrers & Commission

Track architects, engineers, masons, and contractors who send customers, along with leads, confirmed orders, and commissions owed.

1. **Add referrers** (*Referrers → Add referrer* or inline under **Referred By** on desktop/mobile lead forms). Duplicate mobile numbers are blocked.
2. **Configure rates** (*Rates & rules*, owner/admin): percentage, fixed amount, or value slabs per referrer type (or per-referrer override). Defaults to `0%`.
3. **Automatic calculation**: linking a referrer on a lead and marking it **Order Confirmed** creates a pending commission automatically.
4. **Approval & payment safety**:
   - Commissions linked to confirmed quotations with an unpaid balance show an amber **Balance due** pill and trigger a confirmation warning before approval.
   - Payments are never deleted — only voided with a recorded reason.
   - Staff-added referrers wait for owner confirmation before any commission can be approved or paid.
5. **Filtering & statements**: filter commissions by month (`YYYY-MM`), view/export PDF statements and WhatsApp summaries, and track owed totals right on the Executive Dashboard.

> **Balance formula:** `Owed = Approved Commission − Non-Voided Payouts` *(negative means paid in advance)*.

---

## 📐 System Architecture

```mermaid
flowchart TB
    subgraph Clients["Showroom Client Layer"]
        subgraph Desktop["Desktop App (Electron + React 18 + Vite)"]
            D1["Dashboard · Customers · Follow-ups"]
            D2["Quotations · Catalog · E-Sign"]
            D3["Referrers · KPI · Lost Sales"]
            D4["Reports · Staff · Settings · QR Hub"]
        end

        subgraph Mobile["Mobile Sales App (React Native / Expo 57)"]
            M1["Dynamic Schema Form Engine"]
            M2["Leads · Follow-ups · KPI Sheet"]
            M3["Mobile Quotations & PDF / E-Sign"]
            M4["Synced WhatsApp & QR Auto-Pair"]
        end
    end

    subgraph Server["Backend API (Node.js + Express 4)"]
        API["REST API Router & JWT Guard (/api/*)"]
        SSE["Live Events Hub (SSE /api/events)"]
        VAL["Dynamic Schema & Input Validation"]
        SEQ["Atomic Sequence Engine (CUS / QT)"]
        AI["AI Report Service (Gemini / OpenAI)"]
        BAK["Backup & Off-PC Mirror Service"]
    end

    subgraph Data["Persistence Layer"]
        DB[("MongoDB 6.0\n(Embedded Local or Atlas)")]
        MIR["Optional Mirror Folder\n(OneDrive / Drive / USB / LAN)"]
    end

    Desktop -->|"HTTP REST (Port 5000)"| API
    Mobile -->|"LAN Wi-Fi REST (Port 5000)"| API
    SSE -.->|"Real-time invalidation"| Desktop
    API --> VAL
    API --> SEQ
    API --> AI
    API --> BAK
    API --> SSE
    VAL --> DB
    SEQ --> DB
    BAK --> DB
    BAK -.->|"Auto-copy & retention"| MIR
```

---

## 🎛️ 15 Supported Dynamic Field Types

<details>
<summary><strong>Click to expand the 15 Form Builder field types</strong></summary>

| # | Field Type | Identifier | Showroom Use Case | Validation & Constraints |
|---:|---|---|---|---|
| 1 | **Single-Line Text** | `text` | Customer Name, Site Address, Architect | Min/Max length |
| 2 | **Paragraph / Long Text** | `textarea` | Notes, Delivery Directions, Tile Specs | Multi-line text |
| 3 | **Number** | `number` | Approx. Area (Sq.Ft), Bathrooms Count | Min/Max bounds |
| 4 | **Phone Number** | `phone` | Primary & Alternate Mobile | 10-digit Indian mobile regex |
| 5 | **Email Address** | `email` | Invoicing & Quotation Email | RFC 5322 email pattern |
| 6 | **Date Picker** | `date` | Visit Date, Expected Delivery | ISO `YYYY-MM-DD` |
| 7 | **Time Picker** | `time` | Preferred Call Time | `HH:mm` format |
| 8 | **Date & Time Picker** | `datetime` | Site Inspection Appointment | ISO timestamp |
| 9 | **Checkbox (Boolean)** | `checkbox` | Sanitary / Adhesive Required | Boolean toggle |
| 10 | **Radio Button Group** | `radio` | Decision Maker (Owner / Architect) | Single select |
| 11 | **Single Dropdown** | `select` | House Stage, Lead Source | Single option picker |
| 12 | **Multi-Select Chips** | `multiselect` | Categories (Tiles, Sanitary, CP) | Tag array |
| 13 | **Currency Amount** | `currency` | Tile Budget, Quote Value, Advance | INR (`₹`) formatting |
| 14 | **Website / URL** | `url` | Builder / Architect Portfolio | URL validation |
| 15 | **Auto-Generated Sequence** | `auto_number` | Unique Customer ID (`CUS-000001`) | Atomic read-only increment |

</details>

---

## 💻 Tech Stack

| Layer | Technologies |
|---|---|
| **Desktop** | Electron 30, electron-builder, React 18, Vite 5, Lucide React, jsPDF, jspdf-autotable, qrcode.react, Vanilla CSS Design System |
| **Mobile** | React Native 0.86 (React 19), Expo SDK 57, `expo-camera`, `@react-native-async-storage/async-storage`, `expo-linear-gradient`, `@expo/vector-icons` |
| **Backend** | Node.js, Express 4, Mongoose 8, MongoDB 6.0 (bundled portable on Windows), JWT (`jsonwebtoken`), `bcryptjs`, `compression`, SSE (`/api/events`) |
| **AI Reports** | Optional Google Gemini & OpenAI integrations (plus copyable ChatGPT / Gemini analysis prompts) |

---

## 📂 Project Directory Structure

```text
customer-relationship-management/
├── backend/                          # Node.js + Express REST API
│   ├── bin/                          # Embedded MongoDB binaries (Windows)
│   └── src/
│       ├── config/                   # Database & env config
│       ├── controllers/              # Auth, Customers, Forms, Quotations, Referrers, KPI, LostSales, Users, Settings, Backups, AI
│       ├── middlewares/              # JWT auth, role guards, readCache + SSE invalidation, customer validation
│       ├── models/                   # 18 Mongoose models (Customer, Quotation, Catalog*, Referrer, Commission, Payout, DailyKPI, User, ...)
│       ├── routes/                   # 16 REST route modules
│       ├── services/                 # AI analytics services (Gemini / OpenAI)
│       ├── tests/                    # Automated API integration tests
│       └── utils/                    # liveEvents (SSE), quotation math & HTML renderer, seeders, network helpers
│
├── desktop/                          # Electron + React 18 + Vite app
│   ├── electron/                     # Main process (main.cjs), firewall & power guards
│   ├── public/                       # App icons & showroom logo
│   └── src/
│       ├── components/
│       │   ├── auth/                 # Login & logout confirmation
│       │   ├── common/               # BulkActionBar, ConfirmDialog, SignaturePad, ConnectionErrorState
│       │   ├── customer-crm/         # CustomerListTable, CustomerDetailModal (audit log), CustomerFormModal, DuplicateMergeModal
│       │   ├── dashboard/            # ExecutiveDashboardView, YearlyDashboardView, SalesTargetModal
│       │   ├── employees/            # EmployeeManagementView (stats, last login, CSV, Reset PW)
│       │   ├── followups/            # FollowupSheetView, FollowupLogModal
│       │   ├── form-builder/         # Drag-and-drop 15-field builder
│       │   ├── form-preview/         # Live schema preview modal
│       │   ├── kpi/                  # DailyKpiView (funnel, monthly ribbon, live SSE)
│       │   ├── layout/               # Sidebar (hover chunk preloading), Header (+ New menu, Target pill)
│       │   ├── lost-sales/           # LostSalesView, LostSaleDetailModal, WinBackModal
│       │   ├── mobile-pairing/       # Live QR pairing & connected device manager
│       │   ├── mobile-simulator/     # Interactive phone mockup preview
│       │   ├── quotations/           # QuotationsPanel, QuotationBuilderModal, QuotationTemplateSettings, CatalogSettingsView
│       │   ├── referrers/            # ReferrersView, ReferrerDetailModal, RatesPanel, PayoutModal
│       │   ├── reports/              # ReportsView (7 reports w/ PDF & CSV parity)
│       │   └── settings/             # Branding, WhatsApp templates, Sequence, Backup + Mirror, DataImport
│       ├── context/                  # Auth, Branding, Customer, FormBuilder, Toast, ToneDown
│       ├── hooks/                    # useEscapeKey (LIFO stack), useLiveEvents (SSE), useVisiblePolling
│       ├── services/                 # Central API client + SSE stream URL helper
│       ├── styles/                   # index.css, premium.css, tables.css
│       └── utils/                    # reportPdfGenerator (exportToCSV), whatsappHelper, viewPreloaders, clipboard
│
├── mobile/                           # React Native Expo showroom floor app
│   └── src/
│       ├── api/                      # Auto-discovering LAN API client
│       ├── components/               # Field renderers, QR scanner, MobileQuotationModal, WhatsAppTemplateModal
│       ├── hooks/                    # Data loaders, lead form, connection actions
│       ├── screens/                  # Leads list, lead form, lead detail, follow-ups
│       ├── theme/                    # Color & typography tokens
│       ├── ui/                       # Shared buttons, tiles, icons, animations
│       └── utils/                    # Synced status-driven WhatsApp templates
│
├── scripts/                          # Build, packaging & maintenance utilities
│   ├── setup-bundled-mongodb.js      # Downloads portable MongoDB 6.0 (Windows)
│   ├── stage-backend.js              # Stages slim production-only backend
│   ├── version.js                    # Syncs root version across desktop, backend, mobile
│   ├── reset-password.js             # CLI password recovery tool
│   ├── launch-exe.js                 # Launches built Windows executable
│   ├── after-pack-bump.cjs           # Packaging hook
│   ├── sample-data.js                # Demo dataset helper
│   └── setup-git-hooks.js            # Installs pre-commit version sync hook
└── package.json                      # Root scripts & single source of truth version
```

---

## ⚡ Quick Start

### Prerequisites
- [Node.js](https://nodejs.org/) v18 or v20 LTS
- [npm](https://www.npmjs.com/) v9+
- [Git](https://git-scm.com/)
- *(Optional)* [Expo Go](https://expo.dev/go) for testing the mobile app on a phone
- **No separate MongoDB install required on Windows** — the desktop launcher automatically downloads and manages bundled MongoDB 6.0.

### Install All Workspaces
```bash
git clone https://github.com/varun-8/customer-relationship-management.git
cd customer-relationship-management
npm run install:all
```

### Run Modes

| Command | Mode | Description |
|---|---|---|
| `npm run dev` | **Desktop App** *(recommended)* | Starts local DB, Express backend, and native Electron window |
| `npm run dev:browser` | **Browser Dev** | Backend on `http://localhost:5000` + Vite UI on `http://localhost:5173` |
| `npm run dev:mobile` | **Mobile App** | Starts Expo dev server (scan QR with Expo Go) |
| `npm run dev:all` | **Full Stack** | Runs Backend, Desktop Frontend, and Mobile Expo together |

---

## ⌨️ Keyboard Shortcuts & UX Flow

| Shortcut / Action | Behavior |
|---|---|
| `Ctrl + N` / `Cmd + N` | Open **Add Customer** modal from any tab |
| `Ctrl + K` / `Cmd + K` | **Context-aware search**: focuses the active tab's search bar (or jumps to Customers & Leads if none) |
| `Ctrl + B` | Collapse / expand the navigation sidebar |
| `Esc` | Closes strictly the **topmost** active modal (LIFO stack) — prompts before discarding unsaved quotation edits |
| **Header `+ New` menu** | Quick jump to **Add Customer**, **Quotations**, or **Referrers** from any screen |
| **Hover / focus sidebar items** | Preloads lazy view chunks before click for near-instant switching |
| **Full-screen portaled modals** | All backdrop dialogs render into `document.body` via `createPortal` with unified blur and z-index layering |
| **State-preserving refresh** | Manual refresh syncs data in-place without resetting scroll position, search text, or active sub-tabs |

---

## 🧪 Database Seeding & Tests

```bash
# Seed initial owner account, default schema, and sequence config
npm run seed

# Seed richer sample analytics & demo datasets
npm --prefix backend run seed:samples

# Seed demo database with sample staff login and customers
npm --prefix backend run seed -- --demo

# Run automated backend API test suite
npm test
```

---

## 🔐 Sign-in & Access Control

An empty database starts with one owner account:

| Login | Initial Password |
|---|---|
| `vasantham` | `ADMIN_PASSWORD` from `backend/.env` (or `vasantham@2026` if unset) |

> [!IMPORTANT]
> The published setup password works only on the showroom PC. Set a private password before signing in from a phone (**Showroom Staff → Edit** or **Reset PW**). Every account shares one password across desktop and mobile; resetting or changing it immediately signs out older sessions (`passwordVersion` bump).

- After **5 wrong passwords**, sign-in pauses for **5 minutes**.
- **Forgot password?** Run `node scripts/reset-password.js` to list accounts, then `node scripts/reset-password.js <login-email> <new-password>`.
- LAN traffic runs over **plain HTTP**. Use a private, password-protected showroom network, restrict port 5000 to trusted devices in the PC firewall, and never forward it to the internet. For untrusted networks, use a trusted HTTPS endpoint or private VPN. Public HTTP addresses are rejected by the mobile client.
- Upgrade the backend and both clients together. Live updates require an authenticated `POST /api/events/ticket`. Use the one-time ticket within 15 seconds at `GET /api/events?ticket=…`. The stream renews after five minutes. Older clients must update for live notifications.
- If MongoDB is unavailable the server retries the configured database and reports it offline. It no longer switches to another database. Check the configured URI and existing data directory before starting service.

### Pipeline and report compatibility

Confirm orders with an explicit stage and a positive order amount. Free-text notes, estimates and tile budgets do not establish a sale. Historical orders without a recorded value still appear as orders, but their estimates no longer count as sales. Review these records against actual invoices before correcting them. A saved shift replaces the calculated figures for that person and day, even for an explicit zero. Other staff retain their calculated figures. A saved team sheet overrides the whole day for team totals. Order-level CRM reports still show the underlying orders.

The form field `data.status` takes priority on legacy records. The top-level stage is the fallback, except for lifecycle flags such as `archived`. Customer edits accept either field and reject conflicting values. Reads do not migrate the database. Full backups preserve original fields.

### Review checks

Run `npm ci` in the root, backend, desktop and mobile directories using Node 24. Run `node scripts/check-audits.cjs`, `npm test` with a dedicated local `TEST_MONGODB_URI` ending in `_test` (the suite drops it), `npm --prefix desktop test`, `node --test mobile/tests/*.mjs`, `npm run build:desktop` and `npm --prefix mobile run build -- --max-workers 1`. CI reports all audit findings and blocks newly affected high or critical packages. Review the known exceptions separately, particularly MongoDB/Mongoose, Electron tooling, Vite and tar. Recheck the Windows installer and mobile devices before releasing upgrades.

<details>
<summary><strong>Role & Permission Matrix</strong></summary>

| Area | Owner / Admin | Staff |
|---|---|---|
| Executive Dashboard & Target Pill | Full access | Only with *Dashboard* menu |
| Daily KPI sheets & summaries | All staff | Own only, unless given *KPI* menu |
| Lost-sale intel & reopen | All records | Own records only |
| Customer ID sequence, branding, backup & template | Full access | Only with *Settings* menu |
| Referrer rates, approvals & payouts | Full access | Read/edit basics with *Referrers* menu; pick/add only otherwise |
| Staff password reset & deletion | Full access | No (last active owner can never be removed or deactivated) |

</details>

---

## ⚙️ Environment Configuration

### Backend (`backend/.env`)
```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/vasantham_crm
# Leave empty to auto-generate a private secret on first run
JWT_SECRET=
# Developer Mode data wipe stays disabled until set (8+ chars)
DEV_KEY=
NODE_ENV=development

# Optional AI reporting keys (leave blank to use built-in analytics/prompts)
GEMINI_API_KEY=
OPENAI_API_KEY=
```

### Desktop (`desktop/.env`)
```env
VITE_SERVER_IP=localhost
VITE_API_URL=http://localhost:5000/api
```

### Mobile (`mobile/.env` — dev only)
```env
EXPO_PUBLIC_SERVER_IP=192.168.1.100
EXPO_PUBLIC_API_URL=http://192.168.1.100:5000/api
```
*(In production APKs, the mobile app ignores `.env` and auto-discovers or pairs via QR code.)*

---

## 💻 System Requirements & Low-Resource Mode

| Spec | Minimum | Recommended |
|---|---|---|
| **OS** | Windows 10 (64-bit) | Windows 10 / 11 (64-bit) |
| **RAM** | 4 GB | 8 GB |
| **CPU** | Dual-core | Quad-core |
| **Disk** | 1 GB free | SSD with 2 GB free |
| **Network** | Shared Wi-Fi / LAN | Router with *AP / client isolation* **off** |

- **Lean architecture**: in-process Express inside Electron, MongoDB cache capped at 256 MB, lazy-loaded routes + PDF engine, SSE invalidation replacing tight polling, rotating `app.log` (2 MB).
- **Auto low-end profile**: PCs with ≤ 4 GB RAM or ≤ 2 cores automatically switch to reduced ceilings & minimal animations. Override via `VASANTHAM_LOW_END=1` or `VASANTHAM_LOW_END=0`.
- **Database path**: `%APPDATA%\vasantham-crm-desktop\mongodb_data`
- **Backups**: daily auto-backups (30 retained) plus an optional **Secondary Off-PC Mirror** (OneDrive, Google Drive, USB, or LAN share) configured in *Settings → Backup*.

---

## 📦 Packaging Windows `.exe`

```bash
npm run build:exe
```

Outputs in `desktop/dist-exe/`:

| File | Description |
|---|---|
| `Vasantham CRM Setup <version>.exe` | Per-user NSIS installer (Start menu + desktop shortcut, no admin required) |
| `Vasantham CRM <version>.exe` | Portable single-file executable |

The build pipeline runs `version.js sync` → `setup-bundled-mongodb.js` → `stage-backend.js` → `vite build` → `electron-builder --win`. Patch versions auto-bump on commit via `.githooks/pre-commit` (use `SKIP_VERSION_BUMP=1` to skip once).

---

## 📱 Mobile Device Pairing (LAN / QR)

The phone connects directly to the desktop PC over local Wi-Fi (no cloud required).

1. Keep PC and phone on the **same Wi-Fi** (no Guest Wi-Fi, no VPN, *AP isolation* off) with the desktop app open.
2. Allow TCP port `5000` on the local subnet when prompted (or run in Administrator PowerShell):
   ```powershell
   netsh advfirewall firewall add rule name="Vasantham CRM (mobile access)" dir=in action=allow protocol=TCP localport=5000 profile=any remoteip=localsubnet
   ```
3. Open **Mobile App Scanner** in desktop → scan the QR code from the mobile app.
4. Quick test from the phone browser: `http://<PC-IP>:5000/api/health` → expect `{"status":"online", ... "dbConnected":true}`.

<details>
<summary><strong>Mobile APK build & troubleshooting</strong></summary>

```bash
cd mobile && npm install
npx eas build -p android --profile preview
```
Keep `usesCleartextTraffic` (Android) and `NSAllowsLocalNetworking` (iOS) enabled in `app.json` so plain-HTTP LAN connections work in release builds.

| Symptom | Likely Cause → Fix |
|---|---|
| Phone shows **Offline** | Desktop app closed, different Wi-Fi, VPN on, or guest/isolated network |
| Browser can't open `/api/health` | Firewall rule missing → add the `netsh` rule above or click **Allow** on prompt |
| Stopped working next day | PC IP changed → reopen app (auto-rescan), rescan QR, or set DHCP reservation |
| Drops when PC is idle | PC went to sleep (stays awake while plugged in with app open) |
| Server cannot start | Another program uses port `5000` → close it or restart PC |
| QR scan does nothing | Grant **Camera** permission in phone settings |

</details>

---

## 📡 API Reference Snapshot

| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/api/health` | Server health, version, LAN addresses & DB status | Public |
| `GET` | `/api/events` | Real-time SSE change stream (one-time `?ticket=` from authenticated POST `/api/events/ticket`) | Authenticated |
| `POST` | `/api/auth/login` | Login with email/username & password (tracks `lastLoginAt`) | Public |
| `GET` / `POST` | `/api/customer-form`, `/publish` | Read or publish versioned dynamic form schema | Auth / Owner |
| `GET` / `POST` / `PUT` | `/api/customers`, `/:id` | List, create & update customers (records `auditLog`) | Authenticated |
| `POST` | `/api/customers/bulk-update` | Bulk reassign salesperson or reschedule follow-up | Authenticated |
| `GET` / `POST` | `/api/customers/duplicates`, `/merge` | Detect & merge duplicate 10-digit phone records | Authenticated |
| `GET` / `POST` | `/api/quotations`, `/:id/revise` | List, create, edit & revise quotations (`-R1`, `-R2`) | Authenticated |
| `POST` | `/api/quotations/:id/sign`, `/public/:id/sign` | Internal or public-link customer e-signature | Auth / Public link |
| `POST` | `/api/quotations/:id/confirm-order` | Convert accepted quote to confirmed order w/ advance | Authenticated |
| `GET` / `POST` | `/api/catalog/*` | Manage quotation categories & items (optional price) | Authenticated |
| `GET` / `POST` / `PUT` | `/api/referrers/*` | Referrers, commissions (`?month=`, payment balance), payouts | Menu / Owner |
| `GET` / `POST` | `/api/followups`, `/:id/log` | Time-bucketed follow-ups & call activity logging | Authenticated |
| `GET` / `POST` | `/api/kpi/summary`, `/api/lost-sales` | Daily showroom KPIs & lost sales competitor intel | Authenticated |
| `GET` / `POST` | `/api/users` (`?withStats=1`), `/:id/reset-password` | Staff directory w/ activity stats & quick password reset | Auth / Owner |
| `GET` / `PUT` | `/api/settings/whatsapp-templates` | Synced status-driven WhatsApp templates | Auth / Owner |
| `GET` / `POST` | `/api/backup/config`, `/run`, `/export`, `/restore` | Daily backups, off-PC mirror path, full JSON export/restore | Owner / Settings |
| `POST` | `/api/ai-reports/generate` | AI business analysis (Gemini / OpenAI) | Owner |

---

## 📄 License & Copyright

Copyright © 2026 **Vasantham Tiles & Sanitary Wares**. All rights reserved.  
Built for fast, reliable, offline-first showroom retail operations.
