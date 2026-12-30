const API_URL =
  "https://script.google.com/macros/s/AKfycbydbebdfRen7lzQP1BWIr7kcPOnnIaQ2SuZegBRuWQFs9nZ73xQpVszcceGYpngH88n/exec";

const walkerSelect = document.getElementById("walker");
const startButton = document.getElementById("start-walk");
const timerDisplay = document.getElementById("timer");
const saveStatus = document.getElementById("save-status");
const notesInput = document.getElementById("notes");
const walkerAliases = { sanjana: "sandy", sister: "nikki", partner: "josh" };
const canonicalWalker = (value) => walkerAliases[value] || value;
const isLogger = Boolean(walkerSelect);
if (isLogger) walkerSelect.value = canonicalWalker(localStorage.getItem("lastWalker")) || "";

walkerSelect?.addEventListener("change", () => {
  localStorage.setItem("lastWalker", walkerSelect.value);
  updateCounters();
});

let walkActive = false;
let walkStartTime = null;
let timerInterval = null;

const peeCountDisplay = document.getElementById("pee-count");
const poopCountDisplay = document.getElementById("poop-count");

const addPeeButton = document.getElementById("add-pee");
const addPoopButton = document.getElementById("add-poop");

const undoPeeButton = document.getElementById("undo-pee");
const undoPoopButton = document.getElementById("undo-poop");

let events = [];

let walkId = null;
let sharedWalks = JSON.parse(localStorage.getItem("lanaSharedWalks") || "[]");
let eventRevision = 0;
let refreshing = false;

let toiletEvents = JSON.parse(localStorage.getItem("toiletEvents") || "[]");

let pendingEventActions = JSON.parse(
  localStorage.getItem("pendingEventActions") || "[]",
);

function saveToiletEvents() {
  eventRevision++;
  localStorage.setItem("toiletEvents", JSON.stringify(toiletEvents));

  localStorage.setItem(
    "pendingEventActions",
    JSON.stringify(pendingEventActions),
  );
}

function updateTimer() {
  const elapsed = Math.floor((Date.now() - walkStartTime) / 1000);

  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;

  timerDisplay.textContent =
    String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
}

function startWalk() {
  if (walkActive) return;

  if (!walkerSelect.value) {
    saveStatus.textContent = "Please select a walker.";
    return;
  }

  walkActive = true;
  walkId = crypto.randomUUID();
  walkStartTime = Date.now();
  events = [];

  updateCounters();
  saveActiveWalk();

  walkerSelect.disabled = true;
  startButton.textContent = "Stop walk";
  startButton.classList.add("walk-active");

  renderRecentEvents();
  saveStatus.textContent = "Walk in progress";

  updateTimer();
  timerInterval = setInterval(updateTimer, 1000);
}

startButton?.addEventListener("click", () => {
  if (walkActive) {
    endWalk();
  } else {
    startWalk();
  }
});

