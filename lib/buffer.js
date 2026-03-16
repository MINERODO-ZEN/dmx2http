/**
 * buffer.js
 * Frame capture tick, sealed buffer ring management, and buffer selection.
 */

"use strict";

const { getUniverseState } = require("./artnet");

/**
 * Called on a fixed interval. Appends the latest DMX frame to each universe's
 * in-progress capture. When enough frames have been collected to fill a buffer,
 * seals it and adds it to the completed ring, dropping the oldest entry if the
 * ring is full.
 *
 * @param {Map}    universeStates
 * @param {number} framesPerBuffer
 * @param {number} maxCompletedBuffers
 */
function captureTick(universeStates, framesPerBuffer, maxCompletedBuffers) {
    for (const [, state] of universeStates) {
        state.capture.push(state.latest.slice());

        if (state.capture.length >= framesPerBuffer) {
            const now = Date.now();

            state.completed.push({
                bufferId: state.nextBufferId,
                generatedAt: now,
                // Real wall-clock duration lets the GMOD entity self-synchronise
                // regardless of BufferFps/BufferSeconds configured values.
                durationMs: now - state.currentBufferStartedAt,
                frames: state.capture
            });

            state.nextBufferId += 1;
            state.capture = [];
            state.currentBufferStartedAt = now;

            if (state.completed.length > maxCompletedBuffers) {
                state.completed.splice(0, state.completed.length - maxCompletedBuffers);
            }
        }
    }
}

/**
 * Selects the buffer a client should receive.
 *
 * - If afterBufferId is null/undefined (first request), returns the
 *   second-most-recent buffer to give clients a ~1-buffer safety margin
 *   behind the live edge, preventing starvation on first connect.
 * - Otherwise, returns the oldest completed buffer whose id is strictly
 *   greater than afterBufferId (sequential playback).
 *
 * @param {object|undefined} state
 * @param {number|null|undefined} afterBufferId
 * @returns {object|null}
 */
function pickBuffer(state, afterBufferId) {
    if (!state || state.completed.length === 0) {
        return null;
    }

    if (afterBufferId === null || afterBufferId === undefined) {
        // Start one buffer behind the live edge for network headroom
        if (state.completed.length >= 2) {
            return state.completed[state.completed.length - 2];
        }
        return state.completed[state.completed.length - 1];
    }

    for (let i = 0; i < state.completed.length; i += 1) {
        if (state.completed[i].bufferId > afterBufferId) {
            return state.completed[i];
        }
    }

    return null;
}

/**
 * Returns the bufferId of the most recently sealed buffer for a universe,
 * or 0 if none exist yet.
 * @param {object|undefined} state
 * @returns {number}
 */
function currentLatestBufferId(state) {
    if (!state || state.completed.length === 0) {
        return 0;
    }
    return state.completed[state.completed.length - 1].bufferId;
}

module.exports = { captureTick, pickBuffer, currentLatestBufferId };
