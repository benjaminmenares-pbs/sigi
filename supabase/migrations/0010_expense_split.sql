-- Hasta ahora todo gasto individual se repartía 50/50 al calcular el saldo.
-- Ahora cada gasto dice cómo se cobra:
--   equal  -> mitad y mitad (lo de siempre, por eso es el default)
--   payer  -> lo absorbe quien pagó, nadie le debe nada
--   other  -> se le cobra entero a la otra persona
-- Solo aplica a gastos con paid_by y is_shared = false, en cuentas de dos personas.

alter table expenses
  add column split text not null default 'equal' check (split in ('equal', 'payer', 'other'));
