# MY CONNECT – Enterprise Telecalling ERP & CRM Platform

**Tagline:** *"One Platform. Every Branch. Every Customer. Every Connection."*

MY CONNECT is a full-stack multi-branch Telecalling ERP and CRM web application built with React, Vite, Tailwind CSS, Node.js, Express, MongoDB (Mongoose), JWT Authentication, and Socket.IO. It enables organizations operating across multiple branches to manage branches, departments, employees, unique phone extensions, customer leads, simulated calls, post-call dispositions, follow-up reminders, and live analytics from a single centralized platform.

---

## Project Folder Structure

This repository includes a complete standalone downloadable archive (**`MY-CONNECT.zip`**) organized into cleanly separated `frontend/` and `backend/` folders for local development in VS Code:

```text
MY-CONNECT/
├── frontend/                   # React + Vite + Tailwind CSS client (Port 5173)
│   ├── public/
│   ├── src/
│   │   ├── api/                # Axios HTTP client with in-memory JWT interceptor
│   │   ├── components/         # Reusable layout, modals, tables, stat cards
│   │   ├── context/            # Auth, Socket.IO, and Toast notification providers
│   │   ├── pages/              # Dashboards, Branches, Employees, Leads, Calling, Reports
│   │   ├── types/              # Shared frontend TypeScript types & helpers
│   │   ├── App.tsx             # Role-protected React Router routes
│   │   ├── index.css           # Tailwind CSS styles
│   │   └── main.tsx            # Frontend entry point
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts          # Dev server + /api & /socket.io proxy to backend
│   └── .env.example
│
├── backend/                    # Node.js + Express + Mongoose + Socket.IO API (Port 5000)
│   ├── config/                 # Database connection & persistence store
│   ├── models/                 # Mongoose schemas (9 collections)
│   ├── routes/                 # Modular REST API routes with RBAC enforcement
│   ├── middleware/             # JWT authentication & role authorization middleware
│   ├── utils/                  # Business rules, security sanitizers, unit tests
│   ├── scripts/
│   │   └── seed.ts             # Standalone seed script for demo branches, users & leads
│   ├── types.ts
│   ├── server.ts               # Express + Socket.IO HTTP server entry point
│   ├── package.json
│   ├── tsconfig.json
│   └── .env.example
│
├── README.md                   # Complete setup, keys, and architecture guide
└── .gitignore
```

---

## VS Code Setup Instructions (Step by Step)

### Prerequisites

Install these two tools on your computer before starting:

