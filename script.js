const API_URL =
  "https://script.google.com/macros/s/AKfycbydbebdfRen7lzQP1BWIr7kcPOnnIaQ2SuZegBRuWQFs9nZ73xQpVszcceGYpngH88n/exec";

const walkerSelect = document.getElementById("walker");
const startButton = document.getElementById("start-walk");
const endButton = document.getElementById("end-walk");
const timerDisplay = document.getElementById("timer");
const saveStatus = document.getElementById("save-status");
const notesInput = document.getElementById("notes");
walkerSelect.value = localStorage.getItem("lastWalker") || "";

walkerSelect.addEventListener("change", () => {
  localStorage.setItem("lastWalker", walkerSelect.value);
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

function updateTimer() {
  const elapsed = Math.floor((Date.now() - walkStartTime) / 1000);

  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;

  timerDisplay.textContent =
    String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
}

function startWalk() {
  walkStartTime = Date.now();
  events = [];
  updateCounters();
  if (walkActive) return;

  if (!walkerSelect.value) {
    saveStatus.textContent = "Please select a walker.";
    return;
  }

  walkActive = true;
  walkStartTime = Date.now();
  events = [];
  updateCounters();
  saveActiveWalk();

  walkerSelect.disabled = true;
  startButton.disabled = true;
  endButton.disabled = false;

  saveStatus.textContent = "Walk in progress";

  updateTimer();
  timerInterval = setInterval(updateTimer, 1000);
}

startButton.addEventListener("click", startWalk);

function updateCounters() {
  const pees = events.filter((event) => event.type === "pee").length;
  const poops = events.filter((event) => event.type === "poop").length;

  peeCountDisplay.textContent = pees;
  poopCountDisplay.textContent = poops;

  addPeeButton.disabled = !walkActive;
  addPoopButton.disabled = !walkActive;

  undoPeeButton.disabled = !walkActive || pees === 0;
  undoPoopButton.disabled = !walkActive || poops === 0;
}

function addEvent(type) {
  if (!walkActive) return;

  events.push({
    type: type,
    timestamp: new Date().toISOString(),
  });

  updateCounters();
  saveActiveWalk();
}

function undoEvent(type) {
  if (!walkActive) return;

  const index = events.findLastIndex((event) => event.type === type);

  if (index !== -1) {
    events.splice(index, 1);
  }

  updateCounters();
  saveActiveWalk();
}

addPeeButton.addEventListener("click", () => addEvent("pee"));
addPoopButton.addEventListener("click", () => addEvent("poop"));

undoPeeButton.addEventListener("click", () => undoEvent("pee"));
undoPoopButton.addEventListener("click", () => undoEvent("poop"));

function endWalk() {
  if (!walkActive) return;

  const walkEndTime = Date.now();

  const walk = {
    id: String(walkStartTime) + "-" + Math.random().toString(36).slice(2),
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

  walkerSelect.disabled = false;
  startButton.disabled = false;
  endButton.disabled = true;

  events = [];
  notesInput.value = "";
  timerDisplay.textContent = "00:00";

  updateCounters();

  saveStatus.textContent = "Walk saved successfully!";
  syncWalks();
}

endButton.addEventListener("click", endWalk);

function saveActiveWalk() {
  if (!walkActive) return;

  const activeWalk = {
    walker: walkerSelect.value,
    startTime: walkStartTime,
    events: events,
    notes: notesInput.value,
  };

  localStorage.setItem("activeWalk", JSON.stringify(activeWalk));
}

notesInput.addEventListener("input", saveActiveWalk);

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

window.addEventListener("online", syncWalks);

syncWalks();

document.getElementById("sync-now").addEventListener("click", syncWalks);

function restoreActiveWalk() {
  const saved = localStorage.getItem("activeWalk");

  if (!saved) return;

  const activeWalk = JSON.parse(saved);

  walkActive = true;
  walkStartTime = activeWalk.startTime;
  events = activeWalk.events;

  walkerSelect.value = activeWalk.walker;
  notesInput.value = activeWalk.notes;

  walkerSelect.disabled = true;
  startButton.disabled = true;
  endButton.disabled = false;

  updateCounters();
  updateTimer();

  timerInterval = setInterval(updateTimer, 1000);

  saveStatus.textContent = "Walk resumed";
}

restoreActiveWalk();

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