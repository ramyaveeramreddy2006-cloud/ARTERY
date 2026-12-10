import React, { useEffect, useId, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import * as THREE from 'three';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Box,
  Check,
  CircleHelp,
  Download,
  Eye,
  GitCompare,
  Link2,
  RotateCw,
  ScanSearch,
  SlidersHorizontal,
  Waves,
} from 'lucide-react';
import {
  analyzeCase,
  caseDicomFrameUrl,
  caseScanUrl,
  getCase,
  getCaseAnalysis,
  getCases,
  getModelReports,
  getModelStatus,
  getReports,
  getReviewAnnotations,
  getSegmentationComparison,
  saveReviewAnnotation,
} from '../services/api';

const FEATURES = [
  { slug: 'coronary-3d', title: '3D Coronary Visualization', description: 'Review a case angiogram and its available analysis beside the interactive anatomy viewer.', icon: Box },
  { slug: 'stenosis-3d', title: '3D Narrowing Visualization', description: 'Review backend stenosis candidates and overlays for a selected case.', icon: Activity },
  { slug: 'qca', title: 'QCA Analysis', description: 'Inspect the backend pixel-radius candidate measurements for a selected case.', icon: SlidersHorizontal },
  { slug: 'explainability', title: 'Explainable AI', description: 'Open the case-specific explanation and available model overlays.', icon: Eye },
  { slug: 'lesion-detection', title: 'Lesion Review Workbench', description: 'Review backend candidate regions and save a clinician review decision.', icon: ScanSearch },
  { slug: 'ensemble', title: 'Model Ensemble', description: 'Open measured model benchmark results from the existing comparison workflow.', icon: Waves },
  { slug: 'uncertainty', title: 'Uncertainty Review', description: 'Inspect case image-quality status, analysis warnings, and pipeline state.', icon: CircleHelp },
  { slug: 'multiview', title: 'Multi-View Comparison', description: 'Compare frames when the selected study contains a multi-frame DICOM.', icon: GitCompare },
  { slug: 'treatment-comparison', title: 'Before / After Comparison', description: 'Compare real scans and saved analyses from two cases for the same patient; approved reports are optional.', icon: ArrowRight },
  { slug: 'pacs', title: 'PACS Integration Setup', description: 'Validate a DICOMweb endpoint format; PACS connectivity requires backend configuration.', icon: Link2 },
];

function Notice({ children }) {
  return (
    <div role="note" className="flex gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm leading-6 text-sky-950">
      <CircleHelp className="mt-1 h-5 w-5 shrink-0 text-sky-700" />
      <p>{children}</p>
    </div>
  );
}

function formatBenchmarkMetric(value) {
  const metric = Number(value);
  return value == null || !Number.isFinite(metric) ? 'Not reported' : `${(metric * 100).toFixed(2)}%`;
}

function VesselSchematic({ rotation = 0, zoom = 1, severity = 0.55, showBranches = true, activeRegion = 'A', label = 'Illustrative coronary vessel schematic' }) {
  const rawId = useId();
  const id = rawId.replace(/:/g, '');
  const narrowingWidth = Math.max(3, 15 - severity * 10);
  const regionMarkers = { A: [343, 180], B: [256, 211], C: [451, 105] };
  const [markerX, markerY] = regionMarkers[activeRegion] || regionMarkers.A;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
      <div className="grid min-h-72 place-items-center overflow-hidden bg-[radial-gradient(ellipse_at_center,_#1e293b_0%,_#020617_75%)] p-4">
        <svg
          role="img"
          aria-label={label}
          viewBox="0 0 640 360"
          className="h-full max-h-[360px] w-full max-w-[640px] transition-transform duration-300 ease-out"
          style={{ transform: `perspective(1000px) rotateY(${rotation}deg) rotateX(5deg) scale(${zoom})` }}
        >
          <defs>
            <linearGradient id={`${id}-vessel`} x1="0" x2="1" y1="0" y2="1">
              <stop offset="0%" stopColor="#fecdd3" />
              <stop offset="48%" stopColor="#fb7185" />
              <stop offset="100%" stopColor="#be123c" />
            </linearGradient>
            <linearGradient id={`${id}-glow`} x1="0" x2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity=".2" />
              <stop offset="100%" stopColor="#f472b6" stopOpacity=".4" />
            </linearGradient>
            <pattern id={`${id}-grid`} width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#334155" strokeOpacity=".35" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="640" height="360" fill={`url(#${id}-grid)`} />
          <g style={{ filter: 'drop-shadow(0 0 10px rgba(244,114,182,.3))' }} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M118 318 C170 279 197 231 256 211 C306 195 351 184 390 148 C431 111 470 89 528 44" stroke={`url(#${id}-glow)`} strokeWidth="42" />
            <path d="M118 318 C170 279 197 231 256 211 C306 195 351 184 390 148 C431 111 470 89 528 44" stroke={`url(#${id}-vessel)`} strokeWidth="25" />
            {showBranches && <>
              <path d="M197 250 C176 213 157 185 128 165" stroke={`url(#${id}-vessel)`} strokeWidth="14" />
              <path d="M251 211 C238 169 221 135 194 108" stroke={`url(#${id}-vessel)`} strokeWidth="12" />
              <path d="M335 174 C337 133 326 101 309 72" stroke={`url(#${id}-vessel)`} strokeWidth="11" />
              <path d="M390 148 C428 163 461 178 487 207" stroke={`url(#${id}-vessel)`} strokeWidth="12" />
              <path d="M451 105 C477 119 506 129 537 132" stroke={`url(#${id}-vessel)`} strokeWidth="10" />
              <path d="M128 165 C113 151 101 137 91 120" stroke="#fda4af" strokeWidth="7" />
              <path d="M194 108 C183 91 178 78 175 61" stroke="#fda4af" strokeWidth="6" />
              <path d="M309 72 C306 56 309 42 316 30" stroke="#fda4af" strokeWidth="6" />
              <path d="M487 207 C499 226 502 242 499 260" stroke="#fda4af" strokeWidth="6" />
            </>}
            <path d="M312 194 C331 187 347 180 360 169" stroke="#f87171" strokeWidth={narrowingWidth} strokeDasharray="13 5" />
          </g>
          <circle cx={markerX} cy={markerY} r="20" fill="none" stroke="#38bdf8" strokeDasharray="4 4" strokeWidth="2" />
          <circle cx={markerX} cy={markerY} r="4" fill="#e0f2fe" />
          <text x={markerX + 16} y={markerY - 11} fill="#e0f2fe" fontSize="12">region {activeRegion}</text>
          <text x="22" y="338" fill="#94a3b8" fontSize="11">SCHEMATIC · NOT A PATIENT IMAGE</text>
        </svg>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-4 py-3 text-xs text-slate-300">
        <span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-rose-400" />Illustrative vessel</span>
        <span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full border border-sky-300" />Illustrative marker</span>
        <span>Perspective effect · not reconstructed from a scan</span>
      </div>
    </div>
  );
}

