/**
 * routes.js
 * Express route definitions for the Art-Net HTTP bridge.
 *
 * Mounts on an existing Express app. Requires the shared universeStates Map
 * and server constants to be injected via createRoutes().
 */

"use strict";

const { pickBuffer, currentLatestBufferId } = require("./buffer");

const CHIPS_PER_UNIVERSE = 8;
const CHANNELS_PER_CHIP = 64;

/**
 * @param {import('express').Application} app
 * @param {Map} universeStates
 * @param {{ bufferFps: number, framesPerBuffer: number }} constants
 */
function createRoutes(app, universeStates, constants) {
    const { bufferFps, framesPerBuffer, channelsPerUniverse } = constants;

    // ── GET / ── snapshot of the latest raw frame for every active universe
    app.get("/", (req, res) => {
        const payload = {};
        for (const [universe, state] of universeStates) {
            payload[universe] = Array.from(state.latest);
        }
        res.json(payload);
    });

    // ── GET /status ── server statistics and per-universe buffer state
    app.get("/status", (req, res) => {
        const universes = [];
        for (const [id, state] of universeStates) {
            universes.push({
                universe: id,
                latestBufferId: currentLatestBufferId(state),
                bufferedCount: state.completed.length,
                captureProgress: state.capture.length,
                lastDmxAt: state.lastDmxAt
            });
        }
        res.json({
            fps: bufferFps,
            framesPerBuffer,
            channelsPerChip: CHANNELS_PER_CHIP,
            chipsPerUniverse: CHIPS_PER_UNIVERSE,
            universes
        });
    });

    // ── GET /buffer ── fetch a sealed buffer for playback
    //
    // Query parameters:
    //   universe  (int >= 0, default 0)   Art-Net universe index
    //   chip      (int 0-8, default 1)    0 = full 512-ch universe,
    //                                     1-8 = 64-ch slice
    //   after     (int >= 0, optional)    return the next buffer after this id
    app.get("/buffer", (req, res) => {
        const universe = parseNonNegativeInt(req.query.universe, 0);
        if (universe === null) {
            return res.status(400).json({ error: "Invalid universe. Use a non-negative integer." });
        }

        const chip = parseNonNegativeInt(req.query.chip, 1);
        if (chip === null || chip < 0 || chip > CHIPS_PER_UNIVERSE) {
            return res.status(400).json({ error: "Invalid chip. Use 0 for full universe, or 1-8 for slices." });
        }

        let after = null;
        if (req.query.after !== undefined) {
            after = parseNonNegativeInt(req.query.after, null);
            if (after === null) {
                return res.status(400).json({ error: "Invalid after buffer id. Use a non-negative integer." });
            }
        }

        const state = universeStates.get(universe);
        const selected = pickBuffer(state, after);

        if (!selected) {
            return res.json({
                ready: false,
                universe,
                chip,
                fps: bufferFps,
                framesPerBuffer,
                latestBufferId: currentLatestBufferId(state)
            });
        }

        const channelOffset = chip === 0 ? 0 : (chip - 1) * CHANNELS_PER_CHIP;
        const channelCount = chip === 0 ? channelsPerUniverse : CHANNELS_PER_CHIP;
        const channelEnd = channelOffset + channelCount;
        const frames = selected.frames.map((frame) => Array.from(frame.slice(channelOffset, channelEnd)));

        res.set("Cache-Control", "no-store");
        return res.json({
            ready: true,
            universe,
            chip,
            bufferId: selected.bufferId,
            fps: bufferFps,
            frameCount: selected.frames.length,
            framesPerBuffer,
            channelOffset,
            channelsPerChip: channelCount,
            generatedAt: selected.generatedAt,
            durationMs: selected.durationMs,
            latestBufferId: currentLatestBufferId(state),
            frames
        });
    });
}

/**
 * Parses a query string value as a non-negative integer.
 * Returns `fallback` if the value is undefined, or null if it's invalid.
 * @param {string|undefined} value
 * @param {number|null} fallback
 * @returns {number|null}
 */
function parseNonNegativeInt(value, fallback) {
    if (value === undefined) return fallback;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0) return null;
    return parsed;
}

module.exports = { createRoutes };
