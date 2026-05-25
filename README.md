# SkyMesh: Autonomous Self-Healing Mesh Networks for Aviation Connectivity
## 🛩️ Technical Architecture & Digital Twin Prototype — Airbus Fly Your Ideas 2026

SkyMesh is an interactive, full-stack **Digital Twin** designed to empirically demonstrate the resilience of autonomous self-healing aeronautical Mobile Ad-Hoc Networks (MANETs). 

Fusing high-fidelity physical RF channel modeling, realistic flight mobility simulation, and dynamic 3D WebGL visualization, this prototype illustrates a modern solution to legacy SATCOM/GNSS vulnerabilities in contested airspaces.

---

## 🌟 Key Architecture & Features

### 1. Multi-State Presentation Simulation
*   **Phase 1 — Baseline Reality**: Nominal aeronautical communication. All flights maintain direct, active vertical SATCOM uplinks to overhead geostationary transponders.
*   **Phase 2 — Threat Injection (Jamming)**: A massive **300 NM (555.6 km) radius** Electronic Warfare (EW) jamming zone lights up over Baghdad FIR / Airway UM688. Verticals drop dark instantly. Legacy reroute algorithms are triggered, accumulating fuel burn, extra mileage, and CO₂ penalties in real-time.
*   **Phase 3 — SkyMesh Active**: Isolated nodes inside the dark zone execute a self-healing Breadth-First-Search (BFS) discovery algorithm to establish dynamic multi-hop peer-to-peer **5 GHz ad-hoc mesh links**. Safe boundary nodes (gateways) bridge the mesh back to operational SATCOM networks, fully restoring connectivity and halting the economic penalties.

### 2. High-Fidelity 5 GHz RF Physics Model
*   **Carrier Frequency**: 5.0 GHz across all simulated transceivers.
*   **Geometric Radio Horizon**: Hard limits calculated dynamically using the Line-of-Sight (LoS) formula: $d_{max} = \sqrt{2 \cdot R_e \cdot h} \approx 368\text{ km}$ ($200\text{ NM}$) at FL350.
*   **OFDM Doppler Shift Model**: Real-time relative speed calculations yielding accurate dynamic frequency offset corrections up to **$\pm 8.3\text{ kHz}$** at maximum closing speeds of $490\text{ m/s}$.
*   **Gauss-Markov Aeronautical Mobility**: Node tracks governed by a high-inertia parameter (`alpha = 0.85`) modeling commercial aircraft trajectories, complete with soft boundary steering to maintain spatial correlation.

### 3. Dual-Screen Presenter Panel
*   **Interactive Control Board**: A dedicated presentation dashboard at `/control.html` allows speakers to toggle simulation phases on-the-fly.
*   **WebSocket Backplane**: High-speed, real-time coordinate streaming, RF metrics, dynamic Doppler calculations, and real-time economics counters.

---

## 🛠️ Technology Stack

*   **Frontend**: CesiumJS (3D WebGL Globe) integrated with Google Maps 2D Contour imagery (Ion Asset `3830186`), plus HTML5 Canvas dynamic billboard rendering.
*   **Backend**: Node.js & Express serving static assets, exposing simulated REST endpoints, and maintaining the WebSocket server.
*   **Styles**: Custom glassmorphism layout, vibrant curated HSL palette, dark theme, and fluid micro-animations.

---

## 🚀 Quick Start Guide

### Prerequisites
*   [Node.js](https://nodejs.org) (v18 or higher recommended)
*   A browser supporting WebGL (Chrome, Edge, Firefox, Safari)

### 1. Installation
Clone the repository and install the lightweight dependencies:
```bash
# Clone the repository
git clone <your-repository-url>
cd mysterious-goodall

# Install Express and WS
npm install
```

### 2. Running Locally
Launch the background simulation server:
```bash
npm start
```

### 3. Accessing the Prototype
For the ultimate dual-monitor presenter layout:
*   **Primary Screen (3D Globe)**: Open [http://localhost:3001](http://localhost:3001) in your browser.
*   **Secondary Screen (Presenter Control)**: Open [http://localhost:3001/control.html](http://localhost:3001/control.html).

Press **Baseline** to start, **Inject Jamming** to see the threat active, and **Activate SkyMesh** to watch the self-healing MANET automatically rebuild connection topology in real-time!
