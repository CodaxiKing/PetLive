-- Microchip no cadastro do pet (com exibição opcional no QR), novos tipos no
-- cofre de documentos e controle de validade de remédios, suplementos e
-- alimentos.

-- ---------------------------------------------------------------------------
-- 1. Microchip
-- ---------------------------------------------------------------------------
-- O padrão ISO 11784 tem 15 dígitos; chips antigos têm de 9 a 10 caracteres,
-- às vezes com letras. Guardado sem espaços nem traços.
alter table public.pets add column if not exists microchip text;
alter table public.pets drop constraint if exists pets_microchip_formato;
alter table public.pets add constraint pets_microchip_formato
  check (microchip is null or microchip ~ '^[0-9A-Z]{9,15}$');
comment on column public.pets.microchip is 'Número do microchip, só letras maiúsculas e dígitos. Aparece no QR só se o tutor ligar.';

-- No QR o número só aparece se o tutor escolher, como foto, telefone e alergias.
alter table public.pet_qr_settings add column if not exists show_microchip boolean not null default false;

-- Mesma função de antes com um parâmetro a mais. Nulo mantém a escolha
-- atual, para versões antigas do app não desligarem o microchip ao salvar.
drop function if exists public.salvar_qr_pet(uuid, boolean, boolean, boolean, boolean);
create function public.salvar_qr_pet(p_pet uuid, p_foto boolean, p_telefone boolean, p_alergias boolean, p_ativo boolean, p_microchip boolean default null)
returns public.pet_qr_settings language plpgsql security definer set search_path = public as $$
declare v_resultado pet_qr_settings;
begin
  perform 1 from pets where id = p_pet and tutor_id = auth.uid() and ativo and not em_memoria for update;
  if not found then raise exception 'Pet não encontrado.' using errcode = '42501'; end if;
  if p_foto is null or p_telefone is null or p_alergias is null or p_ativo is null then
    raise exception 'Informe as permissões do QR.';
  end if;
  if p_telefone and not exists(select 1 from profiles where id = auth.uid() and nullif(trim(telefone), '') is not null) then
    raise exception 'Cadastre seu telefone no perfil antes de exibi-lo no QR.';
  end if;
  insert into pet_qr_settings(pet_id, show_photo, show_phone, show_allergies, active, show_microchip)
  values(p_pet, p_foto, p_telefone, p_alergias, p_ativo, coalesce(p_microchip, false))
  on conflict(pet_id) do update set show_photo = excluded.show_photo, show_phone = excluded.show_phone,
    show_allergies = excluded.show_allergies, active = excluded.active,
    show_microchip = coalesce(p_microchip, pet_qr_settings.show_microchip)
  returning * into v_resultado;
  return v_resultado;
end;
$$;
revoke all on function public.salvar_qr_pet(uuid, boolean, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.salvar_qr_pet(uuid, boolean, boolean, boolean, boolean, boolean) to authenticated;

-- Página pública do QR: a função que já existia continua valendo (limite por
-- IP, pet procurado, foto, telefone, alergias). Esta só acrescenta o microchip
-- quando o tutor liberou.
alter function public.qr_pet_publico(text) rename to qr_pet_publico_sem_microchip;
revoke all on function public.qr_pet_publico_sem_microchip(text) from public, anon, authenticated;

create function public.qr_pet_publico(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_resposta jsonb;
  v_microchip text;
begin
  v_resposta := public.qr_pet_publico_sem_microchip(p_codigo);
  if coalesce((v_resposta->>'valido')::boolean, false) then
    select p.microchip into v_microchip
    from pet_qr_settings q join pets p on p.id = q.pet_id
    where q.code = p_codigo and q.active and q.show_microchip;
    if v_microchip is not null then
      v_resposta := jsonb_set(v_resposta, '{pet,microchip}', to_jsonb(v_microchip));
    end if;
  end if;
  return v_resposta;
end;
$$;
revoke all on function public.qr_pet_publico(text) from public;
grant execute on function public.qr_pet_publico(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Cofre de documentos: receita, laudo e certificado (foto ou PDF)
-- ---------------------------------------------------------------------------
alter table public.documentos_saude drop constraint if exists documentos_saude_tipo_check;
alter table public.documentos_saude add constraint documentos_saude_tipo_check
  check (tipo in ('cartao_vacina', 'exame', 'receita', 'laudo', 'certificado'));
comment on table public.documentos_saude is 'Arquivos privados de saúde do pet: cartão de vacina, exames, receitas, laudos e certificados (foto ou PDF).';

-- ---------------------------------------------------------------------------
-- 3. Validade de remédios, suplementos e alimentos
-- ---------------------------------------------------------------------------
-- A data impressa na embalagem e o lembrete que avisa antes de vencer.
alter table public.medications add column if not exists validade date;
alter table public.medications add column if not exists validade_lembrete uuid references public.reminders (id) on delete set null;
alter table public.alimentos_pet add column if not exists validade date;
alter table public.alimentos_pet add column if not exists validade_lembrete uuid references public.reminders (id) on delete set null;
comment on column public.medications.validade is 'Validade impressa na embalagem em uso.';
comment on column public.alimentos_pet.validade is 'Validade impressa na embalagem em uso.';
