import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowUpRight, FileText, ShieldAlert } from 'lucide-react';
import { analyzeCase, getCase, getCaseAnalysis, getCases, getReports } from '../services/api';

function clinicalNumber(value, digits = 2) {
  const number = Number(value);
  return value == null || !Number.isFinite(number) ? 'Not reported' : number.toFixed(digits);
}

export default function ClinicalDecisionSupport() {
  const [cases, setCases] = useState([]);
  const [selectedCaseId, setSelectedCaseId] = useState('');
  const [caseData, setCaseData] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [reports, setReports] = useState([]);
  const [loadingCases, setLoadingCases] = useState(true);
  const [loadingCase, setLoadingCase] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [reportError, setReportError] = useState('');
  const [analysisError, setAnalysisError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.allSettled([getCases(), getReports()]).then(([caseResult, reportResult]) => {
      if (!active) return;
      if (caseResult.status === 'fulfilled') {
        const records = caseResult.value?.cases || [];
        setCases(records);
        setSelectedCaseId(current => records.some(item => item.id === current) ? current : records[0]?.id || '');
      } else {
        setError(caseResult.reason?.message || 'Authorized cases could not be loaded.');
      }
      if (reportResult.status === 'fulfilled') setReports(reportResult.value || []);
      else setReportError(reportResult.reason?.message || 'Patient report history could not be loaded.');
    }).finally(() => { if (active) setLoadingCases(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedCaseId) {
      setCaseData(null);
      setAnalysis(null);
      return undefined;
    }

    let active = true;
    setLoadingCase(true);
    setError('');
    setCaseData(null);
    setAnalysis(null);
    Promise.allSettled([getCase(selectedCaseId), getCaseAnalysis(selectedCaseId)])
      .then(([caseResult, analysisResult]) => {
        if (!active) return;
        if (caseResult.status === 'fulfilled') setCaseData(caseResult.value);
        else setError(caseResult.reason?.message || 'Selected case could not be loaded.');
        if (analysisResult.status === 'fulfilled') setAnalysis(analysisResult.value);
        else setError(current => current || analysisResult.reason?.message || 'Saved analysis could not be loaded.');
      })
      .finally(() => { if (active) setLoadingCase(false); });
    return () => { active = false; };
  }, [selectedCaseId]);

  const patientReports = reports.filter(report => report.patientId === caseData?.patientId);
  const candidates = analysis?.candidate_regions || [];
  const referenceRadius = analysis?.explainability?.reference_radius_px;
  const runAnalysis = async () => {
    if (!selectedCaseId) return;
    setRunning(true);
    setAnalysisError('');
    try {
      const response = await analyzeCase(selectedCaseId);
      setAnalysis(response?.analysis || response);
    } catch (requestError) {
      setAnalysisError(requestError.message || 'Analysis could not be run for this case.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="rounded-2xl bg-gradient-to-r from-slate-900 to-sky-950 p-6 text-white">
        <div className="flex items-start gap-3">
          <Activity className="mt-1 text-sky-300" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">Clinician workspace</p>
            <h1 className="mt-1 text-2xl font-bold">Clinical Decision Support</h1>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-300">Review case-linked findings, available pixel measurements, and patient history with direct links to the source records.</p>
          </div>
        </div>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <label className="block max-w-3xl text-sm font-semibold text-slate-800">
          Select a case
          <select value={selectedCaseId} onChange={event => setSelectedCaseId(event.target.value)} disabled={loadingCases || !cases.length} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal">
            {!cases.length && <option value="">{loadingCases ? 'Loading cases…' : 'No cases available'}</option>}
            {cases.map(item => <option key={item.id} value={item.id}>{item.id} · Patient {item.patientId}</option>)}
          </select>
        </label>
      </section>

      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {analysisError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{analysisError}</p>}
      {loadingCase && <p role="status" className="rounded-lg bg-white p-4 text-sm text-slate-500">Loading case findings and saved analysis…</p>}
      {caseData?.fileInfo?.fileName && !analysis?.analyzed && caseData.fileInfo.mediaKind !== 'video' && (
        <button type="button" onClick={runAnalysis} disabled={running || loadingCase} className="rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-50">
          {running ? 'Analyzing case…' : 'Run available case analysis'}
        </button>
      )}

      {caseData && (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['Patient', caseData.patientId],
              ['Study date', caseData.scanDate || 'Not recorded'],
              ['Analysis status', analysis?.stenosis_detection_pipeline?.status || analysis?.status || 'Not analyzed'],
              ['Model version', analysis?.model_version || caseData.modelVersion || 'Not reported'],
            ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 text-sm font-semibold text-slate-900">{value}</p></div>)}
          </section>

          <section className="grid gap-5 lg:grid-cols-2">
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-bold text-slate-900">Suspected lesion locations</h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">Candidate regions are model-generated locations for clinician review, not confirmed lesions.</p>
              {candidates.length
                ? <div className="mt-3 space-y-3">{candidates.map(candidate => <div key={candidate.candidate_id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-800">{candidate.candidate_id}</h3><span className="text-xs text-slate-500">Review status: not inferred as a diagnosis</span></div>
                  <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
                    <div><dt className="text-slate-500">Bounding box (px)</dt><dd className="mt-0.5 text-slate-800">{candidate.bbox_px ? `${candidate.bbox_px.x}, ${candidate.bbox_px.y}, ${candidate.bbox_px.width}×${candidate.bbox_px.height}` : 'Not returned'}</dd></div>
                    <div><dt className="text-slate-500">Area (px²)</dt><dd className="mt-0.5 text-slate-800">{candidate.area_pixels ?? 'Not returned'}</dd></div>
                  </dl>
                </div>)}</div>
                : <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{analysis?.analyzed ? 'No candidate regions were returned for this case.' : 'No saved candidate output is available. Open the case analysis page to run the supported analysis.'}</p>}
              <Link to={`/explainable-ai/${encodeURIComponent(selectedCaseId)}`} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-sky-800 hover:underline">Open source overlays <ArrowUpRight size={15} /></Link>
            </article>

            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-bold text-slate-900">Available QCA measurements</h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">Only backend-returned pixel measurements are shown. Physical calibration and a clinical narrowing result are not available.</p>
              {candidates.length
                ? <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b text-slate-500"><th className="p-2">Candidate</th><th className="p-2">Reference Ø (px)</th><th className="p-2">Minimum Ø (px)</th><th className="p-2">Estimate</th></tr></thead><tbody>{candidates.map(candidate => <tr key={candidate.candidate_id} className="border-b border-slate-100"><td className="p-2 font-semibold">{candidate.candidate_id}</td><td className="p-2">{clinicalNumber(referenceRadius == null ? null : Number(referenceRadius) * 2)}</td><td className="p-2">{clinicalNumber(candidate.minimum_radius_px == null ? null : Number(candidate.minimum_radius_px) * 2)}</td><td className="p-2">{candidate.estimated_narrowing_percent == null ? 'Not returned' : `${candidate.estimated_narrowing_percent}%`}</td></tr>)}</tbody></table></div>
                : <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">No candidate measurements are available in the saved analysis.</p>}
              <Link to={`/feature-lab/qca`} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-sky-800 hover:underline">Open QCA analysis page <ArrowUpRight size={15} /></Link>
            </article>
          </section>

          <section className="grid gap-5 lg:grid-cols-2">
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-bold text-slate-900">Relevant patient history</h2>
              <dl className="mt-3 space-y-3 text-sm">
                <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Medical history on case</dt><dd className="mt-1 text-slate-800">{caseData.medicalHistory || 'No medical history recorded on this case.'}</dd></div>
                <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Risk factors</dt><dd className="mt-1 text-slate-800">{caseData.riskFactors?.length ? caseData.riskFactors.join(', ') : 'None recorded on this case.'}</dd></div>
                <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Clinical notes</dt><dd className="mt-1 text-slate-800">{caseData.clinicalNotes || 'No clinical notes recorded.'}</dd></div>
              </dl>
              <h3 className="mt-5 border-t border-slate-100 pt-4 text-sm font-semibold text-slate-800">Existing patient reports</h3>
              {patientReports.length
                ? <ul className="mt-2 space-y-2">{patientReports.slice(0, 5).map(report => <li key={report.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-xs"><span><strong>{report.date || 'Date not recorded'}</strong> · {report.status} · case {report.caseId}</span><Link to={`/viewer/${encodeURIComponent(report.caseId)}`} className="font-semibold text-sky-800 hover:underline">View source</Link></li>)}</ul>
                : <p className="mt-2 text-sm text-slate-600">No reports are linked to this patient yet.</p>}
              {reportError && <p role="alert" className="mt-3 text-xs text-rose-700">{reportError}</p>}
              <Link to="/patient-health-timeline" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-sky-800 hover:underline">Open patient timeline <ArrowUpRight size={15} /></Link>
            </article>

            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-bold text-slate-900">Evidence-linked summary</h2>
              <div className="mt-3 rounded-lg bg-slate-50 p-4 text-sm leading-6 text-slate-700">
                {analysis?.explainability?.summary || analysis?.analysis_summary || (analysis?.analyzed
                  ? `The saved analysis for case ${caseData.id} reports ${candidates.length} candidate region${candidates.length === 1 ? '' : 's'} and model ${analysis.model_version || 'version not reported'}.`
                  : analysis?.message || 'No analysis summary is available for this case.')}
              </div>
              <ul className="mt-3 space-y-2 text-sm">
                <li><Link to={`/cases/${encodeURIComponent(caseData.id)}`} className="inline-flex items-center gap-2 font-semibold text-sky-800 hover:underline"><FileText size={15} />Source case record</Link></li>
                <li><Link to={`/viewer/${encodeURIComponent(caseData.id)}`} className="inline-flex items-center gap-2 font-semibold text-sky-800 hover:underline"><ArrowUpRight size={15} />Saved analysis and review</Link></li>
                <li><Link to={`/explainable-ai/${encodeURIComponent(caseData.id)}`} className="inline-flex items-center gap-2 font-semibold text-sky-800 hover:underline"><ArrowUpRight size={15} />Explanation overlays</Link></li>
              </ul>
              <div className="mt-4 flex gap-2 rounded-lg border border-slate-200 p-3 text-xs leading-5 text-slate-600"><ShieldAlert size={16} className="mt-0.5 shrink-0 text-slate-500" /><p>This page supports clinician review. It does not diagnose, recommend treatment, or replace clinical judgment.</p></div>
            </article>
          </section>
        </>
      )}
    </div>
  );
}
