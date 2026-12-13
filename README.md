# Sigi

App de finanzas en pareja: gastos, ingresos y presupuestos, personales y compartidos. Nació de un
problema propio, registrar los gastos del hogar sin planillas, y hoy la uso todos los días con mi
pareja. La construí con Claude Code como copiloto de desarrollo.

**En producción:** https://proyecto-carnegie-finanzas.vercel.app

## El problema

Registrar gastos a mano no dura: se olvida, y a fin de mes no se sabe quién le debe a quién. Sigi
busca que el registro sea casi automático y que el cierre de mes sea un botón.

## Qué hace

- **Ingesta automática desde Gmail.** Lee los avisos de compra de Banco de Chile, crea el gasto
  como pendiente y sugiere categoría y cuenta según el comercio, aprendiendo de cada corrección.
- **Dictado de gastos con IA.** "12 lucas en el almuerzo y 5 mil en el metro" se convierte en dos
  gastos. Usa la API de Claude, con un parser de reglas como respaldo (entiende lucas, palos,
  números escritos, "ayer").
- **Cuentas compartidas y personales.** Varias cuentas por persona, invitación por código, y
  reparto por gasto (mitad y mitad, lo pagué yo, se lo pagué al otro).
- **Saldo y cierre de mes.** Calcula quién le debe a quién; al saldar, el mes se cierra (bloqueado
  en la base de datos) y se genera un PDF.
- **Presupuestos con semáforo.** Avance del presupuesto contra el avance del mes, por categoría.
- **Gastos recurrentes y en cuotas**, materializados cada mes por un cron.
- **Recordatorio push a las 21:00** si quedan gastos por clasificar.
- **PWA instalable** en iOS y Android.

## Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind, vite-plugin-pwa, jsPDF.
- **Backend:** Supabase (Postgres con Row Level Security, RPC, Edge Functions en Deno, pg_cron).
- **Integraciones:** Gmail API (OAuth), Web Push (VAPID), API de Claude.
- **Deploy:** Vercel.

## Decisiones de diseño

- **Seguridad en la base, no solo en la app.** Todas las tablas tienen RLS; el cierre de mes es
  un trigger, porque Gmail y los recurrentes insertan sin pasar por la pantalla; las funciones
  de IA y Gmail validan el acceso en el servidor.
- **Un gasto importado no cuenta hasta clasificarse**, para que los totales no se ensucien.
- **El secreto del cron vive en la base** y se lee al momento de la llamada, para que no quede
  escrito en la definición del job ni en los logs.

## Estructura

```
src/                      app React (páginas, componentes, contexto, lógica en lib/)
supabase/migrations/      esquema, RLS y RPC (0001–0015)
supabase/functions/       Edge Functions: gmail-oauth, gmail-sync, parse-dictation,
                          daily-reminder, materialize-recurring, push-subscribe
scripts/                  generación de íconos
```

## Correr en local

```bash
cp .env.example .env   # completar con la URL y la anon key de un proyecto Supabase propio
npm install
npm run dev
```

Las migraciones se aplican en orden desde `supabase/migrations/`. Las que programan crons usan los
marcadores `<PROJECT_REF>` y `<SUPABASE_ANON_KEY>`, que hay que reemplazar por los del proyecto.

Tests de la lógica (parser de dictado y presupuestos):

```bash
node --test src/lib/*.test.ts
```
