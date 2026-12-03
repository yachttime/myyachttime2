import { useEffect, useState } from 'react';
import { CalendarOff, Check, X, Clock, Users, Snowflake } from 'lucide-react';
import { Yacht, OffseasonTripRequest, logYachtActivity } from '../../lib/supabase';
import { supabase } from '../../lib/supabase';

interface OffseasonRequestsPanelProps {
  allYachts: Yacht[];
  allUsers: any[];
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

interface OwnerOption {
  user_id: string;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  phone?: string | null;
  yacht_id: string;
  company_id?: string | null;
}

const fmtTimestamp = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    timeZone: 'America/Phoenix',
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });

const toAZDate = (ts: string) =>
  new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/Phoenix' });

const fmtDate = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

const ownerName = (owner: OwnerOption) =>
  [owner.first_name, owner.last_name].filter(Boolean).join(' ').trim() || owner.email || 'Boat owner';

export default function OffseasonRequestsPanel({
  allYachts, allUsers, effectiveYachtId, effectiveRole, currentUserId, userName, onChanged,
}: OffseasonRequestsPanelProps) {
  const [show, setShow] = useState(false);
  const [requests, setRequests] = useState<RequestWithYacht[]>([]);
  const [ownersByYacht, setOwnersByYacht] = useState<Record<string, OwnerOption[]>>({});
  const [selectedOwnerByRequest, setSelectedOwnerByRequest] = useState<Record<string, string>>({});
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
          id, status, requested_at, requested_by, yacht_id, company_id,
          yachts:yacht_id ( name ),
          booking:booking_id ( start_date, end_date ),
          user_profiles!offseason_trip_requests_requested_by_fkey ( first_name, last_name, email )
        `)
        .order('requested_at', { ascending: false })
        .limit(200);
      if (err) throw err;

      let all = (data || []) as unknown as RequestWithYacht[];
      if (effectiveRole === 'manager' && effectiveYachtId) {
        all = all.filter(r => r.yacht_id === effectiveYachtId);
      }

      const ownerMap = await loadOwnerOptions(all.filter(r => r.status === 'pending').map(r => r.yacht_id));
      setOwnersByYacht(ownerMap);
      setSelectedOwnerByRequest(previous => {
        const next = { ...previous };
        for (const request of all.filter(item => item.status === 'pending')) {
          if (next[request.id]) continue;
          const requesterIsOwner = ownerMap[request.yacht_id]?.some(owner => owner.user_id === request.requested_by);
          if (requesterIsOwner) next[request.id] = request.requested_by;
        }
        return next;
      });
      setRequests(canDecide ? all : []);
    } catch (cause) {
      console.error('off-season requests load failed', cause);
      setError('Could not load off-season requests. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Owners come from the secure server function first; the Owner Trips screen's
  // already-loaded user list is the fallback so the picker never goes empty.
  const loadOwnerOptions = async (yachtIds: string[]): Promise<Record<string, OwnerOption[]>> => {
    const uniqueIds = [...new Set(yachtIds.filter(Boolean))];
    const ownerMap: Record<string, OwnerOption[]> = {};
    if (uniqueIds.length === 0) return ownerMap;

    try {
      const results = await Promise.all(
        uniqueIds.map(yachtId =>
          supabase.rpc('list_offseason_owner_options', { p_yacht_id: yachtId })
        )
      );
      for (let i = 0; i < uniqueIds.length; i++) {
        const { data, error: rpcError } = results[i];
        if (rpcError || !data) continue;
        ownerMap[uniqueIds[i]] = data as OwnerOption[];
      }
    } catch (cause) {
      console.error('owner options rpc failed', cause);
    }

    for (const yachtId of uniqueIds) {
      if (ownerMap[yachtId]?.length) continue;
      const fromUsers = allUsers
        .filter(user => user.yacht_id === yachtId && (user.role === 'owner' || user.role === 'manager') && user.is_active !== false)
        .map(user => ({
          user_id: user.user_id,
          first_name: user.first_name,
          last_name: user.last_name,
          email: user.email,
          phone: user.phone,
          yacht_id: user.yacht_id,
          company_id: user.company_id,
        }));
      if (fromUsers.length > 0) ownerMap[yachtId] = fromUsers;
    }

    return ownerMap;
  };

  useEffect(() => {
    if (show) loadRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  const decide = async (request: RequestWithYacht, decision: 'approved' | 'denied', ownerUserId?: string) => {
    if (busyId) return;
    if (decision === 'approved' && !ownerUserId) {
      setError('Select a boat owner before approving the request.');
      return;
    }

    setBusyId(request.id);
    setError('');
    try {
      if (decision === 'approved') {
        const { error: rpcError } = await supabase.rpc('approve_offseason_request', {
          p_request_id: request.id,
          p_owner_user_id: ownerUserId,
        });
        if (rpcError) throw rpcError;
      } else {
        const { error: rpcError } = await supabase.rpc('deny_offseason_request', { p_request_id: request.id });
        if (rpcError) throw rpcError;
      }

      const yachtName = request.yachts?.name || 'yacht';
      const requester = [request.user_profiles?.first_name, request.user_profiles?.last_name]
        .filter(Boolean).join(' ') || request.user_profiles?.email || 'a requester';
      const assignedOwner = ownerUserId
        ? ownersByYacht[request.yacht_id]?.find(owner => owner.user_id === ownerUserId)
        : null;
      const assignedName = assignedOwner ? ownerName(assignedOwner) : requester;
      const weekLabel = request.booking?.start_date ? ` — week of ${fmtDate(toAZDate(request.booking.start_date))}` : '';

      try {
        await logYachtActivity(
          request.yacht_id,
          yachtName,
          decision === 'approved'
            ? `Off-season request approved for ${assignedName}${requester !== assignedName ? ` (requested by ${requester})` : ''}${weekLabel}`
            : `Off-season request denied for ${requester}`,
          currentUserId,
          userName
        );
      } catch { /* activity log must not block the decision */ }

      setMessage(decision === 'approved'
        ? `Request approved — the week is now locked for ${assignedName}.`
        : 'Request denied. The week is open again for other requests.');
      await loadRequests();
      onChanged();
    } catch (cause) {
      console.error('off-season request decision failed', cause);
      setError('Could not update the off-season request. Please try again.');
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
            <div className="space-y-3">
              {pending.map(r => {
                const requesterName = [r.user_profiles?.first_name, r.user_profiles?.last_name].filter(Boolean).join(' ')
                  || r.user_profiles?.email || 'Unknown requester';
                const ownerOptions = ownersByYacht[r.yacht_id] || [];
                const selectedOwnerId = selectedOwnerByRequest[r.id] || '';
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
                      <button
                        onClick={() => decide(r, 'denied')}
                        disabled={busyId === r.id}
                        className="flex items-center gap-1 bg-red-600/80 hover:bg-red-600 text-white text-sm px-4 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                      >
                        <X className="w-4 h-4" /> Deny
                      </button>
                    </div>

                    <div className="mt-4 pt-4 border-t border-slate-700">
                      <label className="block text-sm font-medium text-slate-300 mb-2">Assign this week to a boat owner</label>
                      {ownerOptions.length > 0 ? (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <select
                            value={selectedOwnerId}
                            onChange={event => setSelectedOwnerByRequest(previous => ({ ...previous, [r.id]: event.target.value }))}
                            className="flex-1 bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-teal-400"
                          >
                            <option value="">Select a boat owner</option>
                            {ownerOptions.map(owner => (
                              <option key={owner.user_id} value={owner.user_id}>
                                {ownerName(owner)}
                              </option>
                            ))}
                          </select>
                          <button
                            onClick={() => decide(r, 'approved', selectedOwnerId)}
                            disabled={busyId === r.id || !selectedOwnerId}
                            className="flex items-center justify-center gap-1 bg-teal-600 hover:bg-teal-500 text-white text-sm px-4 py-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <Check className="w-4 h-4" /> Approve & Lock Week
                          </button>
                        </div>
                      ) : (
                        <p className="text-sm text-amber-300">No active boat owners are assigned to this yacht.</p>
                      )}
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
                    <span>— {[r.user_profiles?.first_name, r.user_profiles?.last_name].filter(Boolean).join(' ') || 'requester'}</span>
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
