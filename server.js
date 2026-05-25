'use strict';

const express   = require('express');
const WebSocket = require('ws');
const http      = require('http');
const path      = require('path');

// ══════════════════════════════════════════════════════════════════════
// CONSTANTS
// ══════════════════════════════════════════════════════════════════════
const PORT             = 3001;
const SIM_TICK_MS      = 1000;        // 1-second tick interval
const SIM_SPEED        = 8;           // 8× real time for visible movement
const EARTH_RADIUS_KM  = 6371;
const ALPHA            = 0.85;        // Gauss-Markov inertia (A350 heavy airframe)
const HEADING_STD_DEG  = 1.5;        // ± heading noise (wind shear)
const CARRIER_GHZ      = 5.0;        // RF carrier — 5 GHz
const RADIO_HORIZON_KM = 368;        // Geometric LoS limit at FL350: √(2·R·h)

// Jamming dome — Baghdad FIR / Airway UM688
const DOME = { lat: 33.3, lon: 44.4, radiusKm: 555.6 }; // 300 NM radius

// A350-900 fuel & emissions constants
const CO2_PER_KM      = 15.9;  // kg CO₂ per km (A350-900)
const FUEL_GAL_PER_HR = 1350;  // gallons / hour cruise
const CRUISE_KPH      = 900;   // km/h cruise ground speed
const REROUTE_FACTOR  = 0.175; // legacy reroute = +17.5% distance
const JET_A_USD_GAL   = 3.50;  // $/gallon

// For demo impact: scale raw per-second rates so counters are dramatic
// over the ~90-second jamming phase.  Adjust ECON_SCALE for desired drama.
const ECON_SCALE = 12;

// ══════════════════════════════════════════════════════════════════════
// INITIAL FLIGHT DATA — 35 aircraft seeded over the UM688 corridor
// ══════════════════════════════════════════════════════════════════════
const SEED_FLIGHTS = [
  // ── UM688 Corridor: Istanbul → Gulf (heading ~154°) ────────────────
  { icao:'a4b001', callsign:'UAE501', lat:39.5, lon:32.5, alt:37000, hdg:155, spd:245 },
  { icao:'a4b002', callsign:'QTR15',  lat:37.8, lon:35.2, alt:38000, hdg:152, spd:242 },
  { icao:'a4b003', callsign:'THY312', lat:36.1, lon:37.8, alt:36000, hdg:150, spd:250 },
  { icao:'a4b004', callsign:'EK501',  lat:34.8, lon:39.9, alt:37000, hdg:153, spd:248 },
  { icao:'a4b005', callsign:'UAE23',  lat:33.4, lon:42.3, alt:37000, hdg:155, spd:245 },
  { icao:'a4b006', callsign:'GFA21',  lat:32.2, lon:43.8, alt:38000, hdg:156, spd:242 },
  { icao:'a4b007', callsign:'QTR7',   lat:31.8, lon:44.9, alt:37000, hdg:158, spd:244 },
  { icao:'a4b008', callsign:'ETD15',  lat:30.5, lon:46.1, alt:37000, hdg:155, spd:246 },
  { icao:'a4b009', callsign:'UAE201', lat:29.2, lon:47.5, alt:38000, hdg:153, spd:244 },
  { icao:'a4b010', callsign:'FDB51',  lat:27.8, lon:48.8, alt:37000, hdg:152, spd:245 },
  // ── Europe → India (~90°) ─────────────────────────────────────────
  { icao:'a4b011', callsign:'BAW251', lat:30.5, lon:31.2, alt:37000, hdg: 88, spd:252 },
  { icao:'a4b012', callsign:'DLH601', lat:30.8, lon:35.8, alt:38000, hdg: 90, spd:248 },
  { icao:'a4b013', callsign:'AFR512', lat:31.2, lon:39.5, alt:37000, hdg: 88, spd:250 },
  { icao:'a4b014', callsign:'KLM541', lat:30.9, lon:44.1, alt:38000, hdg: 90, spd:247 },
  { icao:'a4b015', callsign:'PIA205', lat:30.7, lon:48.9, alt:37000, hdg: 92, spd:251 },
  { icao:'a4b016', callsign:'THA961', lat:30.5, lon:53.2, alt:38000, hdg: 90, spd:249 },
  // ── Cairo → India (~82°) ──────────────────────────────────────────
  { icao:'a4b017', callsign:'EGY501', lat:28.5, lon:32.1, alt:36000, hdg: 82, spd:243 },
  { icao:'a4b018', callsign:'MEA212', lat:28.9, lon:36.5, alt:37000, hdg: 80, spd:245 },
  { icao:'a4b019', callsign:'GF101',  lat:29.1, lon:40.2, alt:38000, hdg: 82, spd:247 },
  { icao:'a4b020', callsign:'SVA123', lat:29.3, lon:44.8, alt:37000, hdg: 80, spd:244 },
  { icao:'a4b021', callsign:'IRA456', lat:29.1, lon:49.1, alt:37000, hdg: 82, spd:246 },
  { icao:'a4b022', callsign:'PIA301', lat:28.8, lon:53.8, alt:38000, hdg: 80, spd:248 },
  // ── Gulf → Europe (~332°) ─────────────────────────────────────────
  { icao:'a4b023', callsign:'UAE5',   lat:27.5, lon:49.5, alt:39000, hdg:335, spd:248 },
  { icao:'a4b024', callsign:'QTR17',  lat:28.8, lon:47.2, alt:38000, hdg:332, spd:245 },
  { icao:'a4b025', callsign:'EK89',   lat:30.1, lon:45.5, alt:39000, hdg:334, spd:249 },
  { icao:'a4b026', callsign:'ETD22',  lat:31.5, lon:43.9, alt:38000, hdg:335, spd:246 },
  { icao:'a4b027', callsign:'GFA55',  lat:33.0, lon:42.5, alt:37000, hdg:332, spd:244 },
  { icao:'a4b028', callsign:'ABY101', lat:34.5, lon:41.1, alt:38000, hdg:330, spd:247 },
  // ── Scattered / Regional ──────────────────────────────────────────
  { icao:'a4b029', callsign:'TK1950', lat:37.8, lon:42.1, alt:36000, hdg:160, spd:240 },
  { icao:'a4b030', callsign:'MSR552', lat:32.5, lon:29.5, alt:37000, hdg: 90, spd:243 },
  { icao:'a4b031', callsign:'CAI601', lat:33.1, lon:33.8, alt:38000, hdg: 88, spd:245 },
  { icao:'a4b032', callsign:'IQA11',  lat:33.8, lon:44.5, alt:35000, hdg: 45, spd:230 },
  { icao:'a4b033', callsign:'SV701',  lat:24.5, lon:46.8, alt:37000, hdg:355, spd:244 },
  { icao:'a4b034', callsign:'FDB21',  lat:35.5, lon:50.2, alt:37000, hdg:270, spd:241 },
  { icao:'a4b035', callsign:'SVA801', lat:25.8, lon:39.5, alt:38000, hdg:350, spd:246 },
];

