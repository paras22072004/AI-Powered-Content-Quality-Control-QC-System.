import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { ensureDir } from '../utils/fileCleanup.js';
import type { VideoMetadata, QcReport } from '../schemas/report.schema.js';
import type { AnalysisJob } from '../schemas/job.schema.js';

/**
 * Modular file-backed persistence layer (atomic JSON writes + in-memory cache).
 * Designed behind clean methods so SQLite/Postgres can be swapped in later without
 * touching pipeline or controller code.
 */
class PersistenceService {
  private initialized = false;
  private videos = new Map<string, VideoMetadata>();
  private jobs = new Map<string, AnalysisJob>();
  private reports = new Map<string, QcReport>();

  public get uploadsDir(): string {
    return path.join(env.DATA_DIR, 'uploads');
  }
  public get thumbnailsDir(): string {
    return path.join(env.DATA_DIR, 'thumbnails');
  }
  private get dbDir(): string {
    return path.join(env.DATA_DIR, 'store');
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    await ensureDir(this.uploadsDir);
    await ensureDir(this.thumbnailsDir);
    await ensureDir(this.dbDir);
    await ensureDir(env.TEMP_DIR);

    await Promise.all([
      this.loadMap('videos.json', this.videos),
      this.loadMap('jobs.json', this.jobs),
      this.loadMap('reports.json', this.reports),
    ]);

    // Mark any previously interrupted running jobs as failed on server restart
    let dirty = false;
    for (const job of this.jobs.values()) {
      if (job.status === 'running' || job.status === 'queued') {
        job.status = 'failed';
        job.currentStage = 'failed';
        job.error = 'Server restarted while job was in progress.';
        dirty = true;
      }
    }
    if (dirty) await this.persistMap('jobs.json', this.jobs);

    this.initialized = true;
  }

  private async loadMap<T extends { id?: string; reportId?: string }>(
    filename: string,
    target: Map<string, T>
  ): Promise<void> {
    try {
      const raw = await fs.readFile(path.join(this.dbDir, filename), 'utf8');
      const items = JSON.parse(raw) as T[];
      if (Array.isArray(items)) {
        for (const item of items) {
          const key = item.id ?? item.reportId;
          if (key) target.set(key, item);
        }
      }
    } catch {
      // Fresh store
    }
  }

  private async persistMap<T>(filename: string, map: Map<string, T>): Promise<void> {
    const filePath = path.join(this.dbDir, filename);
    const tmpPath = `${filePath}.${Date.now()}.tmp`;
    const content = JSON.stringify(Array.from(map.values()), null, 2);
    await fs.writeFile(tmpPath, content, 'utf8');
    await fs.rename(tmpPath, filePath);
  }

  // Videos
  async saveVideo(video: VideoMetadata): Promise<VideoMetadata> {
    await this.init();
    this.videos.set(video.id, video);
    await this.persistMap('videos.json', this.videos);
    return video;
  }

  async getVideo(id: string): Promise<VideoMetadata | undefined> {
    await this.init();
    return this.videos.get(id);
  }

  async listVideos(): Promise<VideoMetadata[]> {
    await this.init();
    return Array.from(this.videos.values()).sort((a, b) =>
      b.uploadedAt.localeCompare(a.uploadedAt)
    );
  }

  getVideoFilePath(video: VideoMetadata): string {
    return path.join(this.uploadsDir, video.storedFilename);
  }

  // Jobs
  async saveJob(job: AnalysisJob): Promise<AnalysisJob> {
    await this.init();
    this.jobs.set(job.id, job);
    await this.persistMap('jobs.json', this.jobs);
    return job;
  }

  async getJob(id: string): Promise<AnalysisJob | undefined> {
    await this.init();
    return this.jobs.get(id);
  }

  async listJobs(): Promise<AnalysisJob[]> {
    await this.init();
    return Array.from(this.jobs.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  // Reports
  async saveReport(report: QcReport): Promise<QcReport> {
    await this.init();
    this.reports.set(report.reportId, report);
    await this.persistMap('reports.json', this.reports);
    return report;
  }

  async getReport(reportId: string): Promise<QcReport | undefined> {
    await this.init();
    return this.reports.get(reportId);
  }

  async getReportByJobId(jobId: string): Promise<QcReport | undefined> {
    await this.init();
    for (const r of this.reports.values()) {
      if (r.jobId === jobId) return r;
    }
    return undefined;
  }

  async listReports(): Promise<QcReport[]> {
    await this.init();
    return Array.from(this.reports.values()).sort((a, b) =>
      b.generatedAt.localeCompare(a.generatedAt)
    );
  }

  async deleteJobAndReport(jobId: string): Promise<boolean> {
    await this.init();
    const job = this.jobs.get(jobId);
    if (!job) return false;
    if (job.reportId) {
      this.reports.delete(job.reportId);
      await this.persistMap('reports.json', this.reports);
    }
    this.jobs.delete(jobId);
    await this.persistMap('jobs.json', this.jobs);
    return true;
  }
}

export const persistence = new PersistenceService();
