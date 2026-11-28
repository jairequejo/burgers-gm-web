-- Ejecutar después de crear los cuatro usuarios en Authentication.
-- No contiene contraseñas. Este bloque asigna los roles del local.
do $$
declare persona record; uid uuid;
begin
  for persona in select * from (values
    ('admin@burgersgm.com',   'Administración', 'admin'),
    ('mesero@burgersgm.com',  'Atención en salón', 'mesero'),
    ('cocina@burgersgm.com',  'Cocina', 'cocina'),
    ('reparto@burgersgm.com', 'Reparto', 'delivery')
  ) as lista(correo,nombre,rol)
  loop
    select u.id into uid from auth.users u where lower(u.email)=persona.correo;
    if uid is null then raise exception 'Primero crea % en Authentication → Users',persona.correo; end if;
    insert into public.personal(usuario,nombre,rol,activo)
    values(uid,persona.nombre,persona.rol::public.rol_equipo,true)
    on conflict(usuario) do update set nombre=excluded.nombre,rol=excluded.rol,activo=true;
  end loop;
end $$;

select u.email,p.rol,p.activo from public.personal p join auth.users u on u.id=p.usuario
where u.email in ('admin@burgersgm.com','mesero@burgersgm.com','cocina@burgersgm.com','reparto@burgersgm.com')
order by u.email;
