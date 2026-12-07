-- Configuración pública del local, endurecimiento de RLS en pedidos,
-- parsing seguro de coordenadas y ajuste de permisos de funciones.
begin;

-- 1. Tabla única de configuración del local (id = 1).
create table if not exists public.configuracion_local (
  id smallint primary key default 1 check (id = 1),
  mostrar_accesibilidad boolean not null default false,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references auth.users(id)
);

insert into public.configuracion_local (id, mostrar_accesibilidad)
values (1, false)
on conflict do nothing;

alter table public.configuracion_local enable row level security;
revoke all on public.configuracion_local from public, anon, authenticated;
grant select on public.configuracion_local to authenticated;

drop policy if exists lectura_configuracion_equipo on public.configuracion_local;
create policy lectura_configuracion_equipo on public.configuracion_local
  for select to authenticated
  using (true);

-- 2. RPC pública de lectura de configuración (disponible para carta pública y portal).
create or replace function public.configuracion_publica() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mostrar_accesibilidad',
    coalesce((select mostrar_accesibilidad from public.configuracion_local where id = 1), false)
  );
$$;

revoke all on function public.configuracion_publica() from public;
grant execute on function public.configuracion_publica() to anon, authenticated;

-- 3. RPC de administración para actualizar la configuración del local.
create or replace function public.actualizar_configuracion(p_mostrar_accesibilidad boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if public.mi_rol() is distinct from 'admin' then
    raise exception 'Acceso denegado';
  end if;

  insert into public.configuracion_local (id, mostrar_accesibilidad, actualizado_en, actualizado_por)
  values (1, coalesce(p_mostrar_accesibilidad, false), now(), auth.uid())
  on conflict (id) do update
    set mostrar_accesibilidad = excluded.mostrar_accesibilidad,
        actualizado_en = excluded.actualizado_en,
        actualizado_por = excluded.actualizado_por;

  return jsonb_build_object(
    'mostrar_accesibilidad',
    coalesce(p_mostrar_accesibilidad, false)
  );
end $$;

revoke all on function public.actualizar_configuracion(boolean) from public, anon;
grant execute on function public.actualizar_configuracion(boolean) to authenticated;

-- 4. Endurecer política RLS de pedidos para mesero (activos o últimas 24 horas) manteniendo delivery intacto.
drop policy if exists pedidos_equipo on public.pedidos;
create policy pedidos_equipo on public.pedidos for select to authenticated using (
  (
    (select public.mi_rol()) = 'mesero'
    and (
      estado in ('pendiente','preparando','listo','en_camino')
      or creado_en >= now() - interval '24 hours'
    )
  )
  or (
    (select public.mi_rol()) = 'delivery'
    and (
      estado in ('listo','en_camino')
      or (estado = 'entregado' and creado_en >= now() - interval '24 hours')
    )
    and exists(select 1 from public.repartos r where r.pedido = id and r.repartidor = (select auth.uid()))
  )
);

-- 5. Re-declarar registrar_pedido corrigiendo parsing de coordenadas vacías con nullif(trim(...), '').
create or replace function public.registrar_pedido(p_id uuid, p_canal public.canal_pedido, p_items jsonb, p_contacto jsonb default '{}')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  linea jsonb; articulo public.productos%rowtype; cantidad int;
  direccion text := nullif(trim(p_contacto->>'direccion'), '');
  lat numeric := nullif(trim(p_contacto->>'latitud'), '')::numeric;
  lon numeric := nullif(trim(p_contacto->>'longitud'), '')::numeric;
  mesa_salon text := case when p_canal = 'salon' then nullif(trim(p_contacto->>'mesa'), '') else null end;
begin
  if coalesce(public.mi_rol()::text, '') not in ('admin', 'mesero') then raise exception 'Acceso denegado'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or coalesce(jsonb_array_length(p_items), 0) = 0 then raise exception 'Faltan productos'; end if;
  if not public.nombre_cliente_valido(p_contacto->>'cliente') then raise exception 'Nombre de cliente inválido'; end if;
  if p_canal = 'delivery' and direccion is null and (lat is null or lon is null) then raise exception 'Indica el destino'; end if;
  insert into public.pedidos(id, canal, mesa, creado_por) values(p_id, p_canal, mesa_salon, auth.uid());
  for linea in select value from jsonb_array_elements(p_items) loop
    select * into strict articulo from public.productos where id = linea->>'producto' and disponible and precio is not null for share;
    cantidad := (linea->>'cantidad')::integer;
    insert into public.detalle_pedido(pedido, producto, nombre, cantidad, precio_unitario, observacion)
      values(p_id, articulo.id, articulo.nombre, cantidad, articulo.precio, linea->>'observacion');
  end loop;
  insert into public.contacto_pedido values(p_id, nullif(trim(p_contacto->>'cliente'), ''), nullif(trim(p_contacto->>'celular'), ''), direccion, lat, lon, nullif(trim(p_contacto->>'referencia'), ''));
  insert into public.historial_pedido(pedido, estado, actor) values(p_id, 'pendiente', auth.uid());
  return p_id;
end $$;

-- 6. Restringir ejecución de nombre_cliente_valido solo a usuarios autenticados.
revoke all on function public.nombre_cliente_valido(text) from public, anon;
grant execute on function public.nombre_cliente_valido(text) to authenticated;

commit;
