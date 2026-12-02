# 🏢 Vasantham Tiles & Sanitary Wares — Customer CRM

<p align="center">
  <img src="desktop/public/logo.png" alt="Vasantham CRM Logo" width="130" style="border-radius: 20px; box-shadow: 0 8px 24px rgba(0,0,0,0.15);" />
</p>

<p align="center">
  <strong>An Enterprise-Grade, Schema-Driven Multi-Platform Showroom CRM Ecosystem</strong>
</p>

<p align="center">
  <a href="#-architecture"><img src="https://img.shields.io/badge/Architecture-3--Tier%20Unified-3b82f6.svg?style=for-the-badge" alt="Architecture" /></a>
  <a href="#-tech-stack"><img src="https://img.shields.io/badge/Desktop-Electron%20%2B%20React%2018%20%2B%20Vite-06b6d4.svg?style=for-the-badge" alt="Desktop" /></a>
  <a href="#-tech-stack"><img src="https://img.shields.io/badge/Mobile-React%20Native%20%2B%20Expo%2057-10b981.svg?style=for-the-badge" alt="Mobile" /></a>
  <a href="#-tech-stack"><img src="https://img.shields.io/badge/Backend-Node.js%20%2B%20Express-8b5cf6.svg?style=for-the-badge" alt="Backend" /></a>
  <a href="#-tech-stack"><img src="https://img.shields.io/badge/Database-MongoDB%206.0%20Bundled-47a248.svg?style=for-the-badge&logo=mongodb&logoColor=white" alt="MongoDB" /></a>
  <a href="#-license"><img src="https://img.shields.io/badge/License-Proprietary-f59e0b.svg?style=for-the-badge" alt="License" /></a>
</p>

---

## 📑 Table of Contents

