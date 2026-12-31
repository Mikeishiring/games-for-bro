// Keeps the picture smooth: decides what to leave out from how long frames take. Knows nothing about
// drawing. Under load it steps down through its grades, one short look at a time, and it goes back up
// only between waves. The picture keeps every dot for as long as it can: first the small extras go,
// then, on very fine screens only, some of the dots nobody can see, and last the smoothing of edges.
// If none of it helps at all, then the picture was not the problem (a screen held at 30 or 50, or a
// busy processor), and all of it comes back.
(function (root) {
  const TD = root.TD = root.TD || {};
  const SMALLER = [0.85, 0.72, 0.6, 0.5]; // shares of the full width and height, for very fine screens
  const LOOK = 24;     // frames in one look
  const HITCHES = 3;   // the slowest few in a look do not count: one stumble is not a load
  const SETTLE = 8;    // frames to wait after a change, which costs a moment itself
  const CALM_LOOKS = 8; // good looks in a row before anything comes back
  const SIXTY = 16.7;  // milliseconds
  const AWAY = 1000;   // a frame longer than this means the tab was out of sight

  class Steady {
    constructor() {
      this.grades = [{ scale: 1, rich: true, smooth: true }];
      this.grade = 0;
      this.pulse = SIXTY;    // the frame time to hold on to
      this.times = [];
      this.skip = 30;        // the first frames are always slow
      this.before = 0;       // how slow it was just before the last step down
      this.helped = false;   // whether leaving something out has ever made it faster
      this.easy = 0;         // good looks in a row
      this.needed = 0;       // the grade the last fights needed
      this.strained = false; // whether this fight was ever too slow
      this.fighting = false;
    }

    // Lays out the grades for a picture of this many dots, which may never shrink below `least` dots.
    fit(dots, least) {
      const sizes = SMALLER.filter((s) => dots * s * s >= least * 0.97), smallest = sizes.length ? sizes[sizes.length - 1] : 1;
      this.grades = [{ scale: 1, rich: true, smooth: true }, { scale: 1, rich: false, smooth: true },
        ...sizes.map((scale) => ({ scale, rich: false, smooth: true })), { scale: smallest, rich: false, smooth: false }];
      this.grade = Math.min(this.grade, this.grades.length - 1);
      this.needed = Math.min(this.needed, this.grades.length - 1);
    }

    // scale: share of the full width and height. rich: with the small extras. smooth: with smoothed edges.
    get now() { return this.grades[this.grade]; }

    move(grade) {
      if (grade === this.grade) return false;
      this.grade = grade;
      this.times.length = 0;
      this.skip = SETTLE;
      this.easy = 0;
      return true;
    }

    // One frame took this long. Returns true when `now` changed.
    feed(ms, fighting) {
      const last = this.grades.length - 1;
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
      if (ms > AWAY) { this.times.length = 0; return false; }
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
        if (this.grade < last) {
          this.before = mean;
          this.move(Math.min(last, this.grade + (mean > this.pulse * 1.8 ? 2 : 1)));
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
