-- Después de 001 y 002. Conserva precios, disponibilidad e historial.
begin;
alter table public.productos add column descripcion text not null default '',
  add column imagen text, add column version bigint not null default 1;
alter table public.productos add constraint imagen_de_carta check (
  imagen is null or imagen ~ '^assets/images/web/[a-zA-Z0-9_/-]+\.(webp|png|jpg|jpeg)$'
  or imagen ~ '^productos/[a-z0-9-]+/[a-f0-9-]+\.(webp|png|jpg)$');

-- Lectura pública limitada a las columnas de la carta disponible.
create function public.carta_publica() returns table(id text,nombre text,categoria text,precio numeric,descripcion text,imagen text)
language sql stable security definer set search_path='' as $$
  select p.id,p.nombre,p.categoria,p.precio,p.descripcion,p.imagen from public.productos p where p.disponible order by p.id
$$;
revoke all on function public.carta_publica() from public;
grant execute on function public.carta_publica() to anon,authenticated;
grant update(descripcion,imagen) on public.productos to authenticated;
create function public.versionar_producto() returns trigger language plpgsql set search_path='' as $$
begin new.version := old.version+1; return new; end $$;
create trigger version_producto before update on public.productos for each row execute function public.versionar_producto();
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('carta','carta',true,5242880,array['image/jpeg','image/png','image/webp']);
create policy fotos_por_gerencia on storage.objects for insert to authenticated with check (
 bucket_id='carta' and (select public.mi_rol())='admin' and
 name ~ '^productos/[a-z0-9-]+/[a-f0-9-]+\.(webp|png|jpg)$'
 and exists(select 1 from public.productos p where p.id=split_part(name,'/',2)));

-- Edición transaccional de una comanda pendiente, respetando el precio ya tomado.
create function public.editar_pedido(p_id uuid,p_canal public.canal_pedido,p_items jsonb,p_contacto jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare p public.pedidos%rowtype; articulo public.productos%rowtype; linea jsonb; precios jsonb;
begin
 if coalesce(public.mi_rol()::text,'') not in ('admin','mesero') then raise exception 'Acceso denegado'; end if;
 select * into strict p from public.pedidos where id=p_id for update;
 if p.estado <> 'pendiente' or exists(select 1 from public.detalle_pedido d join public.productos a on d.producto=a.id where d.pedido=p_id and a.categoria='Hamburguesas')
 then raise exception 'Este pedido ya no admite cambios'; end if;
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)=0 then raise exception 'Faltan productos'; end if;
 if p_canal='delivery' and nullif(trim(p_contacto->>'direccion'),'') is null then raise exception 'Falta la dirección'; end if;
 select jsonb_object_agg(producto,precio_unitario) into precios from public.detalle_pedido where pedido=p_id;
 delete from public.detalle_pedido where pedido=p_id;
 for linea in select value from jsonb_array_elements(p_items) loop
  select * into strict articulo from public.productos where id=linea->>'producto' and disponible and precio is not null for share;
  if articulo.categoria='Hamburguesas' then raise exception 'La comanda editada no admite hamburguesas'; end if;
  insert into public.detalle_pedido(pedido,producto,nombre,cantidad,precio_unitario,observacion)
  values(p_id,articulo.id,articulo.nombre,(linea->>'cantidad')::integer,coalesce((precios->>articulo.id)::numeric,articulo.precio),linea->>'observacion');
 end loop;
 update public.pedidos set canal=p_canal,mesa=p_contacto->>'mesa' where id=p_id;
 update public.contacto_pedido set cliente=p_contacto->>'cliente',direccion=p_contacto->>'direccion' where pedido=p_id;
 if p_canal<>'delivery' then delete from public.repartos where pedido=p_id; end if;
end $$;
revoke all on function public.editar_pedido(uuid,public.canal_pedido,jsonb,jsonb) from public,anon;
grant execute on function public.editar_pedido(uuid,public.canal_pedido,jsonb,jsonb) to authenticated;