function updateCounters() {
  if (!isLogger) return;
  const cutoff = Date.now() - 60 * 60 * 1000;

  const recentEvents = toiletEvents.filter(
    (event) =>
      new Date(event.timestamp).getTime() >= cutoff &&
      new Date(event.timestamp).getTime() <= Date.now(),
  );

  const pees = recentEvents.filter((event) => event.type === "pee").length;
  const poops = recentEvents.filter((event) => event.type === "poop").length;

  peeCountDisplay.textContent = pees;
  poopCountDisplay.textContent = poops;
  const brisbaneOffset = 10 * HOUR;
  const dayLength = 24 * HOUR;

  const dayStart =
    Math.floor((Date.now() + brisbaneOffset - 6 * HOUR) / dayLength) *
      dayLength -
    brisbaneOffset +
    6 * HOUR;

  const dailyEvents = toiletEvents.filter(
    (event) => eventTime(event) >= dayStart && eventTime(event) <= Date.now(),
  );

  document.getElementById("daily-pee-count").textContent = dailyEvents.filter(
    (event) => event.type === "pee",
  ).length;

  document.getElementById("daily-poop-count").textContent = dailyEvents.filter(
    (event) => event.type === "poop",
  ).length;

  addPeeButton.disabled = !walkerSelect.value;
  addPoopButton.disabled = !walkerSelect.value;

  undoPeeButton.disabled = !recentEvents.some(
    (event) =>
      event.type === "pee" &&
      canonicalWalker(event.walker) === walkerSelect.value &&
      event.eventId,
  );

  undoPoopButton.disabled = !recentEvents.some(
    (event) =>
      event.type === "poop" &&
      canonicalWalker(event.walker) === walkerSelect.value &&
      event.eventId,
  );
}
const HOUR = 3600000;
const eventTime = (event) => new Date(event.timestamp).getTime();
const dateFormat = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "long",
  timeZone: "Australia/Brisbane",
});
const timeFormat = new Intl.DateTimeFormat("en-AU", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Australia/Brisbane",
});
function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function buildGroups(now = Date.now()) {
  const cutoff = now - 24 * HOUR;
  const walks = new Map(sharedWalks.map((w) => [w.id, w]));
  JSON.parse(localStorage.getItem("walkHistory") || "[]").forEach((w) => {
    if (!w.synced || !walks.has(w.id)) walks.set(w.id, w);
  });
  const savedActive = JSON.parse(localStorage.getItem("activeWalk") || "null");
  if (!isLogger && savedActive) walks.set(savedActive.id, { id: savedActive.id, walker: savedActive.walker, startTime: savedActive.startTime, active: true, notes: savedActive.notes });
  if (walkActive)
    walks.set(walkId, {
      id: walkId,
      walker: walkerSelect.value,
      startTime: walkStartTime,
      active: true,
    });
  const groups = new Map(),
    sessions = new Map();
  for (const w of walks.values()) {
    const start = new Date(w.startTime).getTime();
    const end = w.active ? now : new Date(w.endTime).getTime();
    if (end >= cutoff && start <= now)
      groups.set(w.id, {
        walk: w,
        walker: canonicalWalker(w.walker),
        start,
        end,
        events: [],
      });
  }
  const ordered = toiletEvents
    .filter((e) => eventTime(e) >= cutoff && eventTime(e) <= now)
    .sort((a, b) => eventTime(a) - eventTime(b));
  for (const e of ordered) {
    const t = eventTime(e),
      walker = canonicalWalker(e.walker);
    let g;
    if (e.walkId) {
      g = groups.get(e.walkId);
      if (!g) {
        g = { walker, start: t, end: t, events: [], linked: true };
        groups.set(e.walkId, g);
      }
    } else {
      g = sessions.get(walker);
      if (!g || t - g.end >= HOUR) {
        g = { walker, start: t, end: t, events: [] };
        sessions.set(walker, g);
        groups.set("session-" + walker + "-" + t, g);
      }
    }
    g.events.push(e);
    if (!g.walk) {
      g.start = Math.min(g.start, t);
      g.end = Math.max(g.end, t);
    }
  }
  const sorted = [...groups.values()].sort((a, b) => a.start - b.start);
  const numbers = new Map();
  for (const g of sorted) {
    const day = dateFormat.format(g.start);
    g.number = (numbers.get(day) || 0) + 1;
    numbers.set(day, g.number);
  }
  return sorted.reverse();
}
function renderRecentEvents() {
  const container = document.getElementById("recent-events-list");
  if (!container || container.querySelector('.event-note-ok:not([hidden])')) return;
  container.replaceChildren();
  const walker = document.getElementById("filter-walker")?.value || "all";
  const byDay = document.getElementById("group-logs")?.value === "day";
  const oldest = document.getElementById("sort-logs")?.value === "oldest";
  let groups = buildGroups().filter(g => walker === "all" || g.walker === walker);
  if (oldest) groups.reverse();
  if (isLogger) {
    groups.sort(
      (a, b) =>
        Number(Boolean(b.walk?.active)) - Number(Boolean(a.walk?.active)) ||
        b.end - a.end,
    );

    groups = groups.slice(0, 3);
  }
  let daySection;
  let previousDay;
  if (!groups.length)
    container.append(
      element("p", "No recent walks or toilet events.", "event-empty"),
    );
  for (const [index, g] of groups.entries()) {
    const day = dateFormat.format(g.start);
    if (byDay && day !== previousDay) {
      daySection = element("section", null, "log-day");
      daySection.append(element("h3", day, "log-day-heading"));
      container.append(daySection);
      previousDay = day;
    }
    const card = element("article", null, "event-card");
    if (!byDay) card.append(element("p", day, "event-date"));
    card.append(
      element(
        "h3",
        `${
          isLogger && index === 0
            ? "Current session"
            : g.walk || g.linked
              ? "Walk"
              : "Session"
        } · ${g.walker}`,
        "event-title",
      ),
    );
    const range =
      timeFormat.format(g.start) +
      (g.walk?.active
        ? " – in progress"
        : g.start === g.end
          ? ""
          : " – " + timeFormat.format(g.end));
    card.append(element("p", range, "event-range"));
    for (const type of ["pee", "poop"]) {
      const list = g.events
        .filter((e) => e.type === type)
        .sort((a, b) => eventTime(b) - eventTime(a));
      const title = type === "pee" ? "Pee" : "Poop";
      const section = element("section", null, "event-type " + type);
      section.append(
        element("h4", title + "s " + (type === "pee" ? "🫛" : "💩")),
      );
      if (!list.length)
        section.append(element("p", "None recorded", "event-empty"));
      list.forEach((event, i) => {
        const row = element("div", null, "recent-event");
        const header = element("div", null, "event-row-header");

        const label = element(
          "p",
          `${list.length - i}. ${timeFormat.format(eventTime(event))}`,
        );

        header.append(label);
        row.append(header);

        const preview = element("p", event.notes || "", "event-note-preview");

        preview.hidden = !event.notes;

        if (event.eventId) {
          const button = element(
            "button",
            event.notes ? "✎ Edit" : "+ Note",
            "event-note-button",
          );

          button.type = "button";
          button.setAttribute("aria-expanded", "false");

          const input = element("textarea");
          input.placeholder = "Add a note...";
          input.value = event.notes || "";
          input.hidden = true;

          button.addEventListener("click", () => {
            input.hidden = !input.hidden;
            button.setAttribute("aria-expanded", String(!input.hidden));

            if (!input.hidden) {
              input.focus();
            }
          });

          input.addEventListener("input", () => {
            event.notes = input.value;

            const last = pendingEventActions[pendingEventActions.length - 1];

            if (
              !isSyncingEvents &&
              last?.action === "updateEventNote" &&
              last.eventId === event.eventId
            ) {
              last.notes = event.notes;
            } else {
              pendingEventActions.push({
                action: "updateEventNote",
                eventId: event.eventId,
                notes: event.notes,
              });
            }

            preview.textContent = event.notes;
            preview.hidden = !event.notes;

            saveToiletEvents();
          });

          const okButton = element("button", "OK", "event-note-ok");

          okButton.type = "button";
          okButton.hidden = true;

          button.addEventListener("click", () => {
            okButton.hidden = input.hidden;
          });

          okButton.addEventListener("click", () => {
            button.textContent = event.notes ? "✎ Edit" : "+ Note";
            input.hidden = true;
            okButton.hidden = true;
            button.setAttribute("aria-expanded", "false");
            syncToiletEvents();
          });

          const deleteButton = element("button", "×", "event-delete-button");
          deleteButton.type = "button";
          deleteButton.setAttribute("aria-label", "Delete " + event.type);

          deleteButton.addEventListener("click", () => {
            if (!confirm("Delete this " + event.type + "?")) return;

            toiletEvents = toiletEvents.filter(
              (item) => item.eventId !== event.eventId,
            );

            events = events.filter((item) => item.eventId !== event.eventId);

            pendingEventActions.push({
              action: "deleteEvent",
              eventId: event.eventId,
            });

            input.hidden = true;
            okButton.hidden = true;

            saveToiletEvents();
            saveActiveWalk();
            updateCounters();
            renderRecentEvents();
            syncToiletEvents();
          });

          const actions = element("div", null, "event-actions");
          actions.append(button, deleteButton);

          header.append(actions);
          row.append(preview, input, okButton);
        } else {
          row.append(preview);
        }
        section.append(row);
      });
      card.append(section);
    }
    if (g.walk && !g.walk.active && Number.isFinite(Number(g.walk.duration)))
      card.append(
        element(
          "p",
          `Walk duration: ${Math.round((Number(g.walk.duration) / 60) * 10) / 10} min`,
          "walk-meta",
        ),
      );
    if (g.walk?.notes)
      card.append(element("p", "Walk notes: " + g.walk.notes, "walk-meta"));
    (byDay ? daySection : container).append(card);
  }
}

