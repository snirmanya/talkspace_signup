import type { BrowserContext, Page, TestInfo } from '@playwright/test';
import { copyFile, readdir, rm, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { TestMask } from './masking.js';
import { artifactDir } from '../../config/artifacts.config.js';

const media = {
  screenshot: { folder: 'screenshots', extension: 'png', contentType: 'image/png' },
  trace: { folder: 'traces', extension: 'zip', contentType: 'application/zip' },
  video: { folder: 'videos', extension: 'webm', contentType: 'video/webm' },
} as const;
type Medium = keyof typeof media;

export class ArtifactManager {
  readonly mask = new TestMask();

  constructor(private readonly info: TestInfo) {}

  private async collect(name: string, action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch {
      // Preserve the test failure without disclosing paths or page data.
      console.warn(`Could not collect ${name}.`);
    }
  }

  private async attachFileToAllure(
    session: string, name: Medium, index: number, save: (path: string) => Promise<unknown>,
  ): Promise<void> {
    await this.collect(name, async () => {
      const { folder, extension, contentType } = media[name];
      const browser = this.info.project.name;
      const id = [browser, this.info.testId, this.info.repeatEachIndex, this.info.retry, process.pid, session, index].join('_');
      const path = join(artifactDir(folder), `${id}.${extension}`);
      await save(path);
      // The file is persistent. Let Allure read it without a second Playwright copy.
      this.info.attachments.push({ name: `${session} - ${name} ${index + 1}`, path, contentType });
    });
  }

  async saveScreenshot(session: string, page: Page, index: number): Promise<void> {
    await this.attachFileToAllure(session, 'screenshot', index, path =>
      page.screenshot({ path, fullPage: true, timeout: 3_000 }));
  }

  async stopTrace(session: string, context: BrowserContext, keep: boolean): Promise<void> {
    if (keep) {
      await this.attachFileToAllure(session, 'trace', 0, path => context.tracing.stop({ path }));
    } else {
      await this.collect('trace', () => context.tracing.stop());
    }
  }

  videoDirectory(session: string): string {
    return this.info.outputPath('pending-video-' + session);
  }

  async finalizeVideos(session: string, keep: boolean): Promise<void> {
    const dir = this.videoDirectory(session);
    try {
      if (!keep) return;
      await this.collect('videos', async () => {
        const files = await readdir(dir).catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return [];
          throw error;
        });
        for (const [index, file] of files.entries()) {
          if (file.endsWith('.webm')) {
            await this.attachFileToAllure(session, 'video', index, path => copyFile(join(dir, file), path));
          }
        }
      });
    } finally {
      await this.collect('video staging', () => rm(dir, { recursive: true, force: true }));
    }
  }

  async maskTextFiles(): Promise<void> {
    // Edit only Playwright's own copies, never the caller's source files.
    const context = this.info.outputPath('error-context.md');
    const copies = this.info.outputPath('attachments');
    for (const { path, contentType } of this.info.attachments) {
      if (!path || !contentType.startsWith('text/')) continue;
      if (path !== context && dirname(path) !== copies) continue;
      try {
        const text = this.mask.text(await readFile(path, 'utf8'));
        await writeFile(path, text);
      } catch {
        await rm(path, { force: true });
      }
    }
  }

  async attachLog(
    name: 'Test log' | 'Action log' | 'Browser log' | 'Network diagnostics' | 'Mailbox diagnostics' | 'Network before reload',
    lines: readonly string[],
  ): Promise<void> {
    await this.collect(name, () => this.info.attach(name, {
      body: lines.join('\n'), contentType: 'text/plain',
    }));
  }
}
