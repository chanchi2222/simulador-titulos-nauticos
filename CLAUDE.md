# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Simulador PER Nacional Pro** is a Spanish nautical exam preparation platform (PER - Patrón de Embarcaciones de Recreo). It's a full-stack web application built with vanilla JavaScript and Supabase that provides official exam questions, intelligent diagnostics, practice modes, and gamification features.

## Development Commands

```bash
# Start development server (with host binding for mobile testing)
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Check all JavaScript files for syntax errors and action bindings
npm run check
```

## Architecture Overview

### State Management Pattern

The app uses a **centralized state object** with mutation functions rather than a framework:

- **State**: `js/state.js` - single source of truth for all app state
- **Mutations**: `js/state/mutations.js` - the ONLY way to modify state (enforced pattern)
- Never mutate `state` directly; always call mutation functions

```javascript
import { state } from './state.js';
import { mutations } from './state/mutations.js';

// ✅ CORRECT
mutations.setUser({ id: '123', email: 'user@example.com' });

// ❌ WRONG - Never do this
state.user.data = { id: '123', email: 'user@example.com' };
```

### Core Modules & Responsibilities

```
js/
├── main.js                 # App initialization, auth state listeners, Stripe redirects
├── state.js                # Global state (user, exam, survival, history, UI)
├── state/mutations.js      # State mutation functions (ONLY place to modify state)
├── exam.js                 # Exam orchestration (start, navigation, correction)
├── config.js               # Constants (PER structure, limits, feature flags)
│
├── auth.js                 # Authentication logic (login, register, Google OAuth)
├── auth/passwordReset.js   # Password recovery flows
│
├── core/
│   ├── exam.engine.js      # Exam logic (question selection, scoring, validation)
│   └── survival.engine.js  # Survival mode logic (lives, scoring, streaks)
│
├── services/
│   ├── supabaseClient.js   # Supabase singleton (env-based initialization)
│   ├── access.service.js   # Free tier limits enforcement (daily usage tracking)
│   ├── questions.service.js # Question fetching from Supabase
│   ├── userHistory.service.js # History persistence (exam results, failures)
│   ├── diagnostic.service.js # AI-like weakness analysis (suggests topics to study)
│   ├── ranking.service.js  # Survival mode leaderboards
│   └── report.service.js   # Error reporting for questions
│
├── ui/
│   ├── bindActions.js      # Global data-action event delegation pattern
│   ├── home.ui.js          # Home screen rendering (exam cards, filters)
│   ├── question.ui.js      # Question rendering (options, images, timer)
│   ├── charts.ui.js        # Chart.js integration (radar, line, bar)
│   ├── modals.ui.js        # Modal management (auth, premium, results)
│   ├── navigation.ui.js    # Screen transitions (home ↔ exam)
│   ├── survival.ui.js      # Survival mode UI (hearts, score, game over)
│   └── toast.ui.js         # Toast notifications
│
└── utils/
    ├── logger.js           # Console logging utility
    └── html.js             # HTML escaping (prevent XSS)
```

### Key Architectural Concepts

1. **Two Distinct Modes**: Regular exam mode vs. survival mode have separate state branches and engines
2. **Action Delegation**: All button clicks use `data-action` attributes handled by `bindActions.js`
3. **Event-Driven Updates**: Custom DOM events like `history-updated` trigger UI refreshes
4. **Supabase Integration**: RLS (Row Level Security) enforces server-side authorization
5. **Local-First with Sync**: Daily usage tracked locally, synced to server to prevent tampering

## Data-Action Pattern

All interactive elements use `data-action` for event delegation:

```html
<button data-action="startExam" data-exam-key="2024-Murcia-123">Start</button>
```

Register actions in `js/ui/bindActions.js`:

```javascript
export function bindGlobalActions() {
  document.addEventListener('click', (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (!action) return;

    const handlers = {
      startExam: () => { /* ... */ },
      correctExam: () => { /* ... */ },
      // Add your action here
    };

    handlers[action]?.();
  });
}
```

## Supabase Schema Overview

### Tables

- **exams**: Official exam metadata (title, region, year, PDF URL)
- **questions**: Question bank with images, explanations, correct answers
- **exam_results**: Results written by the app (score, total_questions, mode, license_type)
- **exam_history**: Legacy history table; used as a read fallback
- **user_failures**: User's incorrect answers (for diagnostic analysis)
- **survival_scores**: Leaderboard for survival mode
- **profiles**: User profiles (nick, is_premium, is_admin)
- **subscriptions**: Stripe subscription management

