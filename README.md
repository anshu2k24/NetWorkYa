# NetWorkYa

**Opening Day** is a playable 3D networking mission. Wire the Northstar Studio office, bring its staff portal and ISP connection online, then use request traces to diagnose a DNS incident.

## Play locally

Requires Node.js 20 or newer. No package installation is required.

```sh
npm start
```

Open [localhost:8080](http://localhost:8080). Click a port in the 3D scene or use the patch panel below it. Select a second port to connect them. Drag the 3D view to look around. The field guide explains the office setup.

Progress is stored in the current browser. Complete the mission to download a PNG scorecard.

## Verify and distribute

```sh
npm test
npm run build
```

The build writes a self-contained `dist/NetWorkYa.html` that opens directly in a browser. For static website hosting, serve the repository root with `index.html`, `styles.css`, `app.js`, `scene.js`, and `sim.js` together. The game needs no API or multiplayer server.

## Project layout

- `sim.js` contains the network rules and request traces.
- `scene.js` renders original office equipment, cables and activity markers. It has a 2D fallback for browsers without WebGL.
- `app.js` binds the simulator to the dashboard, local saves and scorecard export.
- `sim.test.js` covers cabling, failure diagnosis, service verification and scoring.

The office network and upstream provider are simulated in the browser. The game never connects to the infrastructure represented in a mission.