// ══════════════════════════════════════════════════════════════════════
// MUTABLE SIMULATION STATE
// ══════════════════════════════════════════════════════════════════════
let flights  = SEED_FLIGHTS.map(f => ({ ...f, meanHdg: f.hdg }));
let simState = 'NOMINAL'; // NOMINAL | JAMMING | SKYMESH

let economics = {
  // Legacy reroute penalties (JAMMING state)
  extraKm: 0, fuelGallons: 0, co2Tonnes: 0, delayCostUsd: 0,
  // SkyMesh savings (SKYMESH state)
  routesAvoided: 0, fuelSaved: 0, co2Prevented: 0, costSaved: 0,
};

// ══════════════════════════════════════════════════════════════════════
// PHYSICS UTILITIES
// ══════════════════════════════════════════════════════════════════════
function haversineKm(lat1, lon1, lat2, lon2) {
  const R  = EARTH_RADIUS_KM;
  const φ1 = lat1 * Math.PI / 180, φ2 = lat2 * Math.PI / 180;
  const Δφ = (lat2 - lat1) * Math.PI / 180;
  const Δλ = (lon2 - lon1) * Math.PI / 180;
  const a  = Math.sin(Δφ/2)**2 + Math.cos(φ1)*Math.cos(φ2)*Math.sin(Δλ/2)**2;
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, a)));
}

function isInsideDome(f) {
  return haversineKm(f.lat, f.lon, DOME.lat, DOME.lon) <= DOME.radiusKm;
}

function getJammedSet() {
  if (simState === 'NOMINAL') return new Set();
  const s = new Set();
  for (const f of flights) if (isInsideDome(f)) s.add(f.icao);
  return s;
}

/** Doppler shift in kHz at 5 GHz for a given relative speed in m/s */
function dopplerKHz(relSpeedMs) {
  return (relSpeedMs / 3e8) * (CARRIER_GHZ * 1e9) / 1e3;
}

// ══════════════════════════════════════════════════════════════════════
// GAUSS-MARKOV 3D MOBILITY MODEL (simplified, 2D lat/lon)
// ══════════════════════════════════════════════════════════════════════
const BOUNDS = { latMin:21, latMax:42, lonMin:28, lonMax:65 };
const BOUND_MARGIN = 4; // degrees — inner-bound steering zone

