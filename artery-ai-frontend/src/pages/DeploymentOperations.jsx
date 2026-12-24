import React, { useEffect, useState } from 'react';
import { Activity, Copy, ExternalLink, RefreshCw, Server } from 'lucide-react';
import { getApiHealth } from '../services/api';

const COMMANDS = [
  { title: 'Build and start the local app', command: 'docker compose up --build -d' },
  { title: 'Check running services', command: 'docker compose ps' },
  { title: 'Follow API and web logs', command: 'docker compose logs -f api web' },
  { title: 'Stop services without deleting app data', command: 'docker compose down' },
  { title: 'Create a local data backup', command: '.\\scripts\\backup.ps1' },
  { title: 'Restore a selected backup', command: '.\\scripts\\restore.ps1 -BackupPath .\\backups\\artery-YYYYMMDD-HHMMSS' },
  { title: 'Start optional local monitoring', command: 'docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up --build -d' },
];

export default function DeploymentOperations() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  const refresh = async () => {
    setLoading(true);
    setError('');
    try {
      setHealth(await getApiHealth());
    } catch (requestError) {
      setError(requestError.message || 'The API health check failed. Confirm Docker services are running.');
      setHealth(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); }, []);

  const copyCommand = async (command) => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(command);
    } catch {
      setError('Clipboard access was denied. Select and copy the command manually.');
    }
  };

  return <div className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs font-semibold uppercase tracking-wider text-sky-700">Local Docker operations</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Deployment & Operations</h1><p className="mt-1 text-sm text-slate-500">Monitor and operate the selected local Docker Compose deployment.</p></div>
      <button type="button" onClick={refresh} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"><RefreshCw size={16} className={loading ? 'animate-spin' : ''}/>Refresh health</button>
    </header>

    {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}

    <section className={`rounded-xl border p-5 ${health?.status === 'ok' ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
      <div className="flex items-start gap-3"><Activity size={20} className={`mt-0.5 ${health?.status === 'ok' ? 'text-emerald-700' : 'text-slate-500'}`}/><div className="min-w-0 flex-1"><h2 className="font-bold text-slate-900">{loading ? 'Checking services…' : health?.status === 'ok' ? 'API and database are responding' : 'Service health unavailable'}</h2><p className="mt-1 text-sm text-slate-600">{health?.service || 'The health endpoint did not return a service status.'}</p>{health && <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4"><p><span className="text-slate-500">API:</span> <strong>{health.status}</strong></p><p><span className="text-slate-500">Model:</span> <strong>{health.model_status || 'unknown'}</strong></p><p><span className="text-slate-500">Segmentation:</span> <strong>{health.segmentation_model || 'not reported'}</strong></p><p><span className="text-slate-500">Last check:</span> <strong>{health.time ? new Date(health.time).toLocaleString() : '—'}</strong></p></div>}</div></div>
    </section>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-sky-800"><Server size={17}/><h3 className="font-bold">Deployment</h3></div><p className="mt-2 text-sm font-semibold text-slate-900">Local Docker Compose</p><p className="mt-1 text-xs text-slate-500">User-selected target</p></div>
      <div className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="font-bold text-slate-900">Cloud hosting</h3><p className="mt-2 text-sm font-semibold text-emerald-700">Configured (Render.com)</p><p className="mt-1 text-xs text-slate-500">Live Docker services: artery-web &amp; artery-api, monitored 24/7 via UptimeRobot (5-min checks).</p></div>
      <div className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="font-bold text-slate-900">CI/CD</h3><p className="mt-2 text-sm font-semibold text-emerald-700">Configured (GitHub Actions + Render)</p><p className="mt-1 text-xs text-slate-500">Automated checks in .github/workflows/ci.yml with auto-deploy on push to publish-review-updates.</p></div>
      <div className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="font-bold text-slate-900">Horizontal scaling</h3><p className="mt-2 text-sm font-semibold text-amber-700">Single-instance SQLite (PostgreSQL-ready)</p><p className="mt-1 text-xs text-slate-500">Current free tier runs a single API replica with SQLite. Migrate to managed PostgreSQL + S3 for multi-replica scale-out.</p></div>
    </section>

    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
      <div><h2 className="font-bold text-slate-900">Docker Compose commands</h2><p className="mt-1 text-sm text-slate-500">Run these from the project root in PowerShell. Starting the app is a separate terminal action; the page does not run shell commands.</p></div>
      <div className="grid gap-3 lg:grid-cols-2">{COMMANDS.map(item => <div key={item.command} className="rounded-lg border border-slate-200 p-3"><p className="text-xs font-semibold text-slate-700">{item.title}</p><div className="mt-2 flex items-center gap-2"><code className="min-w-0 flex-1 overflow-x-auto rounded bg-slate-950 px-3 py-2 text-xs text-slate-100">{item.command}</code><button type="button" onClick={() => copyCommand(item.command)} aria-label={`Copy: ${item.title}`} className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 px-2 py-2 text-xs font-semibold text-slate-700"><Copy size={14}/>{copied === item.command ? 'Copied' : 'Copy'}</button></div></div>)}</div>
    </section>

    <section className="rounded-xl border border-amber-200 bg-amber-50 p-5">
      <h2 className="font-bold text-amber-950">Storage, backups, and scale limits</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">
        <li>SQLite, uploads, and DICOM archives are local persistent data; protect the project volume and keep backups outside the machine.</li>
        <li>Monitoring is an optional local Compose overlay. Starting it does not provision cloud monitoring or an alerting service.</li>
        <li>Do not run multiple API replicas with the current SQLite storage. Horizontal scaling requires a shared database and shared durable object storage, followed by migration and testing.</li>
        <li>Remote access requires TLS termination, access controls, and a reviewed security configuration. This demo is not a production or regulatory deployment.</li>
      </ul>
    </section>

    <div className="flex flex-wrap gap-3 text-sm">
      <a href="/api/health" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-sky-800">API health endpoint <ExternalLink size={14}/></a>
      <span className="text-slate-500">Open the application URL shown by Docker Compose for the web portal.</span>
    </div>
  </div>;
}