function createVariableTubeGeometry(curve, severity, segmentCount = 80, radialSegments = 12) {
  const frames = curve.computeFrenetFrames(segmentCount, false);
  const positions = [];
  const indices = [];

  for (let i = 0; i <= segmentCount; i += 1) {
    const t = i / segmentCount;
    const center = curve.getPointAt(t);
    const narrowing = Math.exp(-(((t - 0.62) / 0.06) ** 2));
    const radius = 0.17 - (narrowing * (severity / 100) * 0.095);

    for (let j = 0; j < radialSegments; j += 1) {
      const angle = (j / radialSegments) * Math.PI * 2;
      const normal = frames.normals[i].clone().multiplyScalar(Math.cos(angle));
      const binormal = frames.binormals[i].clone().multiplyScalar(Math.sin(angle));
      const point = center.clone().addScaledVector(normal, radius).addScaledVector(binormal, radius);
      positions.push(point.x, point.y, point.z);
    }
  }

  for (let i = 0; i < segmentCount; i += 1) {
    for (let j = 0; j < radialSegments; j += 1) {
      const next = (j + 1) % radialSegments;
      const a = i * radialSegments + j;
      const b = i * radialSegments + next;
      const c = (i + 1) * radialSegments + next;
      const d = (i + 1) * radialSegments + j;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function RegionPicker({ activeRegion, onChange, label = 'Illustrative region marker' }) {
  return (
    <fieldset className="rounded-xl border border-slate-200 bg-white p-4">
      <legend className="px-1 text-sm font-semibold text-slate-800">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {['A', 'B', 'C'].map(region => (
          <button key={region} type="button" onClick={() => onChange(region)} aria-pressed={activeRegion === region} className={`rounded-lg px-3 py-2 text-xs font-semibold ${activeRegion === region ? 'bg-sky-700 text-white' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
            Region {region}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-500">Markers are illustrative, not detected or matched to a scan.</p>
    </fieldset>
  );
}

function ThreeCoronaryModel({ rotation, setRotation, zoom, setZoom, severity = 55, activeRegion = 'A' }) {
  const canvasRef = useRef(null);
  const groupRef = useRef(null);
  const cameraRef = useRef(null);
  const markerRef = useRef(null);
  const mainTubeRef = useRef(null);
  const mainCurveRef = useRef(null);
  const dragRef = useRef(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let renderer;
    let animationFrame;
    let resizeObserver;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    camera.position.set(0, 0, 8);

    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    } catch (error) {
      console.error('Could not initialize the 3D vessel viewer', error);
      setUnavailable(true);
      return undefined;
    }

    setUnavailable(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor('#020617', 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(-3, 5, 7);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0x38bdf8, 24, 18);
    rimLight.position.set(3, -1, 4);
    scene.add(rimLight);

    const group = new THREE.Group();
    groupRef.current = group;
    scene.add(group);
    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-3.1, -2.05, 0),
      new THREE.Vector3(-2.2, -1.2, 0.25),
      new THREE.Vector3(-1.35, -0.5, 0.45),
      new THREE.Vector3(-0.45, -0.05, 0.12),
      new THREE.Vector3(0.35, 0.55, -0.22),
      new THREE.Vector3(1.2, 1.2, 0.08),
      new THREE.Vector3(2.35, 2.05, 0.22),
    ]);
    const vesselMaterial = new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.32, metalness: 0.08 });
    const addVessel = (points, radius, material = vesselMaterial) => {
      const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, radius, 10, false), material);
      group.add(mesh);
      return mesh;
    };

    const mainTube = new THREE.Mesh(createVariableTubeGeometry(mainCurve, severity), vesselMaterial);
    group.add(mainTube);
    mainTubeRef.current = mainTube;
    mainCurveRef.current = mainCurve;
    const branchMaterial = vesselMaterial.clone();
    branchMaterial.color.set('#fda4af');
    addVessel([[-2.08, -1.1, 0.2], [-2.25, -0.45, 0.3], [-2.75, 0.1, 0.45], [-3.1, 0.42, 0.5]], 0.095, branchMaterial);
    addVessel([[-1.42, -0.5, 0.4], [-1.52, 0.2, 0.52], [-1.9, 0.78, 0.55], [-2.2, 1.2, 0.6]], 0.08, branchMaterial);
    addVessel([[-0.2, 0.12, 0.08], [-0.08, 0.85, 0.14], [-0.35, 1.4, 0.2], [-0.62, 1.8, 0.22]], 0.075, branchMaterial);
    addVessel([[0.55, 0.72, -0.15], [1.1, 0.45, -0.2], [1.7, 0.32, -0.2], [2.15, 0.05, -0.1]], 0.08, branchMaterial);
    addVessel([[1.25, 1.24, 0.08], [1.65, 1.45, 0.15], [2.1, 1.55, 0.18], [2.55, 1.48, 0.2]], 0.065, branchMaterial);

    const marker = new THREE.Group();
    const regionPoints = {
      A: mainCurve.getPointAt(0.62),
      B: mainCurve.getPointAt(0.39),
      C: mainCurve.getPointAt(0.84),
    };
    const markerPoint = regionPoints[activeRegion] || regionPoints.A;
    marker.position.copy(markerPoint);
    marker.userData.regionPoints = regionPoints;
    marker.add(new THREE.Mesh(
      new THREE.TorusGeometry(0.23, 0.035, 8, 36),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
    ));
    marker.add(new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 16, 12),
      new THREE.MeshBasicMaterial({ color: '#e0f2fe' }),
    ));
    group.add(marker);
    markerRef.current = marker;

    const resize = () => {
      const width = Math.max(1, canvas.clientWidth);
      const height = Math.max(1, canvas.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    resize();

    const render = () => {
      animationFrame = window.requestAnimationFrame(render);
      renderer.render(scene, camera);
    };
    render();
    cameraRef.current = camera;

    return () => {
      window.cancelAnimationFrame(animationFrame);
      resizeObserver?.disconnect();
      scene.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
        }
      });
      renderer.dispose();
      groupRef.current = null;
      cameraRef.current = null;
      markerRef.current = null;
      mainTubeRef.current = null;
      mainCurveRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (groupRef.current) groupRef.current.rotation.y = (rotation * Math.PI) / 180;
  }, [rotation]);

  useEffect(() => {
    if (cameraRef.current) {
      cameraRef.current.position.z = 8 / zoom;
      cameraRef.current.updateProjectionMatrix();
    }
  }, [zoom]);

  useEffect(() => {
    if (markerRef.current) markerRef.current.scale.setScalar(0.85 + (severity / 100) * 0.3);
  }, [severity]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const handleWheel = event => {
      event.preventDefault();
      setZoom(value => Math.max(0.8, Math.min(1.4, value + (event.deltaY < 0 ? 0.05 : -0.05))));
    };
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [setZoom]);

  useEffect(() => {
    if (!mainTubeRef.current || !mainCurveRef.current) return;
    const previousGeometry = mainTubeRef.current.geometry;
    mainTubeRef.current.geometry = createVariableTubeGeometry(mainCurveRef.current, severity);
    previousGeometry.dispose();
  }, [severity]);

  useEffect(() => {
    const position = markerRef.current?.userData.regionPoints?.[activeRegion];
    if (position) markerRef.current.position.copy(position);
  }, [activeRegion]);

  const handlePointerDown = event => {
    dragRef.current = { x: event.clientX, rotation };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const handlePointerMove = event => {
    if (!dragRef.current) return;
    const delta = event.clientX - dragRef.current.x;
    setRotation(Math.max(-60, Math.min(60, dragRef.current.rotation + delta * 0.45)));
  };
  const handlePointerUp = () => { dragRef.current = null; };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
      {unavailable ? (
        <div className="p-4">
          <p role="status" className="mb-3 text-sm text-sky-200">WebGL is unavailable in this browser; showing the 2D schematic fallback.</p>
          <VesselSchematic rotation={rotation} zoom={zoom} severity={severity / 100} />
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          aria-label="Interactive 3D illustrative coronary vessel tree"
          className="h-[360px] w-full cursor-grab touch-none active:cursor-grabbing"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-4 py-3 text-xs text-slate-300">
        <span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-rose-400" />Illustrative 3D vessel tree</span>
        <span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full border border-sky-300" />Illustrative marker</span>
        <span>Drag to rotate · scroll to zoom</span>
      </div>
    </div>
  );
}

function RangeControl({ label, value, min, max, onChange, suffix = '' }) {
  return (
    <label className="block">
      <span className="mb-2 flex justify-between text-sm font-medium text-slate-700">
        <span>{label}</span><span className="font-mono text-slate-500">{value}{suffix}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={event => onChange(Number(event.target.value))}
        className="w-full accent-sky-600"
      />
    </label>
  );
}

function ViewerControls({ rotation, setRotation, zoom, setZoom }) {
  return (
    <div className="grid gap-5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
      <RangeControl label="Rotate view" value={rotation} min={-60} max={60} suffix="°" onChange={setRotation} />
      <RangeControl label="Zoom 3D model" value={Math.round(zoom * 100)} min={80} max={140} suffix="%" onChange={value => setZoom(value / 100)} />
    </div>
  );
}

function CaseWorkspace({
  cases,
  caseId,
  onCaseChange,
  caseData,
  analysis,
  caseLoading,
  listLoading,
  caseError,
  analysisError,
  running,
  onRunAnalysis,
}) {
  const mediaKind = caseData?.fileInfo?.mediaKind;
  const hasScan = Boolean(caseData?.fileInfo?.fileName);
  const scanUrl = caseData?.id
    ? mediaKind === 'dicom' ? caseDicomFrameUrl(caseData.id, 0) : caseScanUrl(caseData.id)
    : '';
  const overlay = analysis?.visualizations?.stenosis_overlay_b64
    || analysis?.visualizations?.candidate_heatmap_b64;
  const segmentationModelName = analysis?.explainability?.segmentation_model || analysis?.model_version;
  const trainedSegmentationLoaded = /u-net/i.test(String(segmentationModelName || ''))
    && /held-out test/i.test(String(analysis?.model_status || ''));

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <label className="min-w-64 flex-1 text-sm font-semibold text-slate-800">
          Existing case
          <select
            value={caseId}
            onChange={event => onCaseChange(event.target.value)}
            disabled={listLoading || cases.length === 0 || running}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal"
          >
            {!cases.length && <option value="">{listLoading ? 'Loading cases…' : 'No cases available'}</option>}
            {cases.map(item => <option key={item.id} value={item.id}>{item.id} · Patient {item.patientId}</option>)}
          </select>
        </label>
        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={!caseData || !hasScan || mediaKind === 'video' || caseLoading || running}
          className="rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {running ? 'Analyzing…' : analysis?.analyzed ? 'Run analysis again' : 'Run backend analysis'}
        </button>
      </div>
      {caseError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{caseError}</p>}
      {analysisError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{analysisError}</p>}
      {caseLoading && <p role="status" className="text-sm text-slate-500">Loading case and saved analysis…</p>}
      {caseData && (
        <>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[['Case', caseData.id], ['Patient', caseData.patientId], ['Study date', caseData.scanDate || 'Not recorded'], ['Status', caseData.status || 'Not recorded']].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="mt-1 truncate text-sm font-semibold text-slate-800">{value}</dd>
              </div>
            ))}
          </dl>
          {!hasScan && <p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-900">This case has no uploaded scan. <Link className="font-semibold underline" to={`/upload?caseId=${encodeURIComponent(caseData.id)}`}>Upload a scan</Link> before running analysis.</p>}
          {mediaKind === 'video' && <p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-900">Video frame analysis is available in the case viewer. Open the viewer to select a frame.</p>}
          {hasScan && (
            <div className="grid gap-4 lg:grid-cols-2">
              <figure className="rounded-lg border border-slate-200 p-3">
                <figcaption className="mb-2 text-sm font-semibold text-slate-700">Original case scan</figcaption>
                {mediaKind === 'video'
                  ? <video controls className="max-h-96 w-full rounded bg-slate-950" src={scanUrl}>Video playback is unavailable.</video>
                  : <img className="max-h-96 w-full rounded bg-slate-950 object-contain" src={scanUrl} alt={`Original scan for case ${caseData.id}`} />}
              </figure>
              <figure className="rounded-lg border border-slate-200 p-3">
                <figcaption className="mb-2 text-sm font-semibold text-slate-700">Backend analysis overlay</figcaption>
                {overlay
                  ? <img className="max-h-96 w-full rounded bg-slate-950 object-contain" src={overlay} alt={`Backend analysis overlay for case ${caseData.id}`} />
                  : <div className="grid min-h-48 place-items-center rounded bg-slate-50 p-4 text-center text-sm text-slate-500">{analysis?.message || 'No saved overlay. Run backend analysis to generate available outputs.'}</div>}
              </figure>
            </div>
          )}
          {analysis?.analyzed && <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-5 text-slate-700">
            <p className="font-semibold text-slate-900">Active segmentation model</p>
            <p className="mt-1">{segmentationModelName || 'Model not reported'}</p>
            <p className="mt-1">{analysis.model_status || `Analysis completed with ${analysis.model_version || 'the reported model'}.`}</p>
            <p className="mt-1 text-xs">{trainedSegmentationLoaded ? `Trained ${analysis.explainability?.segmentation_model || 'U-Net'} vessel segmentation ran on this case.` : `Active segmentation pipeline: ${segmentationModelName || 'not reported'}.`}</p>
            <p className="mt-1 text-xs">A validated stenosis classification and calibrated narrowing measurement are not available in this app.</p>
          </div>}
          {!analysis?.analyzed && analysis?.analysis_warning && <p className="rounded-lg border border-slate-200 bg-white p-3 text-sm leading-5 text-slate-600">{analysis.analysis_warning}</p>}
          {analysis?.analyzed && <p className="text-xs text-slate-500">Analysis status: {analysis.status || 'Completed'} · Model: {analysis.model_version || 'Not reported'}</p>}
        </>
      )}
    </section>
  );
}

function ComparisonStudyCard({ label, study, analysis, loading }) {
  if (loading && !study) {
    return <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">{label}: loading case data…</section>;
  }
  if (!study) {
    return <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">{label}: select a case to compare.</section>;
  }

  const mediaKind = study.fileInfo?.mediaKind;
  const hasScan = Boolean(study.fileInfo?.fileName);
  const scanUrl = mediaKind === 'dicom' ? caseDicomFrameUrl(study.id, 0) : caseScanUrl(study.id);
  const overlay = analysis?.visualizations?.stenosis_overlay_b64
    || analysis?.visualizations?.candidate_heatmap_b64;

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div>
        <h3 className="font-bold text-slate-900">{label}</h3>
        <p className="mt-1 text-xs text-slate-500">Case {study.id} · {study.scanDate || 'Study date not recorded'}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <figure className="rounded-lg border border-slate-200 p-2">
          <figcaption className="mb-2 text-xs font-semibold text-slate-600">Original study</figcaption>
          {hasScan && mediaKind === 'video'
            ? <video controls className="h-48 w-full rounded bg-slate-950 object-contain" src={scanUrl}>Video playback is unavailable.</video>
            : hasScan
              ? <img className="h-48 w-full rounded bg-slate-950 object-contain" src={scanUrl} alt={`Original scan for ${study.id}`} />
              : <div className="grid h-48 place-items-center rounded bg-slate-50 p-3 text-center text-xs text-slate-500">No scan is attached to this case.</div>}
        </figure>
        <figure className="rounded-lg border border-slate-200 p-2">
          <figcaption className="mb-2 text-xs font-semibold text-slate-600">Saved analysis overlay</figcaption>
          {overlay
            ? <img className="h-48 w-full rounded bg-slate-950 object-contain" src={overlay} alt={`Saved analysis overlay for ${study.id}`} />
            : <div className="grid h-48 place-items-center rounded bg-slate-50 p-3 text-center text-xs text-slate-500">No saved overlay. Run analysis for this case to generate available outputs.</div>}
        </figure>
      </div>
      <dl className="grid gap-2 sm:grid-cols-2">
        {[
          ['Pipeline status', analysis?.stenosis_detection_pipeline?.status || analysis?.status || 'No saved analysis'],
          ['Segmentation model', analysis?.explainability?.segmentation_model || analysis?.model_version || 'Not reported'],
          ['Candidate regions', analysis?.candidate_regions?.length ?? 'Not analyzed'],
          ['Image quality', analysis?.quality_check?.status || study.fileInfo?.qualityCheck?.status || 'Not reported'],
        ].map(([name, value]) => <div key={name} className="rounded bg-slate-50 p-2"><dt className="text-[11px] text-slate-500">{name}</dt><dd className="mt-0.5 text-xs font-medium text-slate-800">{value}</dd></div>)}
      </dl>
    </section>
  );
}

function CineFrameComparison({ caseId }) {
  const videoRef = useRef(null);
  const [frames, setFrames] = useState([null, null]);
  const [captureError, setCaptureError] = useState('');

  const captureFrame = index => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      setCaptureError('Wait for the video to load and decode a frame before capturing.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      setCaptureError('This browser could not prepare a frame capture.');
      return;
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const capturedFrame = { image: canvas.toDataURL('image/png'), time: video.currentTime };
    setFrames(current => current.map((frame, frameIndex) => frameIndex === index ? capturedFrame : frame));
    setCaptureError('');
  };

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div>
        <h2 className="font-bold text-slate-900">Compare frames from the case video</h2>
        <p className="mt-1 text-sm text-slate-600">Play or seek the original cine video, then capture two decoded frames for side-by-side review.</p>
      </div>
      <video ref={videoRef} controls preload="metadata" className="max-h-[560px] w-full rounded bg-slate-950" src={caseScanUrl(caseId)}>
        Video playback is unavailable in this browser.
      </video>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => captureFrame(0)} className="rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800">Capture frame A</button>
        <button type="button" onClick={() => captureFrame(1)} className="rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800">Capture frame B</button>
        {frames.some(Boolean) && <button type="button" onClick={() => { setFrames([null, null]); setCaptureError(''); }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Clear captures</button>}
      </div>
      {captureError && <p role="alert" className="text-sm text-rose-700">{captureError}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {frames.map((frame, index) => <figure key={index} className="rounded-lg border border-slate-200 p-3">
          <figcaption className="mb-2 text-sm font-semibold text-slate-700">Frame {index === 0 ? 'A' : 'B'}{frame ? ` · ${frame.time.toFixed(2)} s` : ''}</figcaption>
          {frame ? <img className="max-h-96 w-full rounded bg-slate-950 object-contain" src={frame.image} alt={`Captured angiography video frame ${index === 0 ? 'A' : 'B'}`} /> : <div className="grid min-h-40 place-items-center rounded bg-slate-50 text-sm text-slate-500">Capture a frame from the video above.</div>}
        </figure>)}
      </div>
      <p className="text-xs leading-5 text-slate-500">Each preview is captured from the uploaded video at its displayed timestamp. No frame is duplicated or synthesized.</p>
    </section>
  );
}

function FeatureOverview() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest text-sky-700">Case-connected workspace</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Advanced Imaging Feature Lab</h1>
        <p className="mt-2 max-w-3xl text-slate-600">Choose a feature to review existing case data, saved analysis, and available benchmark results.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {FEATURES.map(({ slug, title, description, icon: Icon }) => (
          <Link key={slug} to={`/feature-lab/${slug}`} className="group rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-sky-700"><Icon size={20} /></div>
            <h2 className="mt-4 font-bold text-slate-900 group-hover:text-sky-800">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
            <span className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-sky-700">Open page <ArrowRight size={14} /></span>
          </Link>
        ))}
      </div>
    </div>
  );
}

function FeatureContent({ slug }) {
  const [rotation, setRotation] = useState(-12);
  const [zoom, setZoom] = useState(1);
  const [activeRegion, setActiveRegion] = useState('A');
  const [selectedCandidate, setSelectedCandidate] = useState('');
  const [endpoint, setEndpoint] = useState('https://pacs.example.org/dicom-web');
  const [endpointMessage, setEndpointMessage] = useState('');
  const [cases, setCases] = useState([]);
  const [caseId, setCaseId] = useState('');
  const [caseData, setCaseData] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [comparisonCaseId, setComparisonCaseId] = useState('');
  const [comparisonCaseData, setComparisonCaseData] = useState(null);
  const [comparisonAnalysis, setComparisonAnalysis] = useState(null);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [comparisonRunning, setComparisonRunning] = useState(false);
  const [comparisonError, setComparisonError] = useState('');
  const [reviewAnnotations, setReviewAnnotations] = useState([]);
  const [reviewDecision, setReviewDecision] = useState('uncertain');
  const [reviewSegment, setReviewSegment] = useState('Unknown');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewMessage, setReviewMessage] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);
  const [reports, setReports] = useState([]);
  const [modelReports, setModelReports] = useState(null);
  const [modelStatus, setModelStatus] = useState(null);
  const [modelComparison, setModelComparison] = useState(null);
  const [modelError, setModelError] = useState('');
  const [beforeReportId, setBeforeReportId] = useState('');
  const [afterReportId, setAfterReportId] = useState('');
  const [frameA, setFrameA] = useState(0);
  const [frameB, setFrameB] = useState(1);
  const [listLoading, setListLoading] = useState(true);
  const [caseLoading, setCaseLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [caseError, setCaseError] = useState('');
  const [analysisError, setAnalysisError] = useState('');
  const [reportError, setReportError] = useState('');
  const feature = FEATURES.find(item => item.slug === slug);
  const Icon = feature.icon;
  const candidates = analysis?.candidate_regions || [];
  const severity = Math.min(100, Math.max(1, Number(
    analysis?.narrowing_percentage
    ?? analysis?.candidate_regions?.[0]?.estimated_narrowing_percent
    ?? 55,
  )));
  const modelCandidates = modelComparison?.deep_learning_comparison?.models
    || modelReports?.segmentation_deep_learning?.models
    || [];
  const frameCount = Math.max(1, Number(caseData?.fileInfo?.dicomMetadata?.frames || 1));
  const samePatientCases = cases.filter(item => item.patientId === caseData?.patientId && item.id !== caseId);
  const patientReports = reports
    .filter(report => report.status === 'Approved' && report.patientId === caseData?.patientId)
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const beforeReport = patientReports.find(report => report.id === beforeReportId) || patientReports[0];
  const afterReport = patientReports.find(report => report.id === afterReportId) || patientReports[patientReports.length - 1];

  useEffect(() => {
    let active = true;
    setListLoading(true);
    getCases()
      .then(result => {
        if (!active) return;
        const records = [...(result?.cases || [])].sort((a, b) => String(a.id).localeCompare(String(b.id)));
        setCases(records);
        setCaseId(current => current || records.find(item => /^INF-CAS-\d{4}$/.test(item.id))?.id || records[0]?.id || '');
      })
      .catch(error => {
        if (active) setCaseError(error.message || 'Existing cases could not be loaded.');
      })
      .finally(() => { if (active) setListLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!caseId) {
      setCaseData(null);
      setAnalysis(null);
      return undefined;
    }

    let active = true;
    setFrameA(0);
    setFrameB(1);
    setCaseLoading(true);
    setCaseError('');
    setAnalysisError('');
    setReviewError('');
    setReviewMessage('');
    setCaseData(null);
    setAnalysis(null);
    setReviewAnnotations([]);
    Promise.allSettled([
      getCase(caseId),
      getCaseAnalysis(caseId),
      slug === 'lesion-detection' ? getReviewAnnotations(caseId) : Promise.resolve([]),
    ]).then(([caseResult, analysisResult, reviewResult]) => {
      if (!active) return;
      if (caseResult.status === 'fulfilled') setCaseData(caseResult.value);
      else setCaseError(caseResult.reason?.message || 'Selected case could not be loaded.');
      if (analysisResult.status === 'fulfilled') setAnalysis(analysisResult.value);
      else setAnalysisError(analysisResult.reason?.message || 'Saved analysis could not be loaded.');
      if (reviewResult.status === 'fulfilled') setReviewAnnotations(reviewResult.value || []);
      else if (slug === 'lesion-detection') setReviewError(reviewResult.reason?.message || 'Saved clinician reviews could not be loaded.');
    }).finally(() => {
      if (active) setCaseLoading(false);
    });
    return () => { active = false; };
  }, [caseId, slug]);

  useEffect(() => {
    if (slug !== 'treatment-comparison') return;
    const samePatientCases = cases.filter(item => item.patientId === caseData?.patientId && item.id !== caseId);
    setComparisonCaseId(current => samePatientCases.some(item => item.id === current)
      ? current
      : samePatientCases[0]?.id || '');
  }, [slug, caseId, caseData?.patientId, cases]);

  useEffect(() => {
    if (slug !== 'treatment-comparison' || !comparisonCaseId) {
      setComparisonCaseData(null);
      setComparisonAnalysis(null);
      setComparisonLoading(false);
      return undefined;
    }

    let active = true;
    setComparisonLoading(true);
    setComparisonError('');
    setComparisonCaseData(null);
    setComparisonAnalysis(null);
    Promise.allSettled([getCase(comparisonCaseId), getCaseAnalysis(comparisonCaseId)])
      .then(([caseResult, analysisResult]) => {
        if (!active) return;
        if (caseResult.status === 'fulfilled') setComparisonCaseData(caseResult.value);
        else setComparisonError(caseResult.reason?.message || 'Comparison case could not be loaded.');
        if (analysisResult.status === 'fulfilled') setComparisonAnalysis(analysisResult.value);
        else setComparisonError(current => current || analysisResult.reason?.message || 'Saved comparison analysis could not be loaded.');
      })
      .finally(() => { if (active) setComparisonLoading(false); });
    return () => { active = false; };
  }, [comparisonCaseId, slug]);

  useEffect(() => {
    const availableCandidates = analysis?.candidate_regions || [];
    if (!availableCandidates.some(candidate => candidate.candidate_id === selectedCandidate)) {
      setSelectedCandidate(availableCandidates[0]?.candidate_id || '');
    }
  }, [analysis?.candidate_regions, selectedCandidate]);

  useEffect(() => {
    const saved = reviewAnnotations.find(item => item.candidate_id === selectedCandidate);
    if (saved) {
      setReviewDecision(saved.decision);
      setReviewSegment(saved.vessel_segment || 'Unknown');
      setReviewComment(saved.comment || '');
    } else {
      setReviewDecision('uncertain');
      setReviewSegment('Unknown');
      setReviewComment('');
    }
  }, [caseId, reviewAnnotations, selectedCandidate]);

  useEffect(() => {
    if (slug !== 'treatment-comparison') return undefined;
    let active = true;
    getReports()
      .then(result => { if (active) setReports(result || []); })
      .catch(error => { if (active) setReportError(error.message || 'Approved reports could not be loaded.'); });
    return () => { active = false; };
  }, [slug]);

  useEffect(() => {
    if (slug !== 'ensemble') return undefined;
    let active = true;
    setModelError('');
    Promise.allSettled([getSegmentationComparison(), getModelReports(), getModelStatus()])
      .then(([comparisonResult, reportResult, statusResult]) => {
        if (!active) return;
        if (comparisonResult.status === 'fulfilled') setModelComparison(comparisonResult.value);
        if (reportResult.status === 'fulfilled') setModelReports(reportResult.value);
        if (statusResult.status === 'fulfilled') setModelStatus(statusResult.value);
        const failures = [comparisonResult, reportResult, statusResult].filter(result => result.status === 'rejected');
        if (failures.length === 3) setModelError(failures[0].reason?.message || 'Model benchmark data could not be loaded.');
      });
    return () => { active = false; };
  }, [slug]);

  const runAnalysis = async () => {
    if (!caseId) return;
    setRunning(true);
    setAnalysisError('');
    try {
      const response = await analyzeCase(caseId);
      setAnalysis(response?.analysis || response);
    } catch (error) {
      setAnalysisError(error.message || 'Backend analysis failed.');
    } finally {
      setRunning(false);
    }
  };

  const runComparisonAnalysis = async () => {
    if (!comparisonCaseId) return;
    setComparisonRunning(true);
    setComparisonError('');
    try {
      const response = await analyzeCase(comparisonCaseId);
      setComparisonAnalysis(response?.analysis || response);
    } catch (error) {
      setComparisonError(error.message || 'Analysis for the comparison case failed.');
    } finally {
      setComparisonRunning(false);
    }
  };

  const saveReview = async event => {
    event.preventDefault();
    if (!caseId || !selectedCandidate) return;
    setReviewSaving(true);
    setReviewError('');
    setReviewMessage('');
    try {
      await saveReviewAnnotation(caseId, {
        candidateId: selectedCandidate,
        decision: reviewDecision,
        vesselSegment: reviewSegment,
        comment: reviewComment,
      });
      setReviewAnnotations(await getReviewAnnotations(caseId));
      setReviewMessage(`Saved ${reviewDecision} review for ${selectedCandidate}.`);
    } catch (error) {
      setReviewError(error.message || 'Clinician review could not be saved.');
    } finally {
      setReviewSaving(false);
    }
  };

  const downloadComparisonReport = () => {
    if (!beforeReport || !afterReport || beforeReport.id === afterReport.id) return;
    const report = {
      report_type: 'approved_case_report_comparison',
      generated_at: new Date().toISOString(),
      patient_id: caseData.patientId,
      before: { report_id: beforeReport.id, case_id: beforeReport.caseId, date: beforeReport.date, severity: beforeReport.severity, narrowing_percentage: beforeReport.narrowing_percentage },
      after: { report_id: afterReport.id, case_id: afterReport.caseId, date: afterReport.date, severity: afterReport.severity, narrowing_percentage: afterReport.narrowing_percentage },
      note: 'Values are copied from approved app reports and are not recalculated by this comparison.',
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `case-report-comparison-${caseData.patientId}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const usesCase = slug !== 'ensemble' && slug !== 'pacs';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/feature-lab" className="mb-3 inline-flex items-center gap-2 text-xs font-semibold text-sky-700 hover:underline"><ArrowLeft size={14} />All feature pages</Link>
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-100 text-sky-800"><Icon size={22} /></span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-sky-700">Case-connected feature</p>
              <h1 className="text-2xl font-bold text-slate-950">{feature.title}</h1>
            </div>
          </div>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">{feature.description}</p>
        </div>
      </div>

      {usesCase && <CaseWorkspace
        cases={cases}
        caseId={caseId}
        onCaseChange={setCaseId}
        caseData={caseData}
        analysis={analysis}
        caseLoading={caseLoading}
        listLoading={listLoading}
        caseError={caseError}
        analysisError={analysisError}
        running={running}
        onRunAnalysis={runAnalysis}
      />}

      {slug === 'coronary-3d' && <>
        <Notice>The selected case scan and analysis above are patient-specific. This 3D anatomy viewer is a separate schematic; the app does not reconstruct true patient 3D anatomy from a single 2D angiogram.</Notice>
        <ThreeCoronaryModel rotation={rotation} setRotation={setRotation} zoom={zoom} setZoom={setZoom} activeRegion={activeRegion} />
        <ViewerControls rotation={rotation} setRotation={setRotation} zoom={zoom} setZoom={setZoom} />
        <RegionPicker activeRegion={activeRegion} onChange={setActiveRegion} label="Highlight an illustrative vessel region" />
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">Vessel structure · schematic dimensions</h2>
          <p className="mt-1 text-xs text-slate-500">The geometry uses arbitrary model units; values are not diameters in millimetres and are not derived from an image.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[['Proximal segment', '0.34 model units'], ['Highlighted segment', `${(0.34 - (0.19 * severity / 100)).toFixed(3)} model units`], ['Distal segment', '0.34 model units']].map(([name, value]) => <div key={name} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{name}</p><p className="mt-1 font-mono text-sm font-bold text-slate-800">{value}</p></div>)}
          </div>
        </section>
        <p className="text-xs text-slate-500"><RotateCw className="mr-1 inline h-3.5 w-3.5" />Drag the model, use the mouse wheel, or use the controls to rotate and zoom this illustrative 3D vessel tree.</p>
      </>}

      {slug === 'stenosis-3d' && <>
        <Notice>The case-specific overlay and candidate results are shown above. The rotatable 3D anatomy is schematic because this app does not reconstruct a patient's 3D vessels from the available scan.</Notice>
        <ThreeCoronaryModel rotation={rotation} setRotation={setRotation} zoom={zoom} setZoom={setZoom} severity={severity} activeRegion={activeRegion} />
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">Backend stenosis candidates</h2>
          {candidates.length
            ? <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-xs text-slate-500"><th className="p-2">Candidate</th><th className="p-2">Radius ratio</th><th className="p-2">Pixel narrowing estimate</th></tr></thead><tbody>{candidates.map(candidate => <tr key={candidate.candidate_id} className="border-b border-slate-100"><td className="p-2 font-semibold">{candidate.candidate_id}</td><td className="p-2">{candidate.relative_radius_ratio ?? '—'}</td><td className="p-2">{candidate.estimated_narrowing_percent == null ? '—' : `${candidate.estimated_narrowing_percent}%`}</td></tr>)}</tbody></table></div>
            : <p className="mt-2 text-sm text-slate-600">{analysis?.analyzed ? 'The analysis returned no stenosis candidate regions.' : 'Run backend analysis above to load candidate regions for this case.'}</p>}
          <p className="mt-3 text-xs leading-5 text-slate-500">Pixel-radius estimates are research candidates, not calibrated clinical measurements or confirmed diagnoses.</p>
        </section>
        <ViewerControls rotation={rotation} setRotation={setRotation} zoom={zoom} setZoom={setZoom} />
      </>}

      {slug === 'qca' && <>
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">QCA candidate measurements from backend analysis</h2>
          {candidates.length
            ? <>
              <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-xs text-slate-500"><th className="p-2">Candidate</th><th className="p-2">Reference diameter (px)</th><th className="p-2">Minimum diameter (px)</th><th className="p-2">Radius ratio</th><th className="p-2">Backend narrowing estimate</th><th className="p-2">Bounding box (px)</th></tr></thead><tbody>{candidates.map(candidate => {
                const referenceRadius = Number(analysis?.explainability?.reference_radius_px);
                const minimumRadius = Number(candidate.minimum_radius_px);
                return <tr key={candidate.candidate_id} className="border-b border-slate-100">
                  <td className="p-2 font-semibold">{candidate.candidate_id}</td>
                  <td className="p-2">{Number.isFinite(referenceRadius) ? (referenceRadius * 2).toFixed(2) : '—'}</td>
                  <td className="p-2">{Number.isFinite(minimumRadius) ? (minimumRadius * 2).toFixed(2) : '—'}</td>
                  <td className="p-2">{candidate.relative_radius_ratio ?? '—'}</td>
                  <td className="p-2">{candidate.estimated_narrowing_percent == null ? '—' : `${candidate.estimated_narrowing_percent}%`}</td>
                  <td className="p-2">{candidate.bbox_px ? `${candidate.bbox_px.x}, ${candidate.bbox_px.y}, ${candidate.bbox_px.width}×${candidate.bbox_px.height}` : '—'}</td>
                </tr>;
              })}</tbody></table></div>
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                {candidates.map(candidate => {
                  const ratio = Number(candidate.relative_radius_ratio);
                  const barWidth = Number.isFinite(ratio) ? Math.max(0, Math.min(100, ratio * 100)) : 0;
                  return <article key={candidate.candidate_id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <h3 className="font-semibold text-slate-800">{candidate.candidate_id} · relative radius</h3>
                      <span className="font-mono text-slate-600">{candidate.relative_radius_ratio ?? 'Not reported'}</span>
                    </div>
                    <div className="mt-2 h-2 rounded bg-slate-100"><div className="h-2 rounded bg-sky-600" style={{ width: `${barWidth}%` }} /></div>
                    <p className="mt-2 text-xs text-slate-500">Reference/minimum diameter profile in image pixels only; not a calibrated physical measurement.</p>
                  </article>;
                })}
              </div>
            </>
            : <p className="mt-2 text-sm text-slate-600">{analysis?.analyzed ? 'The backend did not return candidate measurements for this case.' : 'Run backend analysis above to calculate available pixel-radius candidates.'}</p>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="max-w-3xl text-xs leading-5 text-slate-500">These are research pixel-radius estimates returned by the existing analysis pipeline. No calibrated physical diameter or confirmed clinical stenosis is produced.</p>
            {caseId && <Link to={`/explainable-ai/${encodeURIComponent(caseId)}`} className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800">Open clinician review and report workflow <ArrowRight size={15} /></Link>}
          </div>
        </section>
      </>}

      {slug === 'explainability' && <>
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Case-specific model explanations</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">Available overlays below come from the selected case's saved backend analysis. They show model attention or candidate regions, not a confirmed lesion classification.</p>
          </div>
          <dl className="grid gap-3 sm:grid-cols-3">
            {[
              ['Segmentation model', analysis?.explainability?.segmentation_model || analysis?.model_version || 'Not reported'],
              ['Explanation method', analysis?.explainability?.method || 'Backend overlays, when available'],
              ['Grad-CAM', analysis?.visualizations?.gradcam_heatmap_b64 ? 'Available' : 'Not returned'],
            ].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 text-sm font-semibold text-slate-800">{value}</dd></div>)}
          </dl>
          <div className="grid gap-4 md:grid-cols-2">
            {[
              ['Grad-CAM attention map', analysis?.visualizations?.gradcam_heatmap_b64],
              ['Candidate-region heatmap', analysis?.visualizations?.candidate_heatmap_b64],
            ].map(([label, image]) => <figure key={label} className="rounded-lg border border-slate-200 p-3">
              <figcaption className="mb-2 text-sm font-semibold text-slate-700">{label}</figcaption>
              {image ? <img src={image} alt={`${label} for case ${caseId}`} className="max-h-96 w-full rounded bg-slate-950 object-contain" /> : <p className="grid min-h-40 place-items-center rounded bg-slate-50 p-4 text-center text-sm text-slate-500">This explanation was not returned for the selected case.</p>}
            </figure>)}
          </div>
          <Link to={caseId ? `/explainable-ai/${encodeURIComponent(caseId)}` : '/explainable-ai'} className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-800">Open detailed overlays and candidate viewer <ArrowRight size={16} /></Link>
        </section>
      </>}

      {slug === 'lesion-detection' && <>
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-bold text-slate-900">Backend candidate regions</h2>
            {candidates.length
              ? <div className="mt-3 space-y-2">{candidates.map(candidate => {
                const saved = reviewAnnotations.find(item => item.candidate_id === candidate.candidate_id);
                return <button key={candidate.candidate_id} type="button" onClick={() => setSelectedCandidate(candidate.candidate_id)} className={`w-full rounded-lg border p-3 text-left ${selectedCandidate === candidate.candidate_id ? 'border-sky-400 bg-sky-50' : 'border-slate-200'}`}>
                  <span className="font-semibold text-slate-800">{candidate.candidate_id}</span>
                  <span className="ml-2 text-xs text-slate-500">radius ratio {candidate.relative_radius_ratio ?? '—'} · confidence {candidate.confidence_score == null ? 'not returned' : formatBenchmarkMetric(candidate.confidence_score)} · review {saved?.decision || 'not reviewed'} · segment {saved?.vessel_segment || 'unassigned'}</span>
                </button>;
              })}</div>
              : <p className="mt-2 text-sm text-slate-600">{analysis?.analyzed ? 'No candidate regions were returned for this case.' : 'Run backend analysis above to load candidate regions.'}</p>}
            <p className="mt-3 text-xs leading-5 text-slate-500">The backend localizes research candidate regions; it does not return a trained lesion class or a calibrated classification confidence.</p>
          </section>
          <form onSubmit={saveReview} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-bold text-slate-900">Save clinician review</h2>
            <label className="block text-sm font-medium text-slate-700">Candidate
              <select value={selectedCandidate} onChange={event => setSelectedCandidate(event.target.value)} required className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2">
                <option value="">Select a backend candidate</option>
                {candidates.map(candidate => <option key={candidate.candidate_id} value={candidate.candidate_id}>{candidate.candidate_id}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">Review decision
              <select value={reviewDecision} onChange={event => setReviewDecision(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2">
                <option value="confirmed">Confirmed</option><option value="rejected">Rejected</option><option value="uncertain">Uncertain</option>
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">Clinician-assigned vessel segment
              <select value={reviewSegment} onChange={event => setReviewSegment(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2">
                <option value="Unknown">Unassigned</option><option value="LAD">LAD</option><option value="LCX">LCX</option><option value="RCA">RCA</option><option value="Other">Other</option>
              </select>
              <span className="mt-1 block text-xs font-normal text-slate-500">This is recorded as your review, not inferred by the model.</span>
            </label>
            <label className="block text-sm font-medium text-slate-700">Clinician comment
              <textarea value={reviewComment} onChange={event => setReviewComment(event.target.value)} maxLength={2000} rows={3} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <button type="submit" disabled={!selectedCandidate || reviewSaving} className="rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{reviewSaving ? 'Saving…' : 'Save review'}</button>
            {reviewError && <p role="alert" className="text-sm text-rose-700">{reviewError}</p>}
            {reviewMessage && <p role="status" className="inline-flex items-center gap-1 text-sm text-emerald-700"><Check size={15} />{reviewMessage}</p>}
          </form>
        </div>
      </>}

      {slug === 'ensemble' && <>
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <h2 className="font-bold text-slate-900">Segmentation model benchmark comparison</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">Metrics are loaded from the saved model benchmark reports; they are not per-case predictions.</p>
          </div>
          {modelError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{modelError}</p>}
          <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            Active segmentation model: <strong>{modelStatus?.activeSegmentationModel || modelStatus?.segmentation_model || modelReports?.segmentation_deep_learning?.selected_model || 'Not reported'}</strong>
            <span className="ml-2 text-xs text-slate-500">· {modelStatus?.deepSegmentationLoaded ? 'loaded in backend' : 'runtime load status not confirmed'}</span>
          </div>
          {modelCandidates.length
            ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-xs text-slate-500"><th className="p-2">Model</th><th className="p-2">Held-out Dice</th><th className="p-2">Held-out IoU</th><th className="p-2">Artifact</th></tr></thead><tbody>{modelCandidates.map(model => <tr key={model.name} className="border-b border-slate-100"><td className="p-2 font-semibold text-slate-800">{model.name}</td><td className="p-2">{formatBenchmarkMetric(model.test_metrics?.dice)}</td><td className="p-2">{formatBenchmarkMetric(model.test_metrics?.iou)}</td><td className="p-2 text-xs text-slate-500">{model.artifact || 'Not reported'}</td></tr>)}</tbody></table></div>
            : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No saved U-Net/U-Net++ benchmark metrics are available.</p>}
          <Notice>A validated per-case ensemble/fusion endpoint is not available, so this page does not combine model outputs or invent disagreement scores.</Notice>
          <Link to="/model-comparison" className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700">Open full model comparison <ArrowRight size={16} /></Link>
        </section>
      </>}

      {slug === 'uncertainty' && <>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">Case quality and uncertainty review</h2>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            {[
              ['Image quality', analysis?.quality_check?.status || caseData?.fileInfo?.qualityCheck?.status || 'Not reported'],
              ['Quality details', analysis?.quality_check?.reason || caseData?.fileInfo?.qualityCheck?.reason || 'No quality details returned'],
              ['Segmentation validity', analysis?.stenosis_detection_pipeline?.segmentation_valid == null ? 'Not reported' : analysis.stenosis_detection_pipeline.segmentation_valid ? 'Valid' : 'Invalid'],
              ['Candidate regions', analysis?.candidate_regions?.length ?? 'Not analyzed'],
              ['Model confidence', analysis?.confidence_score == null ? 'Not returned / not calibrated' : formatBenchmarkMetric(analysis.confidence_score)],
              ['Pipeline status', analysis?.stenosis_detection_pipeline?.status || (analysis?.analyzed ? 'Completed' : analysis?.status || 'Not run')],
            ].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><dt className="text-xs font-medium text-slate-500">{label}</dt><dd className="mt-1 text-sm text-slate-800">{value}</dd></div>)}
          </dl>
          {analysis?.analysis_warning && <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-5 text-slate-700">{analysis.analysis_warning}</p>}
          <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
            {analysis?.analyzed
              ? 'Manual clinician review is recommended. The current backend does not return a calibrated confidence or uncertainty score for this analysis.'
              : 'Run the saved backend analysis above to inspect available quality and pipeline statuses. No uncertainty score is synthesized.'}
          </p>
        </div>
      </>}

      {slug === 'multiview' && <>
        {caseData?.fileInfo?.mediaKind === 'video' && <CineFrameComparison caseId={caseId} />}
        {caseData?.fileInfo?.mediaKind === 'dicom' && frameCount > 1
          ? <div className="grid gap-4 xl:grid-cols-2">
            {[{ title: 'Study frame A', frame: frameA, setFrame: setFrameA }, { title: 'Study frame B', frame: frameB, setFrame: setFrameB }].map(view => {
              const frame = Math.min(view.frame, frameCount - 1);
              return <section key={view.title} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-bold text-slate-900">{view.title}</h2>
                  <label className="text-xs font-medium text-slate-600">Frame
                    <select value={frame} onChange={event => view.setFrame(Number(event.target.value))} className="ml-2 rounded border border-slate-300 px-2 py-1">
                      {Array.from({ length: frameCount }, (_, index) => <option key={index} value={index}>{index + 1} of {frameCount}</option>)}
                    </select>
                  </label>
                </div>
                <img className="max-h-[560px] w-full rounded bg-slate-950 object-contain" src={caseDicomFrameUrl(caseId, frame)} alt={`${view.title}, frame ${frame + 1}`} />
              </section>;
            })}
            <p className="text-xs leading-5 text-slate-500 xl:col-span-2">These are frames from the selected DICOM study, not separately acquired angiographic angles. This viewer does not perform cross-view registration.</p>
          </div>
          : caseData?.fileInfo?.mediaKind !== 'video' && <div className="space-y-3">
            <Notice>{caseData?.fileInfo?.mediaKind === 'dicom'
              ? 'The selected DICOM contains only one frame. Upload a multi-frame DICOM study or cine angiography video to compare real frames.'
              : 'No multi-frame DICOM or angiography video is available for this case. Upload a real multi-frame study or cine video to compare frames; still-image copies are not created.'}</Notice>
            {caseData && <Link to={`/upload?caseId=${encodeURIComponent(caseData.id)}`} className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-800">Upload a multi-frame study or cine video <ArrowRight size={16} /></Link>}
          </div>}
      </>}

      {slug === 'treatment-comparison' && <>
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <h2 className="font-bold text-slate-900">Compare two case studies for {caseData?.patientId || 'the selected patient'}</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">Choose another case belonging to the same patient to compare its original scan, saved overlay, and returned analysis status side by side.</p>
          </div>
          {samePatientCases.length
            ? <label className="block max-w-2xl text-sm font-medium text-slate-700">Comparison case
              <select value={comparisonCaseId} onChange={event => setComparisonCaseId(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2">
                {samePatientCases.map(item => <option key={item.id} value={item.id}>{item.id} · Patient {item.patientId}</option>)}
              </select>
            </label>
            : <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">A second case for this patient is needed. Create or upload another case for the same patient to enable this comparison.</p>}
          {comparisonError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{comparisonError}</p>}
          <div className="grid gap-4 xl:grid-cols-2">
            <ComparisonStudyCard label="Selected case" study={caseData} analysis={analysis} loading={caseLoading} />
            <ComparisonStudyCard label="Comparison case" study={comparisonCaseData} analysis={comparisonAnalysis} loading={comparisonLoading} />
          </div>
          {comparisonCaseData?.fileInfo?.fileName && !comparisonAnalysis && comparisonCaseData.fileInfo.mediaKind !== 'video' && (
            <button type="button" onClick={runComparisonAnalysis} disabled={comparisonRunning || comparisonLoading} className="rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50">
              {comparisonRunning ? 'Analyzing comparison case…' : 'Run analysis for comparison case'}
            </button>
          )}
          <p className="text-xs leading-5 text-slate-500">The page compares stored case data only. It does not infer treatment response or claim clinical improvement from differences between studies.</p>
        </section>

        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <h2 className="font-bold text-slate-900">Optional approved-report comparison</h2>
            <p className="mt-1 text-sm text-slate-600">Compare stored fields from approved reports when available. The case-study comparison above works independently of report approval.</p>
          </div>
          {reportError && <p role="alert" className="text-sm text-rose-700">{reportError}</p>}
          {patientReports.length < 2
            ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">{patientReports.length === 0 ? 'No approved reports are available yet. Use the case-study comparison above.' : 'A second approved report for this patient is needed for a report-field comparison.'}</p>
            : <>
              <div className="grid gap-4 md:grid-cols-2">
                {[{ label: 'Earlier report', value: beforeReport?.id, setValue: setBeforeReportId }, { label: 'Later report', value: afterReport?.id, setValue: setAfterReportId }].map(select => <label key={select.label} className="block text-sm font-medium text-slate-700">{select.label}
                  <select value={select.value || ''} onChange={event => select.setValue(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2">
                    {patientReports.map(report => <option key={report.id} value={report.id}>{report.date || 'Date unavailable'} · {report.caseId}</option>)}
                  </select>
                </label>)}
              </div>
              {beforeReport?.id === afterReport?.id
                ? <p role="alert" className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">Choose two different approved reports.</p>
                : <div className="grid gap-4 md:grid-cols-2">
                  {[{ label: 'Earlier report', report: beforeReport }, { label: 'Later report', report: afterReport }].map(item => <article key={item.report.id} className="rounded-lg border border-slate-200 p-4">
                    <h3 className="font-semibold text-slate-900">{item.label} · {item.report.date || 'Date unavailable'}</h3>
                    <p className="mt-1 text-xs text-slate-500">Case {item.report.caseId}</p>
                    <p className="mt-3 text-sm text-slate-700">Recorded severity: {item.report.severity || 'Not recorded'}</p>
                    <p className="mt-1 text-sm text-slate-700">Recorded narrowing: {item.report.narrowing_percentage == null ? 'Not recorded' : `${item.report.narrowing_percentage}%`}</p>
                    <p className="mt-2 text-xs text-slate-500">{item.report.summary || 'No report summary recorded.'}</p>
                  </article>)}
                </div>}
              <button type="button" onClick={downloadComparisonReport} disabled={beforeReport?.id === afterReport?.id} className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-50"><Download size={16} />Download report comparison (JSON)</button>
            </>}
        </section>
      </>}

      {slug === 'pacs' && <>
        <Notice>Setup page only. This validates URL format in your browser and does not connect to a PACS, send credentials, or transfer medical data.</Notice>
        <div className="grid gap-6 lg:grid-cols-[1fr_0.8fr]">
          <form onSubmit={event => {
            event.preventDefault();
            try {
              const parsed = new URL(endpoint);
              if (!['https:', 'http:'].includes(parsed.protocol) || !parsed.hostname) throw new Error('Use an http or https URL with a host name.');
              setEndpointMessage(`URL format looks valid (${parsed.protocol}//${parsed.host}). No network connection was attempted.`);
            } catch (error) {
              setEndpointMessage(error.message || 'Enter a valid http or https URL.');
            }
          }} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-bold text-slate-900">DICOMweb endpoint</h2>
            <label className="block text-sm font-medium text-slate-700">Base URL
              <input value={endpoint} onChange={event => setEndpoint(event.target.value)} type="url" placeholder="https://pacs.example.org/dicom-web" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm" />
            </label>
            <label className="block text-sm font-medium text-slate-700">Protocol
              <select defaultValue="DICOMweb (QIDO-RS / WADO-RS)" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2">
                <option>DICOMweb (QIDO-RS / WADO-RS)</option>
                <option>DICOMweb (QIDO-RS / WADO-RS / STOW-RS)</option>
              </select>
            </label>
            <button type="submit" className="rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-800">Validate URL format</button>
            {endpointMessage && <p role="status" className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">{endpointMessage}</p>}
          </form>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <h2 className="font-bold text-slate-900">Before connecting a hospital system</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>Obtain approval from the hospital's PACS and security administrators.</li>
              <li>Configure authentication, network controls, and audit logging on a secured backend.</li>
              <li>Test with approved de-identified studies and validate DICOM metadata handling.</li>
              <li>Never place PACS credentials or patient information in this demo form.</li>
            </ul>
          </div>
        </div>
      </>}
    </div>
  );
}

export default function FeatureLab({ pageSlug }) {
  const { feature: slug } = useParams();
  const activeSlug = pageSlug || slug;
  if (!activeSlug) return <FeatureOverview />;
  if (!FEATURES.some(item => item.slug === activeSlug)) return <Navigate to="/feature-lab" replace />;
  return <FeatureContent key={activeSlug} slug={activeSlug} />;
}
