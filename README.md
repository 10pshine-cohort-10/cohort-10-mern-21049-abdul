# NoteNest

NoteNest is a MERN application scaffold for keeping notes. The project keeps
the React client and Express API in separate applications.

## Technology stack

- Frontend: React and Vite (JavaScript)
- Backend: Node.js and Express
- Database: MongoDB with Mongoose

## Requirements

- Node.js 20.19+ or 22.12+
- npm
- MongoDB running locally, or a MongoDB connection URI

## Installation

Start each command block from the repository root.

Install backend dependencies, then return to the repository root before
installing frontend dependencies:

```sh
cd backend
npm install
cd ..
cd frontend
npm install
cd ..
```

Create the environment files separately in their respective application
directories. These commands start from the repository root.

For Bash or similar terminals:
```sh
cd backend
cp .env.example .env
cd ..
cd frontend
cp .env.example .env
cd ..
```

For Windows PowerShell:
```powershell
cd backend
Copy-Item .env.example .env
cd ..
cd frontend
Copy-Item .env.example .env
cd ..
```

For Windows Command Prompt (CMD):
```cmd
cd backend
copy .env.example .env
cd ..
cd frontend
copy .env.example .env
cd ..
```

Set `MONGODB_URI` in `backend/.env` to the MongoDB connection string you want
to use. Configure the SMTP variables listed below to enable registration. The
example uses a local MongoDB instance and has blank SMTP credentials. Do not
commit either `.env` file.

## Start the applications

Run each application in a separate terminal. Start both command blocks from
the repository root:

```sh
cd backend
npm run dev
```

```sh
cd frontend
npm run dev
```

Vite serves the frontend at `http://localhost:5173` and proxies `/api` requests
to the backend using `PORT` from `backend/.env` (default `5000`). The API
connects to MongoDB before it starts listening. With the default port, check API
liveness at `http://localhost:5000/api/health` and MongoDB readiness at
`http://localhost:5000/api/health/ready`. The readiness endpoint returns HTTP
503 when MongoDB is disconnected.

## Environment variables

### Backend (`backend/.env`)

| Variable | Purpose | Example |
| --- | --- | --- |
| `PORT` | Port used by the API | `5000` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/notenest` |
| `SMTP_HOST` | SMTP server hostname | `smtp.example.com` |
| `SMTP_PORT` | SMTP server port | `587` |
| `SMTP_SECURE` | Use implicit TLS (usually `true` for port 465) | `false` |
| `SMTP_USER` | SMTP account username | Set to your provider's username |
| `SMTP_PASS` | SMTP account password or app password | Set locally; never commit |
| `SMTP_FROM` | Verified sender address | `NoteNest <no-reply@example.com>` |
| `CLIENT_URL` | Frontend origin for verification links | `http://localhost:5173` |

Registration creates an unverified account and emails a single-use verification
link. The verification token expires after 24 hours; MongoDB stores only its
SHA-256 hash. The frontend submits the link token in the request body to
`POST /api/auth/verify-email`. The link carries its token in the URL fragment,
which is not sent to the frontend web server in HTTP requests. If SMTP
configuration is missing or invalid, registration returns HTTP 503 before an
account is persisted. An SMTP delivery failure can return HTTP 500 after an
unverified account and its hashed pending credentials are stored. Retrying
registration for that address safely retries delivery without replacing those
pending credentials. Configure SMTP with your email provider's host, port,
TLS mode, username, password/app password, and a verified sender address
before accepting registrations.

The public registration endpoint is limited to five requests per IP address in
each 15-minute window. Excess requests receive HTTP 429; verification and
other authentication routes do not use this registration limiter. New and
already-registered email addresses receive the same public response to avoid
disclosing whether an account exists. The default limiter store is in-memory
and process-local, so its counts reset when the API restarts and are not shared
between multiple API instances.

### Frontend (`frontend/.env`)

| Variable | Purpose | Example |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Optional API base path for frontend API calls; the dev proxy uses `/api` | `/api` |
