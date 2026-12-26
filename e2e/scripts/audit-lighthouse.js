import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const BASE_URL = (process.env.AUDIT_BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
const RUNS = Math.max(1, Number.parseInt(process.env.AUDIT_RUNS || '3', 10) || 3);
const OUT_DIR = path.resolve(process.cwd(), 'e2e/test-results/lighthouse');
fs.mkdirSync(OUT_DIR, { recursive: true });

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function runLighthouseOnce({ url, form, outBase }) {
  return new Promise((resolve, reject) => {
    const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
    const args = [
      '--yes',
      'lighthouse',
      url,
      '--output=json',
      '--output=html',
      `--output-path=${outBase}`,
      '--quiet',
      '--chrome-flags=--headless=new --no-sandbox --disable-gpu',
      '--only-categories=performance,accessibility,best-practices,seo',
    ];
    if (form === 'desktop') args.push('--preset=desktop');

    const child = spawn(npxCmd, args, {
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    });

    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('close', (code) => {
      const jsonPath = `${outBase}.report.json`;
      if (code !== 0 || !fs.existsSync(jsonPath)) {
        return reject(
          new Error(`Lighthouse failed (${code}) for ${url} [${form}]: ${stderr.slice(-400)}`)
        );
      }
      return resolve(JSON.parse(fs.readFileSync(jsonPath, 'utf8')));
    });
  });
}

function summarize(lhr) {
  const c = lhr.categories;
  const a = lhr.audits;
  const requests = a['network-requests']?.details?.items || [];
  const transferBytes = requests.reduce((sum, item) => sum + (item.transferSize || 0), 0);

  return {
    perf: Math.round((c.performance?.score ?? 0) * 100),
    a11y: Math.round((c.accessibility?.score ?? 0) * 100),
    bp: Math.round((c['best-practices']?.score ?? 0) * 100),
    seo: Math.round((c.seo?.score ?? 0) * 100),
    ttfbMs: Math.round(a['server-response-time']?.numericValue ?? 0),
    fcpMs: Math.round(a['first-contentful-paint']?.numericValue ?? 0),
    lcpMs: Math.round(a['largest-contentful-paint']?.numericValue ?? 0),
    tbtMs: Math.round(a['total-blocking-time']?.numericValue ?? 0),
    cls: Number((a['cumulative-layout-shift']?.numericValue ?? 0).toFixed(4)),
    siMs: Math.round(a['speed-index']?.numericValue ?? 0),
    transferKB: Number((transferBytes / 1024).toFixed(1)),
    requestCount: requests.length,
  };
}

async function fetchSampleMovie() {
  const res = await fetch(`${BASE_URL}/api/v1/movies?nowShowing=true&pageSize=1`);
  if (!res.ok) throw new Error(`Failed to fetch sample movie: HTTP ${res.status}`);
  const body = await res.json();
  if (!body.data?.length) throw new Error('No now-showing movie found in database');
  return body.data[0];
}

async function main() {
  const movie = await fetchSampleMovie();
  const targets = [
    { key: 'home', url: `${BASE_URL}/`, forms: ['desktop', 'mobile'], runs: RUNS },
    {
      key: 'movie-csr',
      url: `${BASE_URL}/movies/${movie.id}`,
      forms: ['desktop', 'mobile'],
      runs: RUNS,
    },
    {
      key: 'movie-ssr',
      url: `${BASE_URL}/share/movies/${encodeURIComponent(movie.slug)}`,
      forms: ['desktop', 'mobile'],
      runs: RUNS,
    },
    { key: 'showtimes', url: `${BASE_URL}/showtimes`, forms: ['desktop', 'mobile'], runs: 1 },
    {
      key: 'booking-lookup',
      url: `${BASE_URL}/booking-lookup`,
      forms: ['desktop', 'mobile'],
      runs: 1,
    },
  ];

  const rows = [];
  for (const target of targets) {
    for (const form of target.forms) {
      const results = [];
      for (let i = 1; i <= target.runs; i += 1) {
        const outBase = path.join(OUT_DIR, `${target.key}-${form}-run${i}`);
        console.log(`[Lighthouse] ${target.key} (${form}) run ${i}/${target.runs}...`);
        const lhr = await runLighthouseOnce({ url: target.url, form, outBase });
        results.push(summarize(lhr));
      }

      rows.push({
        page: target.key,
        form,
        perf: Math.round(median(results.map((r) => r.perf))),
        a11y: Math.round(median(results.map((r) => r.a11y))),
        bp: Math.round(median(results.map((r) => r.bp))),
        seo: Math.round(median(results.map((r) => r.seo))),
        ttfbMs: Math.round(median(results.map((r) => r.ttfbMs))),
        fcpMs: Math.round(median(results.map((r) => r.fcpMs))),
        lcpMs: Math.round(median(results.map((r) => r.lcpMs))),
        tbtMs: Math.round(median(results.map((r) => r.tbtMs))),
        cls: Number(median(results.map((r) => r.cls)).toFixed(4)),
        transferKB: Number(median(results.map((r) => r.transferKB)).toFixed(1)),
        requests: Math.round(median(results.map((r) => r.requestCount))),
      });
    }
  }

  fs.writeFileSync(path.join(OUT_DIR, 'summary.json'), JSON.stringify(rows, null, 2));
  console.table(rows);
  console.log(`Saved Lighthouse reports to ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
