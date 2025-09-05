const { chromium } = require('playwright');
const logger = require('../config/logger');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const MAX_BROWSERS = 10;
const MAX_PAGES_PER_BROWSER = 5;
const MAX_RETRIES = 5;
const BASE_DELAY = 500;

class BrowserPool {
  constructor() {
    this.pool = [];
  }

  async getBrowser(retryCount = 0) {
    logger.info('[Pdf Service] : 🔍 Searching for an available browser...');
    let browserEntry = this.pool.find((b) => b.activePages < MAX_PAGES_PER_BROWSER);

    if (!browserEntry) {
      if (this.pool.length < MAX_BROWSERS) {
        browserEntry = await this.createBrowserInstance();
      } else {
        if (retryCount >= MAX_RETRIES) {
          throw new Error('[Pdf Service] : 🚨 Maximum retries reached waiting for browser');
        }
        const delay = Math.pow(2, retryCount) * BASE_DELAY;
        logger.warn(`[Pdf Service] : 🚦 All browsers busy, retrying in ${delay / 1000}s...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        return this.getBrowser(retryCount + 1);
      }
    }

    browserEntry.activePages++;
    return browserEntry;
  }

  async createBrowserInstance() {
    logger.info('[Pdf Service] : 🚀 Creating new Chromium instance...');
    const browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--disable-remote-fonts=false', '--enable-remote-fonts'],
    });

    const browserEntry = {
      browser,
      activePages: 0,
      context: await browser.newContext({
        viewport: { width: 1024, height: 768 },
        userAgent: 'PDF Generator Bot',
      }),
    };

    browser.on('disconnected', () => {
      logger.warn('[Pdf Service] : ⚠️ Browser disconnected, removing from pool');
      this.pool = this.pool.filter((b) => b.browser !== browser);
    });

    this.pool.push(browserEntry);
    return browserEntry;
  }

  async releaseBrowser(browserEntry) {
    browserEntry.activePages--;
    if (browserEntry.activePages === 0 && this.pool.length > 1) {
      try {
        await browserEntry.context.close();
        await browserEntry.browser.close();
        this.pool = this.pool.filter((b) => b.browser !== browserEntry.browser);
        logger.info('[Pdf Service] : ✅ Unused browser closed and removed from pool');
      } catch (err) {
        logger.error('[Pdf Service] : ⚠️ Error closing browser:', err);
      }
    }
  }
}
const browserPool = new BrowserPool();

if (!isMainThread) {
  (async () => {
    const { html } = workerData;
    let browserEntry = null;
    let page = null;
    const startTime = Date.now();

    try {
      logger.info('[Pdf Service] : 🛠️ Worker thread started for PDF generation');
      browserEntry = await browserPool.getBrowser();
      page = await browserEntry.context.newPage();

      logger.info('[Pdf Service] : ✅ Loading content into page...');
      await page.setContent(html, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });
      await page.evaluateHandle('document.fonts.ready');

      logger.info('[Pdf Service] : 📄 Generating PDF...');
      const pdfBuffer = await page.pdf({
        format: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
        landscape: true,
        margin: { top: 0, right: 0, bottom: 0, left: 0 },
      });

      logger.info(`[Pdf Service] : ✅ PDF generated in ${(Date.now() - startTime) / 1000}s`);
      parentPort.postMessage(pdfBuffer);
    } catch (error) {
      logger.error('[Pdf Service] : ❌ PDF generation failed:', error);
      parentPort.postMessage({ error: error.message });
    } finally {
      if (page) {
        await page.close().catch((err) => logger.error('[Pdf Service] : ⚠️ Error closing page:', err));
      }
      if (browserEntry) {
        await browserPool.releaseBrowser(browserEntry);
      }
    }
  })();
} else {
  const PdfConverter = async (html) => {
    return new Promise((resolve, reject) => {
      logger.info('[Pdf Service] : 🆕 Spawning a worker thread for PDF generation...');
      const worker = new Worker(__filename, { workerData: { html } });
      worker.on('message', (msg) => {
        if (msg && msg.error) {
          reject(new Error(`[Pdf Service] : Worker Error: ${msg.error}`));
        } else {
          logger.info('[Pdf Service] : ✅ PDF generated successfully by worker.');
          resolve(msg);
        }
      });
      worker.on('error', reject);
      worker.on('exit', (code) => {
        if (code !== 0) reject(new Error(`[Pdf Service] : Worker stopped with exit code ${code}`));
      });
    });
  };
  module.exports = PdfConverter;
}

const cleanup = async (signal) => {
  logger.info(`[Pdf Service] : 🛑 Received ${signal}, cleaning up...`);
  await Promise.all(
    browserPool.pool.map(async (b) => {
      try {
        await b.browser.close();
        logger.info('[Pdf Service] : ✅ Browser closed successfully during cleanup.');
      } catch (err) {
        logger.error('[Pdf Service] : ⚠️ Failed to close browser during cleanup:', err);
      }
    })
  );
  process.exit(0);
};

process.on('SIGINT', async () => {
  await cleanup('SIGINT');
  process.exit(0);
});
process.on('SIGTERM', async () => {
  await cleanup('SIGTERM');
  process.exit(0);
});
process.on('uncaughtException', async (error) => {
  logger.error('[Pdf Service] : ❌ Uncaught exception:', error);
  await cleanup('uncaughtException');
  process.exit(1);
});
