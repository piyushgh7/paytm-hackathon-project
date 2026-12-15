'use client';

import React, { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Calendar, TrendingUp } from 'lucide-react';
import { formatCompactINR, formatINR } from '@/lib/format';
import { DailyTelemetry, MerchantPersona } from '@/types/credit';

interface SoundboxTelemetryChartProps {
  merchant: MerchantPersona;
  crunchHeadline?: string;
  projectedGap?: number;
}

type RangeFilter = '90D' | '30D' | '14D';

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    payload?: DailyTelemetry;
  }>;
}

function CustomTooltip({ active, payload }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg">
      <div className="mb-1.5 flex items-center justify-between gap-4 border-b border-slate-100 pb-1">
        <span className="font-bold text-[#002970]">
          {row.label} ({row.dayOfWeek})
        </span>
        {row.isCrunchWindow && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-[#D97706]">
            Crunch Window
          </span>
        )}
      </div>
      <div className="space-y-1 text-slate-700">
        <div className="flex justify-between gap-4">
          <span>Daily UPI Volume:</span>
          <span className="font-bold text-[#002970]">{formatINR(row.upiVolume)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span>7-Day Moving Avg:</span>
          <span className="font-semibold text-[#00BAF2]">{formatINR(row.movingAvg7d)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span>Txns / Unique Buyers:</span>
          <span className="font-medium">
            {row.txnCount} / {row.uniqueCustomers}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span>Refunds / Uptime:</span>
          <span className="font-medium">
            {formatINR(row.refundAmt)} ({row.soundboxUptimePct}%)
          </span>
        </div>
      </div>
    </div>
  );
}

export function SoundboxTelemetryChart({
  merchant,
  crunchHeadline,
  projectedGap,
}: SoundboxTelemetryChartProps) {
  const [range, setRange] = useState<RangeFilter>('90D');

  const chartData = useMemo(() => {
    const days = range === '90D' ? 90 : range === '30D' ? 30 : 14;
    return merchant.telemetry.slice(-days);
  }, [merchant.telemetry, range]);

  const crunchBounds = useMemo(() => {
    const crunchDays = chartData.filter((d) => d.isCrunchWindow);
    if (crunchDays.length === 0) return null;
    return {
      x1: crunchDays[0].label,
      x2: crunchDays[crunchDays.length - 1].label,
    };
  }, [chartData]);

  const gapAmount = projectedGap ?? merchant.crunchWindowMeta.estimatedGap;
  const headline = crunchHeadline || merchant.crunchWindowMeta.title;

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#00BAF2]" />
            <h3 className="text-sm font-bold text-[#002970] sm:text-base">
              90-Day Soundbox Cash-Flow Telemetry
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Daily UPI settlements, 7-day moving average &amp; AI-predicted working-capital crunch window
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            {(['90D', '30D', '14D'] as RangeFilter[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  range === r
                    ? 'bg-[#002970] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Crunch Window Banner */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" />
          <span className="font-bold">AI-Predicted Cash Crunch Window:</span>
          <span className="font-medium">{headline}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 text-amber-800">
            <Calendar className="h-3.5 w-3.5" />
            {merchant.crunchWindowMeta.startDate} – {merchant.crunchWindowMeta.endDate}
          </span>
          <span className="rounded-full bg-[#D97706] px-2.5 py-0.5 font-bold text-white">
            Projected Gap: {formatINR(gapAmount)}
          </span>
        </div>
      </div>

      {/* Chart */}
      <div className="h-64 w-full sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="upiGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#00BAF2" stopOpacity={0.32} />
                <stop offset="95%" stopColor="#00BAF2" stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#64748B' }}
              tickLine={false}
              axisLine={{ stroke: '#E2E8F0' }}
              minTickGap={range === '90D' ? 24 : 12}
            />
            <YAxis
              tickFormatter={(val: number) => formatCompactINR(val)}
              tick={{ fontSize: 11, fill: '#64748B' }}
              tickLine={false}
              axisLine={false}
              width={56}
            />
            <Tooltip content={<CustomTooltip />} />
            {crunchBounds && (
              <ReferenceArea
                x1={crunchBounds.x1}
                x2={crunchBounds.x2}
                fill="#D97706"
                fillOpacity={0.14}
                stroke="#D97706"
                strokeOpacity={0.45}
                strokeDasharray="4 4"
              />
            )}
            <Area
              type="monotone"
              dataKey="upiVolume"
              name="Daily UPI Settlement"
              stroke="#00BAF2"
              strokeWidth={2}
              fill="url(#upiGradient)"
              activeDot={{ r: 5, fill: '#002970', stroke: '#00BAF2', strokeWidth: 2 }}
            />
            <Line
              type="monotone"
              dataKey="movingAvg7d"
              name="7-Day Moving Avg"
              stroke="#002970"
              strokeWidth={2.2}
              dot={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Legend */}
      <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#00BAF2]" />
          <span>Daily Soundbox UPI Settlement</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-[#002970]" />
          <span>7-Day Moving Average</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-3.5 rounded-sm border border-dashed border-[#D97706] bg-amber-500/20" />
          <span>AI-Predicted Crunch Window</span>
        </div>
      </div>
    </div>
  );
}