function simulateTick() {
  const dt = SIM_TICK_MS / 1000; // seconds
  for (const f of flights) {
    // Heading update:  h(t) = α·h(t-1) + (1-α)·μ_h + ε
    const noise = (Math.random() - 0.5) * 2 * HEADING_STD_DEG;
    f.hdg = ALPHA * f.hdg + (1 - ALPHA) * f.meanHdg + noise;
    f.hdg = ((f.hdg % 360) + 360) % 360;

    // Position update: d = v·t·SIM_SPEED  (spd is in m/s)
    const distKm = (f.spd * dt * SIM_SPEED) / 1000;
    const hdgRad = f.hdg * Math.PI / 180;
    const cosLat = Math.cos(f.lat * Math.PI / 180) || 0.01;
    f.lat += (distKm * Math.cos(hdgRad)) / 111.0;
    f.lon += (distKm * Math.sin(hdgRad)) / (111.0 * cosLat);

    // Inner-bound correction (prevents nodes drifting off-map)
    applyInnerBound(f);
  }
}

function applyInnerBound(f) {
  // Hard clamp
  f.lat = Math.max(BOUNDS.latMin, Math.min(BOUNDS.latMax, f.lat));
  f.lon = Math.max(BOUNDS.lonMin, Math.min(BOUNDS.lonMax, f.lon));

  // Soft nudge: if near any boundary, steer meanHdg toward corridor center
  const nearBound =
    f.lat < BOUNDS.latMin + BOUND_MARGIN || f.lat > BOUNDS.latMax - BOUND_MARGIN ||
    f.lon < BOUNDS.lonMin + BOUND_MARGIN || f.lon > BOUNDS.lonMax - BOUND_MARGIN;

  if (nearBound) {
    const cLat = 31, cLon = 46; // region centre
    const dLon = (cLon - f.lon) * Math.PI / 180;
    const φ1   = f.lat * Math.PI / 180, φ2 = cLat * Math.PI / 180;
    let bearing = Math.atan2(
      Math.sin(dLon) * Math.cos(φ2),
      Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(dLon)
    ) * 180 / Math.PI;
    bearing = ((bearing % 360) + 360) % 360;

    const diff = ((bearing - f.meanHdg + 540) % 360) - 180;
    f.meanHdg  = ((f.meanHdg + diff * 0.06) + 360) % 360;
  }
}

// ══════════════════════════════════════════════════════════════════════
// MANET ROUTING — BFS shortest path from each jammed node to a gateway
// ══════════════════════════════════════════════════════════════════════
function buildAdjacency() {
  const adj = new Map();
  for (const f of flights) adj.set(f.icao, []);
  for (let i = 0; i < flights.length; i++) {
    for (let j = i + 1; j < flights.length; j++) {
      const d = haversineKm(flights[i].lat, flights[i].lon, flights[j].lat, flights[j].lon);
      if (d <= RADIO_HORIZON_KM) {
        adj.get(flights[i].icao).push(flights[j].icao);
        adj.get(flights[j].icao).push(flights[i].icao);
      }
    }
  }
  return adj;
}

function bfsToGateway(startIcao, adj, jammedSet) {
  const parent = new Map([[startIcao, null]]);
  const queue  = [startIcao];
  let target   = null;

  outer: while (queue.length > 0) {
    const curr = queue.shift();
    for (const nb of (adj.get(curr) || [])) {
      if (!parent.has(nb)) {
        parent.set(nb, curr);
        if (!jammedSet.has(nb)) { target = nb; break outer; }
        queue.push(nb);
      }
    }
  }

  if (!target) return [];
  const path = [];
  let node = target;
  while (node !== null) { path.unshift(node); node = parent.get(node); }
  return path;
}

function computeManetLinks(jammedSet) {
  if (simState !== 'SKYMESH' || jammedSet.size === 0) return [];
  const adj     = buildAdjacency();
  const edgeSet = new Set();
  for (const icao of jammedSet) {
    const path = bfsToGateway(icao, adj, jammedSet);
    for (let i = 0; i < path.length - 1; i++) {
      edgeSet.add([path[i], path[i+1]].sort().join('||'));
    }
  }
  return [...edgeSet].map(e => { const [a,b] = e.split('||'); return { a, b }; });
}

