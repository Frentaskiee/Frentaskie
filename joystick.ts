// Joystick analog di layar, gaya mesin arcade. Jari ada di panel kontrol di
// bawah layar, jadi tidak menutupi area permainan.

export class Joystick {
  x = 0; // -1..1
  y = 0; // -1..1
  private id: number | null = null;
  private cx = 0;
  private cy = 0;
  private radius = 1;

  constructor(
    private zone: HTMLElement,
    private knob: HTMLElement,
    private deadzone = 0.14,
  ) {
    zone.style.touchAction = "none";
    zone.addEventListener("pointerdown", this.down);
    zone.addEventListener("pointermove", this.move);
    zone.addEventListener("pointerup", this.up);
    zone.addEventListener("pointercancel", this.up);
    zone.addEventListener("lostpointercapture", this.up);
    zone.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  private down = (e: PointerEvent): void => {
    if (this.id !== null) return;
    this.id = e.pointerId;
    try {
      this.zone.setPointerCapture(e.pointerId);
    } catch {
      /* pointer sudah hilang */
    }
    // ukur sekali per sentuhan, bukan per gerakan (hindari layout thrash)
    const r = this.zone.getBoundingClientRect();
    this.cx = r.left + r.width / 2;
    this.cy = r.top + r.height / 2;
    this.radius = Math.max(1, r.width / 2 - this.knob.offsetWidth * 0.35);
    this.update(e);
  };

  private move = (e: PointerEvent): void => {
    if (e.pointerId === this.id) this.update(e);
  };

  private up = (e: PointerEvent): void => {
    if (e.pointerId !== this.id) return;
    this.release();
  };

  private update(e: PointerEvent): void {
    let dx = e.clientX - this.cx;
    let dy = e.clientY - this.cy;
    const len = Math.hypot(dx, dy);
    if (len > this.radius) {
      dx = (dx / len) * this.radius;
      dy = (dy / len) * this.radius;
    }
    this.knob.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;

    // analog: di bawah deadzone = diam, lalu naik halus sampai 1
    const m = Math.min(len / this.radius, 1);
    if (m < this.deadzone) {
      this.x = this.y = 0;
      return;
    }
    const k = ((m - this.deadzone) / (1 - this.deadzone)) / m;
    this.x = (dx / this.radius) * k * (m > 0 ? 1 : 0);
    this.y = (dy / this.radius) * k * (m > 0 ? 1 : 0);
  }

  // Dipanggil juga saat game dijeda supaya kapal tidak jalan sendiri.
  release(): void {
    this.id = null;
    this.x = this.y = 0;
    this.knob.style.transform = "translate3d(0, 0, 0)";
  }
}
