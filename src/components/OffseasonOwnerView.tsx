import { useEffect, useState } from 'react';
import { Snowflake, Clock, Users, Check, X } from 'lucide-react';
import { supabase, Yacht, OffseasonTripRequest, logYachtActivity } from '../lib/supabase';

interface OffseasonOwnerViewProps {
  yacht: Yacht | null;
  currentUserId?: string;
  userName: string;
  effectiveRole?: string;
}

interface OffseasonWeek {
  bookingId: string;
  startDate: string;
  endDate: string;
  departureTime: string | null;
  arrivalTime: string | null;
  status: 'open' | 'pending' | 'approved' | null;
  pendingCount: number;
  myRequest: OffseasonTripRequest | null;
  anyRequestCount: number;
}

interface OwnerOption {
  user_id: string;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  yacht_id: string;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

const fmtDate = (iso: string) =>
  new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });

const fmtTimestamp = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });

const fmtTime = (t: string | null) => (t ? t.slice(0, 5) : '');

const ownerName = (owner: OwnerOption) =>
  [owner.first_name, owner.last_name].filter(Boolean).join(' ').trim() || owner.email || 'Boat owner';

export default function OffseasonOwnerView({ yacht, currentUserId, userName, effectiveRole }: OffseasonOwnerViewProps) {
  const [weeks, setWeeks] = useState<OffseasonWeek[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [ownerOptions, setOwnerOptions] = useState<OwnerOption[]>([]);
  const [selectedOwnerId, setSelectedOwnerId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadWeeks = async (yachtId: string) => {
    setLoading(true);
    setError('');
    try {
      const thisYear = new Date().getFullYear();
      const years = [thisYear, thisYear + 1];
      const all: OffseasonWeek[] = [];

      for (const yr of years) {
        const { data, error } = await supabase
          .from('yacht_bookings')
          .select(`
            id, start_date, end_date, departure_time, arrival_time,
            is_offseason, offseason_status, offseason_pending_count,
            offseason_trip_requests (
              id, status, requested_at, requested_by
            )
          `)
          .eq('yacht_id', yachtId)
          .eq('is_offseason', true)
          .gte('start_date', `${yr}-01-01`)
          .lte('start_date', `${yr}-12-31`)
          .order('start_date', { ascending: true });

        if (error) throw error;

        for (const b of (data || []) as any[]) {
          const requests: OffseasonTripRequest[] = b.offseason_trip_requests || [];
          // Owners' SELECT policy only returns their own request rows;
          // staff see all. Count what came back without exposing others.
          const myRequest = requests.find(r => r.requested_by === currentUserId) || null;
          const visibleCount = requests.length;

          // A pending count above what this user can see means other
          // owners are also requesting (only possible for owners).
          all.push({
            bookingId: b.id,
            startDate: b.start_date,
            endDate: b.end_date,
            departureTime: b.departure_time,
            arrivalTime: b.arrival_time,
            status: b.offseason_status,
            pendingCount: b.offseason_pending_count || 0,
            myRequest,
            anyRequestCount: visibleCount,
          });
        }
      }

      setWeeks(all);

      if (effectiveRole === 'manager' && all.some(week => week.myRequest?.status === 'pending')) {
        const { data: owners, error: ownersError } = await supabase.rpc('list_offseason_owner_options', {
          p_yacht_id: yachtId,
        });
        if (ownersError) {
          console.error('off-season owner options load failed', ownersError);
          setOwnerOptions([]);
          setError('Could not load boat owner options. Please try again.');
        } else {
          const options = (owners || []) as OwnerOption[];
          setOwnerOptions(options);
          setSelectedOwnerId(previous => options.some(owner => owner.user_id === previous) ? previous : '');
        }
      } else {
        setOwnerOptions([]);
        setSelectedOwnerId('');
      }
    } catch (err) {
      console.error('off-season weeks load failed', err);
      setError('Could not load off-season weeks. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (yacht?.id) {
      loadWeeks(yacht.id);
    } else {
      setWeeks([]);
    }
  }, [yacht?.id, effectiveRole]);

  const requestWeek = async (week: OffseasonWeek) => {
    if (!yacht || !currentUserId || busyId) return;
    setBusyId(week.bookingId);
    setError('');
    try {
      const { error: insertError } = await supabase
        .from('offseason_trip_requests')
        .insert({
          booking_id: week.bookingId,
          yacht_id: yacht.id,
          company_id: yacht.company_id,
        });
      if (insertError) throw insertError;

      await logYachtActivity(
        yacht.id,
        yacht.name,
        `Off-season week requested: ${week.startDate.slice(0, 10)} to ${week.endDate.slice(0, 10)}`,
        currentUserId,
        userName
      );

      setMessage(`Request submitted for the week of ${fmtDate(week.startDate)} — choose a boat owner below to lock it.`);
      await loadWeeks(yacht.id);
    } catch (cause) {
      console.error('off-season request failed', cause);
      setError('Could not submit the request. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const approveRequest = async (week: OffseasonWeek) => {
    if (!yacht || !currentUserId || !week.myRequest || !selectedOwnerId || busyId) return;
    setBusyId(week.bookingId);
    setError('');
    try {
      const { error: approvalError } = await supabase.rpc('approve_offseason_request', {
        p_request_id: week.myRequest.id,
        p_owner_user_id: selectedOwnerId,
      });
      if (approvalError) throw approvalError;

      const assignedOwner = ownerOptions.find(owner => owner.user_id === selectedOwnerId);
      const assignedName = assignedOwner ? ownerName(assignedOwner) : 'the selected boat owner';
      await logYachtActivity(
        yacht.id,
        yacht.name,
        `Off-season request approved for ${assignedName} — week of ${fmtDate(week.startDate)}`,
        currentUserId,
        userName
      );

      setSelectedOwnerId('');
      setMessage(`Request approved — the week is now locked for ${assignedName}.`);
      await loadWeeks(yacht.id);
    } catch (cause) {
      console.error('off-season request approval failed', cause);
      setError('Could not approve the request. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  if (!yacht) return null;

  const openWeeks = weeks.filter(w => w.status === 'open');
  const decidedOrPending = weeks.filter(w => w.status === 'pending' || w.status === 'approved' || w.myRequest);

  return (
    <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl p-6 border border-slate-700 mb-6">
      <div className="flex items-center gap-2 mb-4">
        <Snowflake className="w-5 h-5 text-indigo-400" />
        <h3 className="text-lg font-semibold text-white">Off-Season Weeks (April – October)</h3>
      </div>

      {error && <div className="bg-red-500/10 border border-red-500 text-red-500 px-4 py-3 rounded-lg text-sm mb-4">{error}</div>}
      {message && <div className="bg-green-500/10 border border-green-500 text-green-500 px-4 py-3 rounded-lg text-sm mb-4">{message}</div>}

      {loading ? (
        <p className="text-slate-400 text-sm">Loading off-season weeks...</p>
      ) : weeks.length === 0 ? (
        <p className="text-slate-400 text-sm">No off-season weeks are open right now. Check back later.</p>
      ) : (
        <div className="space-y-2">
          {weeks.map(w => {
            const isMine = !!w.myRequest;
            const otherPendingCount = Math.max(0, w.pendingCount - (w.myRequest?.status === 'pending' ? 1 : 0));
            const othersAlsoRequesting = !isStaffLike(effectiveRole) && otherPendingCount > 0;
            return (
              <div key={w.bookingId} className="bg-slate-900/50 border border-slate-700 rounded-lg p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-white font-medium">
                      {fmtDate(w.startDate)} → {fmtDate(w.endDate)}
                    </div>
                    {(w.departureTime || w.arrivalTime) && (
                      <div className="text-xs text-slate-400 mt-0.5">
                        {w.departureTime && <>Departs {fmtTime(w.departureTime)}</>}
                        {w.departureTime && w.arrivalTime && ' · '}
                        {w.arrivalTime && <>Arrives {fmtTime(w.arrivalTime)}</>}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {(w.status === 'open' || w.status === 'pending') && !isMine && (
                      <button
                        onClick={() => requestWeek(w)}
                        disabled={busyId === w.bookingId}
                        className="bg-indigo-500 hover:bg-indigo-600 text-white text-sm px-4 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                      >
                        {busyId === w.bookingId ? 'Requesting...' : 'Request This Week'}
                      </button>
                    )}
                    {w.myRequest?.status === 'pending' && (
                      <span className="text-xs px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Pending Approval
                      </span>
                    )}
                    {w.myRequest?.status === 'approved' && (
                      <span className="text-xs px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/30 flex items-center gap-1">
                        <Check className="w-3 h-3" /> Approved
                      </span>
                    )}
                    {w.myRequest && ['denied', 'closed'].includes(w.myRequest.status) && w.status === 'open' && (
                      <button
                        onClick={() => requestWeek(w)}
                        disabled={busyId === w.bookingId}
                        className="bg-indigo-500 hover:bg-indigo-600 text-white text-sm px-4 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                      >
                        Request Again
                      </button>
                    )}
                    {w.status === 'approved' && !w.myRequest && (
                      <span className="text-xs px-3 py-1 rounded-full bg-slate-700 text-slate-300">Week taken</span>
                    )}
                  </div>
                </div>

                {othersAlsoRequesting && (
                  <div className="mt-3 pt-3 border-t border-slate-700 flex items-center gap-2 text-sm text-slate-300">
                    <Users className="w-4 h-4 text-slate-500" />
                    <span>
                      {otherPendingCount > 1
                        ? 'More than one other owner is requesting this week.'
                        : 'Another owner is requesting this week.'}
                      {w.myRequest?.status === 'pending' && (
                        <> Your request was placed {fmtTimestamp(w.myRequest.requested_at)}.</>
                      )}
                    </span>
                  </div>
                )}
                {w.myRequest && !othersAlsoRequesting && (
                  <div className="mt-3 pt-3 border-t border-slate-700 flex items-center gap-2 text-sm text-slate-400">
                    <Clock className="w-3.5 h-3.5" />
                    Requested {fmtTimestamp(w.myRequest.requested_at)}
                  </div>
                )}

                {effectiveRole === 'manager' && w.myRequest?.status === 'pending' && (
                  <div className="mt-4 pt-4 border-t border-slate-700">
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Choose the boat owner for this week
                    </label>
                    {ownerOptions.length > 0 ? (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <select
                          value={selectedOwnerId}
                          onChange={event => setSelectedOwnerId(event.target.value)}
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
                          onClick={() => approveRequest(w)}
                          disabled={busyId === w.bookingId || !selectedOwnerId}
                          className="flex items-center justify-center gap-1 bg-teal-600 hover:bg-teal-500 text-white text-sm px-4 py-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Check className="w-4 h-4" /> Approve & Lock Week
                        </button>
                      </div>
                    ) : (
                      <p className="text-sm text-amber-300">No active boat owners are assigned to this yacht.</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const isStaffLike = (role?: string) => role === 'master' || role === 'staff' || role === 'manager';
