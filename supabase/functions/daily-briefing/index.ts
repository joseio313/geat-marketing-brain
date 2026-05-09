import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: cors });
  }

  if (!ANTHROPIC_API_KEY) {
    return new Response(
      JSON.stringify({ error: 'ANTHROPIC_API_KEY no configurada en Supabase Secrets' }),
      { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } }
    );
  }

  const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // 1. Leer prompt del Agente Analítica
  const { data: agent, error: agentErr } = await db
    .from('agents')
    .select('id, system_prompt')
    .eq('code', 'analitica')
    .single();

  if (agentErr || !agent) {
    return new Response(
      JSON.stringify({ error: 'Agente Analítica no encontrado en tabla agents' }),
      { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } }
    );
  }

  const agentId: number = agent.id;
  const systemPrompt: string = agent.system_prompt;

  // 2. Construir contexto de marketing
  const sevenDaysAgo = new Date(Date.now() - 7 * 864e5).toISOString().split('T')[0];
  const oneMonthAgo  = new Date(Date.now() - 30 * 864e5).toISOString().split('T')[0];

  const [fbMetrics, fbAds, crm] = await Promise.all([
    db.from('fb_metrics_daily')
      .select('date,reach,impressions,engagement,new_followers')
      .gte('date', sevenDaysAgo),
    db.from('fb_ads_daily')
      .select('date,campaign_name,spend_bs,impressions,clicks,cpl_bs,leads_count')
      .gte('date', sevenDaysAgo),
    db.from('crm_results_monthly')
      .select('month,leads_total,leads_qualified,visits_scheduled,visits_completed,closes,notes')
      .gte('month', oneMonthAgo)
      .order('month', { ascending: false })
      .limit(1),
  ]);

  const dateBolivia = new Date().toLocaleDateString('es-BO', {
    timeZone: 'America/La_Paz', day: '2-digit', month: '2-digit', year: 'numeric',
  });

  let context = `Fecha: ${dateBolivia}\n\n`;

  if (fbMetrics.data?.length) {
    const reach      = fbMetrics.data.reduce((s, r) => s + (r.reach || 0), 0);
    const engagement = fbMetrics.data.reduce((s, r) => s + (r.engagement || 0), 0);
    const followers  = fbMetrics.data.reduce((s, r) => s + (r.new_followers || 0), 0);
    context += `MÉTRICAS FB (últimos 7 días):\n- Alcance total: ${reach.toLocaleString('es-BO')}\n- Engagement: ${engagement}\n- Nuevos seguidores: ${followers}\n\n`;
  } else {
    context += `MÉTRICAS FB: Sin datos cargados aún.\n\n`;
  }

  if (fbAds.data?.length) {
    const spend  = fbAds.data.reduce((s, r) => s + parseFloat(String(r.spend_bs || 0)), 0);
    const leads  = fbAds.data.reduce((s, r) => s + (r.leads_count || 0), 0);
    const cpls   = fbAds.data.filter(r => r.cpl_bs).map(r => parseFloat(String(r.cpl_bs)));
    const avgCpl = cpls.length ? (cpls.reduce((a, b) => a + b, 0) / cpls.length).toFixed(2) : 'N/D';
    context += `ANUNCIOS FB (últimos 7 días):\n- Gasto: Bs ${spend.toFixed(2)}\n- Leads captados: ${leads}\n- CPL promedio: Bs ${avgCpl}\n\n`;
  } else {
    context += `ANUNCIOS FB: Sin datos cargados aún.\n\n`;
  }

  if (crm.data?.length) {
    const c = crm.data[0];
    context += `CRM (último mes):\n- Leads totales: ${c.leads_total ?? 0}\n- Calificados: ${c.leads_qualified ?? 0}\n- Visitas completadas: ${c.visits_completed ?? 0}\n- Cierres: ${c.closes ?? 0}\n${c.notes ? `- Notas: ${c.notes}` : ''}\n\n`;
  } else {
    context += `CRM: Sin datos cargados aún.\n\n`;
  }

  const hasData = fbMetrics.data?.length || fbAds.data?.length || crm.data?.length;
  if (!hasData) {
    context += `ESTADO: Marketing Brain operativo. Sin métricas cargadas. Sistema listo para recibir datos.\n`;
  }

  // 3. Registrar tarea como iniciada
  const { data: taskRow } = await db.from('agent_tasks').insert({
    agent_id: agentId,
    task_type: 'daily_briefing',
    status: 'running',
    input: { triggered_at: new Date().toISOString(), has_data: !!hasData },
    started_at: new Date().toISOString(),
  }).select('id').single();

  const taskId: number | null = taskRow?.id ?? null;

  // 4. Llamar a Claude
  try {
    const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: 'user', content: `Genera el briefing matutino para el CEO.\n\n${context}` }],
      }),
    });

    if (!anthropicRes.ok) {
      const errData = await anthropicRes.json().catch(() => ({}));
      throw new Error((errData as { error?: { message?: string } })?.error?.message || `HTTP ${anthropicRes.status}`);
    }

    const anthropicData = await anthropicRes.json() as {
      content: Array<{ text: string }>;
      model: string;
    };
    const briefingText = anthropicData.content[0].text;
    const modelUsed    = anthropicData.model;

    // 5. Insertar briefing en ceo_alerts
    const { data: alertRow } = await db.from('ceo_alerts').insert({
      severity: 'info',
      title: `Briefing matutino ${dateBolivia}`,
      message: briefingText,
      source_agent_id: agentId,
      action_required: false,
    }).select('id').single();

    const briefingId: number | null = alertRow?.id ?? null;

    // 6. Marcar tarea completada
    if (taskId) {
      await db.from('agent_tasks').update({
        status: 'completed',
        output: { briefing_id: briefingId, model_used: modelUsed },
        completed_at: new Date().toISOString(),
      }).eq('id', taskId);
    }

    return new Response(
      JSON.stringify({ success: true, briefing_id: briefingId, message: briefingText }),
      { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } }
    );

  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);

    await db.from('ceo_alerts').insert({
      severity: 'warning',
      title: `Error briefing matutino ${dateBolivia}`,
      message: `El Agente Analítica no pudo generar el briefing: ${errorMsg}`,
      source_agent_id: agentId,
      action_required: false,
    });

    if (taskId) {
      await db.from('agent_tasks').update({
        status: 'failed',
        error: errorMsg,
        completed_at: new Date().toISOString(),
      }).eq('id', taskId);
    }

    return new Response(
      JSON.stringify({ error: errorMsg }),
      { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } }
    );
  }
});
