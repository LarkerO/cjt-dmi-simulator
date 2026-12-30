/** TB/T 3569—2021 6.6 / Annex F. Synthesised simulator cues, not reference recordings. */
export type VoiceId =
  `A${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;
export type SoundId =
  "S0" | "S2" | "S3" | "S4" | "S5" | "S6" | "S7" | "S8" | "S9";
export interface AudioSink {
  speak(text: string, id?: VoiceId, repeats?: number): void;
  playSound(id: SoundId): void;
  playKeyClick(): void;
  clear(): void;
}
export const silentAudio: AudioSink = {
  speak() {},
  playSound() {},
  playKeyClick() {},
  clear() {},
};
export const soundPriority: Record<SoundId, number> = {
  S5: 9,
  S7: 8,
  S3: 7,
  S9: 6,
  S4: 5,
  S2: 4,
  S0: 3,
  S6: 3,
  S8: 2,
};
export const voicePriority = (id: VoiceId) => 100 - Number(id.slice(1));
type Cue = {
  key: string;
  priority: number;
  text?: string;
  voice?: VoiceId;
  repeats: number;
  sound?: SoundId;
};

export class DmiAudioEngine implements AudioSink {
  private ctx: AudioContext | null = null;
  private queue: Cue[] = [];
  private active: Cue | null = null;
  private cancelActive: (() => void) | null = null;
  public volume = 0.65;
  public voiceEnabled = true;
  public get pendingKeys() {
    return this.queue.map((c) => c.key);
  }
  public get activeKey() {
    return this.active?.key ?? null;
  }
  private enqueue(cue: Cue) {
    if (
      this.volume <= 0 ||
      this.active?.key === cue.key ||
      this.queue.some((c) => c.key === cue.key)
    )
      return;
    if (this.active && cue.priority > this.active.priority) {
      this.cancelActive?.();
      this.active = null;
      this.cancelActive = null;
    }
    this.queue.push(cue);
    this.queue.sort((a, b) => b.priority - a.priority);
    this.drain();
  }
  speak(text: string, id: VoiceId = "A12", repeats = 1) {
    if (
      !this.voiceEnabled ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window)
    )
      return;
    this.enqueue({
      key: `${id}:${text}`,
      text,
      voice: id,
      priority: voicePriority(id),
      repeats,
    });
  }
  playSound(id: SoundId) {
    this.enqueue({
      key: id,
      sound: id,
      priority: soundPriority[id],
      repeats: 1,
    });
  }
  playKeyClick() {
    this.playSound("S8");
  }
  private drain() {
    if (this.active || !this.queue.length) return;
    const cue = this.queue.shift()!;
    this.active = cue;
    const done = () => {
      if (this.active !== cue) return;
      this.active = null;
      this.cancelActive = null;
      this.drain();
    };
    if (cue.voice) {
      if (
        !this.voiceEnabled ||
        this.volume <= 0 ||
        typeof window === "undefined" ||
        !("speechSynthesis" in window)
      ) {
        done();
        return;
      }
      let left = cue.repeats;
      const say = () => {
        if (this.active !== cue) return;
        const utter = new SpeechSynthesisUtterance(cue.text);
        utter.lang = "zh-CN";
        utter.volume = this.volume;
        utter.rate = 1;
        utter.onend = () => {
          if (--left > 0) say();
          else done();
        };
        utter.onerror = done;
        this.cancelActive = () => {
          utter.onend = null;
          utter.onerror = null;
          window.speechSynthesis.cancel();
        };
        window.speechSynthesis.speak(utter);
      };
      say();
      return;
    }
    if (typeof window === "undefined" || this.volume <= 0) {
      done();
      return;
    }
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) {
      done();
      return;
    }
    this.ctx ??= new AudioCtor();
    const ctx = this.ctx;
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    const osc = ctx.createOscillator(),
      gain = ctx.createGain();
    osc.type = cue.sound === "S2" ? "square" : "sine";
    const frequencies: Record<SoundId, number> = {
      S0: 880,
      S2: 1240,
      S3: 660,
      S4: 990,
      S5: 1560,
      S6: 880,
      S7: 1480,
      S8: 1350,
      S9: 1100,
    };
    const duration = cue.sound === "S8" ? 0.05 : 0.24;
    osc.frequency.value = frequencies[cue.sound!];
    gain.gain.setValueAtTime(0.12 * this.volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = done;
    this.cancelActive = () => {
      osc.onended = null;
      try {
        osc.stop();
      } catch {}
      gain.disconnect();
    };
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }
  clear() {
    this.cancelActive?.();
    this.cancelActive = null;
    this.active = null;
    this.queue = [];
  }
}
export const dmiAudio = new DmiAudioEngine();
