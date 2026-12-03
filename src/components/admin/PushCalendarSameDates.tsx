import { useState } from 'react';
import { CalendarPlus, Check, X, Copy, SkipForward, Repeat } from 'lucide-react';
import { Yacht, logYachtActivity } from '../../lib/supabase';
import { supabase } from '../../lib/supabase';

interface PushCalendarSameDatesProps {
  allYachts: Yacht[];
  effectiveYachtId?: string | null;
  effectiveRole?: string;
  currentUserId?: string;
  userName: string;
  onPushed: () => void;
}

interface SourceTrip {
  id: string;
  user_id: string;
  start_date: string;
  end_date: string;
  departure_time: string | null;
  arrival_time: string | null;
  owner_name: string | null;
  notes: string | null;
  company_id: string | null;
  yacht_booking_owners: { owner_name: string; owner_contact: string | null }[];
  user_profiles: { first_name: string | null; last_name: string | null; role: string | null } | null;
}

// Same resolution chain as the owner trips screen: linked owners, then the
// booking's legacy owner name, then the booking user's profile. A trip with
// none of these must never be pushed.
const resolveOwnerNames = (trip: SourceTrip): string[] => {
  const linked = (trip.yacht_booking_owners || [])
    .map(o => (o.owner_name || '').trim())
    .filter(Boolean);
  if (linked.length > 0) return linked;
  const legacy = (trip.owner_name || '').trim();
  if (legacy) return [legacy];
  const profileName = [trip.user_profiles?.first_name, trip.user_profiles?.last_name]
    .filter(Boolean)
    .join(' ')
    .trim();
  if (profileName) return [profileName];
  return [];
};

const addOneYear = (dateStr: string) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return null;
  const nextYear = y + 1;
  const maxDay = new Date(nextYear, m, 0).getDate(); // day 0 of next month = last day of month m
  const newDay = Math.min(d, maxDay);
  return `${nextYear}-${String(m).padStart(2, '0')}-${String(newDay).padStart(2, '0')}`;
};

const formatBookingTime = (time: string | null): string => {
  const value = (time || '00:00').trim();
  const [hours = '00', minutes = '00', seconds = '00'] = value.split(':');
  return `${hours.padStart(2, '0')}:${minutes.padStart(2, '0')}:${seconds.padStart(2, '0')}`;
};

