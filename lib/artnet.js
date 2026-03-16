/**
 * artnet.js
 * Art-Net controller setup and per-universe DMX state.
 */

"use strict";

const { ArtNetController } = require("artnet-protocol/dist");

const CHANNELS_PER_UNIVERSE = 512;

/**
 * Creates a blank state object for a single DMX universe.
 * @returns {object}
 */
function createUniverseState() {
    return {
        // Latest raw frame received from Art-Net
        latest: new Uint8Array(CHANNELS_PER_UNIVERSE),
        // Frames accumulated for the current in-progress buffer
        capture: [],
        // Ring of completed, sealed buffers available for HTTP clients
        completed: [],
        nextBufferId: 1,
        lastDmxAt: 0,
        currentBufferStartedAt: Date.now()
    };
}

/**
 * Lazily creates and returns the state for the given universe index.
 * @param {Map} universeStates
 * @param {number} universe
 * @returns {object}
 */
function getUniverseState(universeStates, universe) {
    if (!universeStates.has(universe)) {
        universeStates.set(universe, createUniverseState());
    }
    return universeStates.get(universe);
}

/**
 * Copies a raw Art-Net data array into a fixed-length Uint8Array frame.
 * @param {any} data
 * @returns {Uint8Array}
 */
function copyDmxFrame(data) {
    const frame = new Uint8Array(CHANNELS_PER_UNIVERSE);
    if (!data || !data.length) {
        return frame;
    }
    const length = Math.min(data.length, CHANNELS_PER_UNIVERSE);
    for (let i = 0; i < length; i += 1) {
        frame[i] = Number(data[i]) || 0;
    }
    return frame;
}

/**
 * Binds an Art-Net controller to the given IP and populates universeStates
 * whenever a DMX packet arrives.
 * @param {string} artNetIP
 * @param {Map} universeStates
 * @returns {ArtNetController}
 */
function createController(artNetIP, universeStates) {
    const controller = new ArtNetController();
    controller.bind(artNetIP);

    controller.on("dmx", (dmx) => {
        const universe = Number(dmx.universe) || 0;
        const state = getUniverseState(universeStates, universe);
        state.latest = copyDmxFrame(dmx.data);
        state.lastDmxAt = Date.now();
    });

    return controller;
}

module.exports = { createController, getUniverseState, CHANNELS_PER_UNIVERSE };
