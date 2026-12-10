import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, FileText, MessageSquare, Video } from 'lucide-react';
import {
  createAppointment,
  getAppointments,
  getDoctors,
  getPatientReports,
  getReports,
  getStoredUser,
  sendPatientMessage,
} from '../services/api';

function defaultAppointmentTime() {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setMinutes(0, 0, 0);
  date.setHours(date.getHours() + 1);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function dateLabel(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function Telemedicine() {
  const user = getStoredUser();
  const isPatient = user?.role?.toLowerCase() === 'patient';
  const [doctors, setDoctors] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [reports, setReports] = useState([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [selectedReportId, setSelectedReportId] = useState('');
  const [scheduledAt, setScheduledAt] = useState(defaultAppointmentTime);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingAppointment, setSavingAppointment] = useState(false);
  const [sharingReport, setSharingReport] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const refresh = async () => {
    setError('');
    const [appointmentResult, directoryResult, reportResult] = await Promise.allSettled([
      getAppointments(),
      isPatient ? getDoctors() : Promise.resolve([]),
      isPatient ? getPatientReports() : getReports(),
    ]);
    const failures = [];
    if (appointmentResult.status === 'fulfilled') {
      const rows = appointmentResult.value || [];
      setAppointments(rows);
      if (!isPatient) setSelectedPatientId(current => rows.some(item => item.patientId === current) ? current : rows[0]?.patientId || '');
    } else failures.push(appointmentResult.reason?.message || 'Appointments could not be loaded.');
    if (directoryResult.status === 'fulfilled') {
      const rows = directoryResult.value || [];
      setDoctors(rows);
      if (isPatient) setSelectedDoctorId(current => rows.some(item => item.id === current) ? current : rows[0]?.id || '');
    } else failures.push(directoryResult.reason?.message || 'Doctor directory could not be loaded.');
    if (reportResult.status === 'fulfilled') setReports(reportResult.value || []);
    else failures.push(reportResult.reason?.message || 'Reports could not be loaded.');
    setError(failures.join(' '));
    setLoading(false);
  };

  useEffect(() => { refresh(); }, [isPatient]);

  const shareRecipientId = isPatient ? selectedDoctorId : selectedPatientId;
  const shareableReports = useMemo(() => isPatient
    ? reports
    : reports.filter(report => report.status === 'Approved' && report.patientAccountId === selectedPatientId),
  [isPatient, reports, selectedPatientId]);
  const selectedReport = shareableReports.find(report => report.id === selectedReportId);

  useEffect(() => {
    setSelectedReportId(current => shareableReports.some(report => report.id === current) ? current : shareableReports[0]?.id || '');
  }, [shareableReports]);

  const schedule = async event => {
    event.preventDefault();
    if (!isPatient || !selectedDoctorId || !scheduledAt) return;
    setSavingAppointment(true);
    setError('');
    setMessage('');
    try {
      const response = await createAppointment({
        doctorId: selectedDoctorId,
        scheduledAt: new Date(scheduledAt).toISOString(),
        reason: reason.trim() ? `Remote consultation: ${reason.trim()}` : 'Remote consultation request',
      });
      setMessage(response.message || 'Appointment request sent.');
      setReason('');
      await refresh();
    } catch (requestError) {
      setError(requestError.message || 'Appointment request could not be sent.');
    } finally {
      setSavingAppointment(false);
    }
  };

  const share = async event => {
    event.preventDefault();
    if (!shareRecipientId || !selectedReport) return;
    setSharingReport(true);
    setError('');
    setMessage('');
    try {
      const text = `Please review approved report ${selectedReport.id} for case ${selectedReport.caseId} with me during our consultation. This report reference was shared through the authenticated Artery Medical portal.`;
      await sendPatientMessage(shareRecipientId, text);
      setMessage(`Report ${selectedReport.id} was shared in the secure portal message thread.`);
    } catch (shareError) {
      setError(shareError.message || 'The report reference could not be shared.');
    } finally {
      setSharingReport(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="rounded-2xl bg-gradient-to-r from-slate-900 to-indigo-950 p-6 text-white">
        <div className="flex items-start gap-3">
          <Video className="mt-1 text-sky-300" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">Remote consultation workspace</p>
            <h1 className="mt-1 text-2xl font-bold">Telemedicine & Remote Consultation</h1>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-300">Request and track consultations, share approved report references through the authenticated message service, and arrange follow-up.</p>
          </div>
        </div>
      </header>

      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {message && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{message}</p>}

      {isPatient && <form onSubmit={schedule} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="font-bold text-slate-900">Request a remote follow-up</h2>
          <p className="mt-1 text-sm text-slate-600">Requests are sent to the selected doctor for confirmation.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Doctor
            <select required value={selectedDoctorId} onChange={event => setSelectedDoctorId(event.target.value)} disabled={loading || !doctors.length} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5">
              {!doctors.length && <option value="">{loading ? 'Loading doctors…' : 'No doctors available'}</option>}
              {doctors.map(doctor => <option key={doctor.id} value={doctor.id}>{doctor.name} · {doctor.specialty}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">Requested date and time
            <input required type="datetime-local" value={scheduledAt} onChange={event => setScheduledAt(event.target.value)} min={defaultAppointmentTime()} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" />
          </label>
        </div>
        <label className="block text-sm font-medium text-slate-700">Reason for follow-up
          <textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={500} rows={2} placeholder="Optional" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5" />
        </label>
        <button type="submit" disabled={savingAppointment || loading || !selectedDoctorId} className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-50">
          <CalendarDays size={16}/>{savingAppointment ? 'Sending request…' : 'Request consultation'}
        </button>
      </form>}

      {!isPatient && <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-bold text-slate-900">Patients with consultation access</h2>
        <p className="mt-1 text-sm text-slate-600">Report sharing is limited to patients connected to your appointments and to their approved reports.</p>
        <label className="mt-4 block max-w-2xl text-sm font-medium text-slate-700">Patient
          <select value={selectedPatientId} onChange={event => setSelectedPatientId(event.target.value)} disabled={loading || !appointments.length} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5">
            {!appointments.length && <option value="">{loading ? 'Loading appointments…' : 'No linked patient appointments'}</option>}
            {[...new Map(appointments.map(item => [item.patientId, item])).values()].map(item => <option key={item.patientId} value={item.patientId}>{item.patientName} · {item.patientEmail}</option>)}
          </select>
        </label>
      </section>}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2"><FileText size={18} className="text-sky-700"/><h2 className="font-bold text-slate-900">Share an approved report securely</h2></div>
        <p className="mt-1 text-sm text-slate-600">Only approved report references are sent through the in-app patient/doctor message service.</p>
        <form onSubmit={share} className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]">
          <label className="text-sm font-medium text-slate-700">Report
            <select value={selectedReportId} onChange={event => setSelectedReportId(event.target.value)} disabled={!shareableReports.length} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5">
              {!shareableReports.length && <option value="">No approved reports available to share</option>}
              {shareableReports.map(report => <option key={report.id} value={report.id}>{report.caseId} · {report.date || report.reportDate || 'Date unavailable'} · {report.id}</option>)}
            </select>
          </label>
          <button type="submit" disabled={sharingReport || !shareRecipientId || !selectedReport} className="self-end rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50">
            {sharingReport ? 'Sharing…' : 'Share in portal message'}
          </button>
        </form>
        {!isPatient && !shareableReports.length && selectedPatientId && <p className="mt-2 text-xs text-slate-500">No approved report is linked to this patient account.</p>}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-bold text-slate-900">{isPatient ? 'My consultation requests' : 'Consultation schedule'}</h2><p className="mt-1 text-sm text-slate-600">Appointment status and details come from your authenticated account.</p></div>
          <Link to="/appointments" className="inline-flex items-center gap-2 text-sm font-semibold text-sky-800 hover:underline"><CalendarDays size={15}/>Manage appointments</Link>
        </div>
        {loading ? <p className="mt-4 text-sm text-slate-500">Loading consultations…</p> : appointments.length
          ? <div className="mt-4 space-y-3">{appointments.map(item => <article key={item.id} className="rounded-lg border border-slate-200 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-semibold text-slate-900">{isPatient ? item.doctorName : item.patientName}</h3><p className="mt-1 text-xs text-slate-600">{dateLabel(item.scheduledAt)} · {item.status}</p><p className="mt-1 text-xs text-slate-500">{item.reason || 'No reason recorded'}</p></div><span className="font-mono text-[11px] text-slate-400">{item.id}</span></div>
            <Link to="/messages" className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-sky-800 hover:underline"><MessageSquare size={14}/>Open secure messages</Link>
          </article>)}</div>
          : <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No consultation appointments are available yet.</p>}
      </section>

      <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <h2 className="text-sm font-bold text-slate-800">Live video consultation setup</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">Appointment scheduling and secure portal messaging are available. Live video calling is not configured in this deployment; an approved telehealth provider and its secure connection/signaling configuration are required before a call can be started.</p>
        <p className="mt-2 text-xs text-slate-500">The clinician directory and contact details may contain seeded demonstration records. Confirm identity and availability directly before real clinical use.</p>
      </section>
    </div>
  );
}
