# KISSUU – My Personal Space

**Tagline:** *Your Little World, Your Every Little Story ♡*

A complete, private, AI-powered personal diary and life-organizer web application featuring **KISSUU AI**.

## Features
- **Authentication & Privacy**: Sign up, sign in, offline recovery-code password reset, `scrypt` hashed passwords, HTTP-only cookie sessions, CSRF checks, and per-user data ownership.
- **Dashboard**: Dynamic greeting, live clock & date, daily quote, writing streak, mood check-in, pending tasks, upcoming reminders, activity chart, and recent memories.
- **My Personal Diary**: Unlimited entries, rich-text formatting toolbar, safe Markdown rendering, photo attachments, auto-save, favourites, pinning, private PIN-locked entries, calendar view, voice input (English, Gujarati, Hindi), and AI formatting.
- **KISSUU AI**: Real server-side AI companion supporting English, Gujarati, Hindi, and mixed Gujlish with optional authorized memory access, conversation history, copy, and one-click save to diary. Supports an optional local **Ollama** URL in **Settings**.
- **My Office Diary**: Daily work log, arrival/leaving times, Excel formulas & keyboard shortcuts library, work progress summary, and AI work helper.
- **Daily Planner, Calendar, Mood Tracker, Memories, Goals & Dreams, Habit Tracker, Personal Notes, Global Search, Reports (with PDF export), and Settings (Light/Dark theme, 4 Accent colors, JSON Backup & Restore).**

## Technology Stack
- **Frontend**: React 19, Vite, Tailwind CSS v4, Lucide Icons, Recharts, jsPDF
- **Backend**: Node.js + Express + `node:sqlite` (zero-config local SQLite database at `data/kissuu.db`)
- **AI**: Server-side `@google/genai` (or optional local Ollama server configured in Settings)

## Running Locally
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.