1. **Node.js (v18 or newer)** – Download from [https://nodejs.org](https://nodejs.org) (LTS version recommended). Verify installation by running `node -v` and `npm -v`.
2. **Visual Studio Code** – Download from [https://code.visualstudio.com](https://code.visualstudio.com).
3. **MongoDB (Optional for quick start, recommended for full database mode)** – Either a free cloud cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) or local MongoDB Community Server.

---

### STEP 1: Download the Project Folder

Download the project archive from your workspace export button. Inside the downloaded workspace, locate the standalone **`MY-CONNECT.zip`** file (which contains the separated `frontend/` and `backend/` folders).

*(Note: If you prefer running the unified root workspace directly without extracting `MY-CONNECT.zip`, see the **Alternative Single-Terminal Mode** note after Step 11.)*

---

### STEP 2: Extract the ZIP File

1. Right-click **`MY-CONNECT.zip`** on your computer.
2. Select **Extract All...** (Windows) or double-click the ZIP file (macOS).
3. Save the extracted **`MY-CONNECT`** folder somewhere easy to find, such as `Desktop/MY-CONNECT` or `Documents/MY-CONNECT`.

---

### STEP 3: Open the Project in VS Code

1. Open **Visual Studio Code**.
2. Click **File → Open Folder...** from the top menu bar.
3. Select the extracted **`MY-CONNECT`** folder and click **Select Folder / Open**.
4. You should now see `backend/`, `frontend/`, `README.md`, and `.gitignore` in the left Explorer panel.

---

### STEP 4: Open Two Terminals in VS Code

You need **two terminals** (one for the backend server and one for the frontend app):

1. In VS Code, click **Terminal → New Terminal** (or press `` Ctrl + ` ``).
2. Click the **`+`** icon in the top-right of the terminal panel to open a second terminal.
3. You can rename or keep track of them as **Terminal 1 (Backend)** and **Terminal 2 (Frontend)**.

---

### STEP 5: Install Backend Dependencies

In **Terminal 1 (Backend)**, make sure you are inside the `MY-CONNECT` root folder, then move into `backend` and install packages:

```bash
cd backend
npm install
```

---

### STEP 6: Install Frontend Dependencies

In **Terminal 2 (Frontend)**, move into the `frontend` folder and install packages:

```bash
cd frontend
npm install
```

---

### STEP 7: Configure Environment Variables

1. Inside the **`backend/`** folder, find the file named **`.env.example`**.
2. Create a new file in the **`backend/`** folder named **`.env`** and copy the contents of `backend/.env.example` into `backend/.env`:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
JWT_SECRET=my_connect_local_jwt_secret_change_in_production_2026
MONGODB_URI=
EXOTEL_API_KEY=
EXOTEL_API_TOKEN=
PLIVO_AUTH_ID=
PLIVO_AUTH_TOKEN=
```

3. Inside the **`frontend/`** folder, creating `frontend/.env` is **optional** because Vite automatically proxies `/api` and `/socket.io` requests to `http://localhost:5000`. If you run the backend on a different port or server, copy `frontend/.env.example` to `frontend/.env` and update `VITE_API_URL` and `VITE_SOCKET_URL`.

---

### STEP 8: Connect MongoDB

You have **three options** for the database:

- **Option A – MongoDB Atlas (Free Cloud Database, Recommended):**
  1. Create a free account at [https://cloud.mongodb.com](https://cloud.mongodb.com).
  2. Click **Build a Database** → choose the **M0 Free** tier → create a cluster.
  3. Under **Database Access**, create a database user (username + password).
  4. Under **Network Access**, click **Add IP Address** → select **Allow Access from Anywhere (`0.0.0.0/0`)** for development.
  5. Go to **Database → Connect → Drivers**, copy the Node.js connection string, replace `<password>` with your database user password, and add `/myconnect` before `?retryWrites=true`.
  6. Paste it into `backend/.env`:
     ```env
     MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/myconnect?retryWrites=true&w=majority
     ```

- **Option B – Local MongoDB Server:**
  1. Install MongoDB Community Server and start the MongoDB service.
  2. Set `MONGODB_URI` in `backend/.env`:
     ```env
     MONGODB_URI=mongodb://127.0.0.1:27017/myconnect
     ```

- **Option C – Zero-Setup Local Mode (No MongoDB Installed Yet):**
  - Leave `MONGODB_URI=` blank in `backend/.env`. The backend automatically saves all records persistently to `backend/data/myconnect.db.json` and auto-seeds all demo data on first startup.

*(Optional)* To manually seed or reset the database with demo branches, users, leads, calls, and follow-ups, run inside `backend/`:

```bash
npm run seed
```

---

### STEP 9: Start the Backend Server

In **Terminal 1 (Backend)** (make sure your terminal path ends with `\MY-CONNECT\backend`):

```bash
npm run dev
```

You should see:

```text
[MY CONNECT Backend] API & Socket.IO server running on http://localhost:5000
```

---

### STEP 10: Start the Frontend Application

In **Terminal 2 (Frontend)** (make sure your terminal path ends with `\MY-CONNECT\frontend`):

```bash
npm run dev
```

You should see:

```text
VITE ready in ... ms
➜  Local:   http://localhost:5173/
```

---

### STEP 11: Open the Application in Your Browser

- **Frontend Web Application:** Open **`http://localhost:5173`** in Chrome, Edge, or Firefox.
- **Backend Health Check API:** Open **`http://localhost:5000/api/health`** to verify the Express server is responding.

---

### Alternative: Running the Unified Root Project (Single Terminal)

If you opened the root workspace directly (without extracting `MY-CONNECT.zip`), you can run both frontend and backend together in one terminal:

```bash
npm install
npm run dev
```

Then open **`http://localhost:3000`** in your browser.

---

## Environment Variables & API Keys Reference

### Backend (`backend/.env` – copied from `backend/.env.example`)

| Variable | Required? | Purpose | Where to Obtain / Value | Works Without It? |
| :--- | :--- | :--- | :--- | :--- |
| `PORT` | Optional | Port where the Express API & Socket.IO server listens | Set to `5000` (defaults to `5000`) | Yes (defaults to `5000`) |
| `NODE_ENV` | Optional | Controls development features (demo login helper is hidden when `production`) | `development` locally, `production` when deployed | Yes (defaults to `development`) |
| `CLIENT_URL` | Optional | Allowed frontend origin for CORS & Socket.IO | `http://localhost:5173` locally | Yes (allows `http://localhost:5173` by default) |
| `JWT_SECRET` | **Recommended** | Secret key used to sign and verify JWT login tokens | Any random 32+ character string (e.g., run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) | Yes in dev (generates a temporary random key on startup, so users log out on server restart) |
| `MONGODB_URI` | Optional in dev / **Required in prod** | Connection string for MongoDB Atlas or local MongoDB | MongoDB Atlas → Connect → Drivers, or `mongodb://127.0.0.1:27017/myconnect` | Yes in dev (falls back to persistent `backend/data/myconnect.db.json`) |
| `EXOTEL_API_KEY` | Optional | Future live PSTN telephony integration via Exotel | Exotel Dashboard → API Settings | Yes (simulated calling works completely without it) |
| `EXOTEL_API_TOKEN` | Optional | Future Exotel API authentication token | Exotel Dashboard → API Settings | Yes (simulated calling works without it) |
| `PLIVO_AUTH_ID` | Optional | Future live PSTN telephony integration via Plivo | Plivo Console → Overview | Yes (simulated calling works without it) |
| `PLIVO_AUTH_TOKEN` | Optional | Future Plivo API authentication token | Plivo Console → Overview | Yes (simulated calling works without it) |

### Frontend (`frontend/.env` – optional, copied from `frontend/.env.example`)

| Variable | Required? | Purpose | Default Value |
| :--- | :--- | :--- | :--- |
| `VITE_API_URL` | Optional | Overrides the backend REST API base URL | `/api` (proxied to `http://localhost:5000` by Vite) |
| `VITE_SOCKET_URL` | Optional | Overrides the Socket.IO server URL | Current browser origin (proxied to `http://localhost:5000` by Vite) |

> **Security Note:** Never place `JWT_SECRET`, `MONGODB_URI`, or telephony credentials inside `frontend/.env` or any file starting with `VITE_`. All secrets remain strictly on the backend server.

---

## Demo Login Accounts

The database seed script (`backend/scripts/seed.ts`, also triggered automatically on first run when the database is empty) creates working accounts across all four user roles, three branches, four departments, 18 B2B leads, call records, and follow-ups.

| Role | Name | Branch | Email | Password |
| :--- | :--- | :--- | :--- | :--- |
| **Super Admin** | Vikramaditya Nair | Organization-Wide | `superadmin@myconnect.io` | `Connect@2026` |
| **Branch Admin** | Priya Deshmukh | Mumbai Central HQ | `branch.mumbai@myconnect.io` | `Connect@2026` |
| **Team Leader** | Rohan Kulkarni | Mumbai Central HQ | `tl.mumbai@myconnect.io` | `Connect@2026` |
| **Employee** | Ananya Sharma | Mumbai Central HQ | `ananya.sharma@myconnect.io` | `Connect@2026` |

Additional seeded branch accounts are also available (e.g., `branch.bengaluru@myconnect.io`, `branch.delhi@myconnect.io`, `meera.krishnan@myconnect.io`, `neha.malhotra@myconnect.io`) using the same password `Connect@2026`.

In development mode (`NODE_ENV !== 'production'`), a quick-select Demo Accounts panel appears on the Login page. When `NODE_ENV=production`, the demo accounts endpoint is disabled and passwords are never exposed in the UI.

---

## How the Application Works (Project Explanation Guide)

This section explains MY CONNECT in simple, clear terms for academic reviews, viva presentations, and project demonstrations.

### 1. What MY CONNECT Does
MY CONNECT is a centralized web software platform for companies that run telecalling, sales, and customer support teams across multiple city branches. It combines **ERP** features (branch management, departments, employees, extensions, role permissions) with **CRM** features (customer leads, calling console, call dispositions, follow-up reminders, and live performance analytics).

### 2. Why This Platform Is Needed
Many growing companies manage leads in scattered Excel sheets, separate branch phone systems, and disconnected call logs. Management cannot see which branch is converting leads, employees forget follow-ups, and branch data leaks across teams. MY CONNECT solves this by placing every branch, employee, customer lead, and call record into one role-controlled platform with centralized dual virtual phone lines.

### 3. What Each User Role Does
- **Super Admin:** Has full organization-wide access. Manages all branches, creates Branch Admins, oversees departments, views consolidated analytics across all cities, accesses authorized call recording records, and configures the two central virtual phone numbers.
- **Branch Admin:** Restricted strictly to their own branch (e.g., Mumbai Central HQ). Adds branch employees and Team Leaders, imports customer leads via CSV/Excel, assigns or reassigns leads, monitors branch calls, and exports branch reports.
- **Team Leader:** Restricted strictly to their assigned team members. Tracks team leads, distributes unassigned or team leads to employees, monitors call performance, and tracks pending follow-ups.
- **Employee (Telecaller):** Sees only their own assigned leads, personal call history, and personal follow-ups. Uses the Calling Interface to place simulated calls, log outcomes, add customer notes, and schedule follow-up reminders. Employees are blocked from viewing other employees' private data, telephony settings, or call recordings.

### 4. How a New Branch Is Created
A Super Admin navigates to **Branches → Add Branch** and submits the branch name, location, address, manager name, and contact details. The backend automatically generates a unique formatted branch code (for example, `MC-HYD-001` for Hyderabad), saves the branch in MongoDB, logs an audit entry, and updates all dashboards in real time.

### 5. How Employees Are Added
Super Admins (for any branch) and Branch Admins (for their own branch) open **Employees → Add Employee**. They fill in name, email, phone, password, role, department, and optional Team Leader. The backend hashes the password securely using `bcryptjs` before saving to the database.

### 6. How Employee Extensions Are Generated
Whenever a new employee account is created, the backend scans existing 4-digit extensions starting at `1001` and automatically assigns the lowest unused unique extension (e.g., `1013`). This prevents extension collisions across branches.

### 7. How Customer Leads Are Created
Leads can be added in two ways:
1. **Single Lead Form:** Enter customer name, company, phone, email, location, source, priority, and initial notes.
2. **Bulk CSV / Excel Import:** Upload a `.csv`, `.xlsx`, or `.xls` spreadsheet via **Leads → Import CSV/Excel**. The backend parses the rows with Multer + SheetJS, normalizes fields, validates phone numbers, skips invalid rows, and inserts valid leads into the selected branch.

### 8. How Leads Are Assigned
Branch Admins and Super Admins can assign any lead to an employee in the same branch (or reassign it later). Team Leaders can distribute leads among their direct team members. Every assignment updates the lead status to `Assigned` and sends an instant real-time notification to that employee via Socket.IO.

### 9. How Employees Perform Simulated Calls
On the **Calling Interface**, an employee selects an assigned lead from their calling queue and clicks **Start Call**. The backend creates an active call record linked to one of the two central virtual numbers (`+91 8000 110 200` for incoming, `+91 8000 110 201` for outgoing), sets the employee's live status to `On Call`, and starts a live second-by-second timer on screen. Users can also test incoming calls using **Simulate Incoming Call**, which pushes a real-time alert banner through Socket.IO.

### 10. How Call Disposition Works
When the employee clicks **End Call**, the backend records the final duration and the frontend **automatically opens the Call Disposition modal**. The employee must select a call outcome (`Interested`, `Not Interested`, `No Answer`, `Busy`, `Call Back Later`, or `Converted`) and enter call notes. Submitting the disposition automatically updates the call log and maps the lead's CRM status (for example, `Converted` updates the lead to `Converted`, while `Call Back Later` updates it to `Follow-up Required`).

### 11. How Follow-ups Are Scheduled
Employees can schedule a follow-up right inside the post-call Disposition modal (by checking **Schedule a Follow-up Reminder** and choosing a date/time) or manually from the **Follow-ups** page. Follow-ups whose scheduled time has passed are automatically flagged as **Overdue** until marked completed or rescheduled.

### 12. How Call History Is Maintained
Every call stores customer details, employee name and extension, branch, central virtual number used, direction (`Incoming` / `Outgoing`), duration, disposition, notes, and timestamp. Every role can filter call history by search text, status, and date range—strictly scoped to their authorized branch/team/self. Recording metadata is stripped on the backend for Employees and Team Leaders and allowed only for authorized Super Admins and Branch Admins.

### 13. How Analytics Are Calculated
No charts or KPI numbers are hardcoded. Every dashboard card, monthly trend chart, incoming/outgoing split, branch comparison table, and employee productivity metric is computed dynamically on the server from live database collections (`leads`, `calls`, `followups`, `users`, `branches`) filtered by the logged-in user's role scope. Reports can also be downloaded as sanitized CSV files.

### 14. How All Four Dashboards Are Connected
All four dashboards share the same backend database and real-time Socket.IO event bus:
- When a **Branch Admin** imports and assigns a lead → the **Employee** receives an instant notification and sees the lead in their calling queue.
- When the **Employee** completes a call and submits a disposition → the **Team Leader**, **Branch Admin**, and **Super Admin** dashboards immediately receive a `dashboard:refresh` event and recalculate live call counts, conversion rates, and recent activities.

---

### Complete System Architecture

```text
┌─────────────────────────────┐
│   React + Vite Frontend     │   UI Pages, Forms, Tables, Charts (Recharts)
│   (Port 5173)               │   Axios API Client + Socket.IO Client
└──────────────┬──────────────┘
               │  HTTP REST Requests (JSON + Bearer JWT)
               │  WebSocket Connection (Socket.IO)
               ▼
┌─────────────────────────────┐
│   Node.js + Express Backend │   Auth Middleware (JWT + Role/Branch RBAC)
│   (Port 5000)               │   REST Controllers + Business Rules + Multer
│                             │   Socket.IO Real-Time Event Server
└──────────────┬──────────────┘
               │  Mongoose ODM Queries / Document Persistence
               ▼
┌─────────────────────────────┐
│   MongoDB Database          │   9 Collections: Users, Branches, Departments,
│   (Atlas or Local)          │   Leads, Calls, FollowUps, Notifications,
│                             │   ActivityLogs, TelephonyConfig
└─────────────────────────────┘
```

- **Role of JWT (JSON Web Token):** When a user logs in with their email and password, the backend verifies the `bcryptjs` password hash and generates a signed JWT containing their `userId`, `role`, and `branchId`. The frontend keeps this token in memory and sends it in the `Authorization: Bearer <token>` header on every API request. The backend verifies the token on every protected route so unauthorized users cannot access restricted APIs even if they bypass the UI.
- **Role of Socket.IO:** Standard HTTP requests only update the screen when a user clicks or refreshes. Socket.IO keeps an authenticated real-time connection open between the browser and the server. When a lead is assigned, an incoming call is simulated, or a call disposition is saved, the server pushes updates straight to the relevant role/branch rooms (`org:super_admin`, `branch:<id>`, `user:<id>`) so notifications and dashboards update immediately without refreshing the page.

---

## Testing

Run the backend business-rule unit test suite:

```bash
cd backend
npm test
```

*(In the unified root workspace, run `npx tsx --test server/utils/businessRules.test.ts`.)*
