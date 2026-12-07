-- Ejecutar después de crear los cuatro usuarios en Authentication → Users.
-- Reemplaza los correos de ejemplo (@ejemplo.com) por los correos reales del equipo.
-- No contiene contraseñas. Este bloque asigna los roles del local.
do $$
declare persona record; uid uuid;
begin
  for persona in select * from (values
    ('admin@ejemplo.com',   'Administración', 'admin'),
    ('mesero@ejemplo.com',  'Atención en salón', 'mesero'),
    ('cocina@ejemplo.com',  'Cocina', 'cocina'),
    ('reparto@ejemplo.com', 'Reparto', 'delivery')
  ) as lista(correo,nombre,rol)
  loop
    select u.id into uid from auth.users u where lower(u.email)=lower(trim(persona.correo));
    if uid is null then raise exception 'Primero crea % en Authentication → Users',persona.correo; end if;
    insert into public.personal(usuario,nombre,rol,activo)
    values(uid,persona.nombre,persona.rol::public.rol_equipo,true)
    on conflict(usuario) do update set nombre=excluded.nombre,rol=excluded.rol,activo=true;
  end loop;
end $$;

select u.email,p.rol,p.activo from public.personal p join auth.users u on u.id=p.usuario
where lower(u.email) in ('admin@ejemplo.com','mesero@ejemplo.com','cocina@ejemplo.com','reparto@ejemplo.com')
order by u.email;
