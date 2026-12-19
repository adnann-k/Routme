const fields = [
  {
    input: document.getElementById("from"),
    box: document.getElementById("fromSuggestions"),
    selected: null,
    timer: null,
    requestId: 0
  },
  {
    input: document.getElementById("to"),
    box: document.getElementById("toSuggestions"),
    selected: null,
    timer: null,
    requestId: 0
  }
];

const message = document.getElementById("message");

function closeSuggestions(field) {
  field.box.classList.remove("show");
}

function showStatus(field, text) {
  field.box.innerHTML = "";
  const status = document.createElement("div");
  status.className = "suggestion-status";
  status.textContent = text;
  field.box.appendChild(status);
  field.box.classList.add("show");
}

function formatAddress(p) {
  return [
    p.street,
    p.district,
    p.city,
    p.state,
    p.country
  ].filter(Boolean).filter((v, i, a) =>
    a.indexOf(v) === i
  ).join(", ");
}

// Normalize names to identify duplicate records
function normalize(value) {
  return (value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

// Remove duplicate places
function removeDuplicates(results) {
  const seen = new Set();

  return results.filter(place => {
    const p = place.properties;
    const name = normalize(p.name);
    const address = normalize(formatAddress(p));

    const key = name + "|" + address;

    if (seen.has(key)) return false;

    seen.add(key);
    return true;
  });
}

function selectPlace(field, place) {
  const p = place.properties;
  const [lon, lat] = place.geometry.coordinates;

  const placeName = p.name || formatAddress(p) || "Selected place";

  field.selected = {
    name: placeName,
    address: formatAddress(p),
    latitude: lat,
    longitude: lon,
    osmId: p.osm_id
  };

  field.input.value = placeName;
  closeSuggestions(field);
  message.textContent = `${placeName.toUpperCase()} SELECTED`;
}

function renderResults(field, results) {
  field.box.innerHTML = "";

  const uniqueResults = removeDuplicates(results);

  if (!uniqueResults.length) {
    showStatus(field, "No matching places found.");
    return;
  }

  uniqueResults.forEach(place => {
    const p = place.properties;
    const item = document.createElement("div");
    item.className = "suggestion-item";

    const name = document.createElement("div");
    name.className = "suggestion-name";
    name.textContent = p.name || "Unnamed place";

    const address = document.createElement("div");
    address.className = "suggestion-address";
    address.textContent = formatAddress(p);

    item.append(name, address);

    item.addEventListener("click", () => {
      selectPlace(field, place);
    });

    field.box.appendChild(item);
  });

  field.box.classList.add("show");
}

async function searchPlaces(field, query) {
  const myRequest = ++field.requestId;
  showStatus(field, "Searching places...");

  try {
    const params = new URLSearchParams({
      q: query,
      limit: "15",
      lang: "en",
      bbox: "68,6,98,36" // roughly India, so results stay local
    });

    const response = await fetch(
      `https://photon.komoot.io/api/?${params}`
    );

    if (!response.ok) throw new Error("Search unavailable");

    const data = await response.json();
    if (myRequest !== field.requestId) return; // a newer search replaced this one
    renderResults(field, data.features || []);

  } catch (error) {
    if (myRequest !== field.requestId) return;
    showStatus(field, "Search unavailable. Check your internet connection.");
  }
}

fields.forEach(field => {
  field.input.addEventListener("input", () => {
    field.selected = null;
    clearTimeout(field.timer);

    const query = field.input.value.trim();

    if (query.length < 3) {
      closeSuggestions(field);
      return;
    }

    field.timer = setTimeout(() => {
      searchPlaces(field, query);
    }, 450);
  });

  field.input.addEventListener("focus", () => {
    if (field.input.value.trim().length >= 3 && !field.selected) {
      searchPlaces(field, field.input.value.trim());
    }
  });
});

document.addEventListener("click", event => {
  fields.forEach(field => {
    if (!field.box.contains(event.target) &&
        !field.input.contains(event.target)) {
      closeSuggestions(field);
    }
  });
});

// ---- Train preference (saved on this phone) ----
const trainToggle = document.getElementById("trainToggle");
const trainLabel = document.getElementById("trainLabel");
const TRAIN_KEY = "routme_allow_trains";
let allowTrains = true;

try {
  if (localStorage.getItem(TRAIN_KEY) === "false") allowTrains = false;
} catch (error) {
  // storage unavailable: just keep the default (trains allowed)
}

function renderTrainToggle() {
  trainToggle.setAttribute("aria-checked", String(allowTrains));
  trainLabel.textContent = allowTrains ? "Trains allowed" : "Avoiding trains";
}

trainToggle.addEventListener("click", () => {
  allowTrains = !allowTrains;
  try {
    localStorage.setItem(TRAIN_KEY, String(allowTrains));
  } catch (error) {}
  renderTrainToggle();
  message.textContent = allowTrains ? "TRAINS ALLOWED" : "AVOIDING TRAINS";
});

renderTrainToggle();
// turn on the slide animation only after the first draw, so it does not animate on page load
requestAnimationFrame(() => trainToggle.classList.add("ready"));

document.getElementById("findRoute").addEventListener("click", () => {
  const [start, destination] = fields;

  if (!start.selected || !destination.selected) {
    message.textContent = "SELECT BOTH LOCATIONS FROM THE DROPDOWN.";
    return;
  }

  message.textContent =
    "BOTH LOCATIONS CONFIRMED. ROUTING ENGINE COMING NEXT.";

  console.log("Starting point:", start.selected);
  console.log("Destination:", destination.selected);
  console.log("Allow trains:", allowTrains);
});