function addEvent(type) {
  if (!walkerSelect.value) return;

  const event = {
    eventId: crypto.randomUUID(),
    walkId: walkActive ? walkId : null,
    walker: walkerSelect.value,
    type: type,
    timestamp: new Date().toISOString(),
  };

  toiletEvents.push(event);

  if (walkActive) {
    events.push(event);
    saveActiveWalk();
  }

  pendingEventActions.push({
    action: "addEvent",
    ...event,
  });

  saveToiletEvents();
  saveActiveWalk();
  updateCounters();
  renderRecentEvents();
  syncToiletEvents();
}

function undoEvent(type) {
  const cutoff = Date.now() - 60 * 60 * 1000;

  const index = toiletEvents.findLastIndex(
    (event) =>
      event.type === type &&
      canonicalWalker(event.walker) === walkerSelect.value &&
      event.eventId &&
      new Date(event.timestamp).getTime() >= cutoff,
  );

  if (index === -1) return;

  const event = toiletEvents[index];

  toiletEvents.splice(index, 1);

  events = events.filter((item) => item.eventId !== event.eventId);

  pendingEventActions.push({
    action: "deleteEvent",
    eventId: event.eventId,
  });

  saveToiletEvents();
  saveActiveWalk();
  updateCounters();
  renderRecentEvents();
  syncToiletEvents();
}

