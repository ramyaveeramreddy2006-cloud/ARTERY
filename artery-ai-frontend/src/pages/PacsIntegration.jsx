import React, { useEffect, useState } from 'react';
import { Database, Download, ExternalLink, RefreshCw, Search } from 'lucide-react';
import { downloadPacsArchive, getPacsStatus, importPacsStudy, searchPacsStudies } from '../services/api';

function displayDate(value) {
  if (!value) return '—';
  if (/^\d{8}$/.test(value)) return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  return value;
}

export default function PacsIntegration() {
  const [status, setStatus] = useState(null);
  const [patientId, setPatientId] = useState('');
  const [studies, setStudies] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [importingUid, setImportingUid] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [importedCase, setImportedCase] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refreshStatus = async () => {
    setLoading(true);
    setError('');
    try {
      setStatus(await getPacsStatus());
    } catch (requestError) {
      setError(requestError.message || 'Could not load PACS configuration status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refreshStatus(); }, []);

  const search = async (event) => {
    event.preventDefault();
    setSearching(true);
    setError('');
    setNotice('');
    setImportedCase(null);
    try {
      const result = await searchPacsStudies(patientId.trim(), 50);
      setStudies(result.studies);
      setTotal(result.total);
      setNotice(`PACS responded successfully. ${result.total} study record(s) returned.`);
    } catch (requestError) {
      setError(requestError.message || 'PACS study search failed.');
      setStudies([]);
      setTotal(0);
    } finally {
      setSearching(false);
    }
  };

  const importStudy = async (study) => {
    setImportingUid(study.studyInstanceUID);
    setError('');
    setNotice('');
    try {
      const result = await importPacsStudy(study.studyInstanceUID);
      setImportedCase({ id: result.case.id, instanceCount: result.instanceCount });
      setNotice(result.message || 'Study import completed.');
    } catch (requestError) {
      setError(requestError.message || 'PACS study import failed.');
    } finally {
      setImportingUid('');
    }
  };

  const downloadArchive = async () => {
    if (!importedCase) return;
    setDownloading(true);
    setError('');
    try {
      const blob = await downloadPacsArchive(importedCase.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${importedCase.id}-dicom-study.zip`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      setError(requestError.message || 'Could not download the original DICOM archive.');
    } finally {
      setDownloading(false);
    }
  };

  return <div className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs font-semibold uppercase tracking-wider text-sky-700">DICOMweb QIDO-RS / WADO-RS</p><h1 className="mt-1 text-2xl font-bold text-slate-900">PACS & DICOM Integration</h1><p className="mt-1 text-sm text-slate-500">Search this hospital’s configured PACS and securely import original DICOM instances into its tenant-scoped case registry.</p></div>
      <button type="button" onClick={refreshStatus} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"><RefreshCw size={16} className={loading ? 'animate-spin' : ''}/>Refresh status</button>
    </header>

    {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

    <section className={`rounded-xl border p-5 ${status?.configured ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
      <div className="flex items-start gap-3">
        <Database size={20} className={status?.configured ? 'mt-0.5 text-emerald-700' : 'mt-0.5 text-amber-700'}/>
        <div className="min-w-0 flex-1">
          <h2 className={`font-bold ${status?.configured ? 'text-emerald-900' : 'text-amber-900'}`}>{loading ? 'Checking PACS configuration…' : status?.configured ? 'PACS endpoint configured' : 'PACS endpoint not configured'}</h2>
          <p className={`mt-1 text-sm ${status?.configured ? 'text-emerald-800' : 'text-amber-900'}`}>{status?.message || 'PACS connection status is unavailable.'}</p>
          {status?.configured && <p className="mt-2 break-all text-xs text-slate-700">Endpoint: {status.endpoint} · Auth: {status.authentication} · TLS: {status.tls ? 'enabled' : 'local HTTP only'}</p>}
          {status?.hospitalId && <p className="mt-1 font-mono text-xs text-slate-500">Hospital tenant: {status.hospitalId}</p>}
        </div>
      </div>
    </section>

    {!status?.configured && <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-bold text-slate-900">Configure this hospital’s PACS</h2>
      <p className="mt-1 text-sm text-slate-600">Add these variables to the local <code>.env</code> file. The PACS endpoint and authentication secrets stay on the backend; they are not returned to the browser.</p>
      <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-950 p-4 text-xs leading-6 text-slate-100">{`${status?.requiredEnvironmentPrefix || 'ARTERY_PACS_HOSPITAL_ID'}_BASE_URL=https://your-pacs.example/dicom-web\n${status?.requiredEnvironmentPrefix || 'ARTERY_PACS_HOSPITAL_ID'}_AUTH_TYPE=none\n# For basic auth: *_USERNAME and *_PASSWORD\n# For bearer auth: *_BEARER_TOKEN`}</pre>
      <p className="mt-2 text-xs text-slate-500">Use an HTTPS DICOMweb endpoint outside local development. Restart the API after changing `.env`. Real PACS connectivity cannot be verified until a reachable endpoint and valid credentials are configured.</p>
    </section>}

    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div><h2 className="font-bold text-slate-900">Search PACS studies</h2><p className="mt-1 text-sm text-slate-500">Search returns at most 50 studies. Filter by the PACS patient identifier when needed.</p></div>
      <form onSubmit={search} className="flex flex-wrap gap-2">
        <label className="min-w-[220px] flex-1 text-sm font-medium text-slate-700">Patient ID (optional)<input value={patientId} onChange={event => setPatientId(event.target.value)} maxLength={80} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="Enter the identifier used by your PACS"/></label>
        <button disabled={searching || !status?.configured} className="mt-auto inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"><Search size={16}/>{searching ? 'Searching…' : 'Search studies'}</button>
      </form>

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Study</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Modalities</th><th className="px-4 py-3">Series / instances</th><th className="px-4 py-3">Action</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {studies.map(study => <tr key={study.studyInstanceUID}>
              <td className="max-w-[280px] px-4 py-3"><p className="font-medium text-slate-800">{study.studyDescription || 'Study description unavailable'}</p><p className="mt-1 break-all font-mono text-[10px] text-slate-500">{study.studyInstanceUID}</p></td>
              <td className="px-4 py-3">{study.patientName || 'Name unavailable'}<p className="text-xs text-slate-500">{study.patientId || 'No patient ID'}</p></td>
              <td className="px-4 py-3">{displayDate(study.studyDate)}</td>
              <td className="px-4 py-3">{study.modalities?.join(', ') || '—'}</td>
              <td className="px-4 py-3">{study.seriesCount ?? '—'} / {study.instanceCount ?? '—'}</td>
              <td className="px-4 py-3"><button type="button" disabled={Boolean(importingUid)} onClick={() => importStudy(study)} className="whitespace-nowrap rounded-lg border border-sky-200 px-3 py-2 text-xs font-semibold text-sky-800 disabled:opacity-50">{importingUid === study.studyInstanceUID ? 'Importing…' : 'Import study'}</button></td>
            </tr>)}
            {!studies.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">{searching ? 'Searching the configured PACS…' : total ? 'No studies to display.' : 'No search results yet.'}</td></tr>}
          </tbody>
        </table>
      </div>
    </section>

    {importedCase && <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 p-5">
      <div><h2 className="font-bold text-sky-950">Study imported into case {importedCase.id}</h2><p className="mt-1 text-sm text-sky-900">{importedCase.instanceCount} original DICOM instance(s) archived. The primary instance is used for the case preview.</p></div>
      <div className="flex flex-wrap gap-2"><button type="button" disabled={downloading} onClick={downloadArchive} className="inline-flex items-center gap-2 rounded-lg border border-sky-300 bg-white px-3 py-2 text-sm font-semibold text-sky-900 disabled:opacity-50"><Download size={15}/>{downloading ? 'Preparing…' : 'Download DICOM archive'}</button><a href={`/cases/${encodeURIComponent(importedCase.id)}`} className="inline-flex items-center gap-2 rounded-lg bg-sky-800 px-3 py-2 text-sm font-semibold text-white">Open case<ExternalLink size={15}/></a></div>
    </section>}

    <p className="text-xs text-slate-500">Imported study and all returned instances remain associated with this hospital tenant. Import enforces limits of 100 series, 500 instances, 300 MiB per object, and 1 GiB per study. This does not certify PACS interoperability; verify with your PACS administrator.</p>
  </div>;
}
