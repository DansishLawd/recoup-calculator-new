"use client";
import React, { useMemo, useState } from "react";
import { Download, Info } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  Legend,
  CartesianGrid,
} from "recharts";

// Format helpers
const fmtMoney = (n) => {
  const x = Number(n) || 0;
  if (!isFinite(x)) return "$0";
  if (Math.abs(x) < 1000)
    return x.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 2 });
  if (Math.abs(x) < 1_000_000)
    return (x / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 }) + "k";
  return (x / 1_000_000).toLocaleString(undefined, { maximumFractionDigits: 2 }) + "M";
};
const fmtNum = (n) => (Number.isFinite(n) ? Number(n).toLocaleString() : "0");
const clampPct = (v) => Math.max(0, Math.min(100, Number(v) || 0));
const toRate = (pct) => clampPct(pct) / 100;

function Section({ title, children, right }) {
  return (
    <div className="bg-zinc-900/40 border border-zinc-800 rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-zinc-100 text-lg font-semibold">{title}</h2>
        {right}
      </div>
      {children}
    </div>
  );
}

function LabeledInput({ label, value, onChange, step = "any", min, max, type = "number", suffix, hint }) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center gap-2 text-sm text-zinc-300">
        <span>{label}</span>
        {hint && (
          <span title={hint} className="inline-flex items-center text-zinc-400">
            <Info size={14} />
          </span>
        )}
      </div>
      <div className="relative">
        <input
          type={type}
          value={value}
          step={step}
          min={min}
          max={max}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-600"
        />
        {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 text-sm">{suffix}</span>}
      </div>
    </label>
  );
}

function Stat({ label, value, sub }) {
  return (
    <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-4">
      <div className="text-xs uppercase tracking-wide text-zinc-400">{label}</div>
      <div className="text-2xl font-semibold text-zinc-100 mt-1">{value}</div>
      {sub && <div className="text-xs text-zinc-400 mt-1">{sub}</div>}
    </div>
  );
}

