# Integrating the Case File theme

Add these two lines to `index.html` inside `<head>`, **after** the existing
`css/style.css` link (order matters — `casefile.css` must load last so it
overrides the base theme):

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,700;0,800;0,900;1,700&family=Special+Elite&family=Permanent+Marker&family=Caveat:wght@500;700&display=swap" rel="stylesheet" />
<link rel="stylesheet" href="css/casefile.css" />
```

Resulting head order:

```html
<link rel="stylesheet" href="css/style.css" />
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,700;0,800;0,900;1,700&family=Special+Elite&family=Permanent+Marker&family=Caveat:wght@500;700&display=swap" rel="stylesheet" />
<link rel="stylesheet" href="css/casefile.css" />
```

Notes:

- `casefile.css` already contains an `@import` of the same Google Fonts as a
  fallback, so the `<link>` lines are optional but faster (no import waterfall).
- Optional: set `data-fig="01"` / `data-fig="02"` on `.panel.calendar-panel`
  and `.panel.tasks-panel` to override the auto-numbered FIG. cards.
- No changes to `index.html`, `css/style.css`, or `js/app.js` are required.