-- Una sola instantánea para totales, detalle y exportación, sin truncar al límite de filas de PostgREST.
create function public.ventas_intervalo(desde date,hasta date) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
begin
 if public.mi_rol() is distinct from 'admin' then raise exception 'Acceso denegado'; end if;
 if desde is null or hasta is null or desde>hasta or hasta>(now() at time zone 'America/Lima')::date then raise exception 'Intervalo inválido'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object(
 'orderId',v.pedido,'date',(v.fecha at time zone 'America/Lima')::date,'receipt','INT-'||v.numero_interno,
 'customer',coalesce(nullif(c.cliente,''),'Cliente mostrador'),'channel',case p.canal when 'salon' then 'Salón' when 'recojo' then 'Para llevar' else 'Delivery' end,
 'method',v.medio,'total',v.monto) order by v.fecha,v.numero_interno)
 from public.ventas v join public.pedidos p on p.id=v.pedido left join public.contacto_pedido c on c.pedido=p.id
 where v.fecha >= (desde::timestamp at time zone 'America/Lima') and v.fecha < ((hasta+1)::timestamp at time zone 'America/Lima')), '[]'::jsonb);
end $$;
revoke all on function public.ventas_intervalo(date,date) from public,anon;
grant execute on function public.ventas_intervalo(date,date) to authenticated;

