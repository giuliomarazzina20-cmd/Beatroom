/** Coalesce equal work; never retain rejected jobs or overwrite a newer version. */
export class RenderJobs<T> {
  private jobs = new Map<string, Promise<T>>();
  private latest = new Map<string, string>();
  private values = new Map<string, T>();
  run(owner: string, key: string, work: () => Promise<T>): Promise<T> {
    this.latest.set(owner, key);
    const value = this.values.get(key);
    if (value !== undefined) return Promise.resolve(value);
    const job = this.jobs.get(key);
    if (job) return job;
    const pending = Promise.resolve().then(work).then((result) => {
      if (this.jobs.get(key) === pending && this.latest.get(owner) === key) {
        for (const cached of this.values.keys()) if (cached.startsWith(owner)) this.values.delete(cached);
        this.values.set(key, result);
      }
      return result;
    }).finally(() => { if (this.jobs.get(key) === pending) this.jobs.delete(key); });
    this.jobs.set(key, pending);
    return pending;
  }
  clear(owner?: string) {
    if (!owner) { this.latest.clear(); this.values.clear(); this.jobs.clear(); return; }
    this.latest.delete(owner);
    for (const key of this.values.keys()) if (key.startsWith(owner)) this.values.delete(key);
    for (const key of this.jobs.keys()) if (key.startsWith(owner)) this.jobs.delete(key);
  }
}