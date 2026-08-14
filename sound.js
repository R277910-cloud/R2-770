/* R2 AUDIO ENGINE
   No audio files are required.
   The engine uses WebAudio oscillators so the GitHub Pages build stays self-contained.
*/
window.R2Sound = (() => {
  let context = null;
  let master = null;
  let enabled = true;
  let volume = 0.22;

  function ensureContext() {
    if (!context) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = volume;
      master.connect(context.destination);
    }
    if (context.state === "suspended") context.resume();
    return context;
  }

  function setEnabled(value) {
    enabled = Boolean(value);
  }

  function isEnabled() {
    return enabled;
  }

  function setVolume(value) {
    const n = Math.max(0, Math.min(1, Number(value)));
    volume = n;
    if (master) master.gain.value = n;
  }

  function getVolume() {
    return volume;
  }

  function tone(frequency, duration, type = "sine", gain = 0.25, delay = 0) {
    if (!enabled) return;
    const ctx = ensureContext();
    if (!ctx || !master) return;

    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.value = frequency;

    const start = ctx.currentTime + delay;
    const end = start + duration;

    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), start + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(amp);
    amp.connect(master);

    osc.start(start);
    osc.stop(end + 0.02);
  }

  function click() {
    tone(520, 0.055, "sine", 0.12);
  }

  function hover() {
    tone(740, 0.035, "sine", 0.055);
  }

  function success() {
    tone(523.25, 0.08, "triangle", 0.13);
    tone(659.25, 0.10, "triangle", 0.13, 0.07);
    tone(783.99, 0.14, "triangle", 0.15, 0.15);
  }

  function error() {
    tone(220, 0.12, "sawtooth", 0.09);
    tone(165, 0.16, "sawtooth", 0.08, 0.09);
  }

  function auction() {
    tone(310, 0.06, "square", 0.07);
    tone(420, 0.06, "square", 0.07, 0.07);
  }

  function deal() {
    tone(260, 0.08, "triangle", 0.08);
    tone(390, 0.08, "triangle", 0.08, 0.09);
    tone(520, 0.10, "triangle", 0.10, 0.18);
  }

  function goal() {
    tone(392, 0.07, "triangle", 0.10);
    tone(523.25, 0.07, "triangle", 0.10, 0.08);
    tone(659.25, 0.08, "triangle", 0.11, 0.16);
    tone(783.99, 0.22, "triangle", 0.12, 0.25);
  }

  function message() {
    tone(660, 0.05, "sine", 0.08);
    tone(880, 0.08, "sine", 0.08, 0.07);
  }

  function room() {
    tone(330, 0.08, "triangle", 0.09);
    tone(494, 0.10, "triangle", 0.10, 0.09);
    tone(659, 0.14, "triangle", 0.12, 0.20);
  }

  function open() {
    tone(260, 0.06, "sine", 0.06);
    tone(360, 0.08, "sine", 0.07, 0.06);
  }

  function close() {
    tone(360, 0.06, "sine", 0.05);
    tone(260, 0.08, "sine", 0.05, 0.06);
  }

  function setFromSettings(settings) {
    if (!settings) return;
    setEnabled(settings.sound !== false);
  }

  function bind() {
    document.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (button) click();
    });

    document.addEventListener("pointerover", event => {
      const button = event.target.closest("button");
      if (button) hover();
    });
  }

  return {
    ensureContext,
    setEnabled,
    isEnabled,
    setVolume,
    getVolume,
    tone,
    click,
    hover,
    success,
    error,
    auction,
    deal,
    goal,
    message,
    room,
    open,
    close,
    setFromSettings,
    bind
  };
})();

R2Sound.bind();
