import { supabase, isSupabaseConfigured } from './supabase.js';

const DEFAULT_SETTINGS = {
  cycleLength: 28,
  periodLength: 5,
};

function mapLogRow(row) {
  return {
    id: row.id ?? row.date,
    date: row.date,
    flow: row.flow ?? null,
    mood: row.mood ?? null,
    symptoms: Array.isArray(row.symptoms) ? row.symptoms : [],
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

function mapSettingsRow(row) {
  return {
    cycleLength: row?.cycle_length ?? DEFAULT_SETTINGS.cycleLength,
    periodLength: row?.period_length ?? DEFAULT_SETTINGS.periodLength,
  };
}

/**
 * Fetch user cycle settings, creating a default row if none exists.
 * @param {string} userId
 * @returns {Promise<{ cycleLength: number, periodLength: number }>}
 */
export async function fetchUserSettings(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return { ...DEFAULT_SETTINGS };
  }

  const { data, error } = await supabase
    .from('user_settings')
    .select('cycle_length, period_length')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    console.error('Supabase fetchUserSettings error:', error);
    return { ...DEFAULT_SETTINGS };
  }

  if (!data) {
    await saveUserSettings(userId, DEFAULT_SETTINGS);
    return { ...DEFAULT_SETTINGS };
  }

  return mapSettingsRow(data);
}

/**
 * Upsert user cycle settings.
 * @param {string} userId
 * @param {{ cycleLength: number, periodLength: number }} settings
 */
export async function saveUserSettings(userId, settings) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  if (!userId) {
    throw new Error('User is not signed in.');
  }

  const { error } = await supabase.from('user_settings').upsert(
    {
      user_id: userId,
      cycle_length: settings.cycleLength,
      period_length: settings.periodLength,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    console.error('Supabase saveUserSettings error:', error);
    throw error;
  }
}

/**
 * Subscribe to real-time updates on user settings.
 * @param {string} userId
 * @param {(settings: { cycleLength: number, periodLength: number }) => void} onUpdate
 * @returns {() => void} Unsubscribe function
 */
export function subscribeToUserSettings(userId, onUpdate) {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return () => {};
  }

  const channel = supabase
    .channel(`user_settings:${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'user_settings',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        if (payload.new) {
          onUpdate(mapSettingsRow(payload.new));
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

/**
 * Fetch all daily logs for a user, ordered newest first.
 * @param {string} userId
 * @returns {Promise<Array>}
 */
export async function fetchDailyLogs(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return [];
  }

  const { data, error } = await supabase
    .from('daily_logs')
    .select('id, date, flow, mood, symptoms, created_at')
    .eq('user_id', userId)
    .order('date', { ascending: false });

  if (error) {
    console.error('Supabase fetchDailyLogs error:', error);
    throw error;
  }

  return (data || []).map(mapLogRow);
}

/**
 * Save (upsert) or delete a daily log entry.
 * If flow, mood, and symptoms are all empty, the row for that date is deleted.
 * @param {string} userId
 * @param {{ date: string, flow?: string | null, mood?: string | null, symptoms?: string[] }} logData
 */
export async function saveDailyLog(userId, logData) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  if (!userId) {
    throw new Error('User is not signed in.');
  }

  const date = logData.date;
  const flow = logData.flow ?? null;
  const mood = logData.mood ?? null;
  const symptoms = Array.isArray(logData.symptoms) ? logData.symptoms : [];

  const isEmpty = !flow && !mood && symptoms.length === 0;

  if (isEmpty) {
    const { error } = await supabase
      .from('daily_logs')
      .delete()
      .eq('user_id', userId)
      .eq('date', date);

    if (error) {
      console.error('Supabase delete daily_log error:', error);
      throw error;
    }
    return;
  }

  const { error } = await supabase.from('daily_logs').upsert(
    {
      user_id: userId,
      date,
      flow,
      mood,
      symptoms,
    },
    { onConflict: 'user_id,date' }
  );

  if (error) {
    console.error('Supabase saveDailyLog error:', error);
    throw error;
  }
}

/**
 * Subscribe to real-time updates on daily logs for a user.
 * @param {string} userId
 * @param {(logs: Array) => void} onLogsChange
 * @returns {() => void} Unsubscribe function
 */
export function subscribeToDailyLogs(userId, onLogsChange) {
  if (!isSupabaseConfigured || !supabase || !userId) {
    return () => {};
  }

  const channel = supabase
    .channel(`daily_logs:${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'daily_logs',
        filter: `user_id=eq.${userId}`,
      },
      async () => {
        try {
          const updatedLogs = await fetchDailyLogs(userId);
          onLogsChange(updatedLogs);
        } catch (err) {
          console.error('Failed to refresh logs after realtime event:', err);
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