export default function RecoupmentCalculator() {
  // Sensible defaults
  const [perStreamNet, setPerStreamNet] = useState(0.0038); // master $/stream
  const [streams, setStreams] = useState(1000000);
  const [otherIncome, setOtherIncome] = useState(0);
  const [distPct, setDistPct] = useState(0); // 0% if DistroKid-style
  const [budget, setBudget] = useState(1500);
  const [advance, setAdvance] = useState(0);
  const [artistPct, setArtistPct] = useState(50);

  // Producer (set to 0 to ignore)
  const [producerPct, setProducerPct] = useState(0);
  const [producerOffTop, setProducerOffTop] = useState(true);

  // Publishing defaults
  const [pubRate, setPubRate] = useState(0.0007); // publishing $/stream
  const [pubAdminPct, setPubAdminPct] = useState(15); // Songtrust-like
  const [w1, setW1] = useState(50); // artist
  const [w2, setW2] = useState(50); // you/label
  const [w3, setW3] = useState(0);
  const [artistWriterIdx, setArtistWriterIdx] = useState(0);
  const [labelWriterIdx, setLabelWriterIdx] = useState(1);

  const rates = {
    dist: toRate(distPct),
    artist: toRate(artistPct),
    label: 1 - toRate(artistPct),
    producer: toRate(producerPct),
    pubAdmin: toRate(pubAdminPct),
  };

  // Master math
  const recoupBalance = Math.max(0, Number(budget) + Number(advance));
  const grossMaster = Number(streams) * Number(perStreamNet) + Number(otherIncome);
  const distFee = grossMaster * rates.dist;
  const afterDist = grossMaster - distFee;
  const producerOffTopAmt = producerOffTop ? afterDist * rates.producer : 0;
  const baseForLabel = Math.max(0, afterDist - producerOffTopAmt);
  const recoupApplied = Math.min(baseForLabel, recoupBalance);
  const postRecoupPool = Math.max(0, baseForLabel - recoupApplied);
  const labelShare = postRecoupPool * rates.label;
  const artistShare = postRecoupPool * rates.artist;
  const labelPayout = recoupApplied + labelShare;
  const artistPayout = artistShare;
  const producerPayout = producerOffTopAmt + (!producerOffTop ? labelShare * rates.producer : 0);

  const effectiveStreamDollarForRecoup =
    Number(perStreamNet) * (1 - rates.dist) * (producerOffTop ? (1 - rates.producer) : 1);
  const breakEvenStreams =
    effectiveStreamDollarForRecoup > 0 ? Math.ceil(recoupBalance / effectiveStreamDollarForRecoup) : Infinity;

  // Publishing math
  const writers = [clampPct(w1), clampPct(w2), clampPct(w3)];
  const totalWriterPct = writers.reduce((a, b) => a + b, 0);
  const normalized = totalWriterPct === 0 ? [100, 0, 0] : writers.map((p) => (p / totalWriterPct) * 100);
  const pubGross = Number(streams) * Number(pubRate);
  const pubAdminFee = pubGross * rates.pubAdmin;
  const pubNet = pubGross - pubAdminFee;
  const pubWriterAmounts = normalized.map((pct) => (pubNet * pct) / 100);
  const artistPub = pubWriterAmounts[artistWriterIdx] ?? 0;
  const labelPub = pubWriterAmounts[labelWriterIdx] ?? 0;

  // Combined totals
  const artistTotal = artistPayout + artistPub;
  const labelTotal = labelPayout + labelPub;

  // Slider bounds
  const sliderMax = Number.isFinite(breakEvenStreams) ? Math.max(10_000_000, Math.ceil(breakEvenStreams * 2)) : 10_000_000;

  // Scenario calculator
  const scenarioCalc = (s) => {
    const g = s * Number(perStreamNet) + Number(otherIncome);
    const df = g * rates.dist;
    const ad = g - df;
    const pot = producerOffTop ? ad - ad * rates.producer : ad;
    const rec = Math.min(pot, recoupBalance);
    const post = Math.max(0, pot - rec);
    const lShare = post * rates.label;
    const aShare = post * rates.artist;
    const pShare = producerOffTop ? ad * rates.producer : lShare * rates.producer;

    const pg = s * Number(pubRate);
    const pfee = pg * rates.pubAdmin;
    const pnet = pg - pfee;
    const pWriterAmts = normalized.map((pct) => (pnet * pct) / 100);
    const aPub = pWriterAmts[artistWriterIdx] ?? 0;
    const lPub = pWriterAmts[labelWriterIdx] ?? 0;

    return {
      s,
      rec,
      lMaster: rec + lShare,
      aMaster: aShare,
      prod: pShare,
      aPub,
      lPub,
      aTotal: aShare + aPub,
      lTotal: (rec + lShare) + lPub,
    };
  };

  const chartData = useMemo(() => {
    const current = scenarioCalc(streams);
    const be = scenarioCalc(Number.isFinite(breakEvenStreams) ? breakEvenStreams : 0);
    return [
      { label: "Break-even", labelPayout: be.lMaster, artistPayout: be.aMaster, producerPayout: be.prod, artistTotal: be.aTotal, labelTotal: be.lTotal },
      { label: "Current", labelPayout: current.lMaster, artistPayout: current.aMaster, producerPayout: current.prod, artistTotal: current.aTotal, labelTotal: current.lTotal },
    ];
  }, [streams, perStreamNet, otherIncome, distPct, budget, advance, artistPct, producerPct, producerOffTop, pubRate, pubAdminPct, w1, w2, w3, artistWriterIdx, labelWriterIdx]);

  const onExport = () => window.print();

  return (
    <div className="min-h-screen w-full bg-zinc-950 text-zinc-100">
      <div className="max-w-6xl mx-auto px-4 py-8">
        <header className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Recoupment + Split Waterfall</h1>
            <p className="text-zinc-400 text-sm mt-1">
              Master recoupment + Publishing splits with combined totals.
            </p>
          </div>
          <button
            onClick={onExport}
            className="inline-flex items-center gap-2 rounded-xl px-3 py-2 border border-zinc-700 bg-zinc-900"
            title="Export a one-page PDF via your browser's Print dialog"
          >
            <Download size={16} /> Export PDF
          </button>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* LEFT: Inputs */}
          <div className="space-y-6">
            <Section title="Money coming in (Master)">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <LabeledInput label="Money per play (master)" hint="About how much lands per stream to the master side (e.g., $0.0038)." value={perStreamNet} onChange={(v) => setPerStreamNet(Number(v))} step="0.0001" min={0} suffix="$ / stream" />
                <LabeledInput label="Other master money" hint="YouTube/UGC, SoundExchange (master), sync fees, etc." value={otherIncome} onChange={(v) => setOtherIncome(Number(v))} step="0.01" min={0} suffix="$" />
                <div className="md:col-span-2">
                  <label className="block space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm text-zinc-300">
                        <span>Streams</span>
                        <span title="Total plays we're estimating" className="text-zinc-400"><Info size={14} /></span>
                      </div>
                      <span className="text-sm text-zinc-300 font-medium">{fmtNum(streams)}</span>
                    </div>
                    <input type="range" min={0} max={sliderMax} step={1000} value={streams} onChange={(e) => setStreams(Number(e.target.value))} className="w-full accent-emerald-500" />
                  </label>
                </div>
              </div>
            </Section>

            <Section title="Fees & costs (Master)">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <LabeledInput label="Distributor fee" hint="The distro's % before anyone else (e.g., 0% if DistroKid, 15% for some distributors)." value={distPct} onChange={(v) => setDistPct(Number(v))} step="0.1" min={0} max={100} suffix="%" />
                <LabeledInput label="Our budget (recouped)" hint="Promo spend we recoup first (ads, artwork, mix/master, video, PR)." value={budget} onChange={(v) => setBudget(Number(v))} step="1" min={0} suffix="$" />
                <LabeledInput label="Advance (recouped)" hint="Upfront cash to artist; also recouped first." value={advance} onChange={(v) => setAdvance(Number(v))} step="1" min={0} suffix="$" />
                <LabeledInput label="Artist % after recoup (master)" hint="Artist's share of master profits once recoup is complete." value={artistPct} onChange={(v) => setArtistPct(Number(v))} step="0.5" min={0} max={100} suffix="%" />
              </div>

              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                <LabeledInput label="Producer cut" hint="Optional % of master to producer." value={producerPct} onChange={(v) => setProducerPct(Number(v))} step="0.5" min={0} max={100} suffix="%" />
                <label className="flex items-center gap-2 text-sm text-zinc-300">
                  <input type="checkbox" checked={producerOffTop} onChange={(e) => setProducerOffTop(e.target.checked)} className="accent-emerald-500" />
                  Pay producer off-top (before recoup/splits)
                </label>
              </div>
            </Section>

            <Section title="Publishing">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <LabeledInput label="Publishing per play" hint="Estimated $ per stream to publishing (mechanicals + performance)." value={pubRate} onChange={(v) => setPubRate(Number(v))} step="0.0001" min={0} suffix="$ / stream" />
                <LabeledInput label="Admin fee % (e.g., Songtrust 15%)" value={pubAdminPct} onChange={(v) => setPubAdminPct(Number(v))} step="0.5" min={0} max={100} suffix="%" />
                <LabeledInput label="Writer 1 %" value={w1} onChange={(v) => setW1(Number(v))} step="0.1" min={0} max={100} suffix="%" />
                <LabeledInput label="Writer 2 %" value={w2} onChange={(v) => setW2(Number(v))} step="0.1" min={0} max={100} suffix="%" />
                <LabeledInput label="Writer 3 %" value={w3} onChange={(v) => setW3(Number(v))} step="0.1" min={0} max={100} suffix="%" />
                <label className="text-sm text-zinc-300">
                  <div className="mb-1">Which writer is the <strong>Artist</strong>?</div>
                  <select value={artistWriterIdx} onChange={(e) => setArtistWriterIdx(Number(e.target.value))} className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-zinc-100">
                    <option value={0}>Writer 1</option>
                    <option value={1}>Writer 2</option>
                    <option value={2}>Writer 3</option>
                  </select>
                </label>
                <label className="text-sm text-zinc-300">
                  <div className="mb-1">Which writer is <strong>You / Label</strong>?</div>
                  <select value={labelWriterIdx} onChange={(e) => setLabelWriterIdx(Number(e.target.value))} className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-zinc-100">
                    <option value={0}>Writer 1</option>
                    <option value={1}>Writer 2</option>
                    <option value={2}>Writer 3</option>
                  </select>
                </label>
              </div>
              <p className="text-xs text-zinc-400 mt-3">Tip: Writer %s don't need to add to 100 — we'll normalize them for you.</p>
            </Section>
          </div>

          {/* RIGHT: Outputs */}
          <div className="space-y-6">
            <Section title="Key results" right={<div className="text-xs text-zinc-400">Master + Publishing</div>}>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <Stat label="Break-even (master streams)" value={Number.isFinite(breakEvenStreams) ? fmtNum(breakEvenStreams) : "N/A"} sub="When budget/advance repaid" />
                <Stat label="Artist (master)" value={fmtMoney(artistPayout)} sub={`${fmtNum(streams)} streams`} />
                <Stat label="Label (master)" value={fmtMoney(labelPayout)} sub={`${fmtNum(streams)} streams`} />
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
                <Stat label="Publishing gross" value={fmtMoney(pubGross)} sub="streams × pub rate" />
                <Stat label="Admin fee" value={fmtMoney(pubAdminFee)} sub={`${clampPct(pubAdminPct)}%`} />
                <Stat label="Artist (publishing)" value={fmtMoney(artistPub)} sub={`Writer ${artistWriterIdx + 1}`} />
                <Stat label="Label (publishing)" value={fmtMoney(labelPub)} sub={`Writer ${labelWriterIdx + 1}`} />
              </div>

              <div className="grid grid-cols-2 md:grid-cols-2 gap-4 mt-4">
                <Stat label="Artist TOTAL" value={fmtMoney(artistTotal)} sub="Master + Publishing" />
                <Stat label="Label TOTAL" value={fmtMoney(labelTotal)} sub="Master + Publishing" />
              </div>

              <div className="mt-6 h-64 bg-zinc-900/30 border border-zinc-800 rounded-2xl p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeOpacity={0.1} />
                    <XAxis dataKey="label" tick={{ fill: "#a1a1aa" }} />
                    <YAxis tick={{ fill: "#a1a1aa" }} />
                    <RechartsTooltip formatter={(v) => fmtMoney(Number(v))} contentStyle={{ background: "#0a0a0a", border: "1px solid #27272a", borderRadius: 12, color: "#e4e4e7" }} />
                    <Legend />
                    {/* Color-coded bars */}
                    <Bar dataKey="labelPayout" name="Label payout" stackId="a" fill="#22c55e" />{/* green */}
                    <Bar dataKey="artistPayout" name="Artist payout" stackId="a" fill="#3b82f6" />{/* blue */}
                    <Bar dataKey="producerPayout" name="Producer" stackId="a" fill="#eab308" />{/* yellow */}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Section>

            <Section title="Plain-English explainer">
              <ul className="list-disc pl-5 space-y-2 text-sm text-zinc-300">
                <li><strong>Master money</strong> = streams × money-per-play (master) + other master income.</li>
                <li><strong>Distributor fee</strong> comes off the top → then budget/advance recoup → then you split master profits by %.</li>
                <li><strong>Publishing money</strong> = streams × publishing-per-play. Admin (e.g., Songtrust) takes its %, the rest splits by writer %s.</li>
                <li><strong>Totals</strong> show each side's Master + Publishing combined.</li>
              </ul>
            </Section>
          </div>
        </div>

        <footer className="mt-10 text-xs text-zinc-500">
          Built for transparent conversations: price budgets, set expectations, and see total payouts.
        </footer>
      </div>
    </div>
  );
}