addPeeButton?.addEventListener("click", () => addEvent("pee"));
addPoopButton?.addEventListener("click", () => addEvent("poop"));

undoPeeButton?.addEventListener("click", () => undoEvent("pee"));
undoPoopButton?.addEventListener("click", () => undoEvent("poop"));

function endWalk() {
  if (!walkActive) return;

  const walkEndTime = Date.now();

  const walk = {
    id: walkId,
    walker: walkerSelect.value,
    startTime: new Date(walkStartTime).toISOString(),
    endTime: new Date(walkEndTime).toISOString(),
    duration: Math.floor((walkEndTime - walkStartTime) / 1000),
    pees: events.filter((event) => event.type === "pee").length,
    poops: events.filter((event) => event.type === "poop").length,
    events: [...events],
    notes: notesInput.value.trim(),
    synced: false,
  };

  try {
    const history = JSON.parse(localStorage.getItem("walkHistory") || "[]");

    history.push(walk);

    localStorage.setItem("walkHistory", JSON.stringify(history));
  } catch (error) {
    saveStatus.textContent = "Unable to save walk. Please try again.";
    return;
  }

  clearInterval(timerInterval);
  localStorage.removeItem("activeWalk");

  walkActive = false;
  walkStartTime = null;
  walkId = null;

  walkerSelect.disabled = false;
  startButton.textContent = "Start walk";
  startButton.classList.remove("walk-active");

  events = [];
  notesInput.value = "";
  timerDisplay.textContent = "00:00";

  updateCounters();

  renderRecentEvents();
  saveStatus.textContent = "Walk saved successfully!";
  syncWalks();
}