export default function PushCalendarSameDates({
  allYachts, effectiveYachtId, effectiveRole, currentUserId, userName, onPushed,
}: PushCalendarSameDatesProps) {
  const [show, setShow] = useState(false);
  const [yachtId, setYachtId] = useState('');
  const [preview, setPreview] = useState<{ trip: SourceTrip; nextStart: string; nextEnd: string; exists: boolean }[]>([]);
  const [sourceSeason, setSourceSeason] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<string | null>(null);

  const loadPreview = async (id: string) => {
    setYachtId(id);
    setPreview([]);
    setSummary(null);
    setError('');
    setSourceSeason(null);
    if (!id) return;

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('yacht_bookings')
        .select('id, user_id, start_date, end_date, departure_time, arrival_time, owner_name, notes, company_id, yacht_booking_owners (owner_name, owner_contact), user_profiles (first_name, last_name, role)')
        .eq('yacht_id', id)
        .order('start_date', { ascending: true });

      if (error) throw error;

      const trips = (data || []) as SourceTrip[];
      const ownerTrips = trips.filter(t =>
        t.notes === 'Owner trip' || ['owner', 'manager'].includes(t.user_profiles?.role || '')
      );

      if (ownerTrips.length === 0) {
        setPreview([]);
        return;
      }

      // Source season = most recent season that has trips on the calendar
      const years = Array.from(new Set(ownerTrips.map(t => Number(t.start_date.slice(0, 4))))).sort((a, b) => b - a);
      const season = years[0];
      setSourceSeason(season);

      const seasonTrips = ownerTrips.filter(t => t.start_date.startsWith(String(season)));

      // Pre-check next season's calendar for the same yacht (same month/day + owner name) to flag duplicates
      const { data: nextTrips } = await supabase
        .from('yacht_bookings')
        .select('start_date, end_date, owner_name, notes')
        .eq('yacht_id', id)
        .eq('notes', 'Owner trip')
        .gte('start_date', `${season + 1}-01-01`)
        .lte('start_date', `${season + 1}-12-31`);

      const flagged = seasonTrips.map(trip => {
        const nextStart = addOneYear(trip.start_date.slice(0, 10));
        const nextEnd = addOneYear(trip.end_date.slice(0, 10));
        const exists = !!(nextTrips || []).some(nt => {
          const ntDay = nt.start_date.slice(0, 10);
          const sameStartDay = ntDay === nextStart;
          const sameOwners = nt.owner_name === trip.owner_name;
          return sameStartDay && sameOwners;
        });
        return { trip, nextStart: nextStart || '', nextEnd: nextEnd || '', exists };
      });

      setPreview(flagged);
      setSelected(new Set(flagged.filter(f => !f.exists && resolveOwnerNames(f.trip).length > 0).map(f => f.trip.id)));
    } catch (err: any) {
      setError(err.message || 'Failed to load trips');
    } finally {
      setLoading(false);
    }
  };

  const toggleTrip = (tripId: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(tripId)) next.delete(tripId);
      else next.add(tripId);
      return next;
    });
  };

  const pushTrips = async () => {
    const yacht = allYachts.find(y => y.id === yachtId);
    if (!yacht) {
      setError('Yacht not found');
      return;
    }
    const toPush = preview.filter(f => selected.has(f.trip.id) && !f.exists);
    if (toPush.length === 0) {
      setError('No trips selected to push');
      return;
    }

    if (toPush.some(({ trip }) => !trip.company_id)) {
      setError('One or more selected trips is missing its original company. No trips were pushed.');
      return;
    }

    setPushing(true);
    setProgress(0);
    setError('');
    setSummary(null);

    let pushed = 0;
    let skipped = 0;

    try {
      for (const f of toPush) {
        const trip = f.trip;
        const ownerNames = resolveOwnerNames(trip);
        const linkedOwners = (trip.yacht_booking_owners || []).filter(o => o.owner_name && o.owner_name.trim());
        if (ownerNames.length === 0) {
          skipped++;
        } else {
          const startDateTime = `${f.nextStart}T${formatBookingTime(trip.departure_time)}`;
          const endDateTime = `${f.nextEnd}T${formatBookingTime(trip.arrival_time)}`;

          const { data: booking, error: insertError } = await supabase.from('yacht_bookings').insert({
            yacht_id: yachtId,
            user_id: trip.user_id,
            start_date: startDateTime,
            end_date: endDateTime,
            departure_time: trip.departure_time,
            arrival_time: trip.arrival_time,
            owner_name: ownerNames[0],
            notes: 'Owner trip',
            checked_in: false,
            checked_out: false,
            company_id: trip.company_id,
          }).select().single();

          if (insertError) throw insertError;

          const ownersData = (linkedOwners.length > 0
            ? linkedOwners.map(owner => ({
                booking_id: booking.id,
                owner_name: owner.owner_name,
                owner_contact: owner.owner_contact || null,
                company_id: trip.company_id,
              }))
            : [{
                booking_id: booking.id,
                owner_name: ownerNames[0],
                owner_contact: null,
                company_id: trip.company_id,
              }]
          );

          const { error: ownersError } = await supabase
            .from('yacht_booking_owners')
            .insert(ownersData);

          if (ownersError) {
            await supabase.from('yacht_bookings').delete().eq('id', booking.id);
            throw ownersError;
          }
          pushed++;
        }
        setProgress(pushed + skipped);
      }

      const skippedExisting = preview.filter(f => f.exists).length;
      await logYachtActivity(
        yachtId,
        yacht.name,
        `Pushed calendar same dates: ${pushed} owner trip(s) copied from ${sourceSeason} to ${sourceSeason! + 1}${skippedExisting ? `, ${skippedExisting} skipped (already on calendar)` : ''}`,
        currentUserId,
        userName
      );

      setSummary(`Pushed ${pushed} trip${pushed === 1 ? '' : 's'} to the ${sourceSeason! + 1} calendar${skippedExisting ? `. ${skippedExisting} skipped (already on the calendar).` : '.'}`);
      setPreview([]);
      setSelected(new Set());
      onPushed();
      await loadPreview(yachtId);
    } catch (err: any) {
      setError(`${err.message || 'Push failed'} — ${pushed} trip(s) were pushed before the error. Re-running the push is safe; trips already on next season's calendar will be skipped.`);
    } finally {
      setPushing(false);
      setProgress(0);
    }
  };

  if (!show) {
    return (
      <button
        onClick={() => setShow(true)}
        className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 text-white px-6 py-3 rounded-lg font-semibold transition-all duration-300 shadow-lg"
      >
        <Repeat className="w-5 h-5" />
        Push Calendar Same Dates
      </button>
    );
  }

  const yachtOptions = allYachts.filter(y => {
    if (y.is_active === false) return false;
    if (effectiveRole === 'manager' && effectiveYachtId && y.id !== effectiveYachtId) return false;
    return true;
  });

  return (
    <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl p-6 border border-slate-700 mb-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-semibold flex items-center gap-2">
          <Repeat className="w-5 h-5 text-blue-400" />
          Push Calendar Same Dates
        </h3>
        <button onClick={() => { setShow(false); setPreview([]); setSummary(null); setError(''); }} className="text-slate-400 hover:text-white">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="mb-4">
        <label className="block text-sm font-medium mb-2">Yacht *</label>
        <select
          value={yachtId}
          onChange={(e) => loadPreview(e.target.value)}
          disabled={pushing}
          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-blue-500"
        >
          <option value="">Select a yacht</option>
          {yachtOptions.map(y => (
            <option key={y.id} value={y.id}>{y.name}</option>
          ))}
        </select>
      </div>

      {loading && <p className="text-slate-400 text-sm mb-4">Loading trips...</p>}

      {error && (
        <div className="bg-red-500/10 border border-red-500 text-red-500 px-4 py-3 rounded-lg text-sm mb-4">
          {error}
        </div>
      )}

      {summary && (
        <div className="bg-green-500/10 border border-green-500 text-green-500 px-4 py-3 rounded-lg text-sm mb-4 flex items-start gap-2">
          <Check className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{summary}</span>
        </div>
      )}

      {preview.length === 0 && yachtId && !loading && (
        <p className="text-slate-400 text-sm">No owner trips found on this yacht's calendar.</p>
      )}

      {preview.length > 0 && (
        <>
          <p className="text-sm text-slate-400 mb-3">
            Trips from the {sourceSeason} season. Pushed trips keep the same month/day, times, owners and contacts on the {sourceSeason! + 1} calendar.
            Trips already on next season's calendar are marked and skipped.
          </p>
          <div className="space-y-2 mb-4 max-h-80 overflow-y-auto pr-1">
            {preview.map(({ trip, nextStart, nextEnd, exists }) => {
              const ownerNames = resolveOwnerNames(trip);
              const noOwner = ownerNames.length === 0;
              const blocked = exists || noOwner;
              return (
                <label
                  key={trip.id}
                  className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                    blocked
                      ? 'border-slate-700 bg-slate-900/40 opacity-60 cursor-not-allowed'
                      : selected.has(trip.id)
                        ? 'border-blue-500 bg-blue-500/10'
                        : 'border-slate-700 bg-slate-900/50 hover:border-slate-500'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={blocked || pushing}
                    checked={!blocked && selected.has(trip.id)}
                    onChange={() => toggleTrip(trip.id)}
                    className="w-4 h-4 accent-blue-500"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-white flex items-center gap-2 flex-wrap">
                      <span>{new Date(trip.start_date).toLocaleDateString()} – {new Date(trip.end_date).toLocaleDateString()}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-300">{ownerNames.length > 0 ? ownerNames.join(', ') : 'No owner name on file'}</span>
                      {exists && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-700 text-slate-300 flex items-center gap-1">
                          <SkipForward className="w-3 h-3" /> Already on next season's calendar
                        </span>
                      )}
                      {noOwner && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-amber-900/60 text-amber-300 flex items-center gap-1">
                          <SkipForward className="w-3 h-3" /> No owner name — will be skipped
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Will be added {new Date(`${nextStart}T00:00:00`).toLocaleDateString()} – {new Date(`${nextEnd}T00:00:00`).toLocaleDateString()}
                      {trip.departure_time ? ` · departs ${trip.departure_time}` : ''}
                      {trip.arrival_time ? ` · arrives ${trip.arrival_time}` : ''}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>

          <button
            onClick={pushTrips}
            disabled={pushing || selected.size === 0}
            className="w-full bg-blue-500 hover:bg-blue-600 text-white font-semibold py-4 rounded-lg transition-all duration-300 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {pushing ? (
              <><Copy className="w-5 h-5 animate-pulse" /> Pushing trips... ({progress})</>
            ) : (
              <><CalendarPlus className="w-5 h-5" /> Push {selected.size} Trip{selected.size === 1 ? '' : 's'} to Next Season</>
            )}
          </button>
        </>
      )}
    </div>
  );
}
