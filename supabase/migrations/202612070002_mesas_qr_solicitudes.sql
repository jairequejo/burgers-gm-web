-- Sistema de QR por mesas, solicitudes de salón, llamados al mesero y cantidad configurable de mesas.
begin;

-- 1. Cantidad de mesas en configuración del local (1..50, por defecto 10).
alter table public.configuracion_local
  add column if not exists cantidad_mesas smallint not null default 10 check (cantidad_mesas between 1 and 50);

create or replace function public.configuracion_publica() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mostrar_accesibilidad',
    coalesce((select mostrar_accesibilidad from public.configuracion_local where id = 1), false),
    'cantidad_mesas',
    coalesce((select cantidad_mesas from public.configuracion_local where id = 1), 10)
  );
$$;

revoke all on function public.configuracion_publica() from public;
grant execute on function public.configuracion_publica() to anon, authenticated;

drop function if exists public.actualizar_configuracion(boolean);
create or replace function public.actualizar_configuracion(
  p_mostrar_accesibilidad boolean default null,
  p_cantidad_mesas smallint default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  resultado jsonb;
begin
  if public.mi_rol() is distinct from 'admin' then
    raise exception 'Acceso denegado';
  end if;

  if p_cantidad_mesas is not null and (p_cantidad_mesas < 1 or p_cantidad_mesas > 50) then
    raise exception 'Cantidad de mesas inválida (1 a 50)';
  end if;

  insert into public.configuracion_local (id, mostrar_accesibilidad, cantidad_mesas, actualizado_en, actualizado_por)
  values (
    1,
    coalesce(p_mostrar_accesibilidad, false),
    coalesce(p_cantidad_mesas, 10),
    now(),
    auth.uid()
  )
  on conflict (id) do update
    set mostrar_accesibilidad = coalesce(p_mostrar_accesibilidad, public.configuracion_local.mostrar_accesibilidad),
        cantidad_mesas = coalesce(p_cantidad_mesas, public.configuracion_local.cantidad_mesas),
        actualizado_en = now(),
        actualizado_por = auth.uid()
  returning jsonb_build_object(
    'mostrar_accesibilidad', mostrar_accesibilidad,
    'cantidad_mesas', cantidad_mesas
  ) into resultado;

  return resultado;
end $$;

revoke all on function public.actualizar_configuracion(boolean, smallint) from public, anon;
grant execute on function public.actualizar_configuracion(boolean, smallint) to authenticated;

-- 2. Tablas de solicitudes QR de mesas y llamados al mesero.
create table if not exists public.solicitudes_mesa (
  id uuid primary key default gen_random_uuid(),
  token_seguimiento uuid not null default gen_random_uuid(),
  mesa smallint not null check (mesa between 1 and 50),
  mesa_label text not null,
  cliente text,
  nota text,
  items jsonb not null,
  total numeric(12,2) not null check (total > 0),
  estado text not null default 'esperando_mesero' check (estado in ('esperando_mesero', 'confirmado', 'rechazado')),
  pedido_id uuid references public.pedidos(id),
  creado_en timestamptz not null default now(),
  atendido_en timestamptz,
  atendido_por uuid references public.personal(usuario)
);

create index if not exists idx_solicitudes_mesa_estado_creado
  on public.solicitudes_mesa (estado, creado_en desc);

create table if not exists public.llamados_mesa (
  id uuid primary key default gen_random_uuid(),
  mesa smallint not null check (mesa between 1 and 50),
  mesa_label text not null,
  motivo text not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'atendido')),
  creado_en timestamptz not null default now(),
  atendido_en timestamptz,
  atendido_por uuid references public.personal(usuario)
);

create index if not exists idx_llamados_mesa_estado_creado
  on public.llamados_mesa (estado, creado_en desc);

alter table public.solicitudes_mesa enable row level security;
revoke all on public.solicitudes_mesa from public, anon, authenticated;
grant select on public.solicitudes_mesa to authenticated;

drop policy if exists lectura_solicitudes_mesa on public.solicitudes_mesa;
create policy lectura_solicitudes_mesa on public.solicitudes_mesa
  for select to authenticated
  using ((select public.mi_rol()) in ('admin', 'mesero'));

alter table public.llamados_mesa enable row level security;
revoke all on public.llamados_mesa from public, anon, authenticated;
grant select on public.llamados_mesa to authenticated;

drop policy if exists lectura_llamados_mesa on public.llamados_mesa;
create policy lectura_llamados_mesa on public.llamados_mesa
  for select to authenticated
  using ((select public.mi_rol()) in ('admin', 'mesero'));