function saveActiveWalk() {
  if (!walkActive) return;

  const activeWalk = {
    id: walkId,
    walker: walkerSelect.value,
    startTime: walkStartTime,
    events: events,
    notes: notesInput.value,
  };

  localStorage.setItem("activeWalk", JSON.stringify(activeWalk));
}

notesInput?.addEventListener("input", saveActiveWalk);

const connectionButton = document.getElementById("connection-settings");

connectionButton.addEventListener("click", () => {
  const key = prompt("Enter your Lana's Logs access key:");

  if (key === null) return;

  if (!key.trim()) {
    saveStatus.textContent = "Access key cannot be empty.";
    return;
  }

  localStorage.setItem("accessKey", key.trim());

  saveStatus.textContent = "Access key saved on this device.";
});

let isSyncingEvents = false;

async function syncToiletEvents() {
  if (isSyncingEvents || !navigator.onLine) return;

  const accessKey = localStorage.getItem("accessKey");

  if (!accessKey || pendingEventActions.length === 0) return;

  isSyncingEvents = true;

  try {
    while (pendingEventActions.length > 0) {
      const action = pendingEventActions[0];

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain",
        },
        body: JSON.stringify({
          ...action,
          ...(action.walker ? { walker: canonicalWalker(action.walker) } : {}),
          accessKey: accessKey,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Sync failed");
      }

      pendingEventActions.shift();
      saveToiletEvents();
    }

    saveStatus.textContent = "Toilet events synchronised!";
  } catch (error) {
    console.error("Event sync error:", error);
    saveStatus.textContent = "Sync failed. Events saved locally.";
  } finally {
    isSyncingEvents = false;
  }
}

let isSyncing = false;

async function syncWalks() {
  if (isSyncing) return;

  if (!navigator.onLine) {
    saveStatus.textContent = "Device offline. Walks saved locally.";
    return;
  }

  const accessKey = localStorage.getItem("accessKey");

  if (!accessKey) {
    saveStatus.textContent = "Walk saved locally. Set up connection to sync.";
    return;
  }

  isSyncing = true;

  try {
    const history = JSON.parse(localStorage.getItem("walkHistory") || "[]");

    const pendingWalks = history.filter((walk) => !walk.synced);

    if (pendingWalks.length === 0) {
      saveStatus.textContent = "All walks synchronised!";
      return;
    }

    saveStatus.textContent = "Synchronising walks...";

    for (const walk of pendingWalks) {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain",
        },
        body: JSON.stringify({
          ...walk,
          walker: canonicalWalker(walk.walker),
          accessKey: accessKey,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Upload failed");
      }

      const latestHistory = JSON.parse(
        localStorage.getItem("walkHistory") || "[]",
      );

      const savedWalk = latestHistory.find((item) => item.id === walk.id);

      if (savedWalk) {
        savedWalk.synced = true;
      }

      localStorage.setItem("walkHistory", JSON.stringify(latestHistory));
    }

    saveStatus.textContent = "All walks synchronised!";
  } catch (error) {
    console.error("Sync error:", error);
    saveStatus.textContent = "Sync failed. Walks saved locally.";
  } finally {
    isSyncing = false;
  }
}
async function fetchRecentEvents() {
  if (!navigator.onLine) return;

  const accessKey = localStorage.getItem("accessKey");

  if (!accessKey) return;

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain",
      },
      body: JSON.stringify({
        action: "getRecentGroups",
        accessKey: accessKey,
      }),
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.error || "Unable to retrieve events");
    }

    return result;
  } catch (error) {
    console.error("Event retrieval failed:", error);
  }
}

