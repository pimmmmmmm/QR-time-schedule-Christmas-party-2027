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
let manual = false;
let lastLiveSlot = null;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
document.documentElement.classList.add("js");

// Open the page with ?time=18:10 to rehearse the live view; the clock keeps running from there.
const override = new URLSearchParams(location.search).get("time");
const clockOffset = (() => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(override ?? "");
  if (!match) return 0;
  const now = new Date();
  return Number(match[1]) * 60 + Number(match[2]) - (now.getHours() * 60 + now.getMinutes());
})();

function liveNow() {
  const now = new Date();
  const rel = now.getHours() * 60 + now.getMinutes() + clockOffset - START_MINUTES;
  if (rel < 0 || rel >= SLOT_COUNT * SLOT_MINUTES) return null;
  return { slot: Math.floor(rel / SLOT_MINUTES), left: SLOT_MINUTES - (rel % SLOT_MINUTES) };
}

function accentFor(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const t = lum < 0.5 ? Math.min(0.9, (0.55 - lum) * 1.6) : 0;
  return `rgb(${[r, g, b].map(v => Math.round(v + (255 - v) * t)).join(",")})`;
}

function confetti(origin, color) {
  if (calm) return;
  const box = origin.getBoundingClientRect();
  const palette = [color, "#ffd180", "#ff87b5", "#fff3e8"];
  for (let i = 0; i < 26; i++) {
    const piece = document.createElement("i");
    piece.className = "confetti";
    piece.style.background = palette[i % palette.length];
    piece.style.left = `${box.left + box.width / 2}px`;
    piece.style.top = `${box.top + box.height / 2}px`;
    document.body.append(piece);
    const angle = Math.random() * Math.PI * 2;
    const dist = 50 + Math.random() * 90;
    piece.animate([
      { transform: "translate(0,0) rotate(0)", opacity: 1 },
      { transform: `translate(${Math.cos(angle) * dist}px, ${Math.sin(angle) * dist - 30}px) rotate(${Math.random() * 540}deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${Math.cos(angle) * dist * 1.2}px, ${Math.sin(angle) * dist + 90}px) rotate(${Math.random() * 900}deg)`, opacity: 0 },
    ], { duration: 900 + Math.random() * 500, easing: "cubic-bezier(.2,.7,.4,1)" }).finished.then(() => piece.remove());
  }
}

function updateLive() {
  const live = $("live");
  const now = liveNow();
  for (const button of document.querySelectorAll(".stop")) {
    const slot = Number(button.dataset.slot);
    button.classList.toggle("done", Boolean(now) && slot < now.slot);
    button.classList.toggle("now", Boolean(now) && slot === now.slot);
  }
  for (const [slot, button] of slotButtons.entries()) button.classList.toggle("now", Boolean(now) && slot === now.slot);
  if (!now || !plan.length) { live.hidden = true; return; }

  const current = plan.find(stop => stop.slot === now.slot);
  const next = plan.find(stop => stop.slot > now.slot);
  const label = document.createElement("strong");
  const detail = document.createElement("span");
  if (current) {
    label.textContent = `Now: ${current.name}`;
    detail.textContent = `${now.left} min left${next ? ` · then ${next.name} at ${clock(START_MINUTES + next.slot * SLOT_MINUTES)}` : ""}`;
  } else if (next) {
    label.textContent = "Free time";
    detail.textContent = `${next.name} starts in ${(next.slot - now.slot - 1) * SLOT_MINUTES + now.left} min`;
  } else {
    label.textContent = "All stops done";
    detail.textContent = "The rest of the night is yours.";
  }
  const children = [label, detail];
  if (current) {
    const show = document.createElement("button");
    show.type = "button";
    show.textContent = "Show on map";
    show.addEventListener("click", () => showSlot(current.slot, "ticket"));
    children.push(show);
  }
  live.replaceChildren(...children);
  live.hidden = false;

  if (!manual && lastLiveSlot !== now.slot) {
    lastLiveSlot = now.slot;
    showSlot(now.slot);
  }
}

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
  if (source) manual = true;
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
  document.documentElement.style.setProperty("--accent", accentFor(color));
  manual = false;
  lastLiveSlot = null;
  ticket.hidden = false;
  $("timeline").hidden = false;

  $("stops").replaceChildren(...plan.map((activity, order) => {
    const item = document.createElement("li");
    item.style.setProperty("--k", order);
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
  updateLive();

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
  button.addEventListener("click", () => { showBand(index + 1, true); confetti(button, color); });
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

setInterval(updateLive, 15000);

// Chasing marquee bulbs and twinkling hero sparkles.
const bulbs = document.querySelector(".bulbs");
const BULB_COUNT = 60;
bulbs.style.setProperty("--n", BULB_COUNT);
for (let i = 0; i < BULB_COUNT; i++) {
  const bulb = document.createElement("i");
  bulb.style.setProperty("--i", i);
  bulbs.append(bulb);
}
const sparkles = document.querySelector(".sparkles");
for (let i = 0; i < 28; i++) {
  const sparkle = document.createElement("i");
  sparkle.className = "sparkle";
  sparkle.style.cssText = `--x:${Math.random() * 100}%;--y:${Math.random() * 100}%;--s:${6 + Math.random() * 12}px;--d:${2.5 + Math.random() * 3}s;--delay:${-Math.random() * 5}s`;
  sparkles.append(sparkle);
}

// Fade sections in as they scroll into view.
const reveals = [...document.querySelectorAll("#strip-pass .section-head, .picker-panel, #floor-plan .section-head, .map-panel")];
if ("IntersectionObserver" in window && !calm) {
  const seen = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add("in"); seen.unobserve(entry.target); }
  }, { threshold: 0.12 });
  for (const element of reveals) { element.classList.add("reveal-on"); seen.observe(element); }
}

