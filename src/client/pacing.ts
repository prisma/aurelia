// Use the timestamps of rendered battle frames, independent of the server
// tick. One write per frame. Sort only on demand when the panel is open.
export class Pacing {
  private times = new Float64Array(512)
  private count = 0
  reset() {
    this.count = 0
  }
  frame(t: number) {
    this.times[this.count++ % this.times.length] = t
  }
  recent() {
    if (this.count < 2) return
    const times = this.times
    const end = times[(this.count - 1) % times.length]
    const intervals: number[] = []
    let start = end
    for (let i = this.count - 2; i >= Math.max(0, this.count - times.length); i--) {
      const previous = times[i % times.length]
      intervals.push(start - previous)
      start = previous
      if (end - start >= 2000) break
    }
    if (end <= start) return
    intervals.sort((a, b) => a - b)
    return {
      fps: (1000 * intervals.length) / (end - start),
      p95: intervals[Math.ceil(intervals.length * 0.95) - 1],
    }
  }
}
