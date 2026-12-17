/* ============ MyDay — app logic ============ */
(function () {
  "use strict";

  var STORAGE_KEY = "myday-tasks-v1";
  var RECURRING_KEY = "myday-recurring-v1";
  var MATERIALIZED_KEY = "myday-materialized-v1";
  var THEME_KEY = "myday-theme";
  var MUTED_KEY = "myday-muted";
  var RING_CIRCUMFERENCE = 163.4; // 2 * PI * 26

  var hasGsap = typeof window.gsap !== "undefined";
  var reducedMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var animate = hasGsap && !reducedMotion;

  // ---------- State ----------
  var today = new Date();
  var selectedDate = toKey(today);
  var viewYear = today.getFullYear();
  var viewMonth = today.getMonth();

  // ---------- DOM refs ----------
  var $ = function (id) { return document.getElementById(id); };
  var todayLabel = $("todayLabel");
  var ringFg = $("ringFg");
  var ringLabel = $("ringLabel");
  var monthLabel = $("monthLabel");
  var calendarGrid = $("calendarGrid");
  var tasksTitle = $("tasksTitle");
  var taskCount = $("taskCount");
  var taskForm = $("taskForm");
  var taskInput = $("taskInput");
  var priorityInput = $("priorityInput");
  var taskList = $("taskList");
  var emptyHint = $("emptyHint");
  var statEls = {
    total: $("statTotal"),
    done: $("statDone"),
    pending: $("statPending"),
    streak: $("statStreak")
  };
  var barEls = {
    total: $("barTotal"),
    done: $("barDone"),
    pending: $("barPending"),
    streak: $("barStreak")
  };
  var donutEls = {
    total: $("donutTotal"),
    done: $("donutDone"),
    pending: $("donutPending"),
    streak: $("donutStreak")
  };
  var ringWrap = document.querySelector(".progress-ring-wrap");
  var searchInput = $("searchInput");
  var filterChips = $("filterChips");
  var repeatInput = $("repeatInput");
  var themeToggle = $("themeToggle");
  var muteToggle = $("muteToggle");
  var exportBtn = $("exportBtn");
  var importBtn = $("importBtn");
  var importFile = $("importFile");
  var heatmapToggle = $("heatmapToggle");
  var heatmapWrap = $("heatmapWrap");
  var heatmapGrid = $("heatmapGrid");
  var heatmapTip = $("heatmapTip");
  var heatmapYear = $("heatmapYear");
  var threeSection = $("threeSection");
  var threeContainer = $("threeContainer");

  // ---------- Helpers ----------
  function toKey(d) {
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function fromKey(key) {
    var parts = key.split("-");
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function loadTasks() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var data = raw ? JSON.parse(raw) : {};
      return (data && typeof data === "object" && !Array.isArray(data)) ? data : {};
    } catch (e) {
      return {};
    }
  }

  function saveTasks(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  var tasksByDay = loadTasks();

  // ---------- Recurring tasks ----------
  function loadRecurring() {
    try {
      var raw = localStorage.getItem(RECURRING_KEY);
      var data = raw ? JSON.parse(raw) : [];
      return Array.isArray(data) ? data : [];
    } catch (e) { return []; }
  }

  function saveRecurring(list) {
    localStorage.setItem(RECURRING_KEY, JSON.stringify(list));
  }

  function loadMaterialized() {
    try {
      var raw = localStorage.getItem(MATERIALIZED_KEY);
      var data = raw ? JSON.parse(raw) : {};
      return (data && typeof data === "object" && !Array.isArray(data)) ? data : {};
    } catch (e) { return {}; }
  }

  function saveMaterialized(data) {
    localStorage.setItem(MATERIALIZED_KEY, JSON.stringify(data));
  }

  var recurringTemplates = loadRecurring();
  var materializedDays = loadMaterialized();

  // Copy recurring templates into a day's list once per day (not marked done)
  function materializeRecurring(key) {
    var list = tasksFor(key);
    var existing = {};
    list.forEach(function (t) { existing[t.text] = true; });
    var added = false;
    recurringTemplates.forEach(function (tpl) {
      if (existing[tpl.text]) return;
      list.push({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        text: tpl.text,
        priority: tpl.priority,
        done: false,
        createdAt: new Date().toISOString()
      });
      added = true;
    });
    if (added) setTasksFor(key, list);
    materializedDays[key] = true;
    saveMaterialized(materializedDays);
  }

  function tasksFor(key) {
    if (!materializedDays[key] && recurringTemplates.length) {
      materializeRecurring(key);
    }
    var list = tasksByDay[key];
    return Array.isArray(list) ? list : [];
  }

  function setTasksFor(key, list) {
    if (list.length === 0) {
      delete tasksByDay[key];
    } else {
      tasksByDay[key] = list;
    }
    saveTasks(tasksByDay);
  }

  function computeStreak() {
    var streak = 0;
    var cursor = new Date();
    // Streak may end today or yesterday.
    if (!dayHasCompleted(toKey(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (dayHasCompleted(toKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function dayHasCompleted(key) {
    return tasksFor(key).some(function (t) { return t.done; });
  }

  // ---------- Animation helpers ----------
  function countUp(el, target) {
    var from = Number(el.getAttribute("data-count")) || 0;
    el.setAttribute("data-count", String(target));
    if (from === target) {
      el.textContent = String(target);
      return;
    }
    if (hasGsap) {
      var obj = { v: from };
      gsap.to(obj, {
        v: target,
        duration: 0.7,
        ease: "power2.out",
        onUpdate: function () {
          el.textContent = String(Math.round(obj.v));
        }
      });
    } else {
      el.textContent = String(target);
    }
  }

  function animateRing(pct) {
    var offset = RING_CIRCUMFERENCE * (1 - pct / 100);
    if (hasGsap) {
      gsap.to(ringFg, {
        strokeDashoffset: offset,
        duration: 0.9,
        ease: "power3.out"
      });
    } else {
      ringFg.style.strokeDashoffset = String(offset);
    }
    ringLabel.textContent = pct + "%";
    if (ringWrap) {
      ringWrap.classList.toggle("incomplete", pct < 100);
    }
  }

  // Mini donut: animate stroke-dashoffset (pathLength=100 units)
  function animateDonut(el, pct) {
    if (!el) return;
    var offset = 100 - pct;
    if (hasGsap) {
      gsap.to(el, {
        strokeDashoffset: offset,
        duration: 0.8,
        ease: "power3.out"
      });
    } else {
      el.style.strokeDashoffset = String(offset);
    }
  }

  function popIn(el, delay) {
    if (hasGsap) {
      gsap.from(el, {
        scale: 0.4,
        opacity: 0,
        duration: 0.45,
        delay: delay || 0,
        ease: "back.out(2)"
      });
    }
  }

  // ---------- Entrance animations ----------
  function entrance() {
    if (!animate) return;
    gsap.from(".stat-card", {
      y: 40,
      opacity: 0,
      scale: 0.9,
      duration: 0.7,
      stagger: 0.1,
      ease: "back.out(1.7)"
    });
    gsap.from(".panel", {
      y: 50,
      opacity: 0,
      duration: 0.7,
      delay: 0.25,
      stagger: 0.12,
      ease: "back.out(1.6)"
    });
    gsap.from(".topbar", {
      y: -30,
      opacity: 0,
      duration: 0.6,
      ease: "power3.out"
    });
  }

  // ---------- Background orbs: drift + mouse parallax ----------
  function initOrbs() {
    var orbs = document.querySelectorAll(".orb");
    if (!orbs.length) return;

    if (animate) {
      // Continuous drift (independent of mouse)
      orbs.forEach(function (orb, i) {
        gsap.to(orb, {
          x: "+=" + (40 + i * 25),
          y: "+=" + (30 + i * 20),
          duration: 8 + i * 3,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut"
        });
        gsap.to(orb, {
          scale: 1 + 0.12 + i * 0.04,
          duration: 6 + i * 2,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut"
        });
      });

      // Mouse parallax (quickTo for smooth tracking)
      var movers = [];
      orbs.forEach(function (orb, i) {
        var depth = 0.02 + i * 0.015;
        movers.push({
          x: gsap.quickTo(orb, "xPercent", { duration: 0.9, ease: "power3.out" }),
          y: gsap.quickTo(orb, "yPercent", { duration: 0.9, ease: "power3.out" }),
          depth: depth
        });
      });
      window.addEventListener("mousemove", function (e) {
        var cx = window.innerWidth / 2;
        var cy = window.innerHeight / 2;
        movers.forEach(function (m) {
          m.x(((e.clientX - cx) / cx) * m.depth * 100);
          m.y(((e.clientY - cy) / cy) * m.depth * 100);
        });
      });
    } else {
      // CSS-only fallback drift
      var style = document.createElement("style");
      style.textContent =
        "@keyframes orbDrift{0%{transform:translate(0,0)}50%{transform:translate(40px,30px)}100%{transform:translate(0,0)}}" +
        ".orb{animation:orbDrift 10s ease-in-out infinite}" +
        ".orb-2{animation-duration:13s}.orb-3{animation-duration:16s}";
      document.head.appendChild(style);
    }
  }

  // ---------- Ambient loops (logo, icons, constellation, ring shimmer) ----------
  function initAmbient() {
    if (!animate) return;

    // Brand logo: gentle continuous float/rotate
    gsap.to(".brand-logo", {
      y: -6,
      rotation: 5,
      duration: 2.6,
      repeat: -1,
      yoyo: true,
      ease: "sine.inOut"
    });

    // Stat card icons: staggered idle bobbing
    gsap.to(".stat-icon", {
      y: -5,
      duration: 1.8,
      repeat: -1,
      yoyo: true,
      ease: "sine.inOut",
      stagger: { each: 0.35, from: "random" }
    });

    // Constellation: slow drift + twinkle
    var constellation = document.querySelector(".constellation");
    if (constellation) {
      gsap.to(constellation, {
        x: 24,
        y: -10,
        duration: 14,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut"
      });
      gsap.to(".const-dots circle", {
        opacity: 0.25,
        duration: 2.2,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
        stagger: { each: 0.4, from: "random" }
      });
    }

    // Progress ring: slow rotating dash shimmer while incomplete
    var shimmer = { dash: 0 };
    gsap.to(shimmer, {
      dash: 40,
      duration: 5,
      repeat: -1,
      ease: "none",
      onUpdate: function () {
        if (ringWrap && ringWrap.classList.contains("incomplete")) {
          ringFg.style.strokeDasharray = "163.4 " + shimmer.dash;
        } else {
          ringFg.style.strokeDasharray = "163.4";
        }
      }
    });

    // Header glow: continuous rotation (GSAP-driven)
    gsap.to(".header-glow", {
      rotation: 360,
      duration: 24,
      repeat: -1,
      ease: "none",
      transformOrigin: "50% 50%"
    });
  }

  // ---------- Header ----------
  function renderHeader() {
    todayLabel.textContent = today.toLocaleDateString(undefined, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }

  // ---------- Calendar ----------
  var MONTH_NAMES = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];

  var lastDir = 0; // 1 = forward, -1 = back

  function renderCalendar(animate) {
    var dir = lastDir || 1;
    monthLabel.textContent = MONTH_NAMES[viewMonth] + " " + viewYear;
    calendarGrid.textContent = "";

    var firstDay = new Date(viewYear, viewMonth, 1).getDay();
    var daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    var todayKey = toKey(today);
    var cells = [];

    for (var i = 0; i < firstDay; i++) {
      var blank = document.createElement("div");
      blank.className = "day-cell empty";
      calendarGrid.appendChild(blank);
    }

    for (var d = 1; d <= daysInMonth; d++) {
      var date = new Date(viewYear, viewMonth, d);
      var key = toKey(date);
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "day-cell";
      btn.setAttribute("data-key", key);
      if (key === todayKey) btn.classList.add("today");
      if (key === selectedDate) btn.classList.add("selected");

      var num = document.createElement("span");
      num.textContent = String(d);
      btn.appendChild(num);

      var dots = document.createElement("span");
      dots.className = "day-dots";
      var list = tasksFor(key);
      var hasDone = false, hasPending = false;
      list.forEach(function (t) {
        if (t.done) hasDone = true; else hasPending = true;
      });
      if (hasDone) {
        var dotDone = document.createElement("span");
        dotDone.className = "day-dot done";
        dots.appendChild(dotDone);
      }
      if (hasPending) {
        var dotPending = document.createElement("span");
        dotPending.className = "day-dot pending";
        dots.appendChild(dotPending);
      }
      btn.appendChild(dots);

      calendarGrid.appendChild(btn);
      cells.push(btn);
    }

    if (animate) {
      gsap.from(cells, {
        scale: 0.3,
        opacity: 0,
        x: dir * -24,
        duration: 0.35,
        stagger: 0.02,
        ease: "back.out(2)"
      });
    }
  }

  // Direction-aware month change: old days animate out, then new month pops in
  function changeMonth(delta) {
    var oldCells = calendarGrid.querySelectorAll(".day-cell:not(.empty)");
    var step = function () {
      viewMonth += delta;
      if (viewMonth < 0) { viewMonth = 11; viewYear--; }
      if (viewMonth > 11) { viewMonth = 0; viewYear++; }
      renderCalendar(true);
    };
    if (animate && oldCells.length) {
      gsap.to(oldCells, {
        scale: 0.4,
        opacity: 0,
        x: delta > 0 ? -28 : 28,
        duration: 0.22,
        stagger: 0.008,
        ease: "power2.in",
        onComplete: step
      });
    } else {
      step();
    }
  }

  calendarGrid.addEventListener("click", function (e) {
    var cell = e.target.closest(".day-cell");
    if (!cell || cell.classList.contains("empty")) return;
    var key = cell.getAttribute("data-key");
    if (!key) return;
    selectedDate = key;
    var prev = calendarGrid.querySelector(".day-cell.selected");
    if (prev) prev.classList.remove("selected");
    cell.classList.add("selected");
    if (animate) {
      gsap.fromTo(cell, { scale: 0.85 }, { scale: 1, duration: 0.35, ease: "back.out(3)" });
    }
    renderTasks();
    renderStats();
  });

  // Springy hover on day cells
  calendarGrid.addEventListener("mouseover", function (e) {
    var cell = e.target.closest(".day-cell");
    if (!cell || cell.classList.contains("empty") || !animate) return;
    if (cell._hoverTween) cell._hoverTween.kill();
    cell._hoverTween = gsap.to(cell, {
      scale: 1.12,
      duration: 0.4,
      ease: "back.out(3)"
    });
  });

  calendarGrid.addEventListener("mouseout", function (e) {
    var cell = e.target.closest(".day-cell");
    if (!cell || cell.classList.contains("empty") || !animate) return;
    if (cell._hoverTween) cell._hoverTween.kill();
    cell._hoverTween = gsap.to(cell, {
      scale: 1,
      duration: 0.5,
      ease: "elastic.out(1, 0.5)"
    });
  });

  $("prevMonth").addEventListener("click", function () {
    lastDir = -1;
    changeMonth(-1);
  });

  $("nextMonth").addEventListener("click", function () {
    lastDir = 1;
    changeMonth(1);
  });

  // ---------- Tasks ----------
  var activeFilter = "all";
  var searchQuery = "";

  function taskMatchesFilter(task) {
    if (activeFilter === "pending" && task.done) return false;
    if (activeFilter === "done" && !task.done) return false;
    if (activeFilter === "high" && task.priority !== "high") return false;
    if (searchQuery && task.text.toLowerCase().indexOf(searchQuery) === -1) return false;
    return true;
  }

  function applyFilters() {
    var visible = 0;
    Array.prototype.forEach.call(taskList.children, function (li) {
      var id = li.getAttribute("data-id");
      var list = tasksFor(selectedDate);
      var task = null;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) { task = list[i]; break; }
      }
      var show = task ? taskMatchesFilter(task) : false;
      li.classList.toggle("filter-hide", !show);
      if (show) visible++;
    });
    emptyHint.hidden = visible > 0;
  }

  function buildTaskItem(task) {
    var li = document.createElement("li");
    li.className = "task-item" + (task.done ? " done" : "");
    li.setAttribute("data-id", task.id);
    li.setAttribute("draggable", "true");

    var check = document.createElement("button");
    check.type = "button";
    check.className = "task-check";
    check.setAttribute("aria-label", task.done ? "Mark as not done" : "Mark as done");
    check.textContent = "✓";

    var text = document.createElement("span");
    text.className = "task-text";
    text.textContent = task.text; // textContent = safe, no HTML injection
    text.title = "Double-click to edit";
    text.addEventListener("dblclick", function () { startEdit(li, task); });

    var prio = document.createElement("span");
    prio.className = "task-priority " + task.priority;
    prio.textContent = task.priority;

    var timer = document.createElement("button");
    timer.type = "button";
    timer.className = "task-timer";
    timer.setAttribute("data-timer", task.id);
    timer.setAttribute("aria-label", "Start 25 minute pomodoro");
    timer.title = "Start 25:00 pomodoro";
    timer.textContent = "⏱";

    var edit = document.createElement("button");
    edit.type = "button";
    edit.className = "task-edit";
    edit.setAttribute("aria-label", "Edit task");
    edit.textContent = "✏️";
    edit.addEventListener("click", function () { startEdit(li, task); });

    var del = document.createElement("button");
    del.type = "button";
    del.className = "task-delete";
    del.setAttribute("aria-label", "Delete task");
    del.textContent = "✕";

    li.appendChild(check);
    li.appendChild(text);
    li.appendChild(prio);
    li.appendChild(timer);
    li.appendChild(edit);
    li.appendChild(del);
    return li;
  }

  // ---------- Inline edit ----------
  function startEdit(li, task) {
    if (li.querySelector(".task-edit-input")) return;
    var textEl = li.querySelector(".task-text");
    var input = document.createElement("input");
    input.type = "text";
    input.className = "task-edit-input";
    input.value = task.text;
    li.setAttribute("draggable", "false");
    textEl.replaceWith(input);
    input.focus();
    input.select();

    var finished = false;
    function finish(save) {
      if (finished) return;
      finished = true;
      var val = input.value.trim();
      if (save && val && val !== task.text) {
        task.text = val;
        setTasksFor(selectedDate, tasksFor(selectedDate));
      }
      var span = document.createElement("span");
      span.className = "task-text";
      span.textContent = task.text;
      span.title = "Double-click to edit";
      span.addEventListener("dblclick", function () { startEdit(li, task); });
      input.replaceWith(span);
      li.setAttribute("draggable", "true");
    }

    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); finish(true); }
      else if (e.key === "Escape") { e.preventDefault(); finish(false); }
    });
    input.addEventListener("blur", function () { finish(true); });
  }

  function renderTasks() {
    var key = selectedDate;
    var list = tasksFor(key);
    var date = fromKey(key);

    tasksTitle.textContent = key === toKey(today)
      ? "Today"
      : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

    taskCount.textContent = String(list.length);
    taskList.textContent = "";

    list.forEach(function (task) {
      taskList.appendChild(buildTaskItem(task));
    });

    emptyHint.hidden = list.length > 0;

    if (animate && list.length) {
      gsap.from(taskList.children, {
        x: -30,
        opacity: 0,
        duration: 0.4,
        stagger: 0.06,
        ease: "power3.out"
      });
    }

    applyFilters();
    refreshTimerLabels();
  }

  taskForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = taskInput.value.trim();
    if (!text) return;

    var task = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      text: text,
      priority: priorityInput.value,
      done: false,
      createdAt: new Date().toISOString()
    };

    var list = tasksFor(selectedDate);
    list.push(task);
    setTasksFor(selectedDate, list);

    // Recurring: store a template so the task reappears daily from now on
    if (repeatInput && repeatInput.checked) {
      recurringTemplates.push({
        id: task.id,
        text: task.text,
        priority: task.priority
      });
      saveRecurring(recurringTemplates);
      if (repeatInput) repeatInput.checked = false;
    }

    taskInput.value = "";
    taskInput.focus();

    // Append item with springy slide-in + slight rotation
    var li = buildTaskItem(task);
    taskList.appendChild(li);
    if (animate) {
      gsap.from(li, {
        x: -40,
        rotation: -3,
        opacity: 0,
        duration: 0.5,
        ease: "back.out(1.8)"
      });
    }

    emptyHint.hidden = true;
    taskCount.textContent = String(list.length);
    renderCalendar(false);
    renderStats();
  });

  taskList.addEventListener("click", function (e) {
    var li = e.target.closest(".task-item");
    if (!li) return;
    var id = li.getAttribute("data-id");
    var list = tasksFor(selectedDate);
    var task = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) { task = list[i]; break; }
    }
    if (!task) return;

    if (e.target.closest(".task-delete")) {
      playWhoosh();
      // Slide out then remove
      var remove = function () {
        var newList = tasksFor(selectedDate).filter(function (t) { return t.id !== id; });
        setTasksFor(selectedDate, newList);
        li.remove();
        taskCount.textContent = String(newList.length);
        emptyHint.hidden = newList.length > 0;
        renderCalendar(false);
        renderStats();
        renderHeatmap();
        update3DData();
      };
      if (animate) {
        gsap.to(li, {
          x: 60,
          opacity: 0,
          height: 0,
          marginTop: -8,
          paddingTop: 0,
          paddingBottom: 0,
          duration: 0.35,
          ease: "power2.in",
          onComplete: remove
        });
      } else {
        remove();
      }
      return;
    }

    if (e.target.closest(".task-timer")) {
      togglePomodoro(task.id);
      return;
    }

    if (e.target.closest(".task-check")) {
      var wasAllDone = tasksFor(selectedDate).length > 0 &&
        tasksFor(selectedDate).every(function (t) { return t.done; });
      task.done = !task.done;
      setTasksFor(selectedDate, tasksFor(selectedDate));
      li.classList.toggle("done", task.done);
      var check = li.querySelector(".task-check");
      check.setAttribute("aria-label", task.done ? "Mark as not done" : "Mark as done");
      if (task.done) {
        playPop();
        var nowList = tasksFor(selectedDate);
        if (nowList.length > 0 && nowList.every(function (t) { return t.done; }) && !wasAllDone) {
          fireConfetti();
          playDing();
        }
      }
      if (animate) {
        // Satisfying pop on the whole item + brief green glow flash
        gsap.fromTo(li, { scale: 0.94 }, { scale: 1, duration: 0.5, ease: "back.out(3)" });
        gsap.fromTo(check, { scale: 0.6 }, { scale: 1, duration: 0.45, ease: "back.out(3)" });
        if (task.done) {
          li.classList.remove("done-flash");
          void li.offsetWidth; // restart the CSS animation
          li.classList.add("done-flash");
        }
      }
      renderCalendar(false);
      renderStats();
      renderHeatmap();
      update3DData();
      applyFilters();
    }
  });

  // ---------- Search & filter ----------
  if (searchInput) {
    searchInput.addEventListener("input", function () {
      searchQuery = searchInput.value.trim().toLowerCase();
      applyFilters();
    });
  }

  if (filterChips) {
    filterChips.addEventListener("click", function (e) {
      var chip = e.target.closest(".chip");
      if (!chip) return;
      activeFilter = chip.getAttribute("data-filter");
      filterChips.querySelectorAll(".chip").forEach(function (c) {
        c.classList.toggle("active", c === chip);
      });
      applyFilters();
    });
  }

  // ---------- Drag to reorder ----------
  var dragItem = null;

  taskList.addEventListener("dragstart", function (e) {
    var li = e.target.closest(".task-item");
    if (!li) return;
    dragItem = li;
    li.classList.add("dragging");
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      try { e.dataTransfer.setData("text/plain", li.getAttribute("data-id")); } catch (err) {}
    }
  });

  taskList.addEventListener("dragover", function (e) {
    e.preventDefault();
    if (!dragItem) return;
    var over = e.target.closest(".task-item");
    if (!over || over === dragItem) return;
    var items = Array.prototype.slice.call(taskList.querySelectorAll(".task-item"));
    var from = items.indexOf(dragItem);
    var to = items.indexOf(over);
    if (from < to) {
      over.after(dragItem);
    } else {
      over.before(dragItem);
    }
  });

  taskList.addEventListener("drop", function (e) {
    e.preventDefault();
  });

  taskList.addEventListener("dragend", function () {
    if (!dragItem) return;
    dragItem.classList.remove("dragging");
    // Persist the new visual order
    var order = Array.prototype.map.call(taskList.querySelectorAll(".task-item"), function (li) {
      return li.getAttribute("data-id");
    });
    var list = tasksFor(selectedDate);
    var byId = {};
    list.forEach(function (t) { byId[t.id] = t; });
    var reordered = order.map(function (id) { return byId[id]; }).filter(Boolean);
    list.forEach(function (t) { if (reordered.indexOf(t) === -1) reordered.push(t); });
    setTasksFor(selectedDate, reordered);
    dragItem = null;
  });

  // ---------- Stats ----------
  function renderStats() {
    var list = tasksFor(selectedDate);
    var total = list.length;
    var done = list.filter(function (t) { return t.done; }).length;
    var pending = total - done;
    var streak = computeStreak();

    countUp(statEls.total, total);
    countUp(statEls.done, done);
    countUp(statEls.pending, pending);
    countUp(statEls.streak, streak);

    var pctDone = total ? (done / total) * 100 : 0;
    var pctPending = total ? (pending / total) * 100 : 0;
    var pctStreak = Math.min(streak * 10, 100);

    barEls.total.style.width = (total ? 100 : 0) + "%";
    barEls.done.style.width = pctDone + "%";
    barEls.pending.style.width = pctPending + "%";
    barEls.streak.style.width = pctStreak + "%";

    animateDonut(donutEls.total, total ? 100 : 0);
    animateDonut(donutEls.done, pctDone);
    animateDonut(donutEls.pending, pctPending);
    animateDonut(donutEls.streak, pctStreak);

    var pct = total ? Math.round((done / total) * 100) : 0;
    animateRing(pct);

    update3DData();
  }

  // ---------- Sound effects (WebAudio, no files) ----------
  var audioCtx = null;
  var muted = localStorage.getItem(MUTED_KEY) === "true";

  function getCtx() {
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  function tone(freq, dur, type, gainVal, when, slideTo) {
    var ctx = getCtx();
    if (!ctx || muted) return;
    var t0 = ctx.currentTime + (when || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(gainVal || 0.12, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function playPop() { tone(520, 0.12, "sine", 0.15, 0, 760); }

  function playWhoosh() {
    var ctx = getCtx();
    if (!ctx || muted) return;
    var t0 = ctx.currentTime;
    var len = Math.floor(ctx.sampleRate * 0.25);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1400, t0);
    filter.frequency.exponentialRampToValueAtTime(300, t0 + 0.25);
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t0);
  }

  function playDing() {
    tone(880, 0.35, "sine", 0.14, 0);
    tone(1320, 0.5, "sine", 0.1, 0.08);
  }

  function updateMuteBtn() {
    if (muteToggle) muteToggle.textContent = muted ? "🔇" : "🔊";
  }

  if (muteToggle) {
    updateMuteBtn();
    muteToggle.addEventListener("click", function () {
      muted = !muted;
      localStorage.setItem(MUTED_KEY, String(muted));
      updateMuteBtn();
      if (!muted) playPop();
    });
  }

  // ---------- Confetti ----------
  var confettiCanvas = $("confettiCanvas");
  var confettiCtx = confettiCanvas ? confettiCanvas.getContext("2d") : null;
  var confettiParts = [];
  var confettiRunning = false;

  function fireConfetti() {
    if (!confettiCtx || reducedMotion) return;
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
    var colors = ["#4f8cff", "#34d399", "#fbbf24", "#f87171", "#7c5cff", "#e8ecf7"];
    for (var i = 0; i < 140; i++) {
      confettiParts.push({
        x: window.innerWidth / 2 + (Math.random() - 0.5) * 240,
        y: window.innerHeight * 0.35,
        vx: (Math.random() - 0.5) * 9,
        vy: -Math.random() * 10 - 3,
        w: 5 + Math.random() * 6,
        h: 3 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.3,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 90 + Math.random() * 50
      });
    }
    if (!confettiRunning) {
      confettiRunning = true;
      requestAnimationFrame(confettiTick);
    }
  }

  function confettiTick() {
    if (!confettiCtx) return;
    confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    confettiParts = confettiParts.filter(function (p) {
      p.vy += 0.22; // gravity
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.life--;
      if (p.life <= 0 || p.y > confettiCanvas.height + 20) return false;
      confettiCtx.save();
      confettiCtx.translate(p.x, p.y);
      confettiCtx.rotate(p.rot);
      confettiCtx.fillStyle = p.color;
      confettiCtx.globalAlpha = Math.min(1, p.life / 30);
      confettiCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      confettiCtx.restore();
      return true;
    });
    if (confettiParts.length) {
      requestAnimationFrame(confettiTick);
    } else {
      confettiRunning = false;
      confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    }
  }

  // ---------- Theme toggle ----------
  function updateThemeBtn() {
    var t = document.documentElement.getAttribute("data-theme") || "dark";
    if (themeToggle) themeToggle.textContent = t === "light" ? "🌙" : "🌗";
  }

  if (themeToggle) {
    updateThemeBtn();
    themeToggle.addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
      var next = cur === "light" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem(THEME_KEY, next);
      updateThemeBtn();
    });
  }

  // ---------- Export / Import ----------
  if (exportBtn) {
    exportBtn.addEventListener("click", function () {
      var payload = {
        exportedAt: new Date().toISOString(),
        tasks: tasksByDay,
        recurring: recurringTemplates,
        materialized: materializedDays
      };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "myday-backup.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });
  }

  if (importBtn && importFile) {
    importBtn.addEventListener("click", function () { importFile.click(); });
    importFile.addEventListener("change", function () {
      var file = importFile.files && importFile.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(reader.result);
          var incoming = (data && data.tasks && typeof data.tasks === "object") ? data.tasks : data;
          if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
            alert("Invalid backup file.");
            return;
          }
          var days = Object.keys(incoming);
          var overwrite = confirm("Import " + days.length + " day(s). Overwrite existing days? Cancel = merge (keep existing days).");
          Object.keys(incoming).forEach(function (key) {
            if (!overwrite && tasksByDay[key]) return;
            var list = incoming[key];
            if (Array.isArray(list)) tasksByDay[key] = list;
          });
          if (Array.isArray(data.recurring)) {
            var have = {};
            recurringTemplates.forEach(function (t) { have[t.text] = true; });
            data.recurring.forEach(function (t) {
              if (t && t.text && !have[t.text]) recurringTemplates.push(t);
            });
            saveRecurring(recurringTemplates);
          }
          if (data.materialized && typeof data.materialized === "object") {
            Object.keys(data.materialized).forEach(function (k) { materializedDays[k] = true; });
            saveMaterialized(materializedDays);
          }
          saveTasks(tasksByDay);
          renderCalendar(false);
          renderTasks();
          renderStats();
          renderHeatmap();
        } catch (err) {
          alert("Could not import: " + err.message);
        }
        importFile.value = "";
      };
      reader.readAsText(file);
    });
  }

  // ---------- Yearly heatmap ----------
  function heatColor(count) {
    if (count <= 0) return null;
    if (count <= 1) return "rgba(52, 211, 153, 0.35)";
    if (count <= 3) return "rgba(52, 211, 153, 0.55)";
    if (count <= 5) return "rgba(52, 211, 153, 0.75)";
    return "rgba(52, 211, 153, 1)";
  }

  function renderHeatmap() {
    if (!heatmapGrid) return;
    var year = today.getFullYear();
    if (heatmapYear) heatmapYear.textContent = String(year);
    heatmapGrid.textContent = "";
    var start = new Date(year, 0, 1);
    var end = new Date(year, 11, 31);
    var todayKey = toKey(today);
    var cells = [];
    // Align to weeks starting Sunday: pad leading blanks
    for (var p = 0; p < start.getDay(); p++) {
      var blank = document.createElement("span");
      blank.className = "heatmap-cell future";
      heatmapGrid.appendChild(blank);
    }
    var cursor = new Date(start);
    while (cursor <= end) {
      var key = toKey(cursor);
      var cell = document.createElement("span");
      cell.className = "heatmap-cell";
      cell.setAttribute("data-date", key);
      var doneCount = tasksFor(key).filter(function (t) { return t.done; }).length;
      var color = heatColor(doneCount);
      if (color) cell.style.background = color;
      if (cursor > today) cell.classList.add("future");
      if (key === todayKey) cell.classList.add("today-cell");
      heatmapGrid.appendChild(cell);
      cells.push(cell);
      cursor.setDate(cursor.getDate() + 1);
    }
    if (animate && heatmapWrap && !heatmapWrap.classList.contains("collapsed")) {
      gsap.from(cells, { opacity: 0, scale: 0.3, duration: 0.3, stagger: 0.002, ease: "power2.out" });
    }
  }

  if (heatmapToggle && heatmapWrap) {
    heatmapToggle.addEventListener("click", function () {
      var collapsed = heatmapWrap.classList.toggle("collapsed");
      heatmapToggle.classList.toggle("collapsed", collapsed);
      heatmapToggle.setAttribute("aria-expanded", String(!collapsed));
      heatmapToggle.setAttribute("aria-label", collapsed ? "Expand heatmap" : "Collapse heatmap");
    });
  }

  if (heatmapGrid) {
    heatmapGrid.addEventListener("mouseover", function (e) {
      var cell = e.target.closest(".heatmap-cell");
      if (!cell || !cell.getAttribute("data-date") || !heatmapTip) return;
      var key = cell.getAttribute("data-date");
      var count = tasksFor(key).filter(function (t) { return t.done; }).length;
      var d = fromKey(key);
      heatmapTip.textContent = d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) + " — " + count + " done";
      heatmapTip.hidden = false;
      var wrapRect = heatmapWrap.getBoundingClientRect();
      var cellRect = cell.getBoundingClientRect();
      heatmapTip.style.left = (cellRect.left - wrapRect.left + cellRect.width / 2 + heatmapWrap.scrollLeft) + "px";
      heatmapTip.style.top = (cellRect.top - wrapRect.top) + "px";
    });
    heatmapGrid.addEventListener("mouseout", function () {
      if (heatmapTip) heatmapTip.hidden = true;
    });
    heatmapGrid.addEventListener("click", function (e) {
      var cell = e.target.closest(".heatmap-cell");
      if (!cell || !cell.getAttribute("data-date")) return;
      var key = cell.getAttribute("data-date");
      selectedDate = key;
      var d = fromKey(key);
      viewYear = d.getFullYear();
      viewMonth = d.getMonth();
      renderCalendar(false);
      renderTasks();
      renderStats();
    });
  }

  // ---------- Pomodoro per task ----------
  var pomodoro = null; // { taskId, endTime, interval }

  function fmtTimer(ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(total / 60);
    var s = total % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function timerBtnFor(taskId) {
    return taskList.querySelector('.task-timer[data-timer="' + taskId + '"]');
  }

  function refreshTimerLabels() {
    if (!pomodoro) return;
    var btn = timerBtnFor(pomodoro.taskId);
    if (!btn) return;
    var remaining = pomodoro.endTime - Date.now();
    btn.textContent = fmtTimer(remaining);
    btn.classList.toggle("urgent", remaining <= 60000);
  }

  function stopPomodoro() {
    if (!pomodoro) return;
    clearInterval(pomodoro.interval);
    var btn = timerBtnFor(pomodoro.taskId);
    if (btn) {
      btn.textContent = "⏱";
      btn.classList.remove("running", "urgent");
      btn.title = "Start 25:00 pomodoro";
    }
    pomodoro = null;
  }

  function togglePomodoro(taskId) {
    if (pomodoro && pomodoro.taskId === taskId) {
      stopPomodoro();
      return;
    }
    stopPomodoro(); // only one timer at a time
    pomodoro = {
      taskId: taskId,
      endTime: Date.now() + 25 * 60 * 1000,
      interval: setInterval(function () {
        var remaining = pomodoro.endTime - Date.now();
        if (remaining <= 0) {
          stopPomodoro();
          playDing();
          return;
        }
        refreshTimerLabels();
      }, 1000)
    };
    var btn = timerBtnFor(taskId);
    if (btn) {
      btn.classList.add("running");
      btn.title = "Cancel pomodoro";
      refreshTimerLabels();
    }
  }

  // ---------- 3D progress view (Three.js) ----------
  var threeState = null;

  function last14DaysData() {
    var out = [];
    for (var i = 13; i >= 0; i--) {
      var d = new Date(today);
      d.setDate(d.getDate() - i);
      var key = toKey(d);
      out.push({
        key: key,
        label: d.getDate(),
        count: tasksFor(key).filter(function (t) { return t.done; }).length
      });
    }
    return out;
  }

  function init3D() {
    if (typeof window.THREE === "undefined" || !threeSection || !threeContainer) {
      if (threeSection) threeSection.hidden = true;
      return;
    }
    threeSection.hidden = false;
    var W = threeContainer.clientWidth || 600;
    var H = 260;
    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(45, W / H, 0.1, 100);
    camera.position.set(0, 5, 14);
    camera.lookAt(0, 1.5, 0);
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
      threeSection.hidden = true;
      return;
    }
    renderer.setSize(W, H);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    threeContainer.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.7));
    var dir = new THREE.DirectionalLight(0xffffff, 0.9);
    dir.position.set(4, 8, 6);
    scene.add(dir);

    var group = new THREE.Group();
    scene.add(group);

    var bars = [];
    var data = last14DaysData();
    var maxCount = Math.max(1, data.reduce(function (m, d) { return Math.max(m, d.count); }, 0));
    data.forEach(function (d, i) {
      var h = Math.max(0.05, (d.count / maxCount) * 4);
      var geo = new THREE.BoxGeometry(0.6, 1, 0.6);
      geo.translate(0, 0.5, 0); // grow from base
      var t = i / 13;
      var mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setHSL(0.42 - t * 0.06, 0.7, 0.45 + t * 0.15)
      });
      var mesh = new THREE.Mesh(geo, mat);
      mesh.position.x = (i - 6.5) * 0.85;
      mesh.scale.y = 0.01;
      group.add(mesh);
      bars.push({ mesh: mesh, target: h });
    });

    // Ground grid
    var grid = new THREE.GridHelper(14, 14, 0x4f8cff, 0x2a3352);
    grid.position.y = 0;
    if (grid.material) {
      grid.material.transparent = true;
      grid.material.opacity = 0.35;
    }
    scene.add(grid);

    threeState = { bars: bars, group: group, renderer: renderer, scene: scene, camera: camera, raf: null };

    function animateBars() {
      threeState.bars.forEach(function (b) {
        b.mesh.scale.y += (b.target - b.mesh.scale.y) * 0.08;
      });
    }

    function loop() {
      threeState.raf = requestAnimationFrame(loop);
      if (document.hidden) return; // pause rendering when tab hidden
      group.rotation.y += 0.004;
      animateBars();
      renderer.render(scene, camera);
    }
    loop();

    window.addEventListener("resize", function () {
      var w = threeContainer.clientWidth;
      if (!w) return;
      camera.aspect = w / H;
      camera.updateProjectionMatrix();
      renderer.setSize(w, H);
    });
  }

  function update3DData() {
    if (!threeState) return;
    var data = last14DaysData();
    var maxCount = Math.max(1, data.reduce(function (m, d) { return Math.max(m, d.count); }, 0));
    threeState.bars.forEach(function (b, i) {
      b.target = Math.max(0.05, (data[i].count / maxCount) * 4);
    });
  }

  // ---------- Richer interactions: 3D tilt + magnetic buttons ----------
  function initTilt() {
    if (!animate) return;

    document.querySelectorAll(".stat-card").forEach(function (card) {
      var rotX = gsap.quickTo(card, "rotationX", { duration: 0.4, ease: "power3.out" });
      var rotY = gsap.quickTo(card, "rotationY", { duration: 0.4, ease: "power3.out" });
      gsap.set(card, { transformPerspective: 700 });

      card.addEventListener("mousemove", function (e) {
        var r = card.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        rotY(px * 14);
        rotX(py * -14);
      });

      card.addEventListener("mouseleave", function () {
        gsap.to(card, {
          rotationX: 0,
          rotationY: 0,
          duration: 0.8,
          ease: "elastic.out(1, 0.45)"
        });
      });
    });

    // Magnetic/spring hover for add + nav buttons
    document.querySelectorAll(".add-btn, .nav-btn").forEach(function (btn) {
      var mx = gsap.quickTo(btn, "x", { duration: 0.3, ease: "power3.out" });
      var my = gsap.quickTo(btn, "y", { duration: 0.3, ease: "power3.out" });

      btn.addEventListener("mousemove", function (e) {
        var r = btn.getBoundingClientRect();
        mx((e.clientX - (r.left + r.width / 2)) * 0.35);
        my((e.clientY - (r.top + r.height / 2)) * 0.35);
      });

      btn.addEventListener("mouseleave", function () {
        gsap.to(btn, {
          x: 0,
          y: 0,
          duration: 0.6,
          ease: "elastic.out(1, 0.4)"
        });
      });
    });
  }

  // ---------- Init ----------
  renderHeader();
  renderCalendar(false);
  renderTasks();
  renderStats();
  renderHeatmap();
  initOrbs();
  initAmbient();
  initTilt();
  init3D();
  initHangingCard();
  entrance();
})();

