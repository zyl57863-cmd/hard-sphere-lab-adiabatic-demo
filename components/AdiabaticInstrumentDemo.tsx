import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Gauge, Pause, Play, RotateCcw, Snowflake, ThermometerSun, Trash2, Wind } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Translation } from '../types';

type ExperimentPhase = 'idle' | 'pressurize' | 'stabilize' | 'release' | 'sealed' | 'recover' | 'result';

interface AdiabaticInstrumentDemoProps {
  t: Translation;
  isDarkMode?: boolean;
  supportsHover?: boolean;
}

interface ExperimentParams {
  p1: number;
  ambientTemp: number;
  volume: number;
  disturbed: boolean;
}

interface SamplePoint {
  time: number;
  pressure: number;
  temperature: number;
  h: number;
  p2: number;
  p3: number;
}

interface ExperimentRecord {
  id: number;
  p1: number;
  p2: number;
  p3: number;
  h1: number;
  h2: number;
  gamma: number;
  relativeError: number;
  ambientTemp: number;
  volume: number;
  disturbed: boolean;
}

const DEFAULT_PARAMS: ExperimentParams = {
  p1: 105,
  ambientTemp: 25,
  volume: 20,
  disturbed: false
};

const P0 = 101.3;
const THEORY_GAMMA = 1.4;
const TOTAL_TIME = 22;
const TIMELINE: Array<{ phase: ExperimentPhase; start: number; end: number }> = [
  { phase: 'pressurize', start: 0, end: 5 },
  { phase: 'stabilize', start: 5, end: 9 },
  { phase: 'release', start: 9, end: 10.4 },
  { phase: 'sealed', start: 10.4, end: 12.2 },
  { phase: 'recover', start: 12.2, end: 20 },
  { phase: 'result', start: 20, end: TOTAL_TIME }
];
const PROCESS_PHASES: ExperimentPhase[] = ['pressurize', 'stabilize', 'release', 'sealed', 'recover', 'result'];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const easeOutCubic = (value: number) => 1 - Math.pow(1 - clamp(value, 0, 1), 3);
const easeInOut = (value: number) => {
  const x = clamp(value, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

const deterministicNoise = (time: number, amplitude: number) => (
  Math.sin(time * 3.7) * amplitude + Math.sin(time * 8.9 + 0.8) * amplitude * 0.36
);

const getPhaseAtTime = (elapsed: number): ExperimentPhase => {
  if (elapsed <= 0) return 'idle';
  const stage = TIMELINE.find(item => elapsed >= item.start && elapsed < item.end);
  return stage?.phase ?? 'result';
};

const getStageProgress = (phase: ExperimentPhase, elapsed: number) => {
  const stage = TIMELINE.find(item => item.phase === phase);
  if (!stage) return phase === 'idle' ? 0 : 1;
  return clamp((elapsed - stage.start) / (stage.end - stage.start), 0, 1);
};

const formatPressure = (value: number) => `${value.toFixed(2)} kPa`;
const formatTemp = (value: number) => `${value.toFixed(1)} °C`;
const formatHeight = (value: number) => `${value.toFixed(2)} kPa`;
const formatGamma = (value: number | null) => (value === null ? '--' : value.toFixed(3));

const getMeasuredValues = (params: ExperimentParams) => {
  const baseH1 = Math.max(0.2, params.p1 - P0);
  const drift = params.disturbed
    ? Math.sin(params.volume * 0.37 + params.ambientTemp * 0.11) * 0.018
    : 0;
  const gammaTarget = clamp(THEORY_GAMMA + drift * 1.8, 1.34, 1.46);
  const h1 = Math.max(0.05, baseH1 * (1 + drift));
  const h2 = clamp(h1 * (1 - 1 / gammaTarget), 0.02, Math.max(0.03, h1 - 0.02));
  const p2Offset = params.disturbed ? drift * 4.5 : 0;

  return {
    p1: P0 + h1,
    p2: P0 + p2Offset,
    p3: P0 + h2,
    h1,
    h2
  };
};

const calculateGamma = (h1: number, h2: number) => {
  if (h1 <= h2 || h2 <= 0) return null;
  return h1 / (h1 - h2);
};

const calculateSample = (elapsed: number, params: ExperimentParams): SamplePoint => {
  const phase = getPhaseAtTime(elapsed);
  const measured = getMeasuredValues(params);
  const ambientK = params.ambientTemp + 273.15;
  const coldTemp = ambientK * Math.pow(P0 / (P0 + measured.h1), (THEORY_GAMMA - 1) / THEORY_GAMMA) - 273.15;
  const recoverScale = clamp(20 / params.volume, 0.5, 1.6);

  let h = 0;
  let temperature = params.ambientTemp;

  if (phase === 'pressurize') {
    const p = easeOutCubic(getStageProgress(phase, elapsed));
    h = measured.h1 * p;
  } else if (phase === 'stabilize') {
    h = measured.h1;
  } else if (phase === 'release') {
    const p = easeInOut(getStageProgress(phase, elapsed));
    h = measured.h1 * (1 - p) + (measured.p2 - P0) * p;
    temperature = params.ambientTemp + (coldTemp - params.ambientTemp) * p;
  } else if (phase === 'sealed') {
    h = measured.p2 - P0;
    temperature = coldTemp;
  } else if (phase === 'recover') {
    const p = easeOutCubic(getStageProgress(phase, elapsed) * recoverScale);
    h = measured.h2 * p;
    temperature = coldTemp + (params.ambientTemp - coldTemp) * p;
  } else if (phase === 'result') {
    h = measured.h2;
    temperature = params.ambientTemp;
  }

  if (params.disturbed && phase !== 'idle') {
    h += deterministicNoise(elapsed, Math.max(0.015, measured.h1 * 0.008));
    temperature += deterministicNoise(elapsed + 1.4, 0.08);
  }

  return {
    time: Number(elapsed.toFixed(2)),
    h,
    pressure: P0 + h,
    temperature,
    p2: measured.p2,
    p3: measured.p3
  };
};

const AdiabaticInstrumentDemo: React.FC<AdiabaticInstrumentDemoProps> = ({
  t,
  isDarkMode = false,
  supportsHover = true
}) => {
  const [params, setParams] = useState<ExperimentParams>(DEFAULT_PARAMS);
  const [elapsed, setElapsed] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [records, setRecords] = useState<ExperimentRecord[]>([]);
  const [currentResultHidden, setCurrentResultHidden] = useState(true);
  const recordedRunRef = useRef<string | null>(null);
  const nextRecordIdRef = useRef(1);

  const labels = t.adiabatic;
  const measured = useMemo(() => getMeasuredValues(params), [params]);
  const gamma = useMemo(() => calculateGamma(measured.h1, measured.h2), [measured]);
  const isValid = params.p1 > P0 && params.ambientTemp > -273 && params.volume > 0;
  const phase = getPhaseAtTime(elapsed);
  const current = useMemo(() => calculateSample(elapsed, params), [elapsed, params]);
  const relativeError = gamma === null ? null : Math.abs((gamma - THEORY_GAMMA) / THEORY_GAMMA) * 100;
  const gammaAverage = useMemo(() => {
    if (records.length === 0) return null;
    return records.reduce((sum, record) => sum + record.gamma, 0) / records.length;
  }, [records]);
  const averageError = gammaAverage === null ? null : Math.abs((gammaAverage - THEORY_GAMMA) / THEORY_GAMMA) * 100;

  useEffect(() => {
    if (!isRunning) return;

    const timer = window.setInterval(() => {
      setElapsed(prev => {
        const next = Math.min(TOTAL_TIME, prev + 0.12);
        if (next >= TOTAL_TIME) {
          window.clearInterval(timer);
          setIsRunning(false);
        }
        return next;
      });
    }, 90);

    return () => window.clearInterval(timer);
  }, [isRunning]);

  useEffect(() => {
    if (elapsed < TOTAL_TIME || gamma === null || relativeError === null) return;

    const runKey = [
      measured.h1.toFixed(4),
      measured.h2.toFixed(4),
      params.ambientTemp.toFixed(2),
      params.volume.toFixed(2),
      params.disturbed ? 'disturbed' : 'ideal'
    ].join('|');

    if (recordedRunRef.current === runKey) return;
    recordedRunRef.current = runKey;

    setRecords(prev => [
      ...prev,
      {
        id: nextRecordIdRef.current++,
        p1: measured.p1,
        p2: measured.p2,
        p3: measured.p3,
        h1: measured.h1,
        h2: measured.h2,
        gamma,
        relativeError,
        ambientTemp: params.ambientTemp,
        volume: params.volume,
        disturbed: params.disturbed
      }
    ]);
  }, [elapsed, gamma, measured.h1, measured.h2, params.ambientTemp, params.disturbed, params.volume, relativeError]);

  const chartData = useMemo(() => (
    Array.from({ length: 91 }, (_, index) => {
      const time = Number(((TOTAL_TIME / 90) * index).toFixed(2));
      const point = calculateSample(time, params);
      return {
        time: point.time,
        pressure: Number(point.pressure.toFixed(2)),
        temperature: Number(point.temperature.toFixed(2)),
        h: Number(point.h.toFixed(2))
      };
    })
  ), [params]);

  const visibleChartData = useMemo(() => {
    const end = phase === 'idle' ? 0.1 : elapsed + 0.2;
    return chartData.filter(point => point.time <= end);
  }, [chartData, elapsed, phase]);

  const pressureRatio = clamp(current.h / Math.max(measured.h1, 0.1), 0, 1);
  const gaugeAngle = (-135 + pressureRatio * 270) * Math.PI / 180;
  const needleX = 690 + Math.cos(gaugeAngle) * 38;
  const needleY = 168 + Math.sin(gaugeAngle) * 38;
  const tempDrop = Math.max(0, params.ambientTemp - current.temperature);
  const coolOpacity = clamp(tempDrop / 3.5, 0.08, 0.78);
  const warmOpacity = clamp((current.temperature - (params.ambientTemp - 4)) / 5, 0.12, 0.52);
  const gasOpacity = clamp(0.26 + pressureRatio * 0.44, 0.25, 0.75);
  const valveOpen = phase === 'release';
  const pumpActive = phase === 'pressurize';

  const stroke = isDarkMode ? '#cbd5e1' : '#1f2937';
  const mutedStroke = isDarkMode ? '#64748b' : '#94a3b8';
  const glassFill = isDarkMode ? 'rgba(15,23,42,0.46)' : 'rgba(255,255,255,0.64)';
  const panelFill = isDarkMode ? 'rgba(15,23,42,0.78)' : 'rgba(248,250,252,0.84)';
  const paperLine = isDarkMode ? '#1e293b' : '#e8eef5';
  const activeFlow = valveOpen ? '#0ea5e9' : '#94a3b8';
  const pressureColor = '#ef4444';
  const tempColor = tempDrop > 0.5 ? '#0ea5e9' : '#f59e0b';
  const gridStroke = isDarkMode ? '#334155' : '#e2e8f0';
  const tooltipShell = isDarkMode
    ? { backgroundColor: '#0f172a', border: '1px solid #334155', color: '#e2e8f0' }
    : { backgroundColor: '#ffffff', border: '1px solid #e2e8f0', color: '#334155' };
  const hoverClass = supportsHover ? 'hover:border-sciblue-300 hover:text-sciblue-600 dark:hover:border-sciblue-600 dark:hover:text-sciblue-300' : '';

  const updateParam = (key: keyof ExperimentParams, rawValue: string | boolean) => {
    setParams(prev => ({
      ...prev,
      [key]: typeof rawValue === 'boolean' ? rawValue : Number(rawValue)
    }));
    recordedRunRef.current = null;
    setElapsed(0);
    setIsRunning(false);
    setCurrentResultHidden(true);
  };

  const startExperiment = () => {
    if (!isValid) return;
    if (elapsed >= TOTAL_TIME) {
      recordedRunRef.current = null;
      setElapsed(0);
    }
    setCurrentResultHidden(false);
    setIsRunning(true);
  };

  const resetExperiment = () => {
    setIsRunning(false);
    setElapsed(0);
    setCurrentResultHidden(true);
    recordedRunRef.current = null;
  };

  const restoreDefaults = () => {
    setIsRunning(false);
    setElapsed(0);
    setParams(DEFAULT_PARAMS);
    setCurrentResultHidden(true);
    recordedRunRef.current = null;
  };

  const hideCurrentResult = () => {
    setCurrentResultHidden(true);
  };

  const deleteRecord = (recordId: number) => {
    setRecords(prev => prev.filter(record => record.id !== recordId));
  };

  const stageProgress = clamp(elapsed / TOTAL_TIME, 0, 1);
  const activeProcessIndex = phase === 'idle' ? -1 : PROCESS_PHASES.indexOf(phase);
  const currentResultVisible = phase === 'result' && !currentResultHidden && gamma !== null && relativeError !== null;
  const formulaSubstitution = gamma === null
    ? '--'
    : `γ = ${measured.h1.toFixed(2)} / (${measured.h1.toFixed(2)} - ${measured.h2.toFixed(2)}) = ${formatGamma(gamma)}`;
  const phaseIcon = phase === 'release'
    ? <Snowflake size={16} className="text-sciblue-500" />
    : phase === 'recover' || phase === 'result'
      ? <ThermometerSun size={16} className="text-amber-500" />
      : phase === 'idle'
        ? <Gauge size={16} className="text-slate-400" />
        : <Wind size={16} className="text-emerald-500" />;

  const controls: Array<{
    key: keyof ExperimentParams;
    label: string;
    value: number;
    min: number;
    max: number;
    step: number;
    unit: string;
    accent: string;
  }> = [
    { key: 'p1', label: labels.p1InputLabel, value: params.p1, min: P0 + 1.2, max: P0 + 8, step: 0.05, unit: 'kPa', accent: 'accent-sciblue-500' },
    { key: 'ambientTemp', label: labels.ambientTempLabel, value: params.ambientTemp, min: 5, max: 40, step: 0.5, unit: '°C', accent: 'accent-amber-500' },
    { key: 'volume', label: labels.volumeLabel, value: params.volume, min: 5, max: 60, step: 1, unit: 'L', accent: 'accent-violet-500' }
  ];

  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="order-3 min-w-0 overflow-hidden rounded-panel border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-700/80 dark:bg-slate-950/35">
        <div className="mb-2.5 flex flex-col gap-2.5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sciblue-500 dark:text-sciblue-300">
              {labels.badge}
            </p>
            <h4 className="mt-0.5 text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {labels.title}
            </h4>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4 lg:w-[500px]">
            <div className="rounded-panel border border-slate-200 bg-white/80 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900/80">
              <p className="text-slate-400 dark:text-slate-500">{labels.pressureShort}</p>
              <p className="mt-0.5 font-data font-bold text-slate-800 dark:text-slate-100">{formatPressure(current.pressure)}</p>
            </div>
            <div className="rounded-panel border border-slate-200 bg-white/80 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900/80">
              <p className="text-slate-400 dark:text-slate-500">{labels.temperatureShort}</p>
              <p className="mt-0.5 font-data font-bold text-slate-800 dark:text-slate-100">{formatTemp(current.temperature)}</p>
            </div>
            <div className="rounded-panel border border-slate-200 bg-white/80 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900/80">
              <p className="text-slate-400 dark:text-slate-500">{labels.heightShort}</p>
              <p className="mt-0.5 font-data font-bold text-slate-800 dark:text-slate-100">{formatHeight(current.h)}</p>
            </div>
            <div className="rounded-panel border border-slate-200 bg-white/80 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900/80">
              <p className="text-slate-400 dark:text-slate-500">{labels.phaseShort}</p>
              <p className="mt-0.5 truncate font-bold text-slate-800 dark:text-slate-100">{labels.phaseNames[phase]}</p>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-panel border border-slate-200 bg-white shadow-inner dark:border-slate-800 dark:bg-slate-900">
          <svg viewBox="0 0 920 520" role="img" aria-label={labels.instrumentAria} className="block h-[290px] w-full sm:h-[320px] lg:h-[340px] xl:h-[370px]">
            <defs>
              <pattern id="adiabatic-paper-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                <path d="M32 0 H0 V32" fill="none" stroke={paperLine} strokeWidth="1" opacity="0.55" />
              </pattern>
              <linearGradient id="adiabatic-bg" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isDarkMode ? '#0f172a' : '#ffffff'} />
                <stop offset="100%" stopColor={isDarkMode ? '#020617' : '#f8fafc'} />
              </linearGradient>
              <radialGradient id="adiabatic-gas" cx="50%" cy="46%" r="58%">
                <stop offset="0%" stopColor="#fde68a" stopOpacity={warmOpacity * 0.78} />
                <stop offset="56%" stopColor="#7dd3fc" stopOpacity={coolOpacity * 0.64} />
                <stop offset="100%" stopColor="#0ea5e9" stopOpacity={gasOpacity * 0.62} />
              </radialGradient>
              <linearGradient id="adiabatic-glass" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.82" />
                <stop offset="54%" stopColor="#e0f2fe" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#94a3b8" stopOpacity="0.16" />
              </linearGradient>
              <clipPath id="adiabatic-bottle-clip">
                <path d="M202 463 L202 296 C202 254 235 236 248 215 C260 194 258 167 258 150 L353 150 C353 167 351 194 363 215 C376 236 410 254 410 296 L410 463 Z" />
              </clipPath>
              <filter id="adiabatic-soft-shadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="12" stdDeviation="14" floodColor="#0f172a" floodOpacity={isDarkMode ? '0.45' : '0.16'} />
              </filter>
            </defs>

            <rect width="920" height="520" fill="url(#adiabatic-bg)" />
            <rect width="920" height="520" fill="url(#adiabatic-paper-grid)" opacity={isDarkMode ? '0.18' : '0.55'} />
            <line x1="74" y1="468" x2="860" y2="468" stroke={mutedStroke} strokeWidth="1.6" opacity="0.72" />

            <g filter="url(#adiabatic-soft-shadow)">
              <path d="M412 156 C497 156 548 156 597 156 C642 156 661 182 661 219 L661 369 C661 394 676 408 700 408 L705 408" fill="none" stroke={stroke} strokeWidth="13" strokeLinecap="round" opacity="0.09" />
              <path d="M412 156 C497 156 548 156 597 156 C642 156 661 182 661 219 L661 369 C661 394 676 408 700 408 L705 408" fill="none" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
              <path d="M412 170 C496 170 548 170 596 170 C629 170 647 188 647 219 L647 369 C647 403 671 422 700 422 L705 422" fill="none" stroke={mutedStroke} strokeWidth="2.2" strokeLinecap="round" opacity="0.72" />
              {pumpActive && (
                <path d="M704 414 C664 414 642 392 642 356 L642 220 C642 190 626 174 596 174 L420 174" fill="none" stroke="#0ea5e9" strokeWidth="3" strokeLinecap="round" strokeDasharray="9 12" opacity="0.84" />
              )}
            </g>

            <g className={pumpActive ? 'animate-pulse' : ''}>
              <rect x="704" y="358" width="147" height="82" rx="8" fill={panelFill} stroke={stroke} strokeWidth="2.4" />
              <rect x="724" y="337" width="90" height="50" rx="9" fill="none" stroke={stroke} strokeWidth="2.4" />
              <rect x="686" y="392" width="27" height="35" rx="5" fill={glassFill} stroke={stroke} strokeWidth="2.4" />
              <rect x="747" y="440" width="103" height="17" rx="5" fill={panelFill} stroke={stroke} strokeWidth="2.4" />
              <rect x="692" y="454" width="178" height="14" rx="4" fill={panelFill} stroke={stroke} strokeWidth="2.4" />
              {Array.from({ length: 7 }).map((_, index) => (
                <line key={index} x1="724" x2="816" y1={374 + index * 10} y2={374 + index * 10} stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
              ))}
              <rect x="754" y="394" width="42" height="44" rx="3" fill={isDarkMode ? '#1e293b' : '#f8fafc'} stroke={stroke} strokeWidth="2.4" />
              {pumpActive && (
                <g>
                  <path d="M696 398 C675 391 660 374 651 352" fill="none" stroke="#0ea5e9" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="7 10" className="animate-pulse" />
                  <circle cx="665" cy="374" r="4" fill="#0ea5e9" />
                </g>
              )}
              <text x="775" y="487" textAnchor="middle" fontSize="14" fill={isDarkMode ? '#cbd5e1' : '#475569'} fontWeight="700">
                {labels.pump}
              </text>
            </g>

            <g>
              <path d="M202 463 L202 296 C202 254 235 236 248 215 C260 194 258 167 258 150 L353 150 C353 167 351 194 363 215 C376 236 410 254 410 296 L410 463 Z" fill="url(#adiabatic-glass)" stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
              <g clipPath="url(#adiabatic-bottle-clip)">
                <rect x="188" y="154" width="240" height="310" fill="url(#adiabatic-gas)" opacity="0.95" />
                <circle cx="291" cy="314" r="122" fill="#38bdf8" opacity={coolOpacity * 0.5} />
                <circle cx="326" cy="220" r="72" fill="#f59e0b" opacity={warmOpacity * 0.38} />
                {valveOpen && (
                  <g opacity="0.75">
                    <path d="M242 205 C272 190 319 188 360 205" fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" strokeDasharray="5 10" />
                    <path d="M220 250 C270 232 334 232 392 250" fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" strokeDasharray="6 12" />
                    <path d="M365 151 C414 115 462 100 512 104" fill="none" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" strokeDasharray="8 12" />
                  </g>
                )}
              </g>
              <path d="M214 460 C238 452 375 452 398 460" fill="none" stroke={mutedStroke} strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
              <path d="M232 455 C255 444 358 444 382 455" fill="none" stroke={mutedStroke} strokeWidth="1.2" opacity="0.42" />
              <path d="M236 300 C236 250 270 228 270 171" fill="none" stroke="#ffffff" strokeWidth="9" strokeLinecap="round" opacity={isDarkMode ? '0.1' : '0.5'} />
              <line x1="306" y1="152" x2="306" y2="454" stroke={mutedStroke} strokeWidth="1" strokeDasharray="5 8" opacity="0.46" />
              <rect x="286" y="142" width="40" height="270" rx="7" fill={isDarkMode ? 'rgba(15,23,42,0.62)' : 'rgba(255,255,255,0.68)'} stroke={stroke} strokeWidth="2.4" />
              <path d="M292 150 L292 403" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity={isDarkMode ? '0.12' : '0.55'} />
              <path d="M266 113 L346 113 L342 149 L270 149 Z" fill={panelFill} stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" />
              <rect x="254" y="132" width="104" height="19" rx="5" fill={panelFill} stroke={stroke} strokeWidth="2.4" />
              <path d="M279 107 C282 76 330 76 333 107" fill="none" stroke={stroke} strokeWidth="2.4" />
              <path d="M275 107 L337 107" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
              <rect x="208" y="452" width="39" height="12" rx="5" fill={panelFill} stroke={stroke} strokeWidth="1.8" />
              <rect x="365" y="452" width="39" height="12" rx="5" fill={panelFill} stroke={stroke} strokeWidth="1.8" />
              <text x="306" y="487" textAnchor="middle" fontSize="14" fill={isDarkMode ? '#cbd5e1' : '#475569'} fontWeight="700">
                {labels.bottle}
              </text>
            </g>

            <g transform="translate(310 88)">
              <rect x="-14" y="-55" width="28" height="53" rx="7" fill={glassFill} stroke={stroke} strokeWidth="2.3" />
              <rect x="-48" y="-1" width="96" height="45" rx="16" fill={glassFill} stroke={stroke} strokeWidth="2.3" />
              <rect x="-93" y="8" width="26" height="41" rx="5" fill={glassFill} stroke={stroke} strokeWidth="2.3" />
              <rect x="67" y="8" width="57" height="29" rx="5" fill={glassFill} stroke={stroke} strokeWidth="2.3" />
              <rect x="119" y="-12" width="20" height="88" rx="10" fill={glassFill} stroke={stroke} strokeWidth="2.3" />
              <circle cx="0" cy="21" r="23" fill="none" stroke={mutedStroke} strokeWidth="1.6" opacity="0.55" />
              <line x1="-71" y1="28" x2="123" y2="28" stroke={activeFlow} strokeWidth={valveOpen ? '5.6' : '2.4'} strokeLinecap="round" opacity={valveOpen ? '0.9' : '1'} />
              <line x1="0" y1="-49" x2="0" y2="44" stroke={valveOpen ? mutedStroke : stroke} strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
              <text x="19" y="95" textAnchor="middle" fontSize="13" fill={valveOpen ? '#0ea5e9' : (isDarkMode ? '#cbd5e1' : '#475569')} fontWeight="700">
                {valveOpen ? labels.valveOpen : labels.valveClosed}
              </text>
            </g>

            <g>
              <circle cx="690" cy="168" r="58" fill={panelFill} stroke={stroke} strokeWidth="2.4" />
              <circle cx="690" cy="168" r="46" fill="none" stroke={mutedStroke} strokeWidth="1" opacity="0.32" />
              <path d="M652 199 A50 50 0 0 1 728 199" fill="none" stroke={mutedStroke} strokeWidth="1.6" opacity="0.65" />
              {[0, 1, 2, 3, 4].map((tick) => {
                const angle = (-135 + tick * 67.5) * Math.PI / 180;
                const x1 = 690 + Math.cos(angle) * 43;
                const y1 = 168 + Math.sin(angle) * 43;
                const x2 = 690 + Math.cos(angle) * 50;
                const y2 = 168 + Math.sin(angle) * 50;
                return <line key={tick} x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />;
              })}
              <line x1="690" y1="168" x2={needleX} y2={needleY} stroke={pressureColor} strokeWidth="3.2" strokeLinecap="round" />
              <circle cx="690" cy="168" r="5.4" fill={pressureColor} />
              <text x="690" y="154" textAnchor="middle" fontSize="13" fill={isDarkMode ? '#cbd5e1' : '#475569'} fontWeight="800">
                P
              </text>
              <text x="690" y="238" textAnchor="middle" fontSize="14" fill={isDarkMode ? '#cbd5e1' : '#475569'} fontWeight="700">
                {formatPressure(current.pressure)}
              </text>
            </g>

            <g>
              <rect x="104" y="68" width="128" height="64" rx="12" fill={panelFill} stroke={isDarkMode ? '#334155' : '#cbd5e1'} />
              <text x="168" y="93" textAnchor="middle" fontSize="13" fill={isDarkMode ? '#cbd5e1' : '#475569'} fontWeight="700">
                {tempDrop > 0.5 ? labels.cooling : labels.roomTemp}
              </text>
              <text x="168" y="115" textAnchor="middle" fontSize="12" fill={tempColor} fontWeight="800">
                {formatTemp(current.temperature)}
              </text>
            </g>

            <g>
              <line x1="452" y1="260" x2="452" y2="420" stroke={mutedStroke} strokeWidth="1.4" />
              {[0, 1, 2, 3, 4].map((tick) => (
                <line key={tick} x1="446" x2="458" y1={420 - tick * 40} y2={420 - tick * 40} stroke={mutedStroke} strokeWidth="1.2" />
              ))}
              <rect x="438" y={420 - pressureRatio * 160} width="28" height={pressureRatio * 160} rx="5" fill="#0ea5e9" opacity="0.18" stroke="#0ea5e9" strokeWidth="1.2" />
              <text x="452" y="246" textAnchor="middle" fontSize="12" fill={isDarkMode ? '#cbd5e1' : '#475569'} fontWeight="800">
                h
              </text>
              <text x="452" y="441" textAnchor="middle" fontSize="11" fill={isDarkMode ? '#94a3b8' : '#64748b'}>
                {formatHeight(current.h)}
              </text>
            </g>
          </svg>
        </div>

        <div className="mt-2.5">
          <div className="mb-2 flex items-center justify-between gap-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>{labels.runningStatus}: {labels.phaseNames[phase]}</span>
            <span className="font-data">{elapsed.toFixed(1)}s / {TOTAL_TIME}s</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full rounded-full bg-gradient-to-r from-sciblue-500 via-emerald-500 to-amber-500 transition-[width] duration-200" style={{ width: `${stageProgress * 100}%` }} />
          </div>
        </div>

        <div className="mt-2.5 rounded-panel border border-slate-200 bg-white/80 p-2.5 dark:border-slate-700 dark:bg-slate-900/70">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              {labels.processTitle}
            </p>
            <span className="rounded-full bg-sciblue-50 px-2.5 py-1 text-xs font-bold text-sciblue-700 dark:bg-sciblue-950/40 dark:text-sciblue-200">
              {labels.phaseNames[phase]}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {PROCESS_PHASES.map((processPhase, index) => {
              const isActive = processPhase === phase;
              const isComplete = activeProcessIndex > index;
              return (
                <div
                  key={processPhase}
                  className={`flex min-h-[46px] items-center gap-2 rounded-panel border px-2.5 py-2 transition ${
                    isActive
                      ? 'border-sciblue-300 bg-sciblue-50 text-sciblue-800 shadow-sm dark:border-sciblue-700 dark:bg-sciblue-950/35 dark:text-sciblue-100'
                      : isComplete
                        ? 'border-emerald-200 bg-emerald-50/80 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/25 dark:text-emerald-200'
                        : 'border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400'
                  }`}
                >
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-data text-[11px] font-bold ${
                    isActive
                      ? 'bg-sciblue-600 text-white'
                      : isComplete
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-300'
                  }`}>
                    {index + 1}
                  </span>
                  <span className="truncate text-xs font-bold">
                    {labels.phaseNames[processPhase]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={isRunning ? () => setIsRunning(false) : startExperiment}
            disabled={!isValid}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-panel px-3 text-sm font-bold text-white transition active:scale-[0.98] ${isValid ? 'bg-slate-900 dark:bg-sciblue-600' : 'bg-slate-300 dark:bg-slate-700'}`}
          >
            {isRunning ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
            {isRunning ? labels.pauseExperiment : elapsed > 0 && elapsed < TOTAL_TIME ? labels.resumeExperiment : labels.startExperiment}
          </button>
          <button
            type="button"
            onClick={resetExperiment}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-panel border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600 transition dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 ${hoverClass}`}
          >
            <RotateCcw size={15} />
            {labels.reset}
          </button>
          <button
            type="button"
            onClick={restoreDefaults}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-panel border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600 transition dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 ${hoverClass}`}
          >
            {labels.restoreDefaults}
          </button>
        </div>
      </div>

      <div className="contents">
        <section className="order-1 rounded-panel border border-slate-200/80 bg-white/85 p-3 dark:border-slate-700/80 dark:bg-slate-900/70">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                {labels.pressureControls}
              </p>
              <h4 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                {labels.stateInputs}
              </h4>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-panel border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <input
                type="checkbox"
                checked={params.disturbed}
                onChange={(event) => updateParam('disturbed', event.target.checked)}
                className="accent-sciblue-500"
              />
              {labels.disturbanceToggle}
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1">
            {controls.map((control) => (
              <label key={control.key} className="block">
                <div className="mb-2 flex items-center justify-between gap-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>{control.label}</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      value={control.value}
                      min={control.min}
                      max={control.max}
                      step={control.step}
                      onChange={(event) => updateParam(control.key, event.target.value)}
                      className="h-8 w-24 rounded-panel border border-slate-200 bg-slate-50 px-2 text-right font-data text-xs text-slate-700 outline-none transition focus:border-sciblue-400 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-sciblue-500"
                    />
                    <span className="w-8 text-slate-400">{control.unit}</span>
                  </div>
                </div>
                <input
                  type="range"
                  value={control.value}
                  min={control.min}
                  max={control.max}
                  step={control.step}
                  onChange={(event) => updateParam(control.key, event.target.value)}
                  className={`w-full ${control.accent}`}
                />
              </label>
            ))}
          </div>

          {!isValid && (
            <div className="mt-4 rounded-panel border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold leading-5 text-amber-700 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-300">
              {labels.validation}
            </div>
          )}
        </section>

        <section className="order-4 rounded-panel border border-slate-200/80 bg-white/85 p-3 dark:border-slate-700/80 dark:bg-slate-900/70">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
            {phaseIcon}
            {labels.phaseNames[phase]}
          </div>
          <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
            {labels.phaseDescriptions[phase]}
          </p>
          <div className="mt-3 rounded-panel border border-indigo-200 bg-indigo-50/65 p-3 dark:border-indigo-900/70 dark:bg-indigo-950/25">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-indigo-600 dark:text-indigo-300">
                {labels.principleTitle}
              </p>
              <span className="rounded-full bg-white/80 px-2 py-1 font-data text-[11px] font-bold text-indigo-700 dark:bg-slate-900/70 dark:text-indigo-200">
                {labels.referenceLabel}: {THEORY_GAMMA.toFixed(2)}
              </span>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <div className="rounded-panel border border-white/80 bg-white/80 px-3 py-2 dark:border-indigo-900/50 dark:bg-slate-900/55">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                  {labels.gammaApprox}
                </p>
                <p className="mt-1 font-data text-base font-black text-slate-900 dark:text-white">
                  {labels.formulaMain}
                </p>
                <p className="mt-1 overflow-x-auto whitespace-nowrap font-data text-xs font-bold text-indigo-700 dark:text-indigo-200">
                  {formulaSubstitution}
                </p>
              </div>
              <div className="rounded-panel border border-white/80 bg-white/80 px-3 py-2 dark:border-indigo-900/50 dark:bg-slate-900/55">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                  {labels.gammaExact}
                </p>
                <p className="mt-1 font-data text-sm font-black text-slate-900 dark:text-white">
                  {labels.formulaExact}
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {labels.formulaExplanation}
                </p>
              </div>
            </div>
            <div className="mt-2 grid gap-1.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
              {[labels.stateOne, labels.stateTwo, labels.stateThree].map((stateText, index) => (
                <div key={stateText} className="flex gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-600 font-data text-[10px] font-bold text-white">
                    {index + 1}
                  </span>
                  <span>{stateText}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
              {labels.airReference}
            </p>
          </div>
        </section>

        <section className="order-2 rounded-panel border border-slate-200/80 bg-white/85 p-3 dark:border-slate-700/80 dark:bg-slate-900/70">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{labels.curveTitle}</h4>
            <span className="font-data text-xs text-slate-400">{labels.timeLabel}</span>
          </div>
          <div className="h-[190px] min-w-0 xl:h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={visibleChartData} margin={{ top: 8, right: 8, bottom: 6, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="time" type="number" domain={[0, TOTAL_TIME]} tick={{ fontSize: 10, fill: isDarkMode ? '#94a3b8' : '#64748b' }} unit="s" />
                <YAxis yAxisId="pressure" width={42} tick={{ fontSize: 10, fill: isDarkMode ? '#94a3b8' : '#64748b' }} domain={['dataMin - 0.5', 'dataMax + 0.5']} />
                <YAxis yAxisId="temperature" orientation="right" width={42} tick={{ fontSize: 10, fill: isDarkMode ? '#94a3b8' : '#64748b' }} domain={['dataMin - 1', 'dataMax + 1']} />
                <Tooltip contentStyle={tooltipShell} formatter={(value: number, name: string) => [Number(value).toFixed(2), name]} labelFormatter={(value) => `${labels.timeLabel}: ${value}s`} />
                <Line yAxisId="pressure" type="monotone" dataKey="pressure" name={labels.pressureCurve} stroke="#0ea5e9" strokeWidth={2.4} dot={false} isAnimationActive={false} />
                <Line yAxisId="temperature" type="monotone" dataKey="temperature" name={labels.temperatureCurve} stroke="#f59e0b" strokeWidth={2.4} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="order-5 rounded-panel border border-slate-200/80 bg-white/85 p-3 dark:border-slate-700/80 dark:bg-slate-900/70">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <CheckCircle2 size={16} className={currentResultVisible ? 'text-emerald-500' : 'text-slate-400'} />
              {labels.resultTitle}
            </div>
            <button
              type="button"
              onClick={hideCurrentResult}
              disabled={!currentResultVisible}
              title={labels.deleteResult}
              className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-panel border px-2.5 text-xs font-bold transition ${
                currentResultVisible
                  ? 'border-rose-200 bg-rose-50 text-rose-600 hover:border-rose-300 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-300 dark:hover:border-rose-700'
                  : 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600'
              }`}
            >
              <Trash2 size={13} />
              {labels.deleteResult}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-panel border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-slate-800/60">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">P1</p>
              <p className="mt-2 font-data text-2xl font-bold text-slate-950 dark:text-white">{currentResultVisible ? measured.p1.toFixed(2) : '--'}</p>
            </div>
            <div className="rounded-panel border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-slate-800/60">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">P2</p>
              <p className="mt-2 font-data text-2xl font-bold text-slate-950 dark:text-white">{currentResultVisible ? measured.p2.toFixed(2) : '--'}</p>
            </div>
            <div className="rounded-panel border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-slate-800/60">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">P3</p>
              <p className="mt-2 font-data text-2xl font-bold text-slate-950 dark:text-white">{currentResultVisible ? measured.p3.toFixed(2) : '--'}</p>
            </div>
            <div className="rounded-panel border border-sciblue-200 bg-sciblue-50/75 p-3 dark:border-sciblue-900/70 dark:bg-sciblue-950/30">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sciblue-600 dark:text-sciblue-300">h1</p>
              <p className="mt-2 font-data text-2xl font-bold text-slate-950 dark:text-white">{currentResultVisible ? measured.h1.toFixed(2) : '--'}</p>
            </div>
            <div className="rounded-panel border border-emerald-200 bg-emerald-50/75 p-3 dark:border-emerald-900/70 dark:bg-emerald-950/30">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-300">h2</p>
              <p className="mt-2 font-data text-2xl font-bold text-slate-950 dark:text-white">{currentResultVisible ? measured.h2.toFixed(2) : '--'}</p>
            </div>
            <div className="rounded-panel border border-violet-200 bg-violet-50/75 p-3 dark:border-violet-900/70 dark:bg-violet-950/30">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-violet-600 dark:text-violet-300">γ</p>
              <p className="mt-2 font-data text-2xl font-bold text-slate-950 dark:text-white">{formatGamma(currentResultVisible ? gamma : null)}</p>
            </div>
            <div className="rounded-panel border border-amber-200 bg-amber-50/75 p-3 dark:border-amber-900/70 dark:bg-amber-950/30">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-600 dark:text-amber-300">{labels.relativeError}</p>
              <p className="mt-2 font-data text-2xl font-bold text-slate-950 dark:text-white">{currentResultVisible && relativeError !== null ? `${relativeError.toFixed(2)}%` : '--'}</p>
            </div>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
            {labels.resultHint}
          </p>
        </section>

        <section className="order-6 rounded-panel border border-slate-200/80 bg-white/85 p-3 dark:border-slate-700/80 dark:bg-slate-900/70">
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                {labels.recordBadge}
              </p>
              <h4 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                {labels.recordTitle}
              </h4>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs sm:min-w-[230px]">
              <div className="rounded-panel border border-violet-200 bg-violet-50/75 px-3 py-2 dark:border-violet-900/70 dark:bg-violet-950/30">
                <p className="font-semibold text-violet-600 dark:text-violet-300">{labels.averageGamma}</p>
                <p className="mt-1 font-data text-lg font-bold text-slate-950 dark:text-white">{formatGamma(gammaAverage)}</p>
              </div>
              <div className="rounded-panel border border-amber-200 bg-amber-50/75 px-3 py-2 dark:border-amber-900/70 dark:bg-amber-950/30">
                <p className="font-semibold text-amber-600 dark:text-amber-300">{labels.averageError}</p>
                <p className="mt-1 font-data text-lg font-bold text-slate-950 dark:text-white">{averageError === null ? '--' : `${averageError.toFixed(2)}%`}</p>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-panel border border-slate-200 dark:border-slate-700">
            <div className="max-h-[220px] overflow-auto">
              <table className="min-w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2 font-bold">{labels.recordNo}</th>
                    <th className="px-3 py-2 font-bold">P1</th>
                    <th className="px-3 py-2 font-bold">P2</th>
                    <th className="px-3 py-2 font-bold">P3</th>
                    <th className="px-3 py-2 font-bold">h1</th>
                    <th className="px-3 py-2 font-bold">h2</th>
                    <th className="px-3 py-2 font-bold">T0</th>
                    <th className="px-3 py-2 font-bold">V</th>
                    <th className="px-3 py-2 font-bold">γ</th>
                    <th className="px-3 py-2 font-bold">{labels.relativeError}</th>
                    <th className="px-3 py-2 font-bold">{labels.recordMode}</th>
                    <th className="px-3 py-2 text-right font-bold">{labels.recordActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-900">
                  {records.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="px-3 py-5 text-center text-slate-400 dark:text-slate-500">
                        {labels.recordEmpty}
                      </td>
                    </tr>
                  ) : (
                    records.map(record => (
                      <tr key={record.id} className="text-slate-600 dark:text-slate-300">
                        <td className="px-3 py-2 font-data font-semibold">{record.id}</td>
                        <td className="px-3 py-2 font-data">{record.p1.toFixed(2)}</td>
                        <td className="px-3 py-2 font-data">{record.p2.toFixed(2)}</td>
                        <td className="px-3 py-2 font-data">{record.p3.toFixed(2)}</td>
                        <td className="px-3 py-2 font-data">{record.h1.toFixed(2)}</td>
                        <td className="px-3 py-2 font-data">{record.h2.toFixed(2)}</td>
                        <td className="px-3 py-2 font-data">{record.ambientTemp.toFixed(1)}</td>
                        <td className="px-3 py-2 font-data">{record.volume.toFixed(0)}</td>
                        <td className="px-3 py-2 font-data font-bold text-slate-900 dark:text-slate-100">{record.gamma.toFixed(3)}</td>
                        <td className="px-3 py-2 font-data">{record.relativeError.toFixed(2)}%</td>
                        <td className="px-3 py-2">{record.disturbed ? labels.disturbedMode : labels.idealMode}</td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => deleteRecord(record.id)}
                            title={labels.deleteRecord}
                            aria-label={`${labels.deleteRecord} ${record.id}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-600 transition hover:border-rose-300 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-300 dark:hover:border-rose-700"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
            {labels.averageHint}
          </p>
        </section>
      </div>
    </div>
  );
};

export default AdiabaticInstrumentDemo;
