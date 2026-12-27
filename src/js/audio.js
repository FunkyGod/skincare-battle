// 音频管理器：保留 8 个稳定 ID 与播放/解锁/后台暂停/切歌逻辑。
// 当前按用户要求跳过音乐：清单无可用文件时不发请求、不伪造、不报错，安静降级为无声模式。
export class AudioManager {
  constructor() {
    this.manifest = null;
    this.expectedIds = [];
    this.skipped = false;
    this.available = false;
    this.loaded = 0;
    this.total = 0;
    this.buffers = new Map();
    this.meta = new Map();
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.bgmSource = null;
    this.bgmId = null;
    this.desiredBgm = null;
    this.bgmPlaying = false;
    this.enabled = false;
    this.unlocked = false;
    this.musicVolume = 0.4;
    this.sfxVolume = 0.5;
    this.pausedByBackground = false;
    this.blocked = false;
    this.status = 'pending';
    this.lastError = null;
    this.lastRequestedSfx = null;
    this.lastPlayedSfx = null;
    this.lastTapAt = 0;
    this.activeSfx = 0;
    this.bgmToken = 0;
  }

  async init({ manifest, expectedIds, settings }) {
    this.manifest = manifest || { assets: [] };
    this.expectedIds = [...expectedIds];
    this.enabled = Boolean(settings?.audioEnabled);
    this.musicVolume = Number.isFinite(settings?.musicVolume) ? settings.musicVolume : 0.4;
    this.sfxVolume = Number.isFinite(settings?.sfxVolume) ? settings.sfxVolume : 0.5;
    this.skipped = Boolean(this.manifest.skippedByUser);
    const list = Array.isArray(this.manifest.assets) ? this.manifest.assets : [];
    this.total = this.expectedIds.length;
    const ready = list.filter((a) => a && a.status === 'ready' && typeof a.path === 'string' && a.path && this.expectedIds.includes(a.id));
    if (this.skipped || !ready.length || this.manifest.assetsAvailable === false) {
      this.available = false;
      this.loaded = 0;
      this.status = 'pending';
      return;
    }
    // 未来接入真实音频时：逐个 HTTP 获取并解码；失败安静降级，不阻塞游戏
    let AnyAudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AnyAudioContext) {
      this.available = false;
      this.status = 'unavailable';
      return;
    }
    for (const asset of ready) {
      try {
        const res = await fetch(asset.path, { cache: 'no-store' });
        if (!res.ok) throw new Error(`audio fetch ${res.status}`);
        const arr = await res.arrayBuffer();
        if (!this.ctx) {
          this.ctx = new AnyAudioContext();
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = 0.9;
          this.musicGain = this.ctx.createGain();
          this.sfxGain = this.ctx.createGain();
          this.musicGain.gain.value = this.musicVolume;
          this.sfxGain.gain.value = this.sfxVolume;
          this.musicGain.connect(this.masterGain);
          this.sfxGain.connect(this.masterGain);
          this.masterGain.connect(this.ctx.destination);
        }
        const buf = await this.ctx.decodeAudioData(arr);
        this.buffers.set(asset.id, buf);
        this.meta.set(asset.id, asset);
        this.loaded += 1;
      } catch (err) {
        this.lastError = String(err?.message || err);
        this.blocked = true;
      }
    }
    this.available = this.loaded > 0;
    this.status = !this.available ? 'unavailable' : this.loaded === ready.length ? 'ready' : 'degraded';
  }

  async unlock() {
    this.unlocked = true;
    if (!this.available) return;
    try {
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      this.blocked = false;
      if (this.enabled && this.desiredBgm) this.startBgm(this.desiredBgm, 0);
    } catch (err) {
      this.blocked = true;
      this.lastError = String(err?.message || err);
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.stopBgm(250);
    } else if (this.available && this.unlocked && this.desiredBgm) {
      this.startBgm(this.desiredBgm, 0);
    }
  }

  setVolumes({ musicVolume, sfxVolume }) {
    if (Number.isFinite(musicVolume)) this.musicVolume = musicVolume;
    if (Number.isFinite(sfxVolume)) this.sfxVolume = sfxVolume;
    if (this.musicGain && this.ctx) this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.03);
    if (this.sfxGain && this.ctx) this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.03);
  }

  setBgm(id) {
    this.desiredBgm = id || null;
    if (!id) {
      this.stopBgm(250);
      return;
    }
    if (!this.available || !this.unlocked || !this.enabled) {
      return;
    }
    if (this.bgmId === id && this.bgmPlaying) return;
    this.startBgm(id, this.meta.get(id)?.crossfadeMs ?? 400);
  }

  startBgm(id, fadeMs) {
    if (!this.available || !this.ctx || !this.buffers.has(id)) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        if (this.enabled && this.unlocked && this.desiredBgm === id) this.startBgm(id, 0);
      }).catch((err) => {
        this.blocked = true;
        this.lastError = String(err?.message || err);
      });
      return;
    }
    this.stopBgm(fadeMs, true);
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.get(id);
      src.loop = this.meta.get(id)?.loop !== false;
      const g = this.ctx.createGain();
      const target = Math.max(0.0001, this.musicVolume * (this.meta.get(id)?.baseGain ?? 1));
      const now = this.ctx.currentTime;
      const fade = Math.max(0, fadeMs) / 1000;
      g.gain.setValueAtTime(fade > 0 ? 0.0001 : target, now);
      if (fade > 0) g.gain.exponentialRampToValueAtTime(target, now + fade);
      src.connect(g);
      g.connect(this.musicGain);
      src.start(0);
      this.bgmSource = src;
      this.bgmFadeGain = g;
      this.bgmId = id;
      this.bgmPlaying = true;
      this.bgmToken += 1;
    } catch (err) {
      this.blocked = true;
      this.lastError = String(err?.message || err);
      this.bgmPlaying = false;
    }
  }

  stopBgm(fadeMs = 200, keepGain = false) {
    if (!this.bgmSource || !this.ctx) {
      this.bgmSource = null;
      this.bgmId = null;
      this.bgmPlaying = false;
      return;
    }
    const src = this.bgmSource;
    const g = this.bgmFadeGain;
    this.bgmSource = null;
    this.bgmFadeGain = null;
    this.bgmId = null;
    this.bgmPlaying = false;
    try {
      const now = this.ctx.currentTime;
      const fade = Math.max(0, fadeMs) / 1000;
      if (g) {
        if (fade > 0) {
          g.gain.cancelScheduledValues(now);
          g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + fade);
        } else {
          g.gain.setValueAtTime(0.0001, now);
        }
      }
      if (fade > 0 && !keepGain) {
        setTimeout(() => {
          try { src.stop(); } catch { /* already stopped */ }
          try { g?.disconnect(); } catch { /* noop */ }
        }, fade * 1000 + 30);
      } else if (fade === 0 || keepGain) {
        // 立即停止旧源；调用方会立即启动新源
        try { src.stop(fade > 0 ? this.ctx.currentTime + fade : 0); } catch { /* noop */ }
      }
    } catch {
      try { src.stop(); } catch { /* noop */ }
    }
  }

  playSfx(id) {
    this.lastRequestedSfx = id;
    if (!this.available || !this.enabled || !this.unlocked || !this.ctx || !this.buffers.has(id)) return false;
    if (this.ctx.state !== 'running') return false;
    const now = performance.now();
    if (id === 'A_ui_tap') {
      if (now - this.lastTapAt < 60) return false;
      this.lastTapAt = now;
    }
    if (this.activeSfx >= 2) return false;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.get(id);
      const g = this.ctx.createGain();
      const base = this.meta.get(id)?.baseGain ?? 1;
      g.gain.value = this.sfxVolume * base;
      src.connect(g);
      g.connect(this.sfxGain);
      this.activeSfx += 1;
      src.onended = () => {
        this.activeSfx = Math.max(0, this.activeSfx - 1);
        try { g.disconnect(); } catch { /* noop */ }
      };
      src.start(0);
      this.lastPlayedSfx = id;
      return true;
    } catch (err) {
      this.lastError = String(err?.message || err);
      return false;
    }
  }

  handleVisibility(hidden) {
    if (hidden) {
      if (this.ctx && this.ctx.state === 'running') {
        this.pausedByBackground = true;
        try { this.ctx.suspend(); } catch { /* noop */ }
      } else {
        this.pausedByBackground = true;
      }
    } else {
      if (this.pausedByBackground && this.available && this.enabled && this.unlocked && this.ctx) {
        this.ctx.resume().then(() => {
          if (this.desiredBgm && !this.bgmPlaying) this.startBgm(this.desiredBgm, 0);
        }).catch((err) => {
          this.blocked = true;
          this.lastError = String(err?.message || err);
        });
      }
      this.pausedByBackground = false;
    }
  }

  getDebug() {
    return {
      manifestSkipped: this.skipped,
      assetsAvailable: this.available,
      assetsLoaded: this.loaded,
      totalAssets: this.total,
      expectedIds: [...this.expectedIds],
      status: this.status,
      enabled: this.enabled,
      unlocked: this.unlocked,
      desiredBgm: this.desiredBgm,
      bgmId: this.bgmId,
      bgmPlaying: this.bgmPlaying,
      musicVolume: this.musicVolume,
      sfxVolume: this.sfxVolume,
      pausedByBackground: this.pausedByBackground,
      blocked: this.blocked,
      lastRequestedSfx: this.lastRequestedSfx,
      lastPlayedSfx: this.lastPlayedSfx,
      lastError: this.lastError,
    };
  }
}