async function refreshRecentEvents() {
  if (
    refreshing ||
    isSyncingEvents ||
    document.querySelector("#recent-events-list .event-note-ok:not([hidden])")
  )
    return;
  refreshing = true;
  const revision = eventRevision;
  try {
    const result = await fetchRecentEvents();
    if (
      !Array.isArray(result?.events) ||
      eventRevision !== revision ||
      isSyncingEvents ||
      document.querySelector("#recent-events-list .event-note-ok:not([hidden])")
    )
      return;
    const merged = new Map();
    result.events.forEach((event, i) =>
      merged.set(event.eventId || `legacy-${i}`, event),
    );
    pendingEventActions.forEach((action) => {
      if (action.action === "addEvent")
        merged.set(action.eventId, { ...action });
      if (action.action === "deleteEvent") merged.delete(action.eventId);
      if (action.action === "updateEventNote" && merged.has(action.eventId))
        merged.get(action.eventId).notes = action.notes;
    });
    toiletEvents = [...merged.values()].sort(
      (a, b) => eventTime(a) - eventTime(b),
    );
    if (Array.isArray(result.walks)) {
      sharedWalks = result.walks;
      localStorage.setItem("lanaSharedWalks", JSON.stringify(sharedWalks));
    }
    saveToiletEvents();
    updateCounters();
    renderRecentEvents();
  } finally {
    refreshing = false;
  }
}

async function syncAll() {
  await syncToiletEvents();
  await syncWalks();
  await refreshRecentEvents();
}

window.addEventListener("online", syncAll);


document.getElementById("sync-now").addEventListener("click", syncAll);

function restoreActiveWalk() {
  const saved = localStorage.getItem("activeWalk");

  if (!saved) return;

  const activeWalk = JSON.parse(saved);

  walkActive = true;
  walkId = activeWalk.id || crypto.randomUUID();
  walkStartTime = activeWalk.startTime;
  events = activeWalk.events;

  walkerSelect.value = canonicalWalker(activeWalk.walker);
  notesInput.value = activeWalk.notes;

  walkerSelect.disabled = true;
  startButton.textContent = "Stop walk";
  startButton.classList.add("walk-active");

  saveActiveWalk();
  updateCounters();
  updateTimer();

  timerInterval = setInterval(updateTimer, 1000);

  saveStatus.textContent = "Walk resumed";
}

if (isLogger) restoreActiveWalk();
updateCounters();
renderRecentEvents();

setInterval(updateCounters, 1000);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("./sw.js")
    .then(() => {
      console.log("Service worker registered");
    })
    .catch((error) => {
      console.error("Service worker registration failed:", error);
    });
}

setInterval(() => { if (!document.hidden) syncAll(); }, 30000);
window.addEventListener("focus", syncAll);

const walkerButtons = document.querySelectorAll(".walker-button");

function updateWalkerButtons() {
  walkerButtons.forEach((button) => {
    const selected = button.dataset.walker === walkerSelect.value;

    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
    button.disabled = walkerSelect.disabled;
  });
}

walkerButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (walkerSelect.disabled) return;

    walkerSelect.value = button.dataset.walker;
    walkerSelect.dispatchEvent(new Event("change"));

    updateWalkerButtons();
  });
});

const walkerObserver = new MutationObserver(updateWalkerButtons);

if (isLogger) walkerObserver.observe(walkerSelect, {
  attributes: true,
  attributeFilter: ["disabled"],
});

updateWalkerButtons();

const scrollTopButton = document.getElementById("scroll-top");

function updateScrollTopButton() {
  scrollTopButton.hidden = window.scrollY < 250;
}

window.addEventListener("scroll", updateScrollTopButton, {
  passive: true,
});

scrollTopButton.addEventListener("click", () => {
  window.scrollTo({
    top: 0,
    behavior: "smooth",
  });
});

updateScrollTopButton();
for (const id of ["filter-walker", "group-logs", "sort-logs"]) {
  const control = document.getElementById(id);
  if (!control) continue;
  const saved = localStorage.getItem("lana-" + id);
  if ([...control.options].some(option => option.value === saved)) control.value = saved;
  control.addEventListener("change", () => {
    localStorage.setItem("lana-" + id, control.value);
    // Close editors before changing the view; notes are already saved locally.
    document.querySelectorAll(".event-note-ok:not([hidden])").forEach(button => button.click());
    renderRecentEvents();
  });
}
renderRecentEvents();
syncAll();
window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
