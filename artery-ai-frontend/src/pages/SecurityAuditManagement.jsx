import React, { useEffect, useState } from 'react';
import { History, LockKeyhole, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  getSecurityAudit,
  getSecuritySessions,
  getSecurityStatus,
  revokeOtherSecuritySessions,
  revokeSecuritySession,
} from '../services/api';

function Metric({ label, value, detail }) {
  return <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-2 text-lg font-bold text-slate-900">{value}</p>{detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}</div>;
}

export default function SecurityAuditManagement() {
  const [status, setStatus] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = async () => {
    setLoading(true);
    setError('');
    try {
      const [nextStatus, nextSessions, nextEvents] = await Promise.all([
        getSecurityStatus(),
        getSecuritySessions(),
        getSecurityAudit(100),
      ]);
      setStatus(nextStatus);
      setSessions(nextSessions);
      setEvents(nextEvents);
    } catch (requestError) {
      setError(requestError.message || 'Could not load security and audit information.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); }, []);

  const revokeOthers = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await revokeOtherSecuritySessions();
      setNotice(`${result.revoked} other session(s) revoked.`);
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Could not revoke other sessions.');
    } finally {
      setSaving(false);
    }
  };

  const revokeOne = async (sessionId) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await revokeSecuritySession(sessionId);
      setNotice('Session revoked.');
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Could not revoke the selected session.');
    } finally {
      setSaving(false);
    }
  };

  return <div className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs font-semibold uppercase tracking-wider text-sky-700">Account and hospital controls</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Security & Audit</h1><p className="mt-1 text-sm text-slate-500">Manage your sign-in sessions and review hospital-scoped security events.</p></div>
      <div className="flex gap-2"><button type="button" onClick={refresh} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"><RefreshCw size={16} className={loading ? 'animate-spin' : ''}/>Refresh</button><button type="button" onClick={revokeOthers} disabled={saving || loading || !sessions.some(session => session.active && !session.current)} className="rounded-lg bg-rose-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Sign out other sessions</button></div>
    </header>

    {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="Password storage" value={status?.passwordHash || (loading ? 'Loading…' : 'Unavailable')} detail="One-way PBKDF2-HMAC-SHA256 hashing"/>
      <Metric label="Token lifetime" value={status ? `${status.tokenLifetimeHours} hours` : (loading ? 'Loading…' : 'Unavailable')} detail={`${status?.activeSessions ?? '—'} active session(s)`}/>
      <Metric label="Audit trail" value={status?.auditTrail || (loading ? 'Loading…' : 'Unavailable')} detail={`Hospital: ${status?.hospitalId || '—'}`}/>
      <Metric label="Secret key" value={status ? status.secretKeyConfigured ? 'Configured' : 'Using local fallback' : (loading ? 'Loading…' : 'Unavailable')} detail="Set a unique secret in local .env"/>
    </section>

    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center gap-2 border-b border-slate-200 p-4"><LockKeyhole size={17} className="text-sky-700"/><div><h2 className="font-bold text-slate-900">Your sign-in sessions</h2><p className="mt-1 text-xs text-slate-500">Revoked sessions stop working immediately. Sign out ends the current session.</p></div></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Issued</th><th className="px-4 py-3">Expires</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{sessions.map(session => <tr key={session.id}><td className="px-4 py-3">{session.issuedAt ? new Date(session.issuedAt).toLocaleString() : '—'}{session.current && <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800">Current</span>}</td><td className="px-4 py-3">{session.expiresAt ? new Date(session.expiresAt).toLocaleString() : '—'}</td><td className="px-4 py-3"><span className={session.active ? 'text-emerald-700' : 'text-slate-500'}>{session.active ? 'Active' : 'Expired or revoked'}</span></td><td className="px-4 py-3">{session.active && !session.current ? <button type="button" disabled={saving} onClick={() => revokeOne(session.id)} className="rounded border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-700 disabled:opacity-50">Revoke</button> : '—'}</td></tr>)}{!sessions.length && <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">{loading ? 'Loading sessions…' : 'No sessions found.'}</td></tr>}</tbody></table></div>
    </section>

    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center gap-2 border-b border-slate-200 p-4"><History size={17} className="text-sky-700"/><div><h2 className="font-bold text-slate-900">Hospital audit events</h2><p className="mt-1 text-xs text-slate-500">The latest 100 events recorded for your hospital tenant.</p></div></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Time</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Record</th></tr></thead><tbody className="divide-y divide-slate-100">{events.map(event => <tr key={event.id}><td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">{event.timestamp ? new Date(event.timestamp).toLocaleString() : '—'}</td><td className="px-4 py-3">{event.actor}</td><td className="px-4 py-3">{event.action.replaceAll('_', ' ')}</td><td className="px-4 py-3 font-mono text-xs text-slate-600">{[event.entityType, event.entityId].filter(Boolean).join(' · ') || '—'}</td></tr>)}{!events.length && <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">{loading ? 'Loading audit events…' : 'No hospital events have been recorded.'}</td></tr>}</tbody></table></div>
    </section>

    <section className="rounded-xl border border-amber-200 bg-amber-50 p-5">
      <div className="flex items-center gap-2 text-amber-950"><ShieldCheck size={18}/><h2 className="font-bold">Deployment security boundaries</h2></div>
      <p className="mt-2 text-sm text-amber-900">This is local/demo hardening, not a compliance certification. {status?.https === 'configure_tls_reverse_proxy_for_remote_access' ? 'Remote access needs a TLS reverse proxy.' : ''} Persistent-volume encryption depends on the host. Do not expose this demo directly to the public internet or use it for real patient data without a security and clinical validation program.</p>
    </section>
  </div>;
}
