# MyDay — Daily Tasks & Calendar Website Plan

A single-page website (no frameworks needed) with a daily task manager + interactive calendar, featuring a modern animated UI with infographic-style stats.

## 📁 Structure

```
test app/
├── index.html      ← layout & structure
├── css/style.css   ← styling + motion animations
└── js/app.js       ← calendar, tasks, persistence
```

## 🧩 Features

### 1. Infographic stats row (top)
- 4 animated cards: **Total tasks**, **Completed**, **Pending**, **Day streak**
- Count-up number animations, colored progress bars, hover lift effect

### 2. Calendar panel
- Month view with prev/next navigation
- Today highlighted; click a day to view/add its tasks
- Colored dots on days showing task status (green = done, amber = pending)

### 3. Tasks panel
- Add task with priority (Low / Medium / High)
- Animated checkbox with pop effect, strikethrough on completion
- Delete with slide-out animation
- **Data saving:** all tasks are stored per-day in `localStorage` — data survives page refresh and browser restart, no server needed

### 4. Motion & polish — "smart & free" movement everywhere
- **GSAP (CDN)** for motion: staggered entrances, count-up numbers, spring easing
- **Free-flowing motion:** floating gradient orbs drift continuously + react to mouse movement
- **Micro-interactions:** cards tilt/lift on hover, buttons spring on click, calendar days pop in one-by-one
- **Smooth transitions:** tasks slide in/out, checkbox pops, progress ring animates fluidly
- Everything moves smoothly at 60fps — no jank, no static screens

## 🧠 Design skills applied (from community skill repos)
- **anthropics/skills — frontend-design**: layout hierarchy, spacing, anti-generic design rules
- **gsap-skills**: professional easing curves + staggered timeline animations
- **impeccable / hallmark**: final polish pass so the UI doesn't look AI/template-made
- **case-file-story** (local skill): motion principles adapted to the web UI —
  pieces **slap/spring in (never fade)**, counters count up, camera-like drift on the
  background, varied transitions between views, subtle "boil" jitter on cards

## 🔧 Build steps

| # | Step | Details | Status |
|---|------|---------|--------|
| 1 | HTML | Dashboard layout: header + stats + calendar + tasks | ✅ Done (`index.html`) |
| 2 | CSS | Dark theme, glassmorphism, responsive grid | ⬜ Pending |
| 3 | JS | Calendar rendering, task CRUD, localStorage, GSAP animations | ⬜ Pending |
| 4 | Verify | Open in browser; test add / complete / delete + month navigation | ⬜ Pending |

## 🎨 Design tokens

- **Background:** deep navy `#0b1020` with blurred floating color orbs
- **Accents:** blue `#4f8cff`, green `#34d399`, amber `#fbbf24`, red `#f87171`
- **Font:** Inter
- **Style:** glassmorphism panels (translucent + blur), rounded corners, spring-like easing