// ══════════════════════════════════════════════════════════════════════
// ECONOMICS ENGINE
// ══════════════════════════════════════════════════════════════════════
function tickEconomics(jammedCount) {
  if (simState === 'NOMINAL' || jammedCount === 0) return;

  // Physical basis:
  //   Each jammed aircraft must reroute an extra REROUTE_FACTOR × dome-diameter km.
  //   Extra km per aircraft ≈ 555.6 km × 2 × 0.175 ≈ 194 km (one-time per flight).
  //   To accumulate visibly, we model the continuous fleet-wide impact rate:
  //   rate = (jammed_count × REROUTE_EXTRA_KM) / 3600 km/s × ECON_SCALE × SIM_SPEED
  const reroute_km       = DOME.radiusKm * 2 * REROUTE_FACTOR; // ~194 km
  const rateKmPerSec     = (jammedCount * reroute_km * ECON_SCALE * SIM_SPEED) / 3600;
  const rateFuelPerSec   = rateKmPerSec * (FUEL_GAL_PER_HR / CRUISE_KPH);
  const rateCO2PerSec    = rateKmPerSec * CO2_PER_KM / 1000; // → tonnes
  const rateCostPerSec   = rateFuelPerSec * JET_A_USD_GAL;

  if (simState === 'JAMMING') {
    economics.extraKm      += rateKmPerSec;
    economics.fuelGallons  += rateFuelPerSec;
    economics.co2Tonnes    += rateCO2PerSec;
    economics.delayCostUsd += rateCostPerSec;
  } else if (simState === 'SKYMESH') {
    economics.routesAvoided += (jammedCount * ECON_SCALE * SIM_SPEED) / 3600;
    economics.fuelSaved     += rateFuelPerSec;
    economics.co2Prevented  += rateCO2PerSec;
    economics.costSaved     += rateCostPerSec;
  }
}

function resetEconomics() {
  for (const k of Object.keys(economics)) economics[k] = 0;
}

// ══════════════════════════════════════════════════════════════════════
// HTTP + WEBSOCKET SERVER
// ══════════════════════════════════════════════════════════════════════
const app    = express();
const server = http.createServer(app);
const wss    = new WebSocket.Server({ server });

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function broadcast(payload) {
  const msg = JSON.stringify(payload);
  wss.clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(msg); });
}

function buildPayload() {
  const jammedSet = getJammedSet();
  const links     = computeManetLinks(jammedSet);
  // Max Doppler: two aircraft on opposite headings, closing at ~490 m/s
  const maxDoppler = dopplerKHz(490);
  return {
    type      : 'UPDATE',
    state     : simState,
    ts        : Date.now(),
    flights   : flights.map(f => ({
      icao    : f.icao,
      callsign: f.callsign,
      lat     : +f.lat.toFixed(4),
      lon     : +f.lon.toFixed(4),
      alt     : f.alt,
      hdg     : +f.hdg.toFixed(1),
      spd     : f.spd,
    })),
    jammed      : [...jammedSet],
    links,
    dome        : DOME,
    metrics     : {
      jammedCount : jammedSet.size,
      linkCount   : links.length,
      totalFlights: flights.length,
      dopplerKHz  : +maxDoppler.toFixed(2),
      carrierGHz  : CARRIER_GHZ,
      clients     : wss.clients.size,
      economics,
    },
  };
}

// ── REST endpoints ──────────────────────────────────────────────────
app.post('/event/jamming', (_, res) => {
  simState = 'JAMMING';
  broadcast({ type: 'STATE_CHANGE', state: 'JAMMING' });
  res.json({ ok: true, state: simState });
});

app.post('/event/skymesh', (_, res) => {
  simState = 'SKYMESH';
  broadcast({ type: 'STATE_CHANGE', state: 'SKYMESH' });
  res.json({ ok: true, state: simState });
});

app.post('/event/reset', (_, res) => {
  simState = 'NOMINAL';
  resetEconomics();
  flights  = SEED_FLIGHTS.map(f => ({ ...f, meanHdg: f.hdg }));
  broadcast({ type: 'STATE_CHANGE', state: 'NOMINAL' });
  res.json({ ok: true, state: simState });
});

app.get('/metrics', (_, res) => res.json(buildPayload().metrics));
app.get('/state',   (_, res) => res.json(buildPayload()));

// ── WebSocket ────────────────────────────────────────────────────────
wss.on('connection', ws => {
  console.log(`[WS] Client connected  (${wss.clients.size} total)`);
  ws.send(JSON.stringify(buildPayload()));
  ws.on('close', () => console.log(`[WS] Client disconnected (${wss.clients.size} remaining)`));
  ws.on('error', err => console.error('[WS] Error:', err.message));
});

// ── Main simulation loop ─────────────────────────────────────────────
setInterval(() => {
  simulateTick();
  const jammedSet = getJammedSet();
  tickEconomics(jammedSet.size);
  broadcast(buildPayload());
}, SIM_TICK_MS);

server.listen(PORT, () => {
  console.log('\n╔══════════════════════════════════════╗');
  console.log('║   🛩  SkyMesh Digital Twin           ║');
  console.log('╠══════════════════════════════════════╣');
  console.log(`║   Globe   →  http://localhost:${PORT}   ║`);
  console.log(`║   Control →  http://localhost:${PORT}/control.html ║`);
  console.log('╚══════════════════════════════════════╝\n');
});
