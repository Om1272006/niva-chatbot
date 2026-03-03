/* eslint-disable no-console */
const { createClient } = require('@supabase/supabase-js');
const config = require('./config');

async function main() {
  const url = config.SUPABASE_URL;
  const key = config.SUPABASE_SERVICE_KEY;

  if (!url || !key) {
    console.error('SUPABASE_URL and SUPABASE_SERVICE_KEY are required to export dataset');
    process.exit(1);
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false },
  });

  const pageSize = 1000;
  let offset = 0;
  let hasMore = true;

  const out = process.stdout;

  while (hasMore) {
    const { data, error } = await supabase
      .from('prompts')
      .select(
        `
        id,
        prompt_text,
        category,
        metadata,
        model_responses:model_responses (
          provider,
          content,
          latency_ms,
          tokens,
          estimated_cost,
          score_total,
          score_breakdown
        ),
        sessions:sessions (
          session_id,
          model_clicked,
          time_spent_ms,
          copied,
          user_rating,
          first_model_opened,
          compare_mode_used,
          manual_sort_changed,
          regenerate_pressed,
          followup_generated,
          scroll_depth_percent,
          interaction_sequence,
          preference_conflict
        )
      `,
      )
      .range(offset, offset + pageSize - 1);

    if (error) {
      console.error('Export query failed', error);
      process.exit(1);
    }

    if (!data || data.length === 0) {
      hasMore = false;
      break;
    }

    data.forEach(row => {
      out.write(`${JSON.stringify(row)}\n`);
    });

    offset += data.length;
  }
}

main().catch(err => {
  console.error('Export failed', err);
  process.exit(1);
});

