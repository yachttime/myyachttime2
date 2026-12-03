import { useEffect, useState } from 'react';
import { CalendarOff, Check, X, Clock, Users, Snowflake } from 'lucide-react';
import { Yacht, OffseasonTripRequest, logYachtActivity } from '../../lib/supabase';
import { supabase } from '../../lib/supabase';

interface OffseasonRequestsPanelProps {
  allYachts: Yacht[];
  effectiveYachtId?: string | null;
  effectiveRole?: string;
  currentUserId?: string;
  userName: string;
  onChanged: () => void;
}

interface RequestWithYacht extends OffseasonTripRequest {
  yachts?: { name: string } | null;
  booking?: { start_date: string; end_date: string } | null;
}

const fmtTimestamp = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    timeZone: 'America/Phoenix',
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });

// "2026-05-22T18:00:00+00:00" → Arizona date, no timezone shift
const toAZDate = (ts: string) =>
  new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/Phoenix' });

const fmtDate = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export default function OffseasonRequestsPanel({
  allYachts, effectiveYachtId, effectiveRole, currentUserId, userName, onChanged,
}: OffseasonRequestsPanelProps) {
  const [show, setShow] = useState(false);
  const [requests, setRequests] = useState<RequestWithYacht[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const canDecide = effectiveRole === 'master' || effectiveRole === 'staff' || effectiveRole === 'manager';

  const loadRequests = async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: err } = await supabase
        .from('offseason_trip_requests')
        .select(`
          id, status, requested_at, requested_by, yacht_id,
          yachts:yacht_id ( name ),
          booking:booking_id ( start_date, end_date ),
          user_profiles!offseason_trip_requests_requested_by_fkey ( first_name, last_name, email )
        `)
        .order('requested_at', { ascending: false })
        .limit(200);
      if (err) throw err;

      let all = (data || []) as unknown as RequestWithYacht[];
      // Managers are pinned to their own yacht
      if (effectiveRole === 'manager' && effectiveYachtId) {
        all = all.filter(r => r.yacht_id === effectiveYachtId);
      }
      setRequests(canDecide ? all : []);
    } catch (err: any) {
      setError(err.message || 'Failed to load off-season requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (show) loadRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  const decide = async (request: RequestWithYacht, decision: 'approved' | 'denied') => {
    if (busyId) return;
    setBusyId(request.id);
    setError('');
    try {
      const rpc = decision === 'approved' ? 'approve_offseason_request' : 'deny_offseason_request';
      const { error: rpcError } = await supabase.rpc(rpc, { p_request_id: request.id });
      if (rpcError) throw rpcError;

      const yachtName = request.yachts?.name || 'yacht';
      const requester = [request.user_profiles?.first_name, request.user_profiles?.last_name]
        .filter(Boolean).join(' ') || 'an owner';
      const weekLabel = request.booking?.start_date ? ` — week of ${fmtDate(toAZDate(request.booking.start_date))}` : '';
      try {
        await logYachtActivity(
          request.yacht_id,
          yachtName,
          decision === 'approved'
            ? `Off-season request approved for ${requester}${weekLabel}`
            : `Off-season request denied for ${requester}`,
          currentUserId,
          userName
        );
      } catch { /* activity log must not block the decision */ }

      setMessage(decision === 'approved'
        ? `Request approved — the week now belongs to ${requester}.`
        : 'Request denied. The week is open again for other requests.');
      await loadRequests();
      onChanged();
    } catch (err: any) {
      setError(err.message || 'Failed to update request');
    } finally {
      setBusyId(null);
    }
  };

  if (!canDecide) {
    return (
      <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl p-6 border border-slate-700 mb-6">
        <p className="text-slate-400 text-sm">Only managers, staff, and masters can review off-season requests.</p>
      </div>
    );
  }

  const pending = requests.filter(r => r.status === 'pending');
  const decided = requests.filter(r => r.status !== 'pending').slice(0, 10);

  return (
    <div className="mb-6">
      {!show ? (
        <button
          onClick={() => setShow(true)}
          className="relative flex items-center gap-2 bg-teal-600 hover:bg-teal-500 text-white px-6 py-3 rounded-lg font-semibold transition-all duration-300 shadow-lg"
        >
          <Snowflake className="w-5 h-5" />
          Off-Season Requests
          {pending.length > 0 && (
            <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold min-w-[22px] h-[22px] px-1.5 rounded-full flex items-center justify-center shadow">
              {pending.length}
            </span>
          )}
        </button>
      ) : (
        <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl p-6 border border-slate-700">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xl font-semibold flex items-center gap-2">
              <CalendarOff className="w-5 h-5 text-teal-400" />
              Off-Season Requests
            </h3>
            <button onClick={() => { setShow(false); setError(''); setMessage(''); }} className="text-slate-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          {error && <div className="bg-red-500/10 border border-red-500 text-red-500 px-4 py-3 rounded-lg text-sm mb-4">{error}</div>}
          {message && <div className="bg-green-500/10 border border-green-500 text-green-500 px-4 py-3 rounded-lg text-sm mb-4">{message}</div>}

          {loading ? (
            <p className="text-slate-400 text-sm">Loading requests...</p>
          ) : pending.length === 0 ? (
            <p className="text-slate-400 text-sm">No pending off-season requests. Owner requests will appear here as they come in.</p>
          ) : (
            <div className="space-y-2">
              {pending.map(r => {
                const requesterName = [r.user_profiles?.first_name, r.user_profiles?.last_name].filter(Boolean).join(' ')
                  || r.user_profiles?.email || 'Unknown owner';
                return (
                  <div key={r.id} className="bg-slate-900/50 border border-slate-700 rounded-lg p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Users className="w-4 h-4 text-slate-500" />
                        <div>
                          <div className="text-white font-medium">
                            {requesterName} — <span className="text-teal-300">{r.yachts?.name || 'Yacht'}</span>
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Requested {fmtTimestamp(r.requested_at)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => decide(r, 'approved')}
                          disabled={busyId === r.id}
                          className="flex items-center gap-1 bg-teal-600 hover:bg-teal-500 text-white text-sm px-4 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                        >
                          <Check className="w-4 h-4" /> Approve
                        </button>
                        <button
                          onClick={() => decide(r, 'denied')}
                          disabled={busyId === r.id}
                          className="flex items-center gap-1 bg-red-600/80 hover:bg-red-600 text-white text-sm px-4 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                        >
                          <X className="w-4 h-4" /> Deny
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {decided.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-700">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">Recently decided</p>
              <div className="space-y-1">
                {decided.map(r => (
                  <div key={r.id} className="text-sm text-slate-400 flex items-center gap-2">
                    <span className={r.status === 'approved' ? 'text-teal-400' : 'text-slate-500'}>
                      {r.status === 'approved' ? 'Approved' : r.status === 'denied' ? 'Denied' : 'Closed'}
                    </span>
                    <span>{r.yachts?.name || 'Yacht'}</span>
                    <span>— {[r.user_profiles?.first_name, r.user_profiles?.last_name].filter(Boolean).join(' ') || 'owner'}</span>
                    <span className="text-xs">({fmtTimestamp(r.requested_at)})</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
