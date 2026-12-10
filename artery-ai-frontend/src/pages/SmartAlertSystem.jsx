import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bell, CalendarClock, CheckCheck, FileCheck2, ScanLine, Settings2 } from 'lucide-react';
import {
  getAppointments,
  getEmailAlertStatus,
  getNotifications,
  getStoredUser,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../services/api';

const SYSTEM_ISSUE_TYPES = new Set(['processing_failed', 'quality_issue', 'low_confidence', 'system_failure', 'system_error', 'pipeline_error']);
const SCAN_TYPES = new Set(['case_uploaded', 'upload_completed', 'scan_uploaded']);
const REPORT_TYPES = new Set(['report_approved', 'reports_ready', 'analysis_completed']);
const APPOINTMENT_TYPES = new Set(['appointment_request', 'appointment_update', 'appointment_reminder']);

function categoryOf(notification) {
  if (SYSTEM_ISSUE_TYPES.has(notification.type)) return 'system';
  if (SCAN_TYPES.has(notification.type)) return 'scans';
  if (REPORT_TYPES.has(notification.type)) return 'reports';
  if (APPOINTMENT_TYPES.has(notification.type)) return 'appointments';
  return 'other';
}

function alertTarget(notification, isPatient) {
  if (notification.caseId && isPatient && notification.type === 'report_approved') return '/patient-medical-reports';
  if (notification.caseId && ['case_uploaded', 'upload_completed', 'scan_uploaded'].includes(notification.type)) return `/cases/${encodeURIComponent(notification.caseId)}`;
  if (notification.caseId) return `/viewer/${encodeURIComponent(notification.caseId)}`;
  if (categoryOf(notification) === 'appointments') return '/appointments';
  if (categoryOf(notification) === 'system') return '/activity-logs';
  return isPatient ? '/patient-medical-reports' : '/reports';
}

export default function SmartAlertSystem() {
  const isPatient = getStoredUser()?.role?.toLowerCase() === 'patient';
  const [notifications, setNotifications] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [emailStatus, setEmailStatus] = useState(null);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const refresh = async () => {
    setError('');
    const [notificationResult, appointmentResult, emailResult] = await Promise.allSettled([
      getNotifications(),
      getAppointments(),
      getEmailAlertStatus(),
    ]);
    const failures = [];
    if (notificationResult.status === 'fulfilled') setNotifications(notificationResult.value || []);
    else failures.push(notificationResult.reason?.message || 'Alerts could not be loaded.');
    if (appointmentResult.status === 'fulfilled') setAppointments(appointmentResult.value || []);
    else failures.push(appointmentResult.reason?.message || 'Appointment reminders could not be loaded.');
    if (emailResult.status === 'fulfilled') setEmailStatus(emailResult.value);
    else failures.push(emailResult.reason?.message || 'Alert delivery status could not be loaded.');
    setError(failures.join(' '));
    setLoading(false);
  };

  useEffect(() => { refresh(); }, []);

  const unreadCount = notifications.filter(item => !item.read).length;
  const upcomingReminders = useMemo(() => {
    const now = Date.now();
    const nextDay = now + 24 * 60 * 60 * 1000;
    return appointments.filter(item => {
      const time = new Date(item.scheduledAt).getTime();
      return Number.isFinite(time) && time >= now && time <= nextDay && ['Pending', 'Confirmed'].includes(item.status);
    }).sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
  }, [appointments]);
  const filtered = filter === 'all' ? notifications : notifications.filter(item => categoryOf(item) === filter);
  const counts = {
    scans: notifications.filter(item => categoryOf(item) === 'scans').length,
    reports: notifications.filter(item => categoryOf(item) === 'reports').length,
    appointments: notifications.filter(item => categoryOf(item) === 'appointments').length + upcomingReminders.length,
    system: notifications.filter(item => categoryOf(item) === 'system').length,
  };

  const markRead = async id => {
    setBusy(id);
    setError('');
    try { setNotifications(await markNotificationAsRead(id)); }
    catch (requestError) { setError(requestError.message || 'Alert could not be marked as read.'); }
    finally { setBusy(''); }
  };

  const markAllRead = async () => {
    setBusy('all');
    setError('');
    try { setNotifications(await markAllNotificationsAsRead()); }
    catch (requestError) { setError(requestError.message || 'Alerts could not be marked as read.'); }
    finally { setBusy(''); }
  };

  const tabs = [
    ['all', 'All alerts', notifications.length],
    ['scans', 'New scans', counts.scans],
    ['reports', 'Approved reports', counts.reports],
    ['appointments', 'Appointments', counts.appointments],
    ['system', 'System issues', counts.system],
  ];

  return (
    <div className="space-y-5">
      <header className="rounded-2xl bg-gradient-to-r from-slate-900 to-indigo-950 p-6 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Bell className="mt-1 text-sky-300" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">Portal alert center</p>
              <h1 className="mt-1 text-2xl font-bold">Smart Notifications & Alerts</h1>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-300">Review scan, report, appointment, and system alerts returned by the authenticated application.</p>
            </div>
          </div>
          <span className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold">{unreadCount} unread</span>
        </div>
      </header>

      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          [ScanLine, 'New scan alerts', counts.scans],
          [FileCheck2, 'Report alerts', counts.reports],
          [CalendarClock, 'Appointment reminders', counts.appointments],
          [AlertTriangle, 'System issues', counts.system],
        ].map(([Icon, label, value]) => <article key={label} className="rounded-xl border border-slate-200 bg-white p-4"><Icon size={18} className="text-sky-700"/><p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold text-slate-900">{loading ? '—' : value}</p></article>)}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-bold text-slate-900">Upcoming appointment reminders</h2><p className="mt-1 text-sm text-slate-600">Appointments scheduled within the next 24 hours are shown from your account schedule.</p></div>
          <Link to="/appointments" className="text-sm font-semibold text-sky-800 hover:underline">Open appointments</Link>
        </div>
        {upcomingReminders.length
          ? <ul className="mt-3 space-y-2">{upcomingReminders.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sky-50 p-3 text-sm"><span><strong>{new Date(item.scheduledAt).toLocaleString()}</strong> · {isPatient ? item.doctorName : item.patientName} · {item.status}</span><Link to="/appointments" className="text-xs font-semibold text-sky-800 hover:underline">View details</Link></li>)}</ul>
          : <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">No pending or confirmed appointments are due in the next 24 hours.</p>}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-bold text-slate-900">Notification feed</h2><p className="mt-1 text-sm text-slate-600">Alerts can be opened or marked read; system issues appear only when provided by the backend.</p></div>
          <button type="button" onClick={markAllRead} disabled={!unreadCount || busy !== ''} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><CheckCheck size={15}/>{busy === 'all' ? 'Updating…' : 'Mark all read'}</button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-b border-slate-100 pb-3">
          {tabs.map(([id, label, count]) => <button key={id} type="button" onClick={() => setFilter(id)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${filter === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{label} ({count})</button>)}
        </div>
        {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading alerts…</p> : filtered.length
          ? <ul className="mt-3 space-y-2">{filtered.map(item => {
            const category = categoryOf(item);
            return <li key={item.id} className={`rounded-lg border p-3 ${item.read ? 'border-slate-100 bg-white' : 'border-sky-200 bg-sky-50'}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-slate-900">{item.title}</h3><span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-500">{category === 'other' ? item.type : category}</span>{!item.read && <span className="h-2 w-2 rounded-full bg-sky-600" aria-label="Unread"/>}</div>
                  <p className="mt-1 text-sm leading-5 text-slate-600">{item.message}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{item.timestamp ? new Date(item.timestamp).toLocaleString() : 'Time not recorded'}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Link to={alertTarget(item, isPatient)} className="text-xs font-semibold text-sky-800 hover:underline">Open</Link>
                  {!item.read && <button type="button" onClick={() => markRead(item.id)} disabled={busy !== ''} className="text-xs font-semibold text-slate-600 hover:underline">{busy === item.id ? 'Saving…' : 'Mark read'}</button>}
                </div>
              </div>
            </li>;
          })}</ul>
          : <p className="mt-4 rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-600">No alerts match this filter.</p>}
      </section>

      <section className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <Settings2 size={18} className="mt-0.5 shrink-0 text-slate-500"/>
        <div className="text-sm text-slate-700">
          <p><strong>Email delivery:</strong> {emailStatus?.configured ? 'configured' : 'not configured'}.</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">{emailStatus?.message || 'In-app alert status is available when the backend responds.'} Appointment reminders shown here are computed from the current schedule; push/SMS delivery requires separate provider configuration.</p>
        </div>
      </section>
    </div>
  );
}
