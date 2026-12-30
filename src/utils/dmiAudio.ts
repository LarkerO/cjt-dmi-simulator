/**
 * TB/T 3569—2021 第9章 & 附录G 声音和语音报警合成引擎
 * S1: 按键提示音
 * S2: 一般信息提示音 (双音谐和)
 * S3: 超速报警持续脉冲音
 * 语音播报: Web Speech API 中文语音 (符合附录G 表G.1 标准词条)
 */

class DmiAudioEngine {
  private ctx: AudioContext | null = null
  public volume = 0.7 // 0.0 ~ 1.0
  public voiceEnabled = true
  private lastVoiceText = ''
  private lastVoiceTime = 0

  private ensureContext(): AudioContext | null {
    if (this.volume <= 0) return null
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (AudioCtx) {
        this.ctx = new AudioCtx()
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  /** S1: 按键短促提示音 (1200Hz, 45ms) */
  playKeyClick() {
    const ctx = this.ensureContext()
    if (!ctx) return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(1350, ctx.currentTime)
    gain.gain.setValueAtTime(0.15 * this.volume, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.05)
  }

  /** S2: 状态变化/确认请求提示音 (双频提示) */
  playInfoChime() {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const freqs = [880, 1174.66]
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(f, now + idx * 0.09)
      gain.gain.setValueAtTime(0.22 * this.volume, now + idx * 0.09)
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.16)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.09)
      osc.stop(now + idx * 0.09 + 0.17)
    })
  }

  /** S3: 超速/制动干预报警音 (高频警示双脉冲) */
  playOverspeedTone(isIntervention = false) {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const baseFreq = isIntervention ? 1560 : 1240
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'square'
      osc.frequency.setValueAtTime(baseFreq, now + i * 0.12)
      gain.gain.setValueAtTime(0.14 * this.volume, now + i * 0.12)
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.08)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + i * 0.12)
      osc.stop(now + i * 0.12 + 0.09)
    }
  }

  /** 附录 G 表 G.1 标准语音播报 */
  speak(text: string) {
    if (!this.voiceEnabled || this.volume <= 0) return
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    const now = Date.now()
    if (text === this.lastVoiceText && now - this.lastVoiceTime < 2800) return
    this.lastVoiceText = text
    this.lastVoiceTime = now
    try {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(text)
      utter.lang = 'zh-CN'
      utter.volume = Math.min(1, this.volume)
      utter.rate = 1.05
      window.speechSynthesis.speak(utter)
    } catch {
      // Ignore speech synthesis errors in restricted environments
    }
  }
}

export const dmiAudio = new DmiAudioEngine()
