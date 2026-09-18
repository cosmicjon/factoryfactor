import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(url, serviceKey);

    const { data: seasons } = await supabase
      .from('seasons')
      .select('id')
      .eq('active', true);

    if (!seasons || seasons.length === 0) {
      return new Response(JSON.stringify({ ok: true, refreshed: 0 }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let refreshed = 0;
    for (const season of seasons) {
      const { error } = await supabase.rpc('refresh_npc_quotes', {
        p_season: season.id,
      });
      if (error) {
        console.error(`refresh_npc_quotes failed for season ${season.id}:`, error.message);
      } else {
        refreshed += 1;
      }
    }

    return new Response(JSON.stringify({ ok: true, refreshed }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ ok: false, error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
