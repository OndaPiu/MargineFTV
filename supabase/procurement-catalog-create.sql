-- Creazione additiva, serializzata con modifiche e importazioni del catalogo.
begin;
create or replace function public.create_procurement_supplier(p_id text,p_name text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c jsonb; supplier jsonb; doc jsonb;
begin
 if p_id !~ '^supplier:manual:[a-f0-9-]{36}$' or length(btrim(p_name)) not between 1 and 200 then raise exception 'Fornitore non valido'; end if;
 perform pg_advisory_xact_lock(hashtextextended('margine-procurement-catalog-import',0));
 select data into c from public.procurement_catalog where id='main' for update;
 if c is null then raise exception 'Catalogo non disponibile'; end if;
 if exists(select 1 from jsonb_array_elements(c->'suppliers') x where lower(btrim(x->>'name'))=lower(btrim(p_name)) or x->>'id'=p_id) then raise exception 'Fornitore già presente'; end if;
 supplier=jsonb_build_object('id',p_id,'name',btrim(p_name),'brands','[]'::jsonb);
 doc=jsonb_build_object('id','manual-catalog:'||p_id,'name','Catalogo manuale · '||btrim(p_name),'supplierId',p_id,'date',null,'validUntil',null,'sourceFile','','pages',1,'documentType','other');
 c=jsonb_set(c,'{suppliers}',(c->'suppliers')||jsonb_build_array(supplier));
 c=jsonb_set(c,'{documents}',(c->'documents')||jsonb_build_array(doc));
 perform public.import_procurement_catalog(c);
 return supplier;
end $$;

create or replace function public.create_procurement_offer(p_offer jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c jsonb; doc jsonb; supplier jsonb; item jsonb;
begin
 if p_offer->>'id' !~ '^offer:manual:[a-f0-9-]{36}$' or nullif(btrim(p_offer->>'label'),'') is null then raise exception 'Voce non valida'; end if;
 perform pg_advisory_xact_lock(hashtextextended('margine-procurement-catalog-import',0));
 select data into c from public.procurement_catalog where id='main' for update;
 if c is null then raise exception 'Catalogo non disponibile'; end if;
 if exists(select 1 from jsonb_array_elements(c->'offers') x where x->>'id'=p_offer->>'id') then raise exception 'Voce già presente'; end if;
 select x into doc from jsonb_array_elements(c->'documents') x where x->>'id'=p_offer->>'documentId';
 if doc is null then raise exception 'Listino non trovato'; end if;
 select x into supplier from jsonb_array_elements(c->'suppliers') x where x->>'id'=p_offer->>'supplierId';
 if supplier is null then raise exception 'Fornitore non trovato'; end if;
 if doc->>'supplierId' is distinct from supplier->>'id' then raise exception 'Il listino non appartiene al fornitore selezionato'; end if;
 if (p_offer->>'page')::integer > coalesce((doc->>'pages')::integer,1) then raise exception 'Pagina non valida per il listino'; end if;
 item=p_offer||jsonb_build_object('supplierName',supplier->>'name','documentDate',doc->'date','active',true);
 c=jsonb_set(c,'{offers}',(c->'offers')||jsonb_build_array(item));
 perform public.import_procurement_catalog(c);
 return item;
end $$;
revoke all on function public.create_procurement_supplier(text,text),public.create_procurement_offer(jsonb) from public,anon,authenticated;
grant execute on function public.create_procurement_supplier(text,text),public.create_procurement_offer(jsonb) to service_role;
notify pgrst,'reload schema';
commit;
