const COLORS = [
  ["Red", "#e10600"], ["Pink", "#ff2d95"], ["Orange", "#ff7a00"], ["Gold", "#ffc423"],
  ["Lime", "#d8ff1f"], ["Dark Green", "#0f7a3d"], ["Mint", "#3ef0a5"], ["Turquoise", "#12c2b9"],
  ["Light Blue", "#4fd0ff"], ["Blue", "#1457d9"], ["Navy", "#0b1f66"], ["Purple", "#7b2fbf"],
  ["Lilac", "#c04dff"], ["Burgundy", "#7a0c2e"], ["Brown", "#b8602a"], ["Coral", "#ff8a7a"],
  ["Beige", "#d9b99b"], ["Silver", "#c7ccd4"], ["White", "#ffffff"], ["Black", "#000000"],
];

const ACTIVITIES = [
  { id: "rodeo", name: "Rodeo", wayfinding: "No. 5 · Ground Floor · West end of the Strip" },
  { id: "laser", name: "Laser Maze", wayfinding: "No. 6 · Ground Floor · Use the marked Laser Maze entrance at the east end of the Strip" },
  { id: "casino", name: "Casino", wayfinding: "No. 7 · Ground Floor · East of the theatre" },
  { id: "fair", name: "Fair", wayfinding: "No. 8 · Ground Floor · On the Strip, near Buffet 1" },
];

const SLOT_COUNT = 10;
const START_MINUTES = 17 * 60 + 15;
const SLOT_MINUTES = 15;
// In activity order. Both rotations leave one or two free slots between stops.
const ACTIVITY_OFFSETS = [
  [0, 2, 5, 7],
  [8, 5, 3, 0],
];

const $ = id => document.getElementById(id);
const ticket = $("ticket");
const mapMessage = $("map-message");
const floors = [...document.querySelectorAll(".floor")];
const spots = [...document.querySelectorAll(".spot")];

let plan = [];
let selectedSlot = null;

function clock(minutes) {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

function slotLabel(slot) {
  const start = START_MINUTES + slot * SLOT_MINUTES;
  return `${clock(start)}–${clock(start + SLOT_MINUTES)}`;
}

function planFor(group) {
  const index = group - 1;
  const startSlot = Math.floor(index / ACTIVITY_OFFSETS.length);
  const offsets = ACTIVITY_OFFSETS[index % ACTIVITY_OFFSETS.length];
  return ACTIVITIES
    .map((activity, position) => ({ ...activity, slot: (startSlot + offsets[position]) % SLOT_COUNT }))
    .sort((a, b) => a.slot - b.slot);
}

function showFloor(floor) {
  for (const button of floors) {
    const active = button.dataset.floor === floor;
    button.setAttribute("aria-pressed", active);
    $(`${button.dataset.floor}-map`).hidden = !active;
  }
  $("open-map").href = `vegas-${floor}.webp`;
}

function renderMapStatus() {
  const activity = plan.find(stop => stop.slot === selectedSlot);
  const title = document.createElement("strong");
  const description = document.createElement("small");
  title.textContent = `${slotLabel(selectedSlot)} · ${activity?.name ?? "Free time"}`;
  description.textContent = activity?.wayfinding ?? "No scheduled stop for your wristband during this time.";
  mapMessage.replaceChildren(title, description);
}

function showSlot(slot, source) {
  selectedSlot = slot;
  const activity = plan.find(stop => stop.slot === slot);
  const activeSpot = spots.find(spot => spot.dataset.stop === activity?.id);

  for (const button of document.querySelectorAll("[data-slot]")) {
    button.setAttribute("aria-pressed", Number(button.dataset.slot) === slot);
  }
  for (const spot of spots) {
    spot.classList.toggle("active", spot === activeSpot);
  }
  if (activity) showFloor("ground");
  renderMapStatus();

  if (source && activeSpot) {
    if (source === "ticket") slotButtons[slot].focus({ preventScroll: true });
    activeSpot.scrollIntoView({ block: source === "ticket" ? "center" : "nearest" });
  }
}

function showBand(group, navigate = false) {
  const [name, color] = COLORS[group - 1];
  plan = planFor(group);
  $("ticket-title").textContent = `${name} wristband`;
  ticket.style.setProperty("--band", color);
  ticket.hidden = false;
  $("timeline").hidden = false;

  $("stops").replaceChildren(...plan.map(activity => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const time = document.createElement("span");
    const label = document.createElement("strong");
    button.type = "button";
    button.className = "stop";
    button.dataset.slot = activity.slot;
    time.className = "stop-time";
    time.textContent = slotLabel(activity.slot);
    label.textContent = activity.name;
    button.append(time, label);
    button.addEventListener("click", () => showSlot(activity.slot, "ticket"));
    item.append(button);
    return item;
  }));

  for (const [index, button] of bandButtons.entries()) {
    button.setAttribute("aria-pressed", index + 1 === group);
  }
  for (const [slot, button] of slotButtons.entries()) {
    const activity = plan.find(stop => stop.slot === slot);
    button.classList.toggle("has-stop", Boolean(activity));
    button.setAttribute("aria-label", `${slotLabel(slot)}, ${activity?.name ?? "free time"}`);
  }
  showSlot(plan[0].slot);

  try {
    localStorage.setItem("color", group);
  } catch {
    // The schedule still works when storage is disabled.
  }
  if (navigate) ticket.scrollIntoView({ block: "nearest" });
}

const slotButtons = Array.from({ length: SLOT_COUNT }, (_, slot) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "slot";
  button.dataset.slot = slot;
  button.textContent = clock(START_MINUTES + slot * SLOT_MINUTES);
  button.addEventListener("click", () => showSlot(slot, "timeline"));
  $("slots").append(button);
  return button;
});

const bandButtons = COLORS.map(([name, color], index) => {
  const button = document.createElement("button");
  const swatch = document.createElement("i");
  button.type = "button";
  button.className = "color";
  button.style.setProperty("--band", color);
  button.setAttribute("aria-pressed", "false");
  swatch.setAttribute("aria-hidden", "true");
  button.append(swatch, name);
  button.addEventListener("click", () => showBand(index + 1, true));
  $("picker").append(button);
  return button;
});

for (const button of floors) {
  button.addEventListener("click", () => showFloor(button.dataset.floor));
}

try {
  const savedBand = Number(localStorage.getItem("color"));
  if (Number.isInteger(savedBand) && savedBand >= 1 && savedBand <= COLORS.length) showBand(savedBand);
} catch {
  // A wristband can still be selected for this visit.
}
