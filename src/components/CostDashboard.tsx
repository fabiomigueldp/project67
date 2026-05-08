import { Activity, Clock, DollarSign } from 'lucide-react';
import { formatCost, formatDuration } from '../lib/format';
import type { Session } from '../types';

interface CostDashboardProps {
  session: Session | null;
}

export function CostDashboard({ session }: CostDashboardProps) {
  const cost = session ? session.totalCostTicks : 0;
  const duration = session ? session.totalDuration : 0;
  const blocks = session ? session.blocks.length : 0;

  return (
    <div className="flex items-center gap-6">
      <div className="flex items-center gap-2 text-text-secondary">
        <DollarSign className="w-3.5 h-3.5" />
        <span className="font-mono text-xs tracking-wider">{formatCost(cost)}</span>
      </div>
      <div className="flex items-center gap-2 text-text-secondary">
        <Clock className="w-3.5 h-3.5" />
        <span className="font-mono text-xs tracking-wider">{formatDuration(duration)}</span>
      </div>
      <div className="flex items-center gap-2 text-text-secondary">
        <Activity className="w-3.5 h-3.5" />
        <span className="font-mono text-xs tracking-wider">{blocks}</span>
      </div>
    </div>
  );
}
