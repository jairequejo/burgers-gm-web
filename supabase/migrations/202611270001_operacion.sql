-- Aplicar una vez en un proyecto nuevo de Supabase.
begin;

create type public.rol_equipo as enum ('admin','mesero','cocina','delivery');
create type public.canal_pedido as enum ('salon','recojo','delivery');
create type public.estado_pedido as enum ('pendiente','preparando','listo','en_camino','completado','entregado','cancelado');
create table public.personal (
  usuario uuid primary key references auth.users(id), nombre text not null,
  rol public.rol_equipo not null, activo boolean not null default true
);
create function public.mi_rol() returns public.rol_equipo
language sql stable security definer set search_path = '' as $$
  select rol from public.personal where usuario = auth.uid() and activo
$$;
create table public.productos (
  id text primary key, nombre text not null, categoria text not null,
  precio numeric(10,2) check (precio > 0), disponible boolean not null default true
);
create table public.historial_producto (
  id bigint generated always as identity primary key, producto text not null references public.productos,
  actor uuid references public.personal, fecha timestamptz not null default now(),
  precio_anterior numeric(10,2), precio_nuevo numeric(10,2),
  disponible_antes boolean not null, disponible_despues boolean not null
);
create function public.auditar_producto() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.historial_producto(producto,actor,precio_anterior,precio_nuevo,disponible_antes,disponible_despues)
  values(new.id, auth.uid(), old.precio, new.precio, old.disponible, new.disponible);
  return new;
end $$;
revoke all on function public.auditar_producto() from public, anon, authenticated;
create trigger auditar_precio_disponibilidad after update of precio,disponible on public.productos
for each row when ((old.precio,old.disponible) is distinct from (new.precio,new.disponible))
execute function public.auditar_producto();
create table public.pedidos (
  id uuid primary key default gen_random_uuid(), canal public.canal_pedido not null,
  mesa text check (mesa is null or canal='salon'),
  estado public.estado_pedido not null default 'pendiente', creado_por uuid not null references public.personal,
  creado_en timestamptz not null default now()
);
create table public.detalle_pedido (
  id bigint generated always as identity primary key, pedido uuid not null references public.pedidos,
  producto text not null references public.productos, nombre text not null,
  cantidad integer not null check (cantidad between 1 and 99),
  precio_unitario numeric(10,2) not null check(precio_unitario > 0), observacion text
);
create table public.contacto_pedido (
  pedido uuid primary key references public.pedidos, cliente text, celular text,
  direccion text, latitud numeric check(latitud between -90 and 90),
  longitud numeric check(longitud between -180 and 180), referencia text,
  check ((latitud is null) = (longitud is null))
);
create table public.repartos (
  pedido uuid primary key references public.pedidos, repartidor uuid not null references public.personal
);
create table public.ventas (
  pedido uuid primary key references public.pedidos, cobrado_por uuid not null references public.personal,
  monto numeric(12,2) not null check(monto>0), medio text not null check(medio in ('Efectivo','Yape','Plin','Tarjeta','Transferencia')),
  fecha timestamptz not null default now(), numero_interno bigint generated always as identity unique
);
create table public.insumos (
  id bigint generated always as identity primary key, nombre text not null unique, unidad text not null,
  stock numeric(12,3) not null default 0 check(stock>=0), minimo numeric(12,3) not null check(minimo>=0)
);
create table public.ordenes_abastecimiento (
  id bigint generated always as identity primary key, fecha timestamptz not null default now(),
  creado_por uuid not null references public.personal
);
create table public.insumos_solicitados (
  orden bigint references public.ordenes_abastecimiento, insumo bigint references public.insumos,
  completo boolean not null default false, primary key(orden,insumo)
);
create table public.recepciones (
  id uuid primary key, orden bigint, insumo bigint not null references public.insumos,
  proveedor text not null, cantidad numeric(12,3) not null check(cantidad>0), conforme boolean not null,
  recibido_por uuid not null references public.personal, fecha timestamptz not null default now(),
  foreign key(orden,insumo) references public.insumos_solicitados
);
create table public.incidencias (
  id bigint generated always as identity primary key, pedido uuid not null references public.pedidos,
  autor uuid not null default auth.uid() references public.personal, detalle text not null check(length(trim(detalle))>0),
  fecha timestamptz not null default now()
);
create table public.historial_pedido (
  id bigint generated always as identity primary key, pedido uuid not null references public.pedidos,
  estado public.estado_pedido not null, actor uuid not null references public.personal, fecha timestamptz not null default now()
);

-- El permiso de cada operación se comprueba también dentro de las funciones de escritura.
create function public.registrar_pedido(p_id uuid,p_canal public.canal_pedido,p_items jsonb,p_contacto jsonb default '{}')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  linea jsonb; articulo public.productos%rowtype; cantidad int;
  direccion text := nullif(trim(p_contacto->>'direccion'),'');
  lat numeric := (p_contacto->>'latitud')::numeric; lon numeric := (p_contacto->>'longitud')::numeric;