- [Overview](#-overview)
- [Key Features](#-key-features)
  - [1. Desktop CRM & Back-Office Hub](#1-desktop-crm--back-office-hub)
  - [2. Mobile Showroom Sales Floor App](#2-mobile-showroom-sales-floor-app)
  - [3. Backend API & Dynamic Schema Engine](#3-backend-api--dynamic-schema-engine)
- [System Architecture](#-system-architecture)
- [15 Supported Dynamic Field Types](#-15-supported-dynamic-field-types)
- [Tech Stack](#-tech-stack)
- [Project Directory Structure](#-project-directory-structure)
- [Quick Start Guide](#-quick-start-guide)
  - [Prerequisites](#prerequisites)
  - [One-Step Installation](#one-step-installation)
  - [Running the Applications](#running-the-applications)
- [Database Seeding & Automated Tests](#-database-seeding--automated-tests)
- [Default Login Credentials & Access Control](#-default-login-credentials--access-control)
- [Environment Configuration](#-environment-configuration)
- [System Requirements & Low-Resource Mode](#-system-requirements--low-resource-mode)
- [Packaging Standalone Windows Executable (.exe)](#-packaging-standalone-windows-executable-exe)
- [Mobile Device Pairing via QR Code](#-mobile-device-pairing-via-qr-code)
- [API Reference Snapshot](#-api-reference-snapshot)
- [License & Copyright](#-license--copyright)

---

## 🌟 Overview

**Vasantham CRM** is a purpose-built, high-performance Customer Relationship Management platform engineered specifically for **Vasantham Tiles & Sanitary Wares** (and adaptable for high-volume ceramic tile, bathware, sanitaryware showrooms, and building material distributors).

Showrooms face unique operational challenges:
- High foot-traffic walk-ins requiring rapid, frictionless mobile data entry on the sales floor.
- Multi-month construction project lifecycles (Foundation ➔ Brickwork ➔ Plastering ➔ Flooring ➔ Painting ➔ Completion).
- Evolving business requirements demanding dynamic form updates without mobile app store updates or redeployments.
- Coordinated follow-ups across sales executives with quotation tracking and lost sales intelligence.
- Zero-dependency local desktop deployments that run seamlessly offline with embedded databases.

Vasantham CRM solves this with a **unified 3-tier ecosystem**: a **Native Windows Desktop Hub**, an **Agile Mobile Sales Floor App**, and an **Intelligent Express/MongoDB Backend**.

---

## 🚀 Key Features

### 1. Desktop CRM & Back-Office Hub
*Powered by Electron, React 18, Vite, and Lucide React*

- **Executive Analytics Dashboard**: Real-time sales conversion funnels, walk-in trends, lead sources (Engineers, Architects, Masons, Walk-ins), and monthly revenue milestones.
- **Dynamic Drag-and-Drop Form Builder**: Visually design, reorder, validate, and publish customer intake schemas across 15 distinct field types with zero code changes.
- **Interactive Live Previews**: Test dynamic forms in both Desktop and interactive Phone Mockup simulator directly within the desktop interface.
- **Customer Directory & Pipeline Table**: Multi-column sorting, deep search, fuzzy filtering, customer lifecycle stages, and 1-click CSV/PDF export (using `jspdf` and `jspdf-autotable`).
- **Showroom Shift KPIs & Sales Targets**: Track executive targets, walk-ins handled, conversion rates, and closed deal values per staff member.
- **Follow-up Calendar & Schedule Sheet**: Color-coded overdue, today, and upcoming customer revisit dates with instant WhatsApp communication triggers.
- **Lost Sales Intelligence**: Track reasons for lost deals (price competition, brand unavailability, delays) to eliminate revenue leaks.
- **Showroom Staff & Access Control**: Manage showroom owners, managers, and sales executives with Role-Based Access Control (RBAC).
- **Showroom Branding Studio**: Customize showroom name, taglines, logo, and brand primary color dynamically across both desktop and mobile apps.
- **AI-Powered Business Reports**: Multi-model intelligence (Gemini & OpenAI) generating deep strategic insights on showroom performance, customer conversion, and inventory demands.
- **Embedded Database & Standalone Operation**: Automatically launches and manages bundled MongoDB 6.0 and Express backend processes without third-party installations.

---

### 2. Mobile Showroom Sales Floor App
*Powered by React Native, Expo SDK 57, and AsyncStorage*

- **100% Schema-Driven Form Engine**: The mobile app consumes published MongoDB schemas dynamically—new fields, labels, placeholders, or validation rules appear instantly without updating the app.
- **Clean, Minimalist Sales Rep UI**: Designed specifically for fast customer intake during showroom walk-throughs with high contrast, legible typography, and distraction-free entry fields.
- **1-Click WhatsApp Integration**: Pre-templated WhatsApp chats for quotations, catalogs, follow-ups, and order confirmations directly from the customer record.
- **Instant LAN QR Code Pairing**: Showroom staff can scan the pairing QR code from the Desktop app to link their mobile device to the local CRM server in seconds.
- **Mobile Shift KPI Tracker**: Sales executives can view their daily targets, walk-ins logged, quotations generated, and pipeline conversion on the go.
- **Quick Status Transitions**: Smooth transitions from *Walk-in* ➔ *Quotation* ➔ *Negotiation* ➔ *Order Confirmed* (with celebratory feedback).
- **Offline Resilient**: Local caching via `AsyncStorage` ensures form schemas and drafts remain accessible even with intermittent Wi-Fi.

---

### 3. Backend API & Dynamic Schema Engine
*Powered by Node.js, Express, Mongoose, and MongoDB*

- **Dynamic Validation Engine**: Validates client submissions against active schema constraints (types, min/max limits, regex patterns, required flags) server-side.
- **Atomic Sequence Generator**: Concurrency-safe customer code generation (e.g., `CUS-000001` or `VAS-000001`) with configurable prefixes, zero-padding, and step increments.
- **Automated Backup & Restore Engine**: Automated scheduled dumps, manual JSON/CSV exports, and disaster recovery restore tools.
- **Network Resilience & Connection Guards**: Automatic reconnection guards for MongoDB and network interface IP auto-sync for seamless LAN mobile access.
- **JWT Authentication & RBAC**: Secure JSON Web Tokens with strict role isolation between Showroom Owners and Sales Staff.

---

## 📐 System Architecture

```mermaid
flowchart TB
    subgraph Clients["Showroom Client Layer"]
        subgraph Desktop["Desktop Application (Electron + React 18)"]
            D1["Executive Dashboard"]
            D2["Drag-and-Drop Form Builder"]
            D3["Customer Pipeline & PDF Export"]
            D4["AI Business Reports & KPIs"]
            D5["Mobile Simulator & QR Pairing"]
        end

        subgraph Mobile["Mobile Sales App (React Native / Expo 57)"]
            M1["Dynamic Schema Renderer"]
            M2["Fast Customer Entry"]
            M3["1-Click WhatsApp Actions"]
            M4["Shift KPI Sheet"]
            M5["QR Scanner Auto-Pair"]
        end
    end

    subgraph Server["Backend Infrastructure (Node.js + Express)"]
        API["REST API Router & Auth Guard (/api/*)"]
        VAL["Dynamic Schema Validation Engine"]
        SEQ["Atomic Sequence Engine (CUS-000001)"]
        AI["AI Report Generator (Gemini / OpenAI)"]
        BAK["Automated Backup & Restore Service"]
    end

    subgraph Data["Persistence Layer"]
        DB[("MongoDB 6.0 Database\n(Embedded Local or Atlas Cluster)")]
    end

    Desktop -->|"HTTP / REST API (Port 5000)"| API
    Mobile -->|"LAN / Wi-Fi REST API (Port 5000)"| API
    API --> VAL
    API --> SEQ
    API --> AI
    API --> BAK
    VAL --> DB
    SEQ --> DB
    BAK --> DB
```

---

## 🎛️ 15 Supported Dynamic Field Types

The Form Builder engine enables showroom administrators to build custom customer intake forms using any combination of the following 15 field types:

| # | Field Type | Identifier | Showroom Use Case | Validation & Constraints |
|---|---|---|---|---|
| **1** | **Single-Line Text** | `text` | Customer Name, Site Address, Architect Name | Min/Max character lengths |
| **2** | **Paragraph / Long Text** | `textarea` | Special Notes, Delivery Directions, Tile Preferences | Multi-line text support |
| **3** | **Number** | `number` | Approx. Area (Sq.Ft), Bathrooms Count | Min/Max numerical bounds |
| **4** | **Phone Number** | `phone` | Primary & Alternate Mobile Numbers | Strict 10-digit Indian Mobile regex |
| **5** | **Email Address** | `email` | Invoicing & Quotation Email | RFC 5322 email pattern |
| **6** | **Date Picker** | `date` | Visit Date, Expected Delivery Date | ISO 8601 Date format (`YYYY-MM-DD`) |
| **7** | **Time Picker** | `time` | Preferred Call Time, Appointment Slot | Standard `HH:mm` format |
| **8** | **Date & Time Picker** | `datetime` | Scheduled Site Inspection Appointment | Full ISO datetime timestamp |
| **9** | **Checkbox (Boolean)** | `checkbox` | Sanitary Required, Tile Adhesive Required | True / False boolean toggle |
| **10** | **Radio Button Group** | `radio` | Decision Maker (Owner / Contractor / Architect) | Single select from configured list |
| **11** | **Single Dropdown Select** | `select` | House Construction Stage, Lead Source | Single option picker |
| **12** | **Multi-Select Chips** | `multiselect` | Requirement Categories (Tiles, Sanitary, CP Fittings) | Array of selected option tags |
| **13** | **Currency Amount** | `currency` | Tile Budget, Quotation Value, Advance Paid | Indian Rupee (`₹`) with formatting |
| **14** | **Website / URL** | `url` | Builder Portfolio, Architect Website | Standard URL regex validation |
| **15** | **Auto-Generated Sequence** | `auto_number` | Unique Customer ID (`CUS-000001`) | Backend atomic increment (read-only) |

---

## 💻 Tech Stack

### Desktop Application
- **Runtime & Packaging**: [Electron 30](https://www.electronjs.org/) + [electron-builder](https://www.electron.build/) (NSIS Installer & Portable Windows `.exe`)
- **Frontend Framework**: [React 18](https://react.dev/) + [Vite 5](https://vitejs.dev/)
- **Styling**: Modular Vanilla CSS Design System with Showroom Theme Variables
- **Icons**: [Lucide React](https://lucide.dev/)
- **Export & Utility**: [jsPDF](https://github.com/parallax/jsPDF) & [jspdf-autotable](https://github.com/simonbengtsson/jsPDF-AutoTable), [qrcode.react](https://github.com/zpao/qrcode.react)

### Mobile Application
- **Framework**: [React Native 0.86](https://reactnative.dev/) (React 19)
- **Tooling**: [Expo SDK 57](https://expo.dev/)
- **Camera & Barcode**: `expo-camera` (QR Pairing)
- **Local Cache**: `@react-native-async-storage/async-storage`
- **Gradients & Vector Icons**: `expo-linear-gradient`, `@expo/vector-icons`

### Backend API & Database
- **Server Framework**: [Node.js](https://nodejs.org/) & [Express 4](https://expressjs.com/)
- **Database & ODM**: [MongoDB 6.0](https://www.mongodb.com/) & [Mongoose 8](https://mongoosejs.com/)
- **Security & Auth**: [JSON Web Tokens (jsonwebtoken)](https://jwt.io/), [bcryptjs](https://github.com/dcodeIO/bcrypt.js)
- **AI Analytics**: Google Gemini Pro & OpenAI API Integrations

---

## 📂 Project Directory Structure

```text
customer-relationship-management/
├── backend/                        # Node.js Express REST API
│   ├── bin/                        # Embedded MongoDB binaries & tools
│   ├── src/
│   │   ├── config/                 # Database & environment configurations
│   │   ├── controllers/            # API Controllers (Auth, Forms, Customers, KPIs, AI)
│   │   ├── middlewares/            # JWT Auth guards, DB connection monitors
│   │   ├── models/                 # Mongoose schemas (Customer, Form, KPI, LostSale, User)
│   │   ├── routes/                 # Express endpoint routes
│   │   ├── services/               # AI analytics services (Gemini / OpenAI)
│   │   ├── tests/                  # Automated integration test suite
│   │   └── utils/                  # Database seeders (seedData.js, seedSamples.js)
│   ├── .env.example                # Backend environment configuration template
│   └── package.json
│
├── desktop/                        # Electron + React + Vite Desktop Application
│   ├── electron/                   # Electron main process (main.cjs) & window managers
│   ├── public/                     # App icons, logos, and static assets
│   ├── src/
│   │   ├── components/             # UI Components
│   │   │   ├── auth/               # Login & authentication modals
│   │   │   ├── customer-crm/       # Customer table, search, filters & export
│   │   │   ├── dashboard/          # Executive dashboard & metrics
│   │   │   ├── employees/          # Staff management views
│   │   │   ├── followups/          # Follow-up schedule sheet
│   │   │   ├── form-builder/       # Dynamic 15-field drag-and-drop builder
│   │   │   ├── form-preview/       # Live desktop & mobile schema previewer
│   │   │   ├── kpi/                # Daily showroom shift KPI tracker
│   │   │   ├── layout/             # Collapsible Sidebar & Header
│   │   │   ├── lost-sales/         # Lost sales intelligence center
│   │   │   ├── mobile-pairing/     # Showroom LAN QR code pairing engine
│   │   │   ├── mobile-simulator/   # Interactive phone simulator overlay
│   │   │   ├── reports/            # PDF and AI business report generator
│   │   │   └── settings/           # Sequence setup, branding & backup tools
│   │   ├── context/                # React Contexts (Auth, Branding, Customer)
│   │   ├── services/               # API client service layer
│   │   ├── styles/                 # Global styling system & theme variables
│   │   └── App.jsx                 # Main application controller
│   ├── start-desktop.js            # Desktop dev orchestrator (DB + Backend + Frontend + Window)
│   └── package.json
│
├── mobile/                         # React Native Expo Mobile Showroom Floor App
│   ├── assets/                     # Mobile splash, icons, and logo
│   ├── src/
│   │   ├── api/                    # API client with auto-discovery & fallbacks
│   │   ├── components/             # Dialogs and widgets: field renderers, QR scanner, KPI sheets, lead card
│   │   ├── screens/                # Full screens: leads list, lead form, lead detail, follow-ups
│   │   ├── hooks/                  # App logic: data loading, lead form, connection actions, WhatsApp
│   │   ├── ui/                     # Shared buttons, icons, tiles, text and animation kit
│   │   └── theme/                  # Showroom color palettes & typography tokens
│   ├── App.js                      # App shell: sign-in/connection state, navigation and the dialogs
│   └── package.json
│
├── scripts/                        # Standalone utility scripts
│   └── setup-bundled-mongodb.js    # Downloads & bundles portable MongoDB 6.0 for Windows
├── package.json                    # Root workspace manager & unified launch scripts
└── README.md                       # Master Documentation
```

---

## ⚡ Quick Start Guide

### Prerequisites
- [Node.js](https://nodejs.org/) (v18.x or v20.x LTS recommended)
- [npm](https://www.npmjs.com/) (v9.x or later)
- [Git](https://git-scm.com/)
- *(Optional)* [Expo Go App](https://expo.dev/go) on your iOS or Android device for mobile testing.
- *(Note)* You do **NOT** need to install MongoDB separately on Windows—the desktop environment can automatically download and run its own embedded MongoDB 6.0 instance!

---

### One-Step Installation
Clone the repository and install all dependencies across root, backend, desktop, and mobile in one command:

```bash
git clone https://github.com/varun-8/customer-relationship-management.git
cd customer-relationship-management
npm run install:all
```

---

### Running the Applications

#### Mode 1: Unified Desktop Mode (Recommended for Desktop Users)
Starts the backend, checks/spawns the local database, and launches the **Native Desktop Application Window**:
```bash
npm run dev
```

#### Mode 2: Browser Mode (Web Development)
Launches the Backend API and runs the Desktop UI in your favorite standard web browser:
```bash
npm run dev:browser
# Backend running on http://localhost:5000
# Web CRM accessible on http://localhost:5173
```

#### Mode 3: Mobile Application (Showroom Tablet / Phone)
Starts the Expo development server:
```bash
npm run dev:mobile
```
*Scan the generated QR code in your terminal or browser using the **Expo Go** app (Android/iOS).*

#### Mode 4: Full Stack Parallel Execution
Runs Backend, Desktop Frontend, and Mobile Expo simultaneously:
```bash
npm run dev:all
```

---

## 🧪 Database Seeding & Automated Tests

### 1. Seeding Default Showroom Data
Populate the database with initial showroom owner, staff credentials, default 23-field specification, customer code sequence, and sample customers:
```bash
npm run seed
```
To insert richer sample datasets for sales analytics and reports:
```bash
npm --prefix backend run seed:samples
```

### 2. Running Automated Backend Test Suite
Executes the comprehensive API test suite covering health checks, authentication, schema validation, customer creation, and sequence generation:
```bash
npm test
```

---

## 🤝 Referrers & Commission

Track the architects, engineers, masons and contractors who send you customers, the leads and orders each one brought, and the commission you owe them. Open **Referrers & Commission** in the desktop sidebar.

**How it works**
1. **Add referrers** (desktop *Add referrer*, or *New referrer* under **Referred By** on the lead form, desktop or phone). A mobile number can only be listed once.
2. **Set the rates** under *Rates & rules* (owner/admin): a percentage, a fixed amount, or different rates by order value, per referrer type. A single referrer can have their own rate. Rates start at 0%, so nothing is calculated until you set them.
3. **Pick the referrer on a lead** (the **Referred By** list, right after Lead Source). When that lead becomes an *Order Confirmed*, its commission is worked out automatically and waits for approval.
4. **Approve** commission (owner/admin) to make it count as *owed*, then **record payments** as you pay. A payment is never deleted, only cancelled with a reason.
5. Open a referrer to see their leads, commission, payments, a **PDF statement** and a WhatsApp summary. The Executive Dashboard shows what is waiting and what is owed.

**Rules worth knowing**
- *Owed* = approved commission minus payments that have not been cancelled (negative means paid in advance).
- Changing the order value, reopening or losing the order, removing the referrer, or deleting the customer updates or cancels the commission; the history is kept. A change after approval is flagged for review.
- Referrers added by a salesperson wait for the owner to confirm them: no commission can be approved or paid until then.
- Only the owner and admins see rates and amounts, approve, and pay. Staff with the *Referrers* menu can read and edit basic details. Other staff can only pick or add a referrer.
- *Only count leads entered from* (Rates & rules) keeps old leads from earning commission. Old referral leads with no referrer are listed under *Link old leads*.
- Referrers, commission, payments and rates are included in backup and restore.

## 🔐 Sign-in & Access Control

An **empty database** gets one account, the showroom owner:

| Login | First password |
|---|---|
| `vasantham` | the `ADMIN_PASSWORD` from `backend/.env`, or `vasantham@2026` if none is set |

> [!IMPORTANT]
> `vasantham@2026` is written in this source code, so treat it as public. **Change it right after the first sign-in**
> (desktop → **Employees** → edit your account). The app reminds you while a built-in password is in use.

- Every account has **one password**, used on both the desktop and the phone. When it changes, other devices must
  sign in again with the new one. No built-in password can override it.
- Staff accounts are created by the owner under **Employees**. There is no default staff login.
- Every request needs a sign-in. After 5 wrong passwords the device must wait 5 minutes.
- **Forgot a password?** On the CRM PC run `node scripts/reset-password.js` to list accounts, then
  `node scripts/reset-password.js <login-email> <new-password>`.
- Traffic on the showroom network is **not encrypted** (plain HTTP). Use a private, password-protected Wi-Fi.
- For a demo database with a sample staff login and customers: `npm --prefix backend run seed -- --demo`.

**Who can see and change what**

| Area | Owner / admin | Staff |
|---|---|---|
| Executive Dashboard figures | yes | only with the *Dashboard* menu |
| Daily KPI sheets and summaries | everyone's | their own, unless given the *KPI* menu (then the whole team's) |
| Lost-sale analytics, editing or reopening a lost sale | all | their own only |
| Customer ID numbering, branding, backup | yes | only with the *Settings* menu |
| Referrer rates, approving and paying commission | yes | no |

- The **last active owner** can never be deleted, switched off or made a normal staff member, and nobody can delete the account they are signed in with.
- The CRM refuses wrong input with a plain message instead of failing: negative or text amounts, impossible dates (31 February), amounts above 10,000,000,000, spaces in a login, and ID-numbering settings that would repeat IDs (such as a step of 0).
- The **name, mobile number and status** fields of the lead form cannot be removed, renamed or hidden in the Form Builder, because the app and reports depend on them.
- Each confirmed order remembers the **day it was confirmed**, so the Daily KPI sheet counts it on that day and editing an old order later never turns it into a new sale.

---

## ⚙️ Environment Configuration

### Backend Configuration (`backend/.env`)
Create a `.env` file in the `backend/` directory (see `backend/.env.example`):
```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/vasantham_crm
# Leave empty: a private key is created automatically on first run
JWT_SECRET=
# Data wipe (Developer Mode) stays off until you set your own key of 8+ characters
DEV_KEY=
NODE_ENV=development

# Optional AI Reporting Keys (Leave blank to use internal analytics engine)
GEMINI_API_KEY=your_gemini_api_key_here
OPENAI_API_KEY=your_openai_api_key_here
```

### Desktop Configuration (`desktop/.env`)
```env
VITE_SERVER_IP=localhost
VITE_API_URL=http://localhost:5000/api
```

### Mobile Configuration (`mobile/.env`)
When testing on a physical mobile device on the showroom floor, point the mobile app to your desktop server's local network IP:
```env
EXPO_PUBLIC_SERVER_IP=192.168.1.100
EXPO_PUBLIC_API_URL=http://192.168.1.100:5000/api
```
*(Alternatively, use the built-in QR Code Scanner in the mobile app to connect automatically without manual configuration).*

---

## 💻 System Requirements & Low-Resource Mode

The desktop app is built to run comfortably on modest showroom PCs. It starts three things — the Electron window, the Express API and an embedded MongoDB — and all three are tuned to stay small.

| | Minimum (works) | Recommended |
|---|---|---|
| **OS** | Windows 10 (64-bit) | Windows 10 / 11 (64-bit) |
| **RAM** | 4 GB total | 8 GB total |
| **CPU** | Dual-core | Quad-core |
| **Disk** | 1 GB free (app ≈ 320 MB installed, plus your data and backups) | SSD with 2 GB free |
| **Network** | Wi-Fi / LAN shared with the phones | Router with "AP / client isolation" **off** |

> These are guidance values, not a guarantee for every PC. Check **Task Manager → Details** while the app is running if you want exact numbers for your machine.

### What keeps it light
- **One process instead of two** – the API runs *inside* the Electron main process rather than in a separate Node process.
- **Capped database memory** – the embedded MongoDB is limited to a 256 MB cache (its smallest allowed value; the default is half of your RAM), 60 connections, compressed storage and no diagnostics collection.
- **Capped UI memory** – JavaScript heap limits, no GPU/shader cache, no background networking, spell-check, translation or auto-update components.
- **Lazy loading** – every screen is loaded only when you open it; the PDF engine (~425 KB) loads only when you export a PDF.
- **Quiet polling** – live refreshes run only while the window is visible and focused, one at a time, and skip re-rendering when nothing changed.
- **Slim installer** – only production dependencies are packaged (installer ≈ 93 MB; it was ≈ 135 MB before slimming).
- **Self-cleaning logs** – `app.log` rotates at 2 MB.

### Automatic "low-end" mode
On PCs with **≤ 4 GB RAM or ≤ 2 CPU cores** the app switches itself to a leaner profile: smaller memory ceilings, animations and smooth-scrolling disabled, fewer background threads. The profile is written to the log on every start (`Resource profile: …`).

Force it on or off with an environment variable (set it in *System Properties → Environment Variables* or in a shortcut):

| Variable | Effect |
|---|---|
| `VASANTHAM_LOW_END=1` | Always use the lean profile |
| `VASANTHAM_LOW_END=0` | Never use it (even on small PCs) |

### Tips for very old PCs
- Close browsers and other heavy programs while the CRM is open.
- Keep the app on an SSD if possible (the database lives in `%APPDATA%\vasantham-crm-desktop\mongodb_data`).
- Do not run the developer mode (`npm run dev:all`, which also starts the mobile Expo server) on the same low-memory machine — use the installed app instead.

---

## 📦 Packaging Standalone Windows Executable (.exe)

Vasantham CRM packages the Electron desktop app, the Express backend and a portable MongoDB 6.0 into one Windows installer:

```bash
# From the project root. Downloads MongoDB (first time only), stages a slim backend, builds the UI and the installers.
npm run build:exe
```

Output in `desktop/dist-exe/`:

| File | What it is |
|---|---|
| `Vasantham CRM Setup <version>.exe` | Installer (Start-menu + desktop shortcut, uninstaller). Installs per user — **no administrator rights needed**. |
| `Vasantham CRM <version>.exe` | Portable version — copy it anywhere and run it, nothing to install. |

**What the build does**
1. `setup-bundled-mongodb.js` – fetches `mongod.exe` once and bundles it.
2. `stage-backend.js` – copies the API source and installs **production-only** dependencies into `desktop/.stage/backend` (≈ 14 MB instead of ≈ 183 MB).
3. `vite build` – compiles the desktop UI.
4. `electron-builder` – produces the installer and the portable `.exe`.

**First run on a new PC**
- The embedded MongoDB starts automatically and stores data in `%APPDATA%\vasantham-crm-desktop\mongodb_data`.
- A one-time prompt, **"Allow mobile app connection"**, asks permission to open the firewall for phones (see below). Choose **Allow**.
- Logs: `%APPDATA%\vasantham-crm-desktop\logs\app.log`.

**Versioning is automatic.** The root `package.json` is the single source of truth. Every commit bumps the patch number (via `.githooks/pre-commit`) and syncs it to the desktop, backend, mobile (`app.json`, Android `versionCode`) and lockfiles. Use `npm run version:minor` / `version:major` for bigger releases, or `SKIP_VERSION_BUMP=1 git commit …` to skip once. The version shows in the desktop sidebar, the mobile Settings screen and `/api/health`.

---

## 📱 Mobile Device Pairing via QR Code

The phone talks **directly to the desktop PC over your local Wi-Fi / LAN** (no internet or cloud). This works the same in development and in the installed build, as long as the points below are true.

### What must be true for the phone to connect
1. **Same network** – the PC and the phone are on the same Wi-Fi / router. Guest Wi-Fi and routers with *AP / client isolation* block this.
2. **The desktop app is running** – the server only exists while the app is open.
3. **Windows Firewall allows port 5000 from the local network.** The installed app asks for this once:
   > **"Allow the Vasantham CRM mobile app to connect to this PC?" → Allow** (Windows then shows its normal administrator prompt).

   The rule is named `Vasantham CRM (mobile access)`, opens **only TCP 5000** and **only for the local subnet**. If you chose *Not now*, the app asks again after 7 days; or create the rule yourself (PowerShell **as Administrator**):
   ```powershell
   netsh advfirewall firewall add rule name="Vasantham CRM (mobile access)" dir=in action=allow protocol=TCP localport=5000 profile=any remoteip=localsubnet
   ```
4. **VPNs are off** on the PC and the phone while pairing (they hide the local network).

### Automatic connection
When the PC and phone are on the same network, the app finds the desktop by itself. No QR scan or IP address is needed.

- It tries the saved address first, then every address on the phone's own network range (`x.x.x.1` to `x.x.x.254`).
- It keeps trying while it is not connected or shows **Offline**, and again when you reopen the app or change Wi-Fi. This covers a PC whose IP address changed.
- After pairing, it only reconnects to that same PC (each desktop reports an ID at `/api/health`). To move to another PC, scan its QR code or tap **Auto-Detect**.
- After you choose **Disconnect**, it stays disconnected until you pair or search again.

Automatic search cannot cross network ranges, and routers or guest Wi-Fi with *AP / client isolation* block phone-to-PC traffic altogether.

### Pair the phone
1. In the **desktop app**, open **Mobile App Scanner** (Pair Mobile). A QR code appears.
2. Open the **mobile app** → **Scan QR Code** and scan it. The phone stores the server address and signs in.
3. Done — leads, follow-ups and KPIs sync both ways.

The QR contains **every usable LAN address of the PC**, best match first (real Wi-Fi/Ethernet; VPN, Docker, VM, Bluetooth and "169.254.x.x" adapters are ignored). The phone tests them all in parallel and keeps the one that answers.

### If the PC's IP address changes
Routers can hand the PC a new address. The mobile app **re-discovers the server automatically**: it re-checks the saved address and the PC's other addresses, then searches the network the phone is on (on 10.x and 172.x networks also the neighbouring address blocks). It checks again as soon as the phone switches network. If it still can't find it, scan the QR code again — no re-install needed.
Addresses in `mobile/.env` are used **only during development**; a built APK ignores them.
For a permanent fix, give the PC a **fixed / reserved IP** in your router (DHCP reservation).

### Building the mobile app (APK) so it still connects
The project is already configured for plain-HTTP connections to a PC on your LAN (Android cleartext traffic is enabled; iOS local-network access is declared):

```bash
cd mobile
npm install
npx eas build -p android --profile preview     # produces an installable .apk
```
- **Android:** `AndroidManifest.xml` has `usesCleartextTraffic` and a network-security config; `app.json` also sets it through `expo-build-properties`, so it survives a regenerated native project. **Do not remove these**, or a release build will silently refuse `http://` connections.
- **iOS:** `NSAllowsLocalNetworking` and the local-network usage text are set in `app.json`.
- The camera permission is requested the first time you scan the QR code.

### Quick connection check (from the phone's browser)
Open `http://<PC-IP>:5000/api/health`. If you see `{"status":"online", … "dbConnected":true}` the network and firewall are fine and the app will connect. If the page does not load, the cause is the network or firewall, not the app.

### Troubleshooting
| Symptom | Likely cause → fix |
|---|---|
| Phone shows **Offline / Cannot reach server** | Desktop app not running; different Wi-Fi; VPN on; guest/isolated Wi-Fi |
| Phone browser can't open `http://<PC-IP>:5000/api/health` | Firewall rule missing → run the `netsh` command above (Administrator), or reopen the desktop app and choose **Allow** |
| It worked yesterday, not today | PC got a new IP → open the app (auto-rescan) or scan the QR again; reserve a fixed IP in the router |
| Phones drop while the PC is unused | The PC went to sleep. While the CRM is open and the PC is **plugged in**, it stays awake (the screen may turn off). On battery, or if you press Sleep or close the lid, phones disconnect |
| "Phones are blocked from connecting" message | A Windows Firewall **Block** rule overrides the allow rule: *Windows Security → Firewall & network protection → Allow an app through firewall* → tick **Vasantham CRM** for Private and Public |
| "The CRM server cannot start" message | Another program is using port 5000. Close it or restart the PC |
| QR scan does nothing | Allow **Camera** permission for the mobile app in phone settings |
| Several network adapters on the PC (Wi-Fi + Ethernet + VPN) | All real LAN addresses are in the QR; the phone picks the one it can reach. Turn the VPN off if none works |
| Desktop is slow to start on an old PC | The first start initialises MongoDB (can take 20–40 s). Check `app.log` and see **Low-Resource Mode** above |

---

## 📡 API Reference Snapshot

| Method | Endpoint | Description | Access |
|---|---|---|---|
| `GET` | `/api/health` | Service health & database connectivity status | Public |
| `POST` | `/api/auth/login` | Staff & Owner authentication, returns JWT | Public |
| `GET` | `/api/customer-form` | Retrieves published dynamic customer form schema (with the **Referred By** list) | Authenticated |
| `GET` | `/api/referrers/options` | Referrers a lead can be linked to (names only) | Authenticated |
| `POST` | `/api/referrers` | Add a referrer (staff-added ones wait for the owner) | Authenticated |
| `GET` | `/api/referrers`, `/summary`, `/commissions`, `/:code` | Referrer list, totals, commission and one referrer's leads, commission and payments | Owner, admin, or staff with the Referrers menu |
| `PUT` | `/api/referrers/:code`, `/settings`, `/commissions/:id/amount` | Rates, confirmation and special amounts | Owner / admin |
| `POST` | `/api/referrers/commissions/approve`, `/:code/payouts`, `/payouts/:id/void` | Approve commission, record and cancel payments | Owner / admin |
| `POST` | `/api/customer-form/publish` | Publishes new schema version to desktop & mobile | Owner Only |
| `GET` | `/api/customers` | Paginated customer list with search & filter | Authenticated |
| `POST` | `/api/customers` | Creates new customer record with dynamic validation | Authenticated |
| `PUT` | `/api/customers/:id` | Updates customer details, quotation or stage | Authenticated |
| `GET` | `/api/kpi/summary` | Showroom daily shift performance & conversion KPIs | Authenticated |
| `POST` | `/api/lost-sales` | Records lost sale reasons & competitor notes | Authenticated |
| `GET` | `/api/sequence/customer_id` | Retrieves current customer sequence configuration | Authenticated |
| `POST` | `/api/ai-reports/generate` | Generates comprehensive showroom business analysis | Owner Only |
| `GET` | `/api/backup/export` | Downloads a complete backup (all records; no passwords) | Owner, or staff with Settings access |

---

## 📄 License & Copyright

Copyright © 2026 **Vasantham Tiles & Sanitary Wares**. All rights reserved.  
Built with pride for high-performance showroom retail operations.