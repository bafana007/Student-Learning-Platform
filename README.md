# Campus — University Learning Platform

Campus is a responsive learning management system for university students and instructors. Students can explore the course catalog, enroll in courses, work through modules, submit assignments and review grades. Instructors can publish course spaces, share announcements, create assignments and grade student submissions.

## Features

- Student and instructor registration, sign-in and role-aware navigation.
- Course catalog with keyword search, department filters, course details and enrollment.
- Instructor course creation with course overviews and an ordered module plan.
- Student course spaces with lesson content, per-account module completion and progress.
- Assignment creation, text submissions, instructor grading and feedback.
- Course announcements visible to enrolled students.
- Overview dashboards for student learning and instructor teaching.
- Dark, responsive interface designed for desktop and mobile.
- Sample university courses, assignments and announcements loaded on startup.

## Requirements

- Node.js 18+
- Python 3.10+

## Run locally

### 1. Start the API

```bash
cd backend
python -m venv .venv
# macOS/Linux
source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

The API docs are at http://localhost:8000/docs and the health check is at http://localhost:8000/api/health.

### 2. Start the frontend

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. To use a different API address, create `frontend/.env`:

```env
VITE_API_URL=http://localhost:8000
```

## API overview

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- `GET /api/courses`, `GET /api/courses/{course_id}`, `POST /api/courses`, `PATCH /api/courses/{course_id}`
- `POST /api/courses/{course_id}/enroll`
- `POST /api/courses/{course_id}/modules/{module_id}/complete`
- `POST /api/courses/{course_id}/assignments`, `GET /api/assignments`
- `POST /api/assignments/{assignment_id}/submissions`
- `GET /api/instructor/submissions`, `PATCH /api/submissions/{submission_id}/grade`
- `GET /api/announcements`, `POST /api/courses/{course_id}/announcements`
- `GET /api/dashboard`, `GET /api/health`

Protected routes use the bearer token returned when an account is created or signed in. Course creation, announcements, assignments and grading require an instructor account. Enrollment, module completion and assignment submissions require a student account.

## Demo data and persistence

The preloaded course catalog, assignments and announcements are in-memory demonstration data. User accounts, sessions, enrollments, student progress, submissions, grades and new instructor-created content are also held in memory. Restarting the API resets user activity and restores the original sample courses and course content.

This starter is intended for local demonstration and development, not production deployment. A production LMS needs persistent storage, secure session management, authorization auditing, file storage and scanning if attachments are added, backups, privacy and retention controls, monitoring and accessibility testing.

## Project structure

```text
Student-Learning-Platform/
├── frontend/                 # React + Vite LMS interface
│   └── src/
│       ├── App.jsx
│       └── styles.css
└── backend/
    └── app/main.py           # FastAPI auth, courses, enrollment and coursework API
```
