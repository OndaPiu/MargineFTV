-- Sincronizza il costo della pratica solo quando la distinta contiene importi completi.
begin;
create or replace function public.procurement_sync_practice_cost(p_practice text,p_job jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
 materials jsonb:=coalesce(p_job->'materials','[]'::jsonb);
 extras jsonb:=coalesce(p_job->'extras','[]'::jsonb);
 total numeric:=0; item jsonb; practice jsonb; new_data jsonb; taxable numeric; contract numeric; commission numeric; second_margin numeric;
begin
 if jsonb_typeof(materials)<>'array' or jsonb_typeof(extras)<>'array' or jsonb_array_length(materials)+jsonb_array_length(extras)=0 then return false; end if;
 for item in select value from jsonb_array_elements(materials) loop
  if item->'snapshot'->>'unitPriceCents' is null or item->>'quantity' is null then return false; end if;
  total=total+round((item->'snapshot'->>'unitPriceCents')::numeric*(item->>'quantity')::numeric);
 end loop;
 for item in select value from jsonb_array_elements(extras) loop
  if item->>'amountCents' is null then return false; end if;
  total=total+(item->>'amountCents')::numeric;
 end loop;
 select data into practice from public.records where id=p_practice and kind='practice' for update;
 if practice is null then raise exception 'Pratica associata non trovata'; end if;
 new_data=practice||jsonb_build_object('cost',total,'costMode','manual','costSource','commessa');
 -- Store the percentage for consumers outside the report calculation.
 if practice->>'amount' is not null and practice->>'probability' is not null then
  contract=round((practice->>'amount')::numeric*(practice->>'probability')::numeric/100);
  if practice->'historical' is not null and practice->'historical'<>'null'::jsonb and practice->>'source'<>'Excel' then contract=(practice->'historical'->>'contract')::numeric; end if;
  taxable=round(contract/1.1);
  commission=coalesce((practice->>'commission')::numeric,case when practice->>'commissionRate' is not null then round(contract*(practice->>'commissionRate')::numeric/100) end);
  if practice->'historical' is not null and practice->'historical'<>'null'::jsonb then commission=(practice->'historical'->>'commission')::numeric; end if;
  if taxable>0 and commission is not null then
   second_margin=contract-total-commission;
   new_data=new_data||jsonb_build_object('secondMarginPercent',round(second_margin/taxable*100,4));
  end if;
 end if;
 if new_data is distinct from practice then update public.records set data=new_data,version=version+1 where id=p_practice and kind='practice'; end if;
 return true;
end $$;

create or replace function public.procurement_sync_practice_cost_trigger()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform public.procurement_sync_practice_cost(new.practice_id,new.data);
 return new;
end $$;
drop trigger if exists procurement_sync_practice_cost on public.procurement_jobs;
create trigger procurement_sync_practice_cost after update of data on public.procurement_jobs
 for each row execute function public.procurement_sync_practice_cost_trigger();
revoke all on function public.procurement_sync_practice_cost(text,jsonb),public.procurement_sync_practice_cost_trigger() from public,anon,authenticated;
grant execute on function public.procurement_sync_practice_cost(text,jsonb),public.procurement_sync_practice_cost_trigger() to service_role;
do $$
declare j record;
begin
 for j in select practice_id,data from public.procurement_jobs order by practice_id loop
  perform public.procurement_sync_practice_cost(j.practice_id,j.data);
 end loop;
end $$;
commit;