/* Hanging "Today" card: real pendulum physics.
   Pins stay fixed on the wall; the card swings/bobs under them;
   SVG ropes are redrawn every frame so they stay taut pin-to-card. */
function initHangingCard() {
  var card = document.querySelector(".hanging-card");
  var rig = document.querySelector(".rope-rig");
  if (!card || !rig) return;

  // Build the rope SVG (two taut lines + strand highlights)
  var NS = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "rope-svg");
  var lines = [];
  for (var i = 0; i < 4; i++) {
    var ln = document.createElementNS(NS, "line");
    if (i % 2 === 1) ln.setAttribute("class", "rope-inner");
    svg.appendChild(ln);
    lines.push(ln);
  }
  rig.insertBefore(svg, rig.firstChild);

  var G = 2600;         // pseudo-gravity (px/s^2) — pendulum restoring force
  var L = 64;           // rope length (px) — pivot is this far above the card
  var damping = 0.99;   // air resistance per frame
  var MAX_THETA = 0.35; // hard cap (~20 deg) so the card never flies off
  var theta = 0;        // swing angle (rad), 0 = hanging straight
  var omega = 0;        // angular velocity (rad/s)
  var lastT = null;
  var rafId = null;

  function pinPoints() {
    // pin center relative to the rig (rig is the coordinate space)
    var rigB = rig.getBoundingClientRect();
    var p = rig.querySelector(".pin-center").getBoundingClientRect();
    return {
      x: p.left + p.width / 2 - rigB.left,
      y: p.top + p.height / 2 - rigB.top
    };
  }

  function cardAttachPoints() {
    // where the ropes meet the card: its top corners, transformed by the swing.
    // getBoundingClientRect() already includes the card's rotation, so use it
    // directly — no extra rotation math.
    var b = card.getBoundingClientRect();
    var rigB = rig.getBoundingClientRect();
    return {
      l: { x: b.left - rigB.left + 14, y: b.top - rigB.top + 2 },
      r: { x: b.right - rigB.left - 14, y: b.top - rigB.top + 2 }
    };
  }

  function drawRopes(pins, attach) {
    // single rope from the center pin fanning to both card corners
    lines[0].setAttribute("x1", pins.x); lines[0].setAttribute("y1", pins.y);
    lines[0].setAttribute("x2", attach.l.x); lines[0].setAttribute("y2", attach.l.y);
    lines[1].setAttribute("x1", pins.x); lines[1].setAttribute("y1", pins.y);
    lines[1].setAttribute("x2", attach.l.x); lines[1].setAttribute("y2", attach.l.y);
    lines[2].setAttribute("x1", pins.x); lines[2].setAttribute("y1", pins.y);
    lines[2].setAttribute("x2", attach.r.x); lines[2].setAttribute("y2", attach.r.y);
    lines[3].setAttribute("x1", pins.x); lines[3].setAttribute("y1", pins.y);
    lines[3].setAttribute("x2", attach.r.x); lines[3].setAttribute("y2", attach.r.y);
  }

  function tick(t) {
    if (lastT === null) lastT = t;
    var dt = Math.min(0.033, (t - lastT) / 1000);
    lastT = t;

    // pendulum: angular accel = -(g / L) * sin(theta), plus damping
    var alpha = -(G / L) * Math.sin(theta);
    omega += alpha * dt;
    omega *= damping;
    theta += omega * dt;
    if (theta > MAX_THETA) { theta = MAX_THETA; omega = Math.min(omega, 0); }
    if (theta < -MAX_THETA) { theta = -MAX_THETA; omega = Math.max(omega, 0); }

    // settle detection
    if (Math.abs(theta) < 0.002 && Math.abs(omega) < 0.01) {
      theta = 0; omega = 0;
      card.style.rotate = "";
      card.classList.remove("swinging");
      var p0 = pinPoints(), a0 = cardAttachPoints();
      drawRopes(p0, a0);
      rafId = null;
      lastT = null;
      return;
    }

    card.style.rotate = theta.toFixed(4) + "rad";
    var pins = pinPoints(), attach = cardAttachPoints();
    drawRopes(pins, attach);
    rafId = requestAnimationFrame(tick);
  }

  function kick(deltaOmega) {
    omega += Math.max(-5, Math.min(5, deltaOmega));
    card.classList.add("swinging");
    if (rafId === null) { lastT = null; rafId = requestAnimationFrame(tick); }
  }

  // Mouse sweeping over the card pushes the pendulum (direction of travel)
  var lastX = null;
  card.addEventListener("mousemove", function (e) {
    if (lastX !== null) {
      var dx = e.clientX - lastX;
      kick(dx * 0.008);
    }
    lastX = e.clientX;
  });
  card.addEventListener("mouseleave", function () { lastX = null; });

  // Click gives it a shove
  card.addEventListener("pointerdown", function () {
    kick((Math.random() > 0.5 ? 1 : -1) * 1.8);
  });

  // Keep ropes correct on resize / scroll-driven layout changes
  window.addEventListener("resize", function () {
    if (rafId === null) {
      var p = pinPoints(), a = cardAttachPoints();
      drawRopes(p, a);
    }
  });

  // Initial draw
  drawRopes(pinPoints(), cardAttachPoints());
}