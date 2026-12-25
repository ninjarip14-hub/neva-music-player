export type Bands = [bass: number, mid: number, high: number];

const isIOS = () =>
  /iP(hone|ad|od)/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** One <audio> element for the whole app, plus the analyser that moves the visuals. */
class Engine {
  readonly audio = new Audio();
  /** iOS only lets the hardware buttons change the volume. */
  readonly controlsVolume = !isIOS();
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private gain: GainNode | null = null;
  private bins = new Uint8Array(512);
  private blobUrl: string | null = null;
  private volume = 1;

  constructor() {
    this.audio.preload = "auto";
  }

  load(source: string | Blob, at = 0) {
    const stale = this.blobUrl;
    this.blobUrl = typeof source === "string" ? null : URL.createObjectURL(source);
    const url = this.blobUrl ?? (source as string);
    const foreign = /^https?:/.test(url) && new URL(url).origin !== location.origin;
    this.audio.crossOrigin = foreign ? "anonymous" : null;
    this.audio.src = url;
    if (stale) URL.revokeObjectURL(stale);
    if (at > 0) {
      this.audio.addEventListener("loadedmetadata", () => (this.audio.currentTime = at), { once: true });
    }
  }

  unload() {
    this.audio.removeAttribute("src");
    this.audio.load();
    if (this.blobUrl) URL.revokeObjectURL(this.blobUrl);
    this.blobUrl = null;
  }

  play(): Promise<void> {
    this.connect();
    if (this.context && this.context.state !== "running") void this.context.resume();
    return this.audio.play();
  }

  setVolume(volume: number) {
    this.volume = volume ** 2; // closer to how loudness is heard
    if (this.gain) this.gain.gain.value = this.volume;
    else this.audio.volume = this.volume;
  }

  /**
   * On iOS a song routed through Web Audio goes silent when the screen locks,
   * so there the element plays directly and the visuals follow a gentle pulse.
   */
  private connect() {
    if (this.context || !this.controlsVolume || typeof AudioContext === "undefined") return;
    try {
      this.context = new AudioContext({ latencyHint: "playback" });
      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.72;
      this.gain = this.context.createGain();
      this.gain.gain.value = this.volume;
      this.context
        .createMediaElementSource(this.audio)
        .connect(this.analyser)
        .connect(this.gain)
        .connect(this.context.destination);
      // Volume now lives after the analyser, so the visuals do not fade with it.
      this.audio.volume = 1;
    } catch {
      this.analyser = null;
    }
  }

  bands(): Bands {
    if (!this.analyser) {
      const t = performance.now() / 1000;
      return [0.42 + 0.2 * Math.sin(t * 2.3), 0.34 + 0.14 * Math.sin(t * 1.4 + 1), 0.22 + 0.1 * Math.sin(t * 3.1)];
    }
    this.analyser.getByteFrequencyData(this.bins);
    const band = (from: number, to: number, floor: number) => {
      let sum = 0;
      for (let i = from; i < to; i++) sum += this.bins[i];
      return Math.max(0, (sum / (to - from) / 255 - floor) / (1 - floor)) ** 1.4;
    };
    return [band(1, 5, 0.35), band(8, 48, 0.25), band(60, 230, 0.15)];
  }
}

let instance: Engine | null = null;
export const getEngine = () => (instance ??= new Engine());