### Edge Functions (Deno)

- `stripe-checkout`: Creates Stripe checkout sessions
- `stripe-webhook`: Handles Stripe events (activates premium on payment)
- `send-welcome-email`: Sends onboarding email (if enabled)
- `send-streak-reminder`: Daily streak notifications

## Premium Access System

Free users have daily limits enforced by `AccessService`:

```javascript
import { AccessService } from './services/access.service.js';

// Check before allowing action
if (!AccessService.canDoExam()) {
  showLockedModal('Límite diario alcanzado');
  return;
}

// Increment usage after action
AccessService.incrementExamUsage();
```

Premium users bypass all limits (checked via `state.user.isPremium`).

## PER Exam Structure

The Spanish PER exam has 45 questions across 11 topics (defined in `config.js`):

- Questions 13-17: **Balizamiento** (beacon marking) - must get ≥3 correct
- Questions 18-27: **RIPA** (collision regulations) - must get ≥5 correct
- These are "killer topics" - fail the minimums = fail exam regardless of total score

## Key Patterns to Follow

### 1. Never Mutate State Directly

```javascript
// ❌ BAD
state.exam.answers[0] = 'a';

// ✅ GOOD
mutations.setAnswer(0, 'a');
```

### 2. Check Premium Before Limiting Features

```javascript
if (!state.user.isPremium && !AccessService.canDoExam()) {
  showLockedModal('feature-name');
  return;
}
```

### 3. Use Logger for Debugging

```javascript
import { logger } from './utils/logger.js';

logger.log('Starting exam:', examKey);
logger.error('Failed to load questions:', error);
```

### 4. Escape User Content to Prevent XSS

```javascript
import { escapeHtml } from './utils/html.js';

element.innerHTML = escapeHtml(userInput);
```

### 5. Handle Loading States

Always show/hide loader and handle errors:

```javascript
mutations.setLoading(true);
try {
  await someAsyncOperation();
} catch (error) {
  logger.error('Operation failed:', error);
  showToast('Error: ' + error.message, 'error');
} finally {
  mutations.setLoading(false);
}
```

## Environment Variables

Create `.env` from `.env.example`:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-anon-key
```

## Common Development Tasks

### Adding a New Exam Mode

1. Add mode to `state.exam.mode` types in `state.js`
2. Create engine logic in `js/core/{mode}.engine.js`
3. Add UI rendering in `js/ui/{mode}.ui.js`
4. Register actions in `js/ui/bindActions.js`
5. Update `AccessService` if free tier limits apply

### Adding a New Modal

1. Add HTML structure to `index.html` with `id="{name}-modal"`
2. Create open/close functions in `js/ui/modals.ui.js`:
   ```javascript
   export function openMyModal() {
     const modal = document.getElementById('my-modal');
     modal.classList.remove('hidden');
     modal.classList.add('flex');
   }
   ```
3. Register `data-action` handlers in `bindActions.js`

### Debugging State Issues

Add temporary logging in `js/state/mutations.js` to trace state changes:

```javascript
export function setAnswer(index, value) {
  logger.log(`[MUTATION] setAnswer(${index}, ${value})`);
  state.exam.answers[index] = value;
}
```

## Testing Flows

### Test Premium Features Locally

Temporarily bypass premium checks:

```javascript
// In main.js after auth setup
mutations.setUserPremium(true); // Remove before committing
```

### Test Stripe Webhooks Locally

Use Stripe CLI:

```bash
stripe listen --forward-to http://localhost:54321/functions/v1/stripe-webhook
```

### Test Mobile Layout

Dev server binds to `127.0.0.1` for easy mobile testing on local network.

## Admin Panel

`admin.html` allows uploading exam JSON to Supabase. Requires `is_admin = true` in profiles table.

## File Naming Conventions

- `*.engine.js` = Core business logic (no UI)
- `*.ui.js` = UI rendering and DOM manipulation
- `*.service.js` = Data fetching, external API interactions
- `mutations.js` = State modification functions only

## Important Notes

- All questions in the database are real official exam questions from Spanish PER exams
- The app uses vanilla JavaScript (no React/Vue/etc.) for simplicity and performance
- Chart.js is used for all data visualizations (radar charts for topic mastery)
- Bootstrap is only loaded in `admin.html`; main app uses Tailwind CSS compiled at build time (PostCSS + `tailwind.config.js`)
- PWA manifest is included for installable mobile experience