-- 3. RPCs públicas para el cliente en salón (anon, authenticated).
create or replace function public.enviar_solicitud_mesa(
  p_mesa smallint,
  p_items jsonb,
  p_cliente text default null,
  p_nota text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  max_mesas smallint;
  pendientes_recientes int;
  linea jsonb;
  articulo public.productos%rowtype;
  cantidad int;
  obs text;
  v_items jsonb := '[]'::jsonb;
  v_total numeric(12,2) := 0;
  v_mesa_label text;
  v_cliente text := nullif(left(trim(coalesce(p_cliente, '')), 80), '');
  v_nota text := nullif(left(trim(coalesce(p_nota, '')), 200), '');
  v_id uuid;
  v_token uuid;
  v_estado text;
  v_creado timestamptz;
begin
  select coalesce((select cantidad_mesas from public.configuracion_local where id = 1), 10)
    into max_mesas;
  if p_mesa is null or p_mesa < 1 or p_mesa > max_mesas then
    raise exception 'Mesa no habilitada';
  end if;

  select count(*) into pendientes_recientes
  from public.solicitudes_mesa
  where mesa = p_mesa
    and estado = 'esperando_mesero'
    and creado_en >= now() - interval '15 minutes';
  if pendientes_recientes >= 5 then
    raise exception 'Hay demasiados pedidos pendientes para esta mesa. Espera al mesero.';
  end if;

  if not public.nombre_cliente_valido(v_cliente) then
    raise exception 'Nombre de cliente inválido';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array'
     or coalesce(jsonb_array_length(p_items), 0) = 0
     or jsonb_array_length(p_items) > 50 then
    raise exception 'Faltan productos válidos';
  end if;

  for linea in select value from jsonb_array_elements(p_items) loop
    select * into articulo
    from public.productos
    where id = linea->>'producto' and disponible and precio is not null
    for share;
    if not found then
      raise exception 'Uno de los productos ya no está disponible para pedido directo';
    end if;

    cantidad := (linea->>'cantidad')::integer;
    if cantidad is null or cantidad < 1 or cantidad > 20 then
      raise exception 'Cantidad inválida (1 a 20 por producto)';
    end if;

    obs := nullif(left(trim(coalesce(linea->>'observacion', '')), 140), '');
    v_total := v_total + (cantidad * articulo.precio);
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'producto', articulo.id,
      'nombre', articulo.nombre,
      'cantidad', cantidad,
      'precio_unitario', articulo.precio,
      'observacion', obs
    ));
  end loop;

  if v_total <= 0 then
    raise exception 'El pedido debe tener un total mayor a cero';
  end if;

  v_mesa_label := 'Salón - Mesa ' || lpad(p_mesa::text, 2, '0');

  insert into public.solicitudes_mesa (mesa, mesa_label, cliente, nota, items, total)
  values (p_mesa, v_mesa_label, v_cliente, v_nota, v_items, v_total)
  returning id, token_seguimiento, estado, creado_en
  into v_id, v_token, v_estado, v_creado;

  return jsonb_build_object(
    'id', v_id,
    'token', v_token,
    'mesa_label', v_mesa_label,
    'estado', v_estado,
    'total', v_total,
    'creado_en', v_creado
  );
end $$;

revoke all on function public.enviar_solicitud_mesa(smallint, jsonb, text, text) from public;
grant execute on function public.enviar_solicitud_mesa(smallint, jsonb, text, text) to anon, authenticated;

