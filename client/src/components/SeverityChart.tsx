import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid } from 'recharts';
import type { Severity } from '../types';

const COLORS: Record<Severity, string> = {
  critical: '#fb7185',
  high: '#fb923c',
  medium: '#fbbf24',
  low: '#38bdf8',
};

export function SeverityChart({ counts }: { counts: Record<Severity, number> }) {
  const data: Array<{ name: string; key: Severity; count: number }> = [
    { name: 'Critical', key: 'critical', count: counts.critical },
    { name: 'High', key: 'high', count: counts.high },
    { name: 'Medium', key: 'medium', count: counts.medium },
    { name: 'Low', key: 'low', count: counts.low },
  ];

  return (
    <div className="w-full h-36">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 6, left: -24, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
          <XAxis
            dataKey="name"
            tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 500 }}
            axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: '#64748b', fontSize: 10 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: 'rgba(91,108,249,0.09)' }}
            contentStyle={{
              backgroundColor: 'rgba(13, 17, 26, 0.96)',
              borderColor: 'rgba(255,255,255,0.12)',
              borderRadius: '10px',
              fontSize: '12px',
              color: '#f1f5f9',
              boxShadow: '0 10px 25px rgba(0,0,0,0.45)',
            }}
          />
          <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={38}>
            {data.map((entry) => (
              <Cell key={entry.key} fill={COLORS[entry.key]} fillOpacity={0.9} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