update public.productos as p set descripcion=c.descripcion,imagen=c.imagen from (values
  ('hamburguesas-hamburguesa-clasica', 'Hamburguesa, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/hamburguesa-clasica.webp'),
  ('hamburguesas-hamburguesa-urbana', 'Hamburguesa, huevo, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/hamburguesa-urbana.webp'),
  ('hamburguesas-hamburguesa-cheese', 'Hamburguesa, queso, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/hamburguesa-cheese.webp'),
  ('hamburguesas-choriburguer', 'Hamburguesa, chorizo, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/hamburguesa-choriburguer.webp'),
  ('hamburguesas-hamburguesa-a-lo-pobre', 'Hamburguesa, huevo, plátano, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/hamburguesa-a-lo-pobre.webp'),
  ('hamburguesas-hamburguesa-royal', 'Hamburguesa, huevo, queso, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/hamburguesa-royal.webp'),
  ('hamburguesas-hamburguesa-americana', 'Hamburguesa, queso, jamón, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/hamburguesa-americana.webp'),
  ('hamburguesas-hamburguesa-cajamarquina', 'Hamburguesa, huevo, jamón, queso, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/hamburguesa-cajamarquina.webp'),
  ('hamburguesas-hamburguesa-extra', 'Hamburguesa, tocino, queso, huevo, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/hamburguesa-extra.webp'),
  ('hamburguesas-hamburguesa-suprema', 'Hamburguesa, tocino, plátano, queso, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/hamburguesa-suprema.webp'),
  ('hamburguesas-hamburguesa-hawaiana', 'Hamburguesa, piña, jamón, queso, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/hamburguesa-hawaiana.webp'),
  ('hamburguesas-hamburguesa-mixta', 'Hamburguesa, chorizo, tocino, huevo, queso, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/hamburguesa-mixta.webp'),
  ('hamburguesas-hamburguesa-salvaje', 'Hamburguesa, queso, tocino, huevo, jamón, chorizo, piña, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/hamburguesa-salvaje.webp'),
  ('hamburguesas-hamburguesa-g-m', 'Doble hamburguesa, queso, tocino, huevo, plátano, chorizo, piña, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/hamburguesa-gm.webp'),
  ('sandwiches-pan-con-queso', 'Pan con queso.', 'assets/images/web/acompanamientos/pan-con-queso.webp'),
  ('sandwiches-pan-con-huevo', 'Pan con huevo.', 'assets/images/web/acompanamientos/pan-con-huevo.webp'),
  ('sandwiches-choripan', 'Pan con chorizo.', 'assets/images/web/acompanamientos/choripan.webp'),
  ('sandwiches-jamon-con-queso', 'Pan con jamón y queso.', 'assets/images/web/acompanamientos/jamon-con-queso.webp'),
  ('sandwiches-hot-dog-con-huevo', 'Pan con hot dog y huevo.', 'assets/images/web/acompanamientos/hot-dog-con-huevo.webp'),
  ('sandwiches-pollo-deshilachado', 'Sándwich de pollo deshilachado. Ingredientes adicionales por confirmar.', 'assets/images/web/acompanamientos/pollo-deshilachado.webp'),
  ('filetes-de-pollo-filete-de-pollo', 'Con lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/platos/filete-de-pollo.webp'),
  ('filetes-de-pollo-filete-de-pollo-a-lo-pobre', 'Con plátano, huevo, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/platos/filete-de-pollo-a-lo-pobre.webp'),
  ('filetes-de-pollo-filete-de-pollo-royal', 'Con queso, huevo, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/platos/filete-de-pollo-royal.webp'),
  ('filetes-de-pollo-filete-de-pollo-hawaiano', 'Con piña, jamón, queso, huevo, lechuga, tomate y papas fritas o al hilo.', 'assets/images/web/platos/filete-de-pollo-hawaiano.webp'),
  ('extras-huevo', 'Extra para agregar a tu pedido.', 'assets/images/web/acompanamientos/huevo.webp'),
  ('extras-platano', 'Extra para agregar a tu pedido.', 'assets/images/web/acompanamientos/platano.webp'),
  ('extras-jamon', 'Extra para agregar a tu pedido.', 'assets/images/web/acompanamientos/jamon.webp'),
  ('extras-queso', 'Extra para agregar a tu pedido.', 'assets/images/web/acompanamientos/queso.webp'),
  ('extras-tocino', 'Extra para agregar a tu pedido.', 'assets/images/web/acompanamientos/tocino.webp'),
  ('extras-papas-opcion-de-s-5-00', 'Presentación por confirmar con el local.', 'assets/images/web/acompanamientos/papas.webp'),
  ('extras-papas-opcion-de-s-10-00', 'Presentación por confirmar con el local.', 'assets/images/web/acompanamientos/papas.webp'),
  ('extras-hot-dog', 'Extra para agregar a tu pedido.', 'assets/images/web/acompanamientos/hot-dog.webp'),
  ('extras-chorizo', 'Extra para agregar a tu pedido.', 'assets/images/web/acompanamientos/chorizo.webp'),
  ('extras-pina', 'Extra para agregar a tu pedido.', 'assets/images/web/acompanamientos/pina.webp'),
  ('extras-carne', 'Extra para agregar a tu pedido.', 'assets/images/web/acompanamientos/carne.webp'),
  ('extras-filete', 'Extra para agregar a tu pedido.', 'assets/images/web/acompanamientos/filete.webp'),
  ('extras-chaufa-opcion-de-s-5-00', 'Presentación por confirmar con el local.', 'assets/images/web/acompanamientos/chaufa.webp'),
  ('extras-chaufa-opcion-de-s-10-00', 'Presentación por confirmar con el local.', 'assets/images/web/acompanamientos/chaufa.webp'),
  ('pollo-broaster-broaster-con-papas-fritas', 'Pollo broaster con papas fritas.', 'assets/images/web/platos/broaster-con-papas-fritas.webp'),
  ('pollo-broaster-broaster-con-chaufa', 'Pollo broaster con arroz chaufa.', 'assets/images/web/platos/broaster-con-chaufa.webp'),
  ('pollo-broaster-broaster-con-chaufa-y-papas', 'Pollo broaster con chaufa y papas fritas.', 'assets/images/web/platos/broaster-con-chaufa-y-papas.webp'),
  ('chaufa-chaufa-de-pollo', 'Arroz chaufa de pollo.', 'assets/images/web/platos/chaufa-de-pollo.webp'),
  ('chaufa-chaufa-de-pollo-con-hot-dog', 'Arroz chaufa de pollo con hot dog.', 'assets/images/web/platos/chaufa-de-pollo-con-hot-dog.webp'),
  ('chaufa-chaufa-de-pollo-con-chorizo', 'Arroz chaufa de pollo con chorizo.', 'assets/images/web/platos/chaufa-de-pollo-con-chorizo.webp'),
  ('chaufa-chaufa-a-lo-pobre', 'Con huevo y plátano.', 'assets/images/web/platos/chaufa-a-lo-pobre.webp'),
  ('chaufa-chaufa-de-pollo-con-chorizo-y-hot-dog', 'Arroz chaufa de pollo con chorizo y hot dog.', 'assets/images/web/platos/chaufa-de-pollo-con-chorizo-y-hot-dog.webp'),
  ('salchipapas-salchipapa-clasica', 'Hot dog y ensalada.', 'assets/images/web/platos/salchipapa-clasica.webp'),
  ('salchipapas-choripapa', 'Chorizo y ensalada.', 'assets/images/web/platos/choripapa.webp'),
  ('salchipapas-chorihuevo', 'Chorizo, huevo y ensalada.', 'assets/images/web/platos/chorihuevo.webp'),
  ('salchipapas-salchipapa-a-lo-pobre', 'Huevo, plátano y ensalada.', 'assets/images/web/platos/salchipapa-a-lo-pobre.webp'),
  ('salchipapas-ranchera', 'Huevo, tocino y ensalada.', 'assets/images/web/platos/ranchera.webp'),
  ('salchipapas-salchipollo', 'Filete de pollo, hot dog y ensalada.', 'assets/images/web/platos/salchipollo.webp'),
  ('salchipapas-salchipapa-especial', 'Filete de pollo, chorizo, hot dog, huevo, tocino y ensalada.', 'assets/images/web/platos/salchipapa-especial.webp'),
  ('alitas-alitas-bbq-4-piezas', 'Cuatro piezas con papas y ensalada.', 'assets/images/web/platos/alitas-bbq-4-piezas.webp'),
  ('alitas-alitas-de-maracuya-4-piezas', 'Cuatro piezas con papas y ensalada.', 'assets/images/web/platos/alitas-de-maracuya-4-piezas.webp'),
  ('alitas-alitas-picantes-4-piezas', 'Cuatro piezas con papas y ensalada.', 'assets/images/web/platos/alitas-picantes-4-piezas.webp'),
  ('ensaladas-de-frutas-ensalada-de-frutas-simple', 'Ensalada de frutas simple.', 'assets/images/web/acompanamientos/ensalada-de-frutas-simple.webp'),
  ('ensaladas-de-frutas-ensalada-de-frutas-especial', 'Precio ilegible en la carta. Solicita cotización al local.', 'assets/images/web/acompanamientos/ensalada-de-frutas-especial.webp'),
  ('bebidas-chicha-morada-vaso', 'Chicha morada servida en vaso.', 'assets/images/web/bebidas/chicha-morada-vaso.webp'),
  ('bebidas-chicha-morada-1-2-jarra', 'Media jarra de chicha morada.', 'assets/images/web/bebidas/chicha-morada-1-2-jarra.webp'),
  ('bebidas-chicha-morada-1-jarra', 'Una jarra de chicha morada.', 'assets/images/web/bebidas/chicha-morada-1-jarra.webp'),
  ('bebidas-limonada-1-2-jarra', 'Media jarra de limonada.', 'assets/images/web/bebidas/limonada-1-2-jarra.webp'),
  ('bebidas-limonada-1-jarra', 'Una jarra de limonada.', 'assets/images/web/bebidas/limonada-1-jarra.webp'),
  ('bebidas-maracuya-1-2-jarra', 'Media jarra de refresco de maracuyá.', 'assets/images/web/bebidas/maracuya-1-2-jarra.webp'),
  ('bebidas-maracuya-1-jarra', 'Una jarra de refresco de maracuyá.', 'assets/images/web/bebidas/maracuya-1-jarra.webp'),
  ('bebidas-te', 'Bebida caliente.', 'assets/images/web/bebidas/te.webp'),
  ('bebidas-anis', 'Bebida caliente.', 'assets/images/web/bebidas/anis.webp'),
  ('bebidas-manzanilla', 'Bebida caliente.', 'assets/images/web/bebidas/manzanilla.webp'),
  ('bebidas-hierba-luisa', 'Bebida caliente.', 'assets/images/web/bebidas/hierba-luisa.webp'),
  ('bebidas-gaseosas', 'Consulta marca, tamaño y precio con el local.', 'assets/images/web/bebidas/gaseosas.webp'),
  ('bebidas-agua', 'Consulta tamaño y precio con el local.', 'assets/images/web/bebidas/agua.webp'),
  ('bebidas-cerveza', 'Consulta marca, tamaño y precio con el local.', 'assets/images/web/bebidas/cerveza.webp'),
  ('jugos-jugo-de-naranja', 'Jugo de naranja.', 'assets/images/web/bebidas/jugo-de-naranja.webp'),
  ('jugos-jugo-de-papaya', 'Jugo de papaya.', 'assets/images/web/bebidas/jugo-de-papaya.webp'),
  ('jugos-jugo-de-pina', 'Jugo de piña.', 'assets/images/web/bebidas/jugo-de-pina.webp'),
  ('jugos-jugo-de-sandia', 'Jugo de sandía.', 'assets/images/web/bebidas/jugo-de-sandia.webp'),
  ('jugos-jugo-de-tuna', 'Jugo de tuna.', 'assets/images/web/bebidas/jugo-de-tuna.webp'),
  ('jugos-jugo-surtido', 'Jugo surtido.', 'assets/images/web/bebidas/jugo-surtido.webp'),
  ('jugos-jugo-de-fresa', 'Jugo de fresa.', 'assets/images/web/bebidas/jugo-de-fresa.webp'),
  ('jugos-jugo-de-arandano', 'Jugo de arándano.', 'assets/images/web/bebidas/jugo-de-arandano.webp'),
  ('jugos-jugo-de-frambuesa', 'Jugo de frambuesa.', 'assets/images/web/bebidas/jugo-de-frambuesa.webp'),
  ('batidos-batido-de-papaya-con-leche', 'Batido de papaya con leche.', 'assets/images/web/bebidas/batido-de-papaya-con-leche.webp'),
  ('batidos-batido-de-platano-con-leche', 'Batido de plátano con leche.', 'assets/images/web/bebidas/batido-de-platano-con-leche.webp'),
  ('batidos-batido-de-fresa-con-leche', 'Batido de fresa con leche.', 'assets/images/web/bebidas/batido-de-fresa-con-leche.webp'),
  ('batidos-batido-de-guanabana-con-leche', 'Batido de guanábana con leche.', 'assets/images/web/bebidas/batido-de-guanabana-con-leche.webp'),
  ('batidos-batido-de-arandano-con-leche', 'Batido de arándano con leche.', 'assets/images/web/bebidas/batido-de-arandano-con-leche.webp'),
  ('batidos-batido-de-mango-con-leche', 'Batido de mango con leche.', 'assets/images/web/bebidas/batido-de-mango-con-leche.webp'),
  ('batidos-batido-de-lucuma-con-leche', 'Batido de lúcuma con leche.', 'assets/images/web/bebidas/batido-de-lucuma-con-leche.webp'),
  ('batidos-batido-especial', 'Ingredientes por confirmar con el local.', 'assets/images/web/bebidas/batido-especial.webp'),
  ('batidos-ponche', 'Ingredientes por confirmar con el local.', 'assets/images/web/bebidas/ponche.webp')
) as c(id,descripcion,imagen) where p.id=c.id;
commit;
