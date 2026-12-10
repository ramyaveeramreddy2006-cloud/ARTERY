import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, CalendarDays, FileText, History, ScanLine } from 'lucide-react';
import { getAppointments, getCases, getPatientReports, getReports, getStoredUser } from '../services/api';

function dateLabel(value) {
  if (!value) return 'Date not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function reportNumber(report, camelKey, snakeKey, suffix = '') {
  const value = report?.[camelKey] ?? report?.[snakeKey];
  return value == null ? 'Not recorded' : `${value}${suffix}`;
}

export default function PatientHealthTimeline() {
  const user = getStoredUser();
  const isPatient = user?.role?.toLowerCase() === 'patient';
  const [reports, setReports] = useState([]);
  const [cases, setCases] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [firstReportId, setFirstReportId] = useState('');
  const [secondReportId, setSecondReportId] = useState('');
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState([]);

  useEffect(() => {
    let active = true;
    const reportRequest = isPatient ? getPatientReports() : getReports();
    const caseRequest = isPatient ? Promise.resolve({ cases: [] }) : getCases();
    Promise.allSettled([reportRequest, caseRequest, getAppointments()]).then(([reportResult, caseResult, appointmentResult]) => {
      if (!active) return;
      const failures = [];
      if (reportResult.status === 'fulfilled') {
        const rows = reportResult.value || [];
        setReports(rows);
        setSelectedPatientId(current => current || rows[0]?.patientId || '');
      } else failures.push(reportResult.reason?.message || 'Report history could not be loaded.');
      if (caseResult.status === 'fulfilled') {
        const rows = caseResult.value?.cases || [];
        setCases(rows);
        setSelectedPatientId(current => current || rows[0]?.patientId || '');
      } else failures.push(caseResult.reason?.message || 'Case history could not be loaded.');
      if (appointmentResult.status === 'fulfilled') setAppointments(appointmentResult.value || []);
      else failures.push(appointmentResult.reason?.message || 'Appointments could not be loaded.');
      setErrors(failures);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isPatient]);

  const patientIds = useMemo(() => [...new Set([
    ...cases.map(item => item.patientId),
    ...reports.map(item => item.patientId),
  ].filter(Boolean))], [cases, reports]);
  const activePatientId = isPatient ? reports[0]?.patientId || selectedPatientId : selectedPatientId;
  const patientCases = cases.filter(item => item.patientId === activePatientId);
  const patientReports = reports
    .filter(item => item.patientId === activePatientId && (isPatient || item.status === 'Approved'))
    .sort((a, b) => new Date(a.reportDate || a.date || 0) - new Date(b.reportDate || b.date || 0));
  const linkedAccountIds = reports
    .filter(item => item.patientId === activePatientId && item.patientAccountId)
    .map(item => item.patientAccountId);
  const patientAppointments = isPatient
    ? appointments
    : appointments.filter(item => linkedAccountIds.includes(item.patientId));

  useEffect(() => {
    setFirstReportId(patientReports[0]?.id || '');
    setSecondReportId(patientReports[1]?.id || '');
  }, [activePatientId, patientReports.length]);

  useEffect(() => {
    if (secondReportId && secondReportId !== firstReportId) return;
    setSecondReportId(patientReports.find(report => report.id !== firstReportId)?.id || '');
  }, [activePatientId, firstReportId, secondReportId, patientReports.length]);

  const firstReport = patientReports.find(item => item.id === firstReportId);
  const secondReport = patientReports.find(item => item.id === secondReportId);
  const events = [
    ...patientCases.map(item => ({
      id: `case-${item.id}`,
      kind: 'case',
      date: item.scanDate || item.createdAt,
      title: 'Angiography study',
      description: `${item.modality || 'Imaging'} · ${item.anatomicalRegion || 'Region not recorded'} · ${item.status || 'Status not recorded'}`,
      target: `/cases/${encodeURIComponent(item.id)}`,
      targetLabel: 'Open case',
    })),
    ...patientReports.map(item => ({
      id: `report-${item.id}`,
      kind: 'report',
      date: item.reportDate || item.date,
      title: isPatient ? 'Doctor-approved report' : `Report · ${item.status || 'Status not recorded'}`,
      description: item.summary || `Report for case ${item.caseId}`,
      target: isPatient ? '/patient-medical-reports' : `/viewer/${encodeURIComponent(item.caseId)}`,
      targetLabel: 'View report',
    })),
    ...patientAppointments.map(item => ({
      id: `appointment-${item.id}`,
      kind: 'appointment',
      date: item.scheduledAt,
      title: `Consultation · ${item.status}`,
      description: `${isPatient ? item.doctorName : item.patientName} · ${item.reason || 'No reason recorded'}`,
      target: '/appointments',
      targetLabel: 'Open appointment',
    })),
  ].sort((a, b) => {
    const dateA = Date.parse(a.date || '');
    const dateB = Date.parse(b.date || '');
    return (Number.isFinite(dateA) ? dateA : 0) - (Number.isFinite(dateB) ? dateB : 0);
  });

  return (
    <div className="space-y-5">
      <header className="rounded-2xl bg-gradient-to-r from-slate-900 to-sky-950 p-6 text-white">
        <div className="flex items-start gap-3">
          <History className="mt-1 text-sky-300" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">Longitudinal patient record</p>
            <h1 className="mt-1 text-2xl font-bold">Patient Health Timeline</h1>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-300">Review available angiography cases, doctor-approved reports, and account-linked appointments in chronological order.</p>
          </div>
        </div>
      </header>

      {!isPatient && <label className="block max-w-2xl rounded-xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-800">
        Patient
        <select value={selectedPatientId} onChange={event => setSelectedPatientId(event.target.value)} disabled={loading || !patientIds.length} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal">
          {!patientIds.length && <option value="">{loading ? 'Loading patients…' : 'No patient records available'}</option>}
          {patientIds.map(id => <option key={id} value={id}>{id}</option>)}
        </select>
      </label>}

      {errors.map(error => <p key={error} role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>)}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2"><CalendarDays className="text-sky-700" size={18}/><h2 className="font-bold text-slate-900">Chronological history</h2></div>
        {loading ? <p className="mt-4 text-sm text-slate-500">Loading patient history…</p> : events.length
          ? <ol className="mt-4 space-y-3">{events.map(event => {
            const Icon = event.kind === 'case' ? ScanLine : event.kind === 'report' ? FileText : CalendarDays;
            return <li key={event.id} className="flex gap-3 rounded-lg border border-slate-100 p-3">
              <span className="mt-0.5 rounded-lg bg-sky-50 p-2 text-sky-800"><Icon size={16}/></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-900">{event.title}</h3><time className="text-xs text-slate-500">{dateLabel(event.date)}</time></div>
                <p className="mt-1 text-xs leading-5 text-slate-600">{event.description}</p>
                <Link to={event.target} className="mt-2 inline-flex text-xs font-semibold text-sky-800 hover:underline">{event.targetLabel}</Link>
              </div>
            </li>;
          })}</ol>
          : <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No case, approved report, or linked appointment history is available for this patient yet.</p>}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2"><ArrowLeftRight className="text-sky-700" size={18}/><h2 className="font-bold text-slate-900">Historical report comparison</h2></div>
        {patientReports.length < 2
          ? <p className="mt-3 text-sm text-slate-600">Two doctor-approved reports are needed to compare stored report fields. Available reports are listed in the timeline.</p>
          : <>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {[{ label: 'Earlier report', value: firstReportId, set: setFirstReportId }, { label: 'Compare with', value: secondReportId, set: setSecondReportId }].map(item => <label key={item.label} className="text-sm font-semibold text-slate-700">{item.label}
                <select value={item.value} onChange={event => item.set(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2">
                  {patientReports.filter(report => item.label !== 'Compare with' || report.id !== firstReportId).map(report => <option key={report.id} value={report.id}>{report.caseId} · {dateLabel(report.reportDate || report.date)}</option>)}
                </select>
              </label>)}
            </div>
            {firstReport && secondReport && <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm"><thead><tr className="border-b text-xs text-slate-500"><th className="p-2">Recorded field</th><th className="p-2">Earlier report</th><th className="p-2">Comparison report</th></tr></thead>
                <tbody>{[
                  ['Case', firstReport.caseId, secondReport.caseId],
                  ['Severity', firstReport.severity || 'Not recorded', secondReport.severity || 'Not recorded'],
                  ['Estimated narrowing', reportNumber(firstReport, 'narrowingPercentage', 'narrowing_percentage', '%'), reportNumber(secondReport, 'narrowingPercentage', 'narrowing_percentage', '%')],
                  ['Reviewed by', firstReport.doctorName || firstReport.author || 'Not recorded', secondReport.doctorName || secondReport.author || 'Not recorded'],
                ].map(([label, first, second]) => <tr key={label} className="border-b border-slate-100"><th className="p-2 font-semibold text-slate-700">{label}</th><td className="p-2 text-slate-800">{first}</td><td className="p-2 text-slate-800">{second}</td></tr>)}</tbody>
              </table>
            </div>}
            <p className="mt-3 text-xs leading-5 text-slate-500">This compares stored report fields only; differences are not automatically interpreted as disease progression or treatment response.</p>
          </>}
      </section>
    </div>
  );
}
