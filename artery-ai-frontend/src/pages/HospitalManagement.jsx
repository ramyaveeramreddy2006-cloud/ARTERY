import React, { useEffect, useState } from 'react';
import { Building2, Copy, Plus, RefreshCw, ShieldCheck, UserPlus } from 'lucide-react';
import {
  createEnterpriseHospital,
  createHospitalInvite,
  getEnterpriseAccess,
  getEnterpriseHospitals,
  getHospitalInvites,
  getHospitalMembers,
  revokeHospitalInvite,
} from '../services/api';

const INVITABLE_ROLES = ['Patient', 'Doctor', 'Radiologist / Clinician', 'Medical Researcher', 'Data Scientist / ML Engineer'];

export default function HospitalManagement() {
  const [access, setAccess] = useState(null);
  const [hospitals, setHospitals] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [members, setMembers] = useState([]);
  const [invites, setInvites] = useState([]);
  const [newHospital, setNewHospital] = useState({ name: '', address: '' });
  const [invite, setInvite] = useState({ role: 'Doctor', expiresInDays: 7 });
  const [oneTimeCode, setOneTimeCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadHospitals = async () => {
    const result = await getEnterpriseHospitals();
    setHospitals(result);
    setSelectedId(current => current || result[0]?.id || '');
    return result;
  };

  const loadHospitalDetails = async (hospitalId) => {
    if (!hospitalId) {
      setMembers([]);
      setInvites([]);
      return;
    }
    const [memberRows, inviteRows] = await Promise.all([
      getHospitalMembers(hospitalId),
      getHospitalInvites(hospitalId),
    ]);
    setMembers(memberRows);
    setInvites(inviteRows);
  };

  const refresh = async () => {
    setLoading(true);
    setError('');
    try {
      const currentAccess = await getEnterpriseAccess();
      setAccess(currentAccess);
      if (currentAccess.canManageHospitals) {
        const result = await loadHospitals();
        const hospitalId = selectedId || currentAccess.hospitalId || result[0]?.id || '';
        if (hospitalId) await loadHospitalDetails(hospitalId);
      }
    } catch (requestError) {
      setError(requestError.message || 'Could not load hospital management data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); }, []);

  useEffect(() => {
    if (!selectedId || !access?.canManageHospitals) return;
    loadHospitalDetails(selectedId).catch(requestError => {
      setError(requestError.message || 'Could not load hospital members and invitations.');
    });
  }, [selectedId, access?.canManageHospitals]);

  const submitHospital = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const created = await createEnterpriseHospital(newHospital);
      setNewHospital({ name: '', address: '' });
      await loadHospitals();
      setSelectedId(created.id);
      setNotice(`Hospital "${created.name}" was created. Create an invitation to add its members.`);
    } catch (requestError) {
      setError(requestError.message || 'Could not create the hospital.');
    } finally {
      setSaving(false);
    }
  };

  const submitInvite = async (event) => {
    event.preventDefault();
    if (!selectedId) return;
    setSaving(true);
    setError('');
    setNotice('');
    setOneTimeCode('');
    try {
      const created = await createHospitalInvite(selectedId, {
        role: invite.role,
        expiresInDays: Number(invite.expiresInDays),
      });
      setOneTimeCode(created.inviteCode);
      setCopied(false);
      setNotice(`One-time ${created.role} invitation created. Copy and share the code through your approved secure channel.`);
      await loadHospitalDetails(selectedId);
    } catch (requestError) {
      setError(requestError.message || 'Could not create the invitation.');
    } finally {
      setSaving(false);
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(oneTimeCode);
      setCopied(true);
    } catch {
      setError('Clipboard access was denied. Select and copy the displayed invitation code manually.');
    }
  };

  const revokeInvite = async (inviteId) => {
    setError('');
    setNotice('');
    try {
      await revokeHospitalInvite(inviteId);
      await loadHospitalDetails(selectedId);
      setNotice('Invitation revoked.');
    } catch (requestError) {
      setError(requestError.message || 'Could not revoke the invitation.');
    }
  };

  if (loading && !access) {
    return <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Loading hospital access…</p>;
  }

  if (access && !access.canManageHospitals) {
    return <section className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-5">
      <div className="flex items-center gap-2 text-amber-900"><ShieldCheck size={19}/><h1 className="text-lg font-bold">Enterprise administrator access required</h1></div>
      <p className="text-sm text-amber-900">To enable hospital management locally, add the administrator account email to <code>ARTERY_ENTERPRISE_ADMIN_EMAILS</code> in your local <code>.env</code>, then restart the API container. Do not share administrator credentials or invitation codes in chat.</p>
    </section>;
  }

  return <div className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs font-semibold uppercase tracking-wider text-sky-700">Tenant administration</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Hospital Management</h1><p className="mt-1 text-sm text-slate-500">Hospitals are isolated tenants. Members and one-time invitations are scoped to the selected hospital.</p></div>
      <button type="button" onClick={refresh} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"><RefreshCw size={16} className={loading ? 'animate-spin' : ''}/>Refresh</button>
    </header>

    {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

    <section className="grid gap-5 lg:grid-cols-2">
      <form onSubmit={submitHospital} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2"><Building2 size={18} className="text-sky-700"/><h2 className="font-bold text-slate-900">Create hospital tenant</h2></div>
        <label className="block text-sm font-medium text-slate-700">Hospital name<input required minLength={2} maxLength={160} value={newHospital.name} onChange={event => setNewHospital({ ...newHospital, name: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"/></label>
        <label className="block text-sm font-medium text-slate-700">Address (optional)<input maxLength={400} value={newHospital.address} onChange={event => setNewHospital({ ...newHospital, address: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"/></label>
        <button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus size={16}/>Create hospital</button>
      </form>

      <form onSubmit={submitInvite} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2"><UserPlus size={18} className="text-sky-700"/><h2 className="font-bold text-slate-900">Invite a hospital member</h2></div>
        <label className="block text-sm font-medium text-slate-700">Hospital<select required value={selectedId} onChange={event => { setSelectedId(event.target.value); setOneTimeCode(''); }} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2">{hospitals.map(hospital => <option key={hospital.id} value={hospital.id}>{hospital.name} · {hospital.id}</option>)}</select></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700">Assigned role<select value={invite.role} onChange={event => setInvite({ ...invite, role: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2">{INVITABLE_ROLES.map(role => <option key={role}>{role}</option>)}</select></label>
          <label className="block text-sm font-medium text-slate-700">Expires in<select value={invite.expiresInDays} onChange={event => setInvite({ ...invite, expiresInDays: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2">{[1, 3, 7, 14, 30].map(days => <option key={days} value={days}>{days} days</option>)}</select></label>
        </div>
        <button disabled={saving || !selectedId} className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><UserPlus size={16}/>Create one-time invitation</button>
        {oneTimeCode && <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
          <p className="text-xs font-semibold text-amber-900">Copy now — this code is shown only once</p>
          <div className="mt-2 flex gap-2"><input readOnly value={oneTimeCode} className="min-w-0 flex-1 rounded border border-amber-300 bg-white px-2 py-2 font-mono text-xs"/><button type="button" onClick={copyCode} className="inline-flex items-center gap-1 rounded bg-amber-800 px-3 text-xs font-semibold text-white"><Copy size={14}/>{copied ? 'Copied' : 'Copy'}</button></div>
        </div>}
      </form>
    </section>

    {hospitals.length === 0 ? <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">No hospitals are available yet.</p> : <section className="grid gap-5 lg:grid-cols-2">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-4"><h2 className="font-bold text-slate-900">Hospital directory</h2><p className="mt-1 text-xs text-slate-500">Counts are limited to each hospital tenant.</p></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Hospital</th><th className="px-4 py-3">Members</th><th className="px-4 py-3">Patients</th><th className="px-4 py-3">Cases</th></tr></thead><tbody className="divide-y divide-slate-100">{hospitals.map(hospital => <tr key={hospital.id} className={selectedId === hospital.id ? 'bg-sky-50' : ''}><td className="px-4 py-3"><button type="button" onClick={() => setSelectedId(hospital.id)} className="text-left font-semibold text-sky-800">{hospital.name}</button><p className="font-mono text-xs text-slate-500">{hospital.id}</p></td><td className="px-4 py-3">{hospital.users}</td><td className="px-4 py-3">{hospital.patients}</td><td className="px-4 py-3">{hospital.cases}</td></tr>)}</tbody></table></div>
      </div>
      <div className="space-y-5">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 p-4"><h2 className="font-bold text-slate-900">Members</h2><p className="mt-1 text-xs text-slate-500">Showing at most 500 member records.</p></div>
          <div className="max-h-64 overflow-auto"><table className="w-full min-w-[480px] text-left text-sm"><thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Name / email</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Department</th></tr></thead><tbody className="divide-y divide-slate-100">{members.map(member => <tr key={member.id}><td className="px-4 py-3"><p className="font-medium text-slate-800">{member.name}</p><p className="text-xs text-slate-500">{member.email}</p></td><td className="px-4 py-3">{member.role}</td><td className="px-4 py-3">{member.department || '—'}</td></tr>)}{!members.length && <tr><td colSpan={3} className="px-4 py-6 text-center text-slate-500">No members in this hospital yet.</td></tr>}</tbody></table></div>
        </section>
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 p-4"><h2 className="font-bold text-slate-900">Invitations</h2><p className="mt-1 text-xs text-slate-500">Invitation codes are never stored in recoverable form.</p></div>
          <div className="divide-y divide-slate-100">{invites.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><div><p className="text-sm font-semibold text-slate-800">{item.role} <span className="font-normal text-slate-500">· {item.id}</span></p><p className="text-xs text-slate-500">{item.usedAt ? `Used ${new Date(item.usedAt).toLocaleString()}` : item.revoked ? 'Revoked' : `Expires ${new Date(item.expiresAt).toLocaleString()}`}</p></div>{!item.usedAt && !item.revoked && <button type="button" onClick={() => revokeInvite(item.id)} className="rounded border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-700">Revoke</button>}</div>)}{!invites.length && <p className="px-4 py-6 text-center text-sm text-slate-500">No invitations found.</p>}</div>
        </section>
      </div>
    </section>}
  </div>;
}