// Drifting card suits behind the hero.
for (let i = 0; i < 14; i++) {
  const suit = document.createElement("span");
  suit.className = "suit-float";
  suit.textContent = "♠♥♣♦"[i % 4];
  suit.style.cssText = `--x:${Math.random() * 96}%;--s:${16 + Math.random() * 26}px;--c:${i % 4 === 1 || i % 4 === 3 ? "#ff87b5" : "#ffd180"};--d:${14 + Math.random() * 12}s;--delay:${-Math.random() * 20}s;--r:${(Math.random() - 0.5) * 360}deg`;
  sparkles.append(suit);
}

if (!calm) {
  // Sparkle trail and a gentle 3D tilt on the marquee follow the pointer over the hero.
  const hero = document.querySelector(".hero");
  const marquee = document.querySelector(".marquee");
  let lastTrail = 0;
  hero.addEventListener("pointermove", event => {
    const box = hero.getBoundingClientRect();
    if (event.pointerType === "mouse") {
      const rx = ((event.clientX - box.left) / box.width - 0.5) * 2;
      const ry = ((event.clientY - box.top) / box.height - 0.5) * 2;
      marquee.style.transform = `perspective(900px) rotateY(${rx * 5}deg) rotateX(${-ry * 4}deg)`;
    }
    if (event.timeStamp - lastTrail < 45) return;
    lastTrail = event.timeStamp;
    const dot = document.createElement("i");
    dot.className = "trail";
    dot.style.left = `${event.clientX - box.left}px`;
    dot.style.top = `${event.clientY - box.top}px`;
    sparkles.append(dot);
    dot.animate([
      { transform: "scale(1) rotate(0)", opacity: 1 },
      { transform: `translate(${(Math.random() - 0.5) * 24}px, 26px) scale(0) rotate(180deg)`, opacity: 0 },
    ], { duration: 700, easing: "ease-out" }).finished.then(() => dot.remove());
  });
  hero.addEventListener("pointerleave", () => { marquee.style.transform = ""; });
}

// Scroll progress bar in the wristband accent colour.
const progress = document.createElement("div");
progress.id = "progress";
progress.setAttribute("aria-hidden", "true");
document.body.prepend(progress);
let progressQueued = false;
function updateProgress() {
  progressQueued = false;
  const room = document.documentElement.scrollHeight - innerHeight;
  progress.style.transform = `scaleX(${room > 0 ? Math.min(1, scrollY / room) : 0})`;
}
addEventListener("scroll", () => { if (!progressQueued) { progressQueued = true; requestAnimationFrame(updateProgress); } }, { passive: true });
updateProgress();
