# Planetary Gear Generator

An interactive browser-based tool for designing and visualising planetary gear sets, with real-time 3D/2D preview and STL export.

**Live demo → https://bensonhero.github.io/maker-template/**

## Features

- Parametric design — module, tooth counts (sun / planet / ring), pressure angle, thickness, shaft hole diameters
- Willis formula solver — automatically calculates ring tooth count and validates assembly constraints
- 3D & 2D views — toggle between a shaded 3D model and a flat 2D tooth profile
- Animation — play/pause with adjustable input speed (RPM); per-component RPM and reduction ratio readout
- Part visibility toggles — show or hide sun, planet, ring, and carrier independently
- STL export — export individual parts or the full assembly for 3D printing
- Multilingual — Traditional Chinese, English, Japanese

## Usage

Open `index.html` directly in a browser, or visit the live demo link above. No build step required.

## Parameters

| Parameter | Description |
|-----------|-------------|
| Module (m) | Gear module in mm |
| Sun teeth (Zs) | Number of teeth on the sun gear |
| Planet teeth (Zp) | Number of teeth on each planet gear |
| Planet count (N) | Number of planet gears |
| Pressure angle (α) | Standard 20° or legacy 14.5° |
| Thickness | Gear face width in mm |
| Sun shaft ⌀ | Shaft hole diameter for the sun gear |
| Planet shaft ⌀ | Shaft hole diameter for each planet gear |
| Fixed element | Which component is held stationary (ring / sun / carrier) |

## Tech stack

Pure vanilla JS + [Three.js](https://threejs.org/) — no frameworks, no build tools.
