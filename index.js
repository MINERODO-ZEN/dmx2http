/**
 * index.js — DMX Art-Net Buffered HTTP Bridge
 *
 * Listens for Art-Net DMX packets and serves them as timestamped,
 * frame-accurate buffers over HTTP for consumption by GMOD Wiremod entities.
 *
 * Configuration: edit config.json in this directory.
 * Start: node index.js  (or: npm start)
 */

"use strict";

const fs      = require("fs");
const express = require("express");

const { createController, getUniverseState, CHANNELS_PER_UNIVERSE } = require("./lib/artnet");
const { captureTick }                                                 = require("./lib/buffer");
const { createRoutes }                                                = require("./lib/routes");

// ─── Config ──────────────────────────────────────────────────────────────────

const CONFIG_PATH = "./config.json";

if (!fs.existsSync(CONFIG_PATH)) {
    console.error("config.json not found. Copy config.json.example and fill in your values.");
    process.exit(1);
}

const config = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));

const ARTNET_IP           = config.ArtNetIP            || "0.0.0.0";
const PORT                = Math.floor(asPositiveNumber(config.Port,               8039));
const BIND_ADDRESS        = config.BindAddress          || "0.0.0.0";
const BUFFER_SECONDS      = asPositiveNumber(config.BufferSeconds,    1);
const BUFFER_FPS          = 44; // Hardcoded, Art-Net requires 44 FPS
const MAX_COMPLETED_BUFFERS = Math.max(2, Math.floor(asPositiveNumber(config.MaxCompletedBuffers, 6)));

const FRAMES_PER_BUFFER  = Math.max(1, Math.round(BUFFER_SECONDS * BUFFER_FPS));
const BUFFER_INTERVAL_MS = 1000 / BUFFER_FPS;

// ─── State ───────────────────────────────────────────────────────────────────

/** @type {Map<number, object>} */
const universeStates = new Map();

// ─── Art-Net ─────────────────────────────────────────────────────────────────

createController(ARTNET_IP, universeStates);

// ─── Capture loop ────────────────────────────────────────────────────────────

setInterval(
    () => captureTick(universeStates, FRAMES_PER_BUFFER, MAX_COMPLETED_BUFFERS),
    BUFFER_INTERVAL_MS
);

// ─── HTTP server ─────────────────────────────────────────────────────────────

const app = express();

createRoutes(app, universeStates, {
    bufferFps:          BUFFER_FPS,
    framesPerBuffer:    FRAMES_PER_BUFFER,
    channelsPerUniverse: CHANNELS_PER_UNIVERSE
});

app.listen(PORT, BIND_ADDRESS, () => {
    setTerminalTitle("DMX Art-Net Bridge");
    console.log("DMX Art-Net Buffered Bridge started");
    console.log(`HTTP: ${BIND_ADDRESS}:${PORT}`);
    console.log(`Art-Net IP: ${ARTNET_IP}`);
    console.log(`FPS: ${BUFFER_FPS} | Frames/buffer: ${FRAMES_PER_BUFFER} | Buffer: ${BUFFER_SECONDS}s | History: ${MAX_COMPLETED_BUFFERS} buffers`);
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

function asPositiveNumber(value, fallback) {
    const parsed = Number(value);
    return (Number.isFinite(parsed) && parsed > 0) ? parsed : fallback;
}

function setTerminalTitle(title) {
    process.stdout.write(`\x1B]0;${title}\x07`);
}
