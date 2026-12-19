'use strict';

// Coordinates within the prototype canvas, not positions from a device.
const cells = Object.freeze([
  [90,125], [103,133], [114,136], [123,141], [130,148], [139,155],
  [148,162], [156,169], [170,174], [183,175], [196,184]
].map(Object.freeze));
const encounterId = 'azumabashi-wolf-v1';
const lastCell = cells.length - 1;

function createMap(expeditionId) {
  if (typeof expeditionId !== 'string' || !expeditionId.trim()) {
    throw new TypeError('expeditionId is required');
  }
  return { expeditionId, phase: 'explore', cell: 0, visitedThrough: 0 };
}

function nextCell(state) {
  if (state.phase === 'explore' && state.cell < lastCell) return state.cell + 1;
  if (state.phase === 'return' && state.cell > 0) return state.cell - 1;
  return null;
}

function move(state, target) {
  if (nextCell(state) === null || target !== nextCell(state)) return state;
  let phase = state.phase;
  if (phase === 'explore' && target === lastCell) phase = 'shrine';
  if (phase === 'return' && target === 0) phase = 'camp';
  return { ...state, cell: target, phase, visitedThrough: Math.max(state.visitedThrough, target) };
}

function inspectShrine(state) {
  return state.phase === 'shrine' ? { ...state, phase: 'decision' } : state;
}

function engage(state) {
  if (state.phase !== 'decision') return null;
  return {
    state: { ...state, phase: 'encounter' },
    request: {
      version: 1, expeditionId: state.expeditionId, encounterId,
      exploration: { cell: state.cell, visitedThrough: state.visitedThrough }
    }
  };
}

function bypass(state) {
  return state.phase === 'decision' ? { ...state, phase: 'return' } : state;
}

// Settlement is deliberately not a map operation.
function resumeReturn(state, result) {
  if (state.phase !== 'encounter' || result?.version !== 1 ||
      result.expeditionId !== state.expeditionId || result.encounterId !== encounterId ||
      !['victory', 'retreat', 'defeat'].includes(result.outcome) ||
      !Array.isArray(result.pendingRewards)) return state;
  return { ...state, phase: 'return' };
}

module.exports = { cells, createMap, nextCell, move, inspectShrine, engage, bypass, resumeReturn };
