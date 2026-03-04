const { createClient } = require('@supabase/supabase-js');
const config = require('../config');
const logger = require('../logger');

const supabase =
  config.SUPABASE_URL && config.SUPABASE_SERVICE_KEY
    ? createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_KEY, {
        auth: { persistSession: false },
      })
    : null;

function shapeMemory(rows = []) {
  const memory = { interests: [] };

  for (const row of rows) {
    if (!row || !row.key) continue;
    const key = row.key.toLowerCase();
    const value = row.value;

    if (!value) continue;

    if (key === 'city' || key === 'location') {
      memory.city = value;
    } else if (key === 'profession' || key === 'job' || key === 'role') {
      memory.profession = value;
    } else if (key === 'interests' || key === 'interest') {
      const parts = String(value)
        .split(/[,\n]/)
        .map(v => v.trim())
        .filter(Boolean);
      memory.interests.push(...parts);
    } else if (key === 'goals' || key === 'goal') {
      memory.goals = value;
    } else if (key === 'preferences' || key === 'preference') {
      memory.preferences = value;
    } else if (key === 'profile_summary' || key === 'summary') {
      memory.profile_summary = value;
    } else {
      // generic key
      memory[key] = value;
    }
  }

  if (!memory.interests.length) delete memory.interests;
  return memory;
}

async function loadUserMemory(userId) {
  if (!supabase || !userId) return {};
  try {
    const { data, error } = await supabase
      .from('user_memory')
      .select('key, value, confidence')
      .eq('user_id', userId);

    if (error) {
      logger.error('loadUserMemory error', { error });
      return {};
    }

    return shapeMemory(data || []);
  } catch (error) {
    logger.error('loadUserMemory exception', { error });
    return {};
  }
}

async function saveUserMemory(userId, facts = {}) {
  if (!supabase || !userId || !facts || typeof facts !== 'object') return;

  const rows = [];
  const confidenceDefault = 0.8;

  if (facts.city) {
    rows.push({ user_id: userId, key: 'city', value: facts.city, confidence: confidenceDefault });
  }
  if (facts.profession) {
    rows.push({
      user_id: userId,
      key: 'profession',
      value: facts.profession,
      confidence: confidenceDefault,
    });
  }
  if (Array.isArray(facts.interests) && facts.interests.length) {
    rows.push({
      user_id: userId,
      key: 'interests',
      value: facts.interests.join(', '),
      confidence: confidenceDefault,
    });
  }
  if (facts.goals) {
    rows.push({
      user_id: userId,
      key: 'goals',
      value: facts.goals,
      confidence: confidenceDefault,
    });
  }
  if (facts.preferences) {
    rows.push({
      user_id: userId,
      key: 'preferences',
      value: facts.preferences,
      confidence: confidenceDefault,
    });
  }
  if (facts.profile_summary) {
    rows.push({
      user_id: userId,
      key: 'profile_summary',
      value: facts.profile_summary,
      confidence: confidenceDefault,
    });
  }

  // generic extra keys
  for (const [key, value] of Object.entries(facts)) {
    if (['city', 'profession', 'interests', 'goals', 'preferences', 'profile_summary'].includes(key)) continue;
    if (value == null) continue;
    rows.push({
      user_id: userId,
      key,
      value: String(value),
      confidence: confidenceDefault,
    });
  }

  if (!rows.length) return;

  try {
    const { error } = await supabase
      .from('user_memory')
      .upsert(rows, { onConflict: 'user_id,key' });

    if (error) {
      logger.error('saveUserMemory error', { error, rows });
    }
  } catch (error) {
    logger.error('saveUserMemory exception', { error });
  }
}

module.exports = {
  loadUserMemory,
  saveUserMemory,
};

