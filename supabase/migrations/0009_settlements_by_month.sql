-- Los saldos dejan de ser una cuenta corriente acumulada y pasan a cerrarse mes a mes:
-- cada pago salda el mes al que corresponde, no la deuda histórica.

alter table settlements add column month date;

update settlements set month = date_trunc('month', settled_date)::date where month is null;

alter table settlements alter column month set not null;

create index settlements_household_month_idx on settlements (household_id, month);