begin
  if coalesce(public.mi_rol()::text,'') not in ('admin','mesero') then raise exception 'Acceso denegado'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or coalesce(jsonb_array_length(p_items),0)=0 then raise exception 'Faltan productos'; end if;
  if p_canal='delivery' and direccion is null and (lat is null or lon is null) then raise exception 'Indica el destino'; end if;
  insert into public.pedidos(id,canal,mesa,creado_por) values(p_id,p_canal,nullif(trim(p_contacto->>'mesa'),''),auth.uid());
  for linea in select value from jsonb_array_elements(p_items) loop
    select * into strict articulo from public.productos where id=linea->>'producto' and disponible and precio is not null for share;
    cantidad := (linea->>'cantidad')::integer;
    insert into public.detalle_pedido(pedido,producto,nombre,cantidad,precio_unitario,observacion)
      values(p_id,articulo.id,articulo.nombre,cantidad,articulo.precio,linea->>'observacion');
  end loop;
  insert into public.contacto_pedido values(p_id,p_contacto->>'cliente',p_contacto->>'celular',direccion,lat,lon,p_contacto->>'referencia');
  insert into public.historial_pedido(pedido,estado,actor) values(p_id,'pendiente',auth.uid());
  return p_id;
end $$;

create function public.asignar_reparto(p_pedido uuid,p_repartidor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.mi_rol() is distinct from 'admin' then raise exception 'Acceso denegado'; end if;
  perform 1 from public.pedidos where id=p_pedido and canal='delivery' and estado in ('pendiente','preparando','listo') for update;
  if not found then raise exception 'Pedido fuera de despacho'; end if;
  perform 1 from public.personal where usuario=p_repartidor and rol='delivery' and activo for share;
  if not found then raise exception 'Repartidor no disponible'; end if;
  insert into public.repartos values(p_pedido,p_repartidor)
    on conflict(pedido) do update set repartidor=excluded.repartidor;
end $$;

create function public.avanzar_pedido(p_pedido uuid,p_destino public.estado_pedido) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.pedidos%rowtype; r text := coalesce(public.mi_rol()::text,'');
begin
  select * into strict p from public.pedidos where id=p_pedido for update;
  if not coalesce((
    (r='cocina' and ((p.estado='pendiente' and p_destino='preparando') or (p.estado='preparando' and p_destino='listo')))
    or (r='delivery' and p.estado='listo' and p_destino='en_camino' and exists
        (select 1 from public.repartos where pedido=p.id and repartidor=auth.uid()))
    or (r in ('admin','mesero') and p.estado='pendiente' and p_destino='cancelado' and not exists
        (select 1 from public.detalle_pedido d join public.productos a on a.id=d.producto where d.pedido=p.id and a.categoria='Hamburguesas'))
  ),false) then raise exception 'Transición no permitida'; end if;
  update public.pedidos set estado=p_destino where id=p.id;
  insert into public.historial_pedido(pedido,estado,actor) values(p.id,p_destino,auth.uid());
end $$;

create function public.cobrar_pedido(p_pedido uuid,p_medio text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare p public.pedidos%rowtype; r text := coalesce(public.mi_rol()::text,''); destino public.estado_pedido; numero bigint;
begin
  select * into strict p from public.pedidos where id=p_pedido for update;
  if p.canal='delivery' and p.estado='en_camino' and r='delivery' and exists
    (select 1 from public.repartos where pedido=p.id and repartidor=auth.uid()) then destino:='entregado';
  elsif p.canal<>'delivery' and p.estado='listo' and r in ('admin','mesero') then destino:='completado';
  else raise exception 'Cobro no permitido'; end if;
  insert into public.ventas(pedido,cobrado_por,monto,medio)
   select p.id,auth.uid(),sum(cantidad*precio_unitario),p_medio from public.detalle_pedido where pedido=p.id returning numero_interno into numero;
  update public.pedidos set estado=destino where id=p.id;
  insert into public.historial_pedido(pedido,estado,actor) values(p.id,destino,auth.uid());
  return numero;
end $$;

create function public.recibir_insumo(p_id uuid,p_orden bigint,p_insumo bigint,p_proveedor text,p_cantidad numeric,p_conforme boolean,p_completa boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.mi_rol() is distinct from 'admin' then raise exception 'Acceso denegado'; end if;
  if p_orden is not null then
    perform 1 from public.insumos_solicitados where orden=p_orden and insumo=p_insumo and not completo for update;
    if not found then raise exception 'Línea de abastecimiento cerrada o inexistente'; end if;
  end if;
  insert into public.recepciones(id,orden,insumo,proveedor,cantidad,conforme,recibido_por)
    values(p_id,p_orden,p_insumo,p_proveedor,p_cantidad,p_conforme,auth.uid());
  if p_conforme then
    update public.insumos set stock=stock+round(p_cantidad,3) where id=p_insumo;
    if p_completa then update public.insumos_solicitados set completo=true where orden=p_orden and insumo=p_insumo; end if;
  end if;
end $$;

create function public.solicitar_abastecimiento(p_insumos bigint[]) returns bigint
language plpgsql security definer set search_path = '' as $$
declare numero bigint;
begin
  if public.mi_rol() is distinct from 'admin' then raise exception 'Acceso denegado'; end if;
  if coalesce(cardinality(p_insumos),0)=0 then raise exception 'Elige insumos'; end if;
  insert into public.ordenes_abastecimiento(creado_por) values(auth.uid()) returning id into numero;
  insert into public.insumos_solicitados(orden,insumo) select distinct numero, unnest(p_insumos);
  return numero;
end $$;
create unique index una_solicitud_abierta_por_insumo on public.insumos_solicitados(insumo) where not completo;
create index pedidos_estado_fecha on public.pedidos(estado,creado_en);
create index detalle_por_pedido on public.detalle_pedido(pedido);
create index ventas_fecha on public.ventas(fecha);
create index reparto_por_trabajador on public.repartos(repartidor,pedido);

-- Cocina consulta una proyección sin importes ni datos del cliente.
create function public.comandas_cocina() returns table(pedido uuid, canal public.canal_pedido,
  estado public.estado_pedido, mesa text, creado_en timestamptz, producto text, cantidad integer, observacion text)
language sql stable security definer set search_path = '' as $$
  select p.id,p.canal,p.estado,p.mesa,p.creado_en,d.nombre,d.cantidad,d.observacion
  from public.pedidos p join public.detalle_pedido d on d.pedido=p.id
  where public.mi_rol() in ('admin','cocina') and p.estado in ('pendiente','preparando','listo')
  order by p.creado_en,d.id
$$;

do $$
declare nombre text;
begin
  foreach nombre in array array['personal','productos','pedidos','detalle_pedido','contacto_pedido',
    'repartos','ventas','insumos','ordenes_abastecimiento','insumos_solicitados','recepciones',
    'incidencias','historial_pedido','historial_producto'] loop
    execute format('alter table public.%I enable row level security',nombre);
    execute format('revoke all on public.%I from public, anon, authenticated',nombre);
    execute format('grant select on public.%I to authenticated',nombre);
    execute format('create policy lectura_gerencia on public.%I for select to authenticated using ((select public.mi_rol()) = %L)',nombre,'admin');
  end loop;
end $$;

create policy perfil_propio on public.personal for select to authenticated using(usuario=(select auth.uid()));
create policy carta_atencion on public.productos for select to authenticated using((select public.mi_rol())='mesero');
create policy reparto_asignado on public.repartos for select to authenticated using(
  (select public.mi_rol())='delivery' and repartidor=(select auth.uid()));
create policy pedidos_equipo on public.pedidos for select to authenticated using(
  (select public.mi_rol())='mesero' or ((select public.mi_rol())='delivery' and estado in ('listo','en_camino','entregado') and exists(
     select 1 from public.repartos r where r.pedido=id and r.repartidor=(select auth.uid()))));
create policy detalle_atencion on public.detalle_pedido for select to authenticated using(exists(
  select 1 from public.pedidos p where p.id=pedido));
create policy destino_atencion on public.contacto_pedido for select to authenticated using(exists(
  select 1 from public.pedidos p where p.id=pedido));
create policy notas_propias on public.incidencias for select to authenticated using(
  (select public.mi_rol()) is not null and autor=(select auth.uid()));
create function public.reportar_incidencia(p_pedido uuid,p_detalle text) returns void
language plpgsql security definer set search_path = '' as $$
declare r text := coalesce(public.mi_rol()::text,'');
begin
  perform 1 from public.pedidos p where p.id=p_pedido and
    ((r='cocina' and p.estado in ('pendiente','preparando','listo')) or
     (r='delivery' and p.estado in ('listo','en_camino') and exists(
      select 1 from public.repartos rep where rep.pedido=p.id and rep.repartidor=auth.uid()))) for share;
  if not found then raise exception 'Incidencia fuera del turno'; end if;
  insert into public.incidencias(pedido,autor,detalle) values(p_pedido,auth.uid(),p_detalle);
end $$;

-- El alta inicial de personal se hace desde el SQL Editor. No se confía en un rol enviado por el cliente.
grant update (disponible,precio) on public.productos to authenticated;
create policy editar_producto on public.productos for update to authenticated
  using ((select public.mi_rol())='admin') with check ((select public.mi_rol())='admin');
do $$
declare f regprocedure;
begin
  foreach f in array array[
    'public.mi_rol()'::regprocedure,
    'public.registrar_pedido(uuid,public.canal_pedido,jsonb,jsonb)'::regprocedure,
    'public.asignar_reparto(uuid,uuid)'::regprocedure,
    'public.avanzar_pedido(uuid,public.estado_pedido)'::regprocedure,
    'public.cobrar_pedido(uuid,text)'::regprocedure,
    'public.recibir_insumo(uuid,bigint,bigint,text,numeric,boolean,boolean)'::regprocedure,
    'public.solicitar_abastecimiento(bigint[])'::regprocedure,
    'public.comandas_cocina()'::regprocedure,
    'public.reportar_incidencia(uuid,text)'::regprocedure
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated',f);
    execute format('grant execute on function %s to authenticated',f);
  end loop;
end $$;
commit;
