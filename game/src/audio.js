// Sound, synthesized live with WebAudio — no audio files, no network.
//
// A soft thrust rumble (filtered noise), a scan ping, a discovery chime, a
// coin-like survey blip and a low alarm. Everything is built from oscillators
// and a noise buffer at first use, after the pilot's first gesture.

/** The sound board. Call `ensure()` from a user gesture, then the play methods. */
export function createAudio() {
  const board = {
    context: null,
    master: null,
    muted: false,
    thrustNodes: null,
  };
  return board;
}

/** Build the audio context and master gain; safe to call more than once. */
export function ensureAudio(board) {
  if (board.context) {
    if (board.context.state === 'suspended') board.context.resume();
    return;
  }
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioContext) return;
  board.context = new AudioContext();
  board.master = board.context.createGain();
  board.master.gain.value = board.muted ? 0 : 0.5;
  board.master.connect(board.context.destination);
}

/** Mute or unmute; returns the new muted state. */
export function toggleMute(board) {
  board.muted = !board.muted;
  if (board.master) board.master.gain.value = board.muted ? 0 : 0.5;
  return board.muted;
}

/** One short tone: an oscillator that slides from `fromHz` to `toHz`. */
function tone(board, fromHz, toHz, seconds, type, volume, when = 0) {
  if (!board.context || !board.master) return;
  const now = board.context.currentTime + when;
  const osc = board.context.createOscillator();
  const gain = board.context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(fromHz, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), now + seconds);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(gain);
  gain.connect(board.master);
  osc.start(now);
  osc.stop(now + seconds + 0.05);
}

/** The two-note discovery chime. */
export function playDiscovery(board) {
  tone(board, 660, 660, 0.18, 'sine', 0.22);
  tone(board, 990, 990, 0.3, 'sine', 0.2, 0.12);
  tone(board, 1320, 1320, 0.42, 'sine', 0.14, 0.24);
}

/** The scan ping: a high note that falls away. */
export function playScan(board) {
  tone(board, 1180, 320, 0.5, 'sine', 0.2);
}

/** The survey blip: a quick coin-like tick. */
export function playSurvey(board) {
  tone(board, 520, 780, 0.12, 'triangle', 0.2);
  tone(board, 780, 1040, 0.14, 'triangle', 0.16, 0.09);
}

/** A soft error buzz for a broken channel or a failed action. */
export function playError(board) {
  tone(board, 180, 120, 0.25, 'square', 0.1);
}

/** A low alarm for hull damage and the star's heat. */
export function playAlarm(board) {
  tone(board, 220, 160, 0.3, 'sawtooth', 0.12);
  tone(board, 160, 110, 0.3, 'sawtooth', 0.1, 0.18);
}

/** The docking clunk: two low thuds. */
export function playDock(board) {
  tone(board, 140, 90, 0.16, 'sine', 0.25);
  tone(board, 110, 70, 0.2, 'sine', 0.22, 0.12);
}

/**
 * The thrust rumble: a looped noise buffer through a low-pass filter. Call
 * every frame with `on` true while burning; it starts and stops the loop.
 */
export function setThrustSound(board, on, boosting) {
  if (!board.context || !board.master) return;
  if (on && !board.thrustNodes) {
    const length = board.context.sampleRate;
    const buffer = board.context.createBuffer(1, length, board.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = board.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = board.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = boosting ? 520 : 300;
    const gain = board.context.createGain();
    gain.gain.value = boosting ? 0.14 : 0.09;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(board.master);
    source.start();
    board.thrustNodes = { source, filter, gain };
  } else if (!on && board.thrustNodes) {
    board.thrustNodes.source.stop();
    board.thrustNodes = null;
  } else if (on && board.thrustNodes) {
    board.thrustNodes.filter.frequency.value = boosting ? 520 : 300;
    board.thrustNodes.gain.gain.value = boosting ? 0.14 : 0.09;
  }
}
