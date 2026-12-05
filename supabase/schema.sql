-- ============================================================
-- COAGRO VET · esquema para Supabase (PostgreSQL)
-- Ejecutar completo en: Supabase > SQL Editor. Se puede repetir sin duplicar datos.
--
-- Las tablas viven en el esquema "vet", que la API automática de Supabase NO publica.
-- La única puerta de entrada es el servidor Express (carpeta server/).
-- ============================================================
begin;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists vet;

create table if not exists vet.settings (
  key   text primary key,
  value text not null
);

create table if not exists vet.users (
  id               integer generated always as identity primary key,
  name             text not null,
  username         text not null unique,
  password_hash    text not null,
  role             text not null check (role in ('admin', 'employee')),
  dni              text not null default '',
  dni_norm         text,
  phone            text not null default '',
  email            text not null default '',
  active           boolean not null default true,
  created_at       timestamptz not null default now(),
  created_by       text,
  updated_at       timestamptz,
  updated_by       text,
  last_read        timestamptz,
  failed_attempts  integer not null default 0,
  locked_until     timestamptz
);
create unique index if not exists users_dni_activo on vet.users (dni_norm) where active;

-- Sesiones y registro de accesos. Solo se guarda el hash del token.
create table if not exists vet.sessions (
  id          integer generated always as identity primary key,
  user_id     integer references vet.users on delete set null,
  user_name   text not null,
  role        text not null check (role in ('admin', 'employee')),
  token_hash  text not null unique,
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,
  expires_at  timestamptz not null
);

create table if not exists vet.species (
  id   integer generated always as identity primary key,
  name text not null unique
);

create table if not exists vet.breeds (
  id         integer generated always as identity primary key,
  species_id integer not null references vet.species,
  name       text not null,
  unique (species_id, name)
);

create table if not exists vet.owners (
  id         integer generated always as identity primary key,
  name       text not null,
  dni        text not null,
  dni_norm   text not null unique,
  phone      text not null default '',
  email      text not null default '',
  address    text not null default '',
  created_at timestamptz not null default now()
);

create sequence if not exists vet.record_number;

create table if not exists vet.pets (
  id              integer generated always as identity primary key,
  record_number   text not null unique
                  default ('EXP-' || lpad(nextval('vet.record_number')::text, 5, '0')),
  owner_id        integer not null references vet.owners on delete restrict,
  name            text not null,
  species_id      integer not null references vet.species,
  breed_id        integer references vet.breeds,
  sex             text not null default '' check (sex in ('', 'Macho', 'Hembra')),
  age_value       integer check (age_value between 1 and 120),
  age_unit        text not null default 'years' check (age_unit in ('months', 'years')),
  age_recorded_at date,
  temperament     text not null default ''
                  check (temperament in ('', 'Tranquilo', 'Nervioso', 'Reactivo o agresivo')),
  vaccinated      boolean not null default false,
  health          text not null default '',
  description     text not null default '',
  created_at      timestamptz not null default now()
);
create index if not exists pets_owner on vet.pets (owner_id);

create table if not exists vet.services (
  id          integer generated always as identity primary key,
  code        text not null unique,
  name        text not null,
  description text not null default '',
  icon        text not null default 'paw',
  active      boolean not null default true
);

create table if not exists vet.appointments (
  id         integer generated always as identity primary key,
  -- pet y owner quedan vacíos solo cuando se elimina el expediente
  pet_id     integer references vet.pets on delete set null,
  owner_id   integer references vet.owners on delete set null,
  date       date not null,
  start_min  integer not null check (start_min between 0 and 1439),
  duration   integer not null check (duration > 0),
  status     text not null default 'agendada'
             check (status in ('agendada', 'completada', 'cancelada')),
  notes      text not null default '',
  created_at timestamptz not null default now(),
  -- La base impide dos citas activas traslapadas, aunque lleguen a la vez
  constraint appointments_no_overlap exclude using gist (
    int4range(
      (date - date '2000-01-01') * 1440 + start_min,
      (date - date '2000-01-01') * 1440 + start_min + duration
    ) with &&
  ) where (status <> 'cancelada')
);
create index if not exists appointments_date on vet.appointments (date);

create table if not exists vet.appointment_services (
  id             integer generated always as identity primary key,
  appointment_id integer not null references vet.appointments on delete cascade,
  service_id     integer not null references vet.services on delete restrict,
  name           text not null,  -- copia: renombrar un servicio no altera el historial
  unique (appointment_id, service_id)
);

create table if not exists vet.appointment_history (
  id             integer generated always as identity primary key,
  appointment_id integer not null references vet.appointments on delete cascade,
  action         text not null check (action in ('agendada', 'completada', 'cancelada')),
  user_id        integer references vet.users on delete set null,
  user_name      text not null,
  at             timestamptz not null default now()
);
create index if not exists history_appointment on vet.appointment_history (appointment_id);

-- Segunda barrera: sin políticas, los roles anon/authenticated no leen nada
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'vet' loop
    execute format('alter table vet.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------- DATOS INICIALES
insert into vet.settings (key, value) values
  ('appointment_duration', '150'),
  ('open_minute', '480'),
  ('close_minute', '1020'),
  ('timezone', 'America/Tegucigalpa')
on conflict (key) do nothing;

insert into vet.species (name) values ('Perro'), ('Gato'), ('Ave'), ('Conejo'), ('Otro')
on conflict (name) do nothing;

insert into vet.breeds (species_id, name)
select s.id, b.name
from (values ('Perro', 'Labrador'), ('Perro', 'Pastor alemán'), ('Perro', 'Criollo'),
             ('Gato', 'Siamés'), ('Gato', 'Criollo')) as b (species, name)
join vet.species s on s.name = b.species
on conflict (species_id, name) do nothing;

-- El catálogo solo se llena si está vacío (no revive servicios eliminados)
insert into vet.services (code, name, icon, description)
select * from (values
  ('bano', 'Baño', 'droplets', 'Limpieza completa con shampoo adecuado al tipo de pelo y piel de tu mascota, con enjuague y secado.'),
  ('bano-medicado', 'Baño medicado', 'shield', 'Baño con productos terapéuticos para mascotas con alguna condición de piel. Se recomienda contar con indicación del veterinario.'),
  ('corte-pelo', 'Corte de pelo', 'scissors', 'Corte según la raza, el estilo que prefieras y las necesidades de tu mascota.'),
  ('unas', 'Corte de uñas y limado', 'paw', 'Recorte y limado de uñas para que tu mascota camine cómoda y evitar lastimaduras.'),
  ('oidos', 'Limpieza de oídos', 'ear', 'Higiene del oído externo para ayudar a prevenir malos olores, acumulación de cera e irritaciones.'),
  ('dental', 'Higiene dental', 'sparkles', 'Limpieza de dientes para reducir el sarro y el mal aliento.'),
  ('deslanado', 'Deslanado', 'wind', 'Retiro del pelo muerto del subpelo en razas de doble capa, para reducir la muda y mantener el pelaje fresco.'),
  ('cepillado', 'Cepillado', 'brush', 'Desenredado y retiro de pelo suelto para mantener el pelaje suave y sin nudos.'),
  ('colorimetria', 'Colorimetría', 'palette', 'Coloración y detalles de color con productos seguros para mascotas.')
) as v
where not exists (select 1 from vet.services);

commit;
