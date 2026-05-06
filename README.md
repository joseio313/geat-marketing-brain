# GEAT Marketing Brain

Dashboard de marketing autónomo con agente IA orquestador para GEAT Construcción y Consultoría.

**URL:** https://joseio313.github.io/geat-marketing-brain/

---

## Acceso

- Abrí la URL en el navegador (o guardala en la pantalla de inicio del celular)
- PIN: **1024**

---

## Primer uso: configurar la API Key de Claude

1. Entrá a [Supabase](https://supabase.com/dashboard/project/ktcpehzczrblcommwczm/editor)
2. Ejecutá en el SQL Editor:
   ```sql
   UPDATE app_config SET value = 'sk-ant-TU_KEY_AQUI' WHERE key = 'anthropic_api_key';
   ```
3. Recargá la app — ya podés hablar con el Orquestador y generar briefings

---

## Secciones del dashboard

| Sección | Qué hace |
|---|---|
| 📋 Briefing | Resumen matutino generado por el Agente Analítica |
| 🚨 Alertas | Notificaciones no leídas del sistema |
| ⏳ Decisiones | Acciones del Orquestador que requieren tu aprobación |
| 🤖 Agentes | Estado de cada agente activo |
| 📊 KPIs | CPL, alcance orgánico, conversión a visita |
| 💬 Chat | Conversación directa con el Agente Orquestador |

---

## Configurar páginas de Facebook (Semana 3)

Cuando tengas los IDs de las páginas de Meta for Developers:
```sql
UPDATE fb_pages SET page_id = 'TU_PAGE_ID', access_token = 'TU_TOKEN' WHERE name = 'GEAT Construcción';
UPDATE fb_pages SET page_id = 'TU_PAGE_ID', access_token = 'TU_TOKEN' WHERE name = 'Steffi Villarpando';
UPDATE fb_pages SET page_id = 'TU_PAGE_ID', access_token = 'TU_TOKEN' WHERE name = 'Genoveva Alata Construcción';
```

---

## Supabase

- **Proyecto:** geat-marketing-brain
- **ID:** `ktcpehzczrblcommwczm`
- **URL:** `https://ktcpehzczrblcommwczm.supabase.co`
- Dashboard: https://supabase.com/dashboard/project/ktcpehzczrblcommwczm

---

## Reglas del sistema

- Presupuesto autónomo del Orquestador: **Bs 30/día**. Sobre eso te pide aprobación.
- Contenido sensible: siempre requiere aprobación antes de publicar.
- Horario de operación: 08:00–21:00 hora Bolivia.
- El sistema NO toca el CRM (`Geat-visitas`) ni el sistema de Contratistas.
