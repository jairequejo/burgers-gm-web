-- Mejoras de operación, privacidad (RNF-03), validación (RF-06), trazabilidad (RF-09) y rendimiento (RNF-01).
begin;

-- Validación de nombre de cliente (RF-06): permite vacío (mostrador) o al menos 2 letras con caracteres de nombre.
create or replace function public.nombre_cliente_valido(texto text) returns boolean
language sql immutable set search_path = '' as $$
  select nullif(trim(texto),'') is null
    or (length(regexp_replace(trim(texto), '[^[:alpha:]]', '', 'g')) >= 2
        and trim(texto) ~ '^[[:alpha:][:space:].''-]+$');
$$;

-- Refuerza validación de nombre y mesa según canal en registrar_pedido.
create or replace function public.registrar_pedido(p_id uuid,p_canal public.canal_pedido,p_items jsonb,p_contacto jsonb default '{}')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  linea jsonb; articulo public.productos%rowtype; cantidad int;
  direccion text := nullif(trim(p_contacto->>'direccion'),'');
  lat numeric := (p_contacto->>'latitud')::numeric; lon numeric := (p_contacto->>'longitud')::numeric;
  mesa_salon text := case when p_canal='salon' then nullif(trim(p_contacto->>'mesa'),'') else null end;
begin
  if coalesce(public.mi_rol()::text,'') not in ('admin','mesero') then raise exception 'Acceso denegado'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or coalesce(jsonb_array_length(p_items),0)=0 then raise exception 'Faltan productos'; end if;
  if not public.nombre_cliente_valido(p_contacto->>'cliente') then raise exception 'Nombre de cliente inválido'; end if;
  if p_canal='delivery' and direccion is null and (lat is null or lon is null) then raise exception 'Indica el destino'; end if;
  insert into public.pedidos(id,canal,mesa,creado_por) values(p_id,p_canal,mesa_salon,auth.uid());
  for linea in select value from jsonb_array_elements(p_items) loop
    select * into strict articulo from public.productos where id=linea->>'producto' and disponible and precio is not null for share;
    cantidad := (linea->>'cantidad')::integer;
    insert into public.detalle_pedido(pedido,producto,nombre,cantidad,precio_unitario,observacion)
      values(p_id,articulo.id,articulo.nombre,cantidad,articulo.precio,linea->>'observacion');
  end loop;
  insert into public.contacto_pedido values(p_id,nullif(trim(p_contacto->>'cliente'),''),nullif(trim(p_contacto->>'celular'),''),direccion,lat,lon,nullif(trim(p_contacto->>'referencia'),''));
  insert into public.historial_pedido(pedido,estado,actor) values(p_id,'pendiente',auth.uid());
  return p_id;
end $$;

-- Corrige mesa vacía, limpia contacto según canal, valida nombre (RF-06) y registra trazabilidad (RF-09) en editar_pedido.
create or replace function public.editar_pedido(p_id uuid,p_canal public.canal_pedido,p_items jsonb,p_contacto jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  p public.pedidos%rowtype; articulo public.productos%rowtype; linea jsonb; precios jsonb;
  direccion text := case when p_canal='delivery' then nullif(trim(p_contacto->>'direccion'),'') else null end;
  lat numeric := case when p_canal='delivery' then nullif(trim(p_contacto->>'latitud'),'')::numeric else null end;
  lon numeric := case when p_canal='delivery' then nullif(trim(p_contacto->>'longitud'),'')::numeric else null end;
  referencia text := case when p_canal='delivery' then nullif(trim(p_contacto->>'referencia'),'') else null end;
  mesa_salon text := case when p_canal='salon' then nullif(trim(p_contacto->>'mesa'),'') else null end;
begin
  if coalesce(public.mi_rol()::text,'') not in ('admin','mesero') then raise exception 'Acceso denegado'; end if;
  select * into strict p from public.pedidos where id=p_id for update;
  if p.estado <> 'pendiente' or exists(select 1 from public.detalle_pedido d join public.productos a on d.producto=a.id where d.pedido=p_id and a.categoria='Hamburguesas')
  then raise exception 'Este pedido ya no admite cambios'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)=0 then raise exception 'Faltan productos'; end if;
  if not public.nombre_cliente_valido(p_contacto->>'cliente') then raise exception 'Nombre de cliente inválido'; end if;
  if p_canal='delivery' and direccion is null and (lat is null or lon is null) then raise exception 'Falta la dirección'; end if;
  select jsonb_object_agg(producto,precio_unitario) into precios from public.detalle_pedido where pedido=p_id;
  delete from public.detalle_pedido where pedido=p_id;
  for linea in select value from jsonb_array_elements(p_items) loop
    select * into strict articulo from public.productos where id=linea->>'producto' and disponible and precio is not null for share;
    if articulo.categoria='Hamburguesas' then raise exception 'La comanda editada no admite hamburguesas'; end if;
    insert into public.detalle_pedido(pedido,producto,nombre,cantidad,precio_unitario,observacion)
    values(p_id,articulo.id,articulo.nombre,(linea->>'cantidad')::integer,coalesce((precios->>articulo.id)::numeric,articulo.precio),linea->>'observacion');
  end loop;
  update public.pedidos set canal=p_canal,mesa=mesa_salon where id=p_id;
  update public.contacto_pedido set
    cliente=nullif(trim(p_contacto->>'cliente'),''),
    celular=coalesce(nullif(trim(p_contacto->>'celular'),''),celular),
    direccion=direccion,
    latitud=lat,
    longitud=lon,
    referencia=referencia
  where pedido=p_id;
  if p_canal<>'delivery' then delete from public.repartos where pedido=p_id; end if;
  insert into public.historial_pedido(pedido,estado,actor) values(p_id,p.estado,auth.uid());
end $$;

-- Privacidad (RNF-03): delivery solo ve entregas completadas de las últimas 24 horas.
drop policy if exists pedidos_equipo on public.pedidos;
create policy pedidos_equipo on public.pedidos for select to authenticated using (
  (select public.mi_rol()) = 'mesero'
  or (
    (select public.mi_rol()) = 'delivery'
    and (
      estado in ('listo','en_camino')
      or (estado = 'entregado' and creado_en >= now() - interval '24 hours')
    )
    and exists(select 1 from public.repartos r where r.pedido=id and r.repartidor=(select auth.uid()))
  )
);

-- Permite a gerencia limpiar imágenes huérfanas o reemplazadas en el bucket carta.
drop policy if exists borrar_fotos_por_gerencia on storage.objects;
create policy borrar_fotos_por_gerencia on storage.objects for delete to authenticated using (
  bucket_id='carta' and (select public.mi_rol())='admin'
  and name ~ '^productos/[a-z0-9-]+/[a-f0-9-]+\.(webp|png|jpg)$'
);

-- Índices para consultas recientes por turno (RNF-01).
create index if not exists idx_pedidos_creado_en on public.pedidos (creado_en desc);
create index if not exists idx_incidencias_fecha on public.incidencias (fecha desc);
create index if not exists idx_recepciones_fecha on public.recepciones (fecha desc);

commit;