create or replace function public.llamar_mesero(
  p_mesa smallint,
  p_motivo text default 'Atención en mesa'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  max_mesas smallint;
  v_mesa_label text;
  v_motivo text := coalesce(nullif(left(trim(coalesce(p_motivo, '')), 120), ''), 'Atención en mesa');
  existente record;
  creado record;
begin
  select coalesce((select cantidad_mesas from public.configuracion_local where id = 1), 10)
    into max_mesas;
  if p_mesa is null or p_mesa < 1 or p_mesa > max_mesas then
    raise exception 'Mesa no habilitada';
  end if;

  v_mesa_label := 'Salón - Mesa ' || lpad(p_mesa::text, 2, '0');

  select id, mesa_label, motivo, estado, creado_en into existente
  from public.llamados_mesa
  where mesa = p_mesa
    and estado = 'pendiente'
    and creado_en >= now() - interval '30 seconds'
  order by creado_en desc
  limit 1;

  if found then
    return jsonb_build_object(
      'id', existente.id,
      'mesa_label', existente.mesa_label,
      'motivo', existente.motivo,
      'estado', existente.estado,
      'creado_en', existente.creado_en
    );
  end if;

  insert into public.llamados_mesa (mesa, mesa_label, motivo)
  values (p_mesa, v_mesa_label, v_motivo)
  returning id, mesa_label, motivo, estado, creado_en into creado;

  return jsonb_build_object(
    'id', creado.id,
    'mesa_label', creado.mesa_label,
    'motivo', creado.motivo,
    'estado', creado.estado,
    'creado_en', creado.creado_en
  );
end $$;

revoke all on function public.llamar_mesero(smallint, text) from public;
grant execute on function public.llamar_mesero(smallint, text) to anon, authenticated;

create or replace function public.estado_solicitud_mesa(
  p_id uuid,
  p_token uuid
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  rec record;
begin
  if p_id is null or p_token is null then
    raise exception 'Solicitud no encontrada';
  end if;

  select s.id, s.estado, p.estado as pedido_estado, s.mesa_label, s.total, s.creado_en, s.atendido_en
  into rec
  from public.solicitudes_mesa s
  left join public.pedidos p on p.id = s.pedido_id
  where s.id = p_id and s.token_seguimiento = p_token;

  if not found then
    raise exception 'Solicitud no encontrada';
  end if;

  return jsonb_build_object(
    'id', rec.id,
    'estado', rec.estado,
    'pedido_estado', rec.pedido_estado,
    'mesa_label', rec.mesa_label,
    'total', rec.total,
    'creado_en', rec.creado_en,
    'atendido_en', rec.atendido_en,
    'actualizado_en', coalesce(rec.atendido_en, rec.creado_en)
  );
end $$;

revoke all on function public.estado_solicitud_mesa(uuid, uuid) from public;
grant execute on function public.estado_solicitud_mesa(uuid, uuid) to anon, authenticated;

-- 4. RPCs del equipo para confirmar o descartar solicitudes y atender llamados.
create or replace function public.confirmar_solicitud_mesa(
  p_solicitud uuid,
  p_items jsonb default null,
  p_cliente text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  sol public.solicitudes_mesa%rowtype;
  v_items jsonb;
  linea jsonb;
  articulo public.productos%rowtype;
  cantidad int;
  v_cliente text;
  v_pedido_id uuid;
begin
  if coalesce(public.mi_rol()::text, '') not in ('admin', 'mesero') then
    raise exception 'Acceso denegado';
  end if;

  select * into strict sol
  from public.solicitudes_mesa
  where id = p_solicitud
  for update;

  if sol.estado <> 'esperando_mesero' then
    raise exception 'Esta solicitud ya fue atendida';
  end if;

  v_items := coalesce(p_items, sol.items);
  if jsonb_typeof(v_items) is distinct from 'array' or coalesce(jsonb_array_length(v_items), 0) = 0 then
    raise exception 'Faltan productos';
  end if;

  v_cliente := nullif(left(trim(coalesce(p_cliente, sol.cliente, '')), 80), '');
  if not public.nombre_cliente_valido(v_cliente) then
    raise exception 'Nombre de cliente inválido';
  end if;

  v_pedido_id := gen_random_uuid();
  insert into public.pedidos (id, canal, mesa, creado_por)
  values (v_pedido_id, 'salon', sol.mesa_label, auth.uid());

  for linea in select value from jsonb_array_elements(v_items) loop
    select * into strict articulo
    from public.productos
    where id = linea->>'producto' and disponible and precio is not null
    for share;

    cantidad := (linea->>'cantidad')::integer;
    if cantidad is null or cantidad < 1 or cantidad > 99 then
      raise exception 'Cantidad inválida';
    end if;

    insert into public.detalle_pedido (pedido, producto, nombre, cantidad, precio_unitario, observacion)
    values (v_pedido_id, articulo.id, articulo.nombre, cantidad, articulo.precio, nullif(trim(coalesce(linea->>'observacion', '')), ''));
  end loop;

  insert into public.contacto_pedido (pedido, cliente, referencia)
  values (v_pedido_id, v_cliente, nullif(trim(coalesce(sol.nota, '')), ''));

  insert into public.historial_pedido (pedido, estado, actor)
  values (v_pedido_id, 'pendiente', auth.uid());

  update public.solicitudes_mesa
  set estado = 'confirmado',
      pedido_id = v_pedido_id,
      atendido_en = now(),
      atendido_por = auth.uid()
  where id = sol.id;

  return v_pedido_id;
end $$;

revoke all on function public.confirmar_solicitud_mesa(uuid, jsonb, text) from public, anon;
grant execute on function public.confirmar_solicitud_mesa(uuid, jsonb, text) to authenticated;

create or replace function public.rechazar_solicitud_mesa(p_solicitud uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.mi_rol()::text, '') not in ('admin', 'mesero') then
    raise exception 'Acceso denegado';
  end if;

  update public.solicitudes_mesa
  set estado = 'rechazado',
      atendido_en = now(),
      atendido_por = auth.uid()
  where id = p_solicitud and estado = 'esperando_mesero';

  if not found then
    raise exception 'Solicitud no disponible o ya atendida';
  end if;
end $$;

revoke all on function public.rechazar_solicitud_mesa(uuid) from public, anon;
grant execute on function public.rechazar_solicitud_mesa(uuid) to authenticated;

create or replace function public.atender_llamado_mesa(p_llamado uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.mi_rol()::text, '') not in ('admin', 'mesero') then
    raise exception 'Acceso denegado';
  end if;

  update public.llamados_mesa
  set estado = 'atendido',
      atendido_en = now(),
      atendido_por = auth.uid()
  where id = p_llamado and estado = 'pendiente';

  if not found then
    raise exception 'Llamado ya atendido o inexistente';
  end if;
end $$;

revoke all on function public.atender_llamado_mesa(uuid) from public, anon;
grant execute on function public.atender_llamado_mesa(uuid) to authenticated;

-- 5. Publicación Realtime opcional para pedidos, incidencias, solicitudes y llamados de mesa.
do $$
declare tbl text;
begin
  foreach tbl in array array['pedidos', 'incidencias', 'solicitudes_mesa', 'llamados_mesa'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    exception when others then null;
    end;
  end loop;
end $$;

commit;
