import { ChartColumn } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState, QueryState } from '@/components/States';
import { useScorecard } from '@/hooks/queries';

const axis = { stroke: '#3F4943', fontSize: 12, tickLine: false, axisLine: false };
const grid = <CartesianGrid vertical={false} stroke="#BEC9C1" />;

function ChartTooltip({ active, payload, label, unit }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-raised px-3 py-2 text-sm shadow-lg">
      <p className="text-muted">Over {label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="font-semibold tabular-nums">{p.value} {unit}</span>
        </p>
      ))}
    </div>
  );
}

/** One row per over with each innings as a column. */
function toRows(innings) {
  const totals = innings.map(() => 0);
  const length = Math.max(...innings.map((i) => i.overSummaries.length));
  return Array.from({ length }, (_, index) => {
    const row = { over: index + 1 };
    innings.forEach((i, n) => {
      const over = i.overSummaries[index];
      if (!over) return;
      totals[n] += over.runs;
      row[`runs${n}`] = over.runs;
      row[`total${n}`] = totals[n];
      row[`wickets${n}`] = over.wickets;
      row[`rate${n}`] = over.runRate;
    });
    return row;
  });
}

export function MatchStats({ matchId }) {
  const query = useScorecard(matchId);
  return (
    <QueryState query={query} rows={6}>
      {({ innings }) => {
        if (innings.length === 0) return <EmptyState icon={ChartColumn} title="No statistics yet">Charts appear after the first ball.</EmptyState>;
        const rows = toRows(innings);
        return (
          <div className="space-y-8 p-4 sm:p-5">
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {innings.map((i) => (
                <li key={i.number} className="flex items-center gap-2">
                  <span aria-hidden="true" className="size-3 rounded-sm" style={{ background: i.battingTeam.color }} />
                  {i.battingTeam.name}
                </li>
              ))}
            </ul>
            <figure>
              <figcaption className="mb-3 font-semibold">Total after each over</figcaption>
              <ResponsiveContainer width="100%" height={230}>
                <LineChart data={rows} margin={{ left: -16, right: 8, top: 6 }}>
                  {grid}
                  <XAxis dataKey="over" {...axis} /><YAxis allowDecimals={false} {...axis} />
                  <Tooltip content={<ChartTooltip unit="runs" />} cursor={{ stroke: '#3F4943' }} />
                  {innings.map((i, n) => (
                    <Line key={i.number} dataKey={`total${n}`} name={i.battingTeam.name} stroke={i.battingTeam.color} strokeWidth={2}
                      dot={rows.length === 1} activeDot={{ r: 5, stroke: '#FFFFFF', strokeWidth: 2 }} isAnimationActive={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </figure>
            <figure>
              <figcaption className="mb-3 font-semibold">Runs in each over</figcaption>
              <ResponsiveContainer width="100%" height={210}>
                <BarChart data={rows} margin={{ left: -16, right: 8, top: 6 }} barGap={2}>
                  {grid}
                  <XAxis dataKey="over" {...axis} /><YAxis allowDecimals={false} {...axis} />
                  <Tooltip content={<ChartTooltip unit="runs" />} cursor={{ fill: '#EBEFEA' }} />
                  {innings.map((i, n) => (
                    <Bar key={i.number} dataKey={`runs${n}`} name={i.battingTeam.name} fill={i.battingTeam.color} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </figure>
            <figure>
              <figcaption className="mb-3 font-semibold">Run rate after each over</figcaption>
              <ResponsiveContainer width="100%" height={210}>
                <LineChart data={rows} margin={{ left: -16, right: 8, top: 6 }}>
                  {grid}
                  <XAxis dataKey="over" {...axis} /><YAxis {...axis} />
                  <Tooltip content={<ChartTooltip unit="an over" />} cursor={{ stroke: '#3F4943' }} />
                  {innings.map((i, n) => (
                    <Line key={i.number} dataKey={`rate${n}`} name={i.battingTeam.name} stroke={i.battingTeam.color} strokeWidth={2}
                      dot={rows.length === 1} activeDot={{ r: 5, stroke: '#FFFFFF', strokeWidth: 2 }} isAnimationActive={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </figure>
            <details className="text-sm">
              <summary className="cursor-pointer py-2 font-semibold">Show the numbers as a table</summary>
              <div className="overflow-x-auto">
                <table className="mt-2 w-full text-right tabular-nums">
                  <thead className="text-muted">
                    <tr><th scope="col" className="py-2 text-left font-medium">Over</th>
                      {innings.map((i) => <th key={i.number} scope="col" className="px-2 font-medium">{i.battingTeam.name} runs (wickets)</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-line/50">
                    {rows.map((row) => (
                      <tr key={row.over}><th scope="row" className="py-2 text-left font-medium">{row.over}</th>
                        {innings.map((i, n) => <td key={i.number} className="px-2">{row[`runs${n}`] === undefined ? '' : `${row[`runs${n}`]} (${row[`wickets${n}`]})`}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
        );
      }}
    </QueryState>
  );
}
