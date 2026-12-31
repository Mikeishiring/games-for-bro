// Keeps the picture smooth: decides how sharp it may be from how long frames take. Knows nothing
// about drawing. Under load it steps down through GRADES, one short look at a time, and it goes
// back up only between waves. If a smaller picture does not help at all, then pixels were not the
// problem (a screen held at 30 or 50, or a busy processor), and the full picture comes back.
(function (root) {
  const TD = root.TD = root.TD || {};
  const GRADES = [1, 0.85, 0.72, 0.6, 0.5]; // share of the full width and height
  const LOOK = 24;     // frames in one look
  const HITCHES = 3;   // the slowest few in a look do not count: one stumble is not a load
  const SETTLE = 8;    // frames to wait after a change, which costs a moment itself
  const CALM_LOOKS = 8; // good looks in a row before it gets sharper again
  const SIXTY = 16.7;  // milliseconds

  class Steady {
    constructor() {
      this.grade = 0;
      this.pulse = SIXTY;    // the frame time to hold on to
      this.times = [];
      this.skip = 30;        // the first frames are always slow
      this.before = 0;       // how slow it was just before the last step down
      this.helped = false;   // whether a smaller picture has ever made it faster
      this.easy = 0;         // good looks in a row
      this.needed = 0;       // the grade the last fights needed
      this.strained = false; // whether this fight was ever too slow
      this.fighting = false;
    }

    get scale() { return GRADES[this.grade]; }

    move(grade) {
      if (grade === this.grade) return false;
      this.grade = grade;
      this.times.length = 0;
      this.skip = SETTLE;
      this.easy = 0;
      return true;
    }

    // One frame took this long. Returns true when `scale` changed.
    feed(ms, fighting) {
      if (fighting !== this.fighting) {
        this.fighting = fighting;
        this.times.length = 0;
        this.easy = 0;
        if (fighting) {
          // Go straight to what the last fight needed, while the doors are still breathing in.
          this.strained = false;
          return this.move(Math.max(this.grade, this.needed));
        }
        if (!this.strained) this.needed = Math.max(0, this.needed - 1);
      }
      if (ms > 250) { this.times.length = 0; return false; } // the tab was away
      if (this.skip > 0) { this.skip--; return false; }
      this.times.push(ms);
      if (this.times.length < LOOK) return false;

      const kept = this.times.sort((a, b) => a - b).slice(0, LOOK - HITCHES);
      const mean = kept.reduce((sum, v) => sum + v, 0) / kept.length;
      this.times.length = 0;
      if (mean < this.pulse * 0.85) this.pulse = Math.max(SIXTY, mean);
      if (this.before) {
        if (mean < this.before * 0.94) this.helped = true;
        this.before = 0;
      }

      if (mean > this.pulse * (fighting ? 1.17 : 1.6)) {
        this.easy = 0;
        if (fighting) this.strained = true;
        if (this.grade < GRADES.length - 1) {
          this.before = mean;
          this.move(Math.min(GRADES.length - 1, this.grade + (mean > this.pulse * 1.8 ? 2 : 1)));
          if (fighting) this.needed = this.grade;
          return true;
        }
        if (this.helped) return false;
        this.pulse = mean;
        this.needed = 0;
        return this.move(0);
      }

      if (fighting || !this.grade || mean > this.pulse * 1.1) { this.easy = 0; return false; }
      this.easy++;
      return this.easy >= CALM_LOOKS && this.move(this.grade - 1);
    }
  }

  TD.Steady = Steady;
})(window);
