// Foto do lugar: envio, fila, aprovação, o que aparece no mapa e quem lê o quê.
// Rode com: node supabase/tests/testar-fotos-lugar.mjs
import assert from 'node:assert/strict';
import { entrar, montarBanco } from './banco-memoria.mjs';

const db = await montarBanco();
const id = (n) => `7${n}000000-0000-4000-8000-000000000001`;
const [ana, bia, mod] = [1, 2, 3].map(id);
const lugar = id(4), outro = id(5);
const linhas = async (sql, p = []) => (await db.query(sql, p)).rows;
const linha = async (sql, p) => (await linhas(sql, p))[0];
const recusa = (sql, trecho) => assert.rejects(() => db.query(sql), (e) => e.message.includes(trecho) || assert.fail(`${sql}\n-> ${e.message}`));
const servidor = () => entrar(db, null, 'postgres');
const arquivo = (bucket, nome) => db.query('insert into storage.objects(bucket_id, name) values ($1, $2)', [bucket, nome]);
const caminho = (quem, n) => `${quem}/${id(9)}-${n}.jpg`;
const enviar = async (quem, n, onde = lugar) => {
  await entrar(db, quem);
  await arquivo('lugares-envios', caminho(quem, n));
  return (await linha(`select public.enviar_foto_lugar('${onde}', '${caminho(quem, n)}') id`)).id;
};
const decidir = (foto, decisao, motivo = null) => db.query('select public.admin_foto_lugar_decidir($1, $2, $3)', [foto, decisao, motivo]);
const noMapa = async () => linhas(`select * from public.fotos_lugares(array['${lugar}', '${outro}']::uuid[])`);

try {
  await db.exec(`create or replace function auth.jwt() returns jsonb language sql stable as $$select '{"aal":"aal2"}'::jsonb$$;
    grant select, insert, delete on storage.objects to authenticated;
    grant select on public.pets, public.medications, public.medication_doses, public.vaccinations, public.weights, public.reminders to authenticated;
    insert into auth.users(id, email) values ('${ana}', 'ana@example.invalid'), ('${bia}', 'bia@example.invalid'), ('${mod}', 'mod@example.invalid');
    insert into public.admin_members(user_id, papel) values ('${mod}', 'moderacao');
    insert into public.places(id, fonte, fonte_id, nome, categoria, lat, lng) values
      ('${lugar}', 'overture', 'a', 'Lupi Pet', 'petshop', -22.78, -43.31), ('${outro}', 'overture', 'b', 'Aqualândia', 'petshop', -22.79, -43.31);`);

  // Leitura de arquivos em geral: a conta lê os próprios privados e só os dela,
  // sem esbarrar nas tabelas das outras políticas (posts e reviews).
  await servidor();
  await arquivo('anexos', `${ana}/recibo.jpg`);
  await arquivo('comunidade', `${ana}/rascunho.jpg`);
  const le = async (quem) => {
    await entrar(db, quem);
    return (await linhas("select name from storage.objects where bucket_id in ('anexos', 'comunidade') order by 1")).map((o) => o.name);
  };
  await db.exec("create or replace function auth.jwt() returns jsonb language sql stable as $$select '{}'::jsonb$$");
  assert.deepEqual(await le(ana), [`${ana}/rascunho.jpg`, `${ana}/recibo.jpg`]);
  assert.deepEqual(await le(bia), []);
  await servidor();
  await db.exec(`insert into public.pets(id, tutor_id, nome, especie) values ('${id(6)}', '${ana}', 'Rex', 'cao');
    insert into public.posts(pet_id, autor_id, foto_path) values ('${id(6)}', '${ana}', '${ana}/rascunho.jpg');`);
  assert.deepEqual(await le(bia), [`${ana}/rascunho.jpg`]);
  await servidor();
  await db.exec(`delete from storage.objects;
    create or replace function auth.jwt() returns jsonb language sql stable as $$select '{"aal":"aal2"}'::jsonb$$`);

  // Envio: só na própria pasta, com o arquivo lá, e uma foto por vez na fila.
  const primeira = await enviar(ana, 1);
  await assert.rejects(arquivo('lugares-envios', caminho(bia, 9)), /row-level security/);
  await recusa(`select public.enviar_foto_lugar('${outro}', '${caminho(bia, 9)}')`, 'Foto inválida');
  await recusa(`select public.enviar_foto_lugar('${outro}', '${caminho(ana, 8)}')`, 'Foto inválida');
  await recusa(`select public.enviar_foto_lugar('${id(8)}', '${caminho(ana, 1)}')`, 'não está mais no mapa');
  await assert.rejects(enviar(ana, 2), /já está em análise/);
  // O envio recusado pode ser apagado pelo autor; o que está na fila, não.
  assert.equal((await linhas("delete from storage.objects where bucket_id = 'lugares-envios' returning name")).length, 1);
  await recusa(`insert into public.fotos_lugar(place_id, user_id, caminho) values ('${outro}', '${ana}', '${caminho(ana, 3)}')`, 'permission denied');
  await recusa(`update public.fotos_lugar set status = 'aprovada'`, 'permission denied');

  // Em análise: ninguém vê no mapa, e outra pessoa não lê o envio nem o arquivo.
  assert.deepEqual(await noMapa(), []);
  await entrar(db, bia);
  assert.deepEqual(await linhas('select * from public.fotos_lugar'), []);
  assert.deepEqual(await linhas('select * from storage.objects'), []);
  await assert.rejects(decidir(primeira, 'aprovar'), /Acesso só para a equipe/);
  await recusa('select public.admin_fotos_lugar()', 'Acesso só para a equipe');
  await assert.rejects(arquivo('lugares', `${ana}/${primeira}.jpg`), /row-level security/);

  // Equipe: só publica o nome da foto da fila, e só aprova com as duas versões.
  await entrar(db, mod);
  const fila = (await linha('select public.admin_fotos_lugar() f')).f;
  assert.equal(fila.em_analise, 1);
  assert.deepEqual([fila.itens[0].lugar, fila.itens[0].tem_foto], ['Lupi Pet', false]);
  await assert.rejects(arquivo('lugares', `${ana}/outra.jpg`), /row-level security/);
  await arquivo('lugares', `${ana}/${primeira}.jpg`);
  await assert.rejects(decidir(primeira, 'aprovar'), /ainda não foi publicada/);
  await arquivo('lugares', `${ana}/${primeira}-mini.jpg`);
  await assert.rejects(decidir(primeira, 'remover', 'qualquer'), /já foi revisada/);
  await decidir(primeira, 'aprovar');
  await assert.rejects(decidir(primeira, 'aprovar'), /já foi revisada/);
  await assert.rejects(decidir(primeira, 'recusar', 'tarde demais'), /já foi revisada/);

  // Aprovada: aparece para todo mundo, e o autor recebe o aviso.
  await entrar(db, bia);
  assert.deepEqual(await noMapa(), [{ lugar_id: lugar, caminho: `${ana}/${primeira}.jpg` }]);
  await servidor();
  assert.equal((await linha(`select title from public.notification_log where user_id = '${ana}'`)).title, 'Sua foto está no mapa');

  // Uma segunda aprovada substitui; ao remover, volta a anterior.
  const segunda = await enviar(bia, 1);
  await entrar(db, mod);
  await arquivo('lugares', `${bia}/${segunda}.jpg`);
  await arquivo('lugares', `${bia}/${segunda}-mini.jpg`);
  await decidir(segunda, 'aprovar');
  assert.equal((await noMapa())[0].caminho, `${bia}/${segunda}.jpg`);
  await assert.rejects(decidir(segunda, 'remover'), /Diga o motivo/);
  await decidir(segunda, 'remover', 'Foto de outro lugar');
  assert.equal((await noMapa())[0].caminho, `${ana}/${primeira}.jpg`);

  // Recusada: o autor vê o motivo e pode enviar outra. Limite de 5 por dia.
  const terceira = await enviar(bia, 2, outro);
  await entrar(db, mod);
  await decidir(terceira, 'recusar', 'Foto escura');
  await entrar(db, bia);
  assert.equal((await linha(`select motivo from public.fotos_lugar where id = '${terceira}'`)).motivo, 'Foto escura');
  for (const n of [3, 4, 5]) {
    const foto = await enviar(bia, n, outro);
    await entrar(db, mod);
    await decidir(foto, 'recusar', 'Repetida');
  }
  await assert.rejects(enviar(bia, 6, outro), /5 fotos hoje/);
  assert.equal((await linha('select public.exportar_meus_dados() d')).d.fotos_lugares.length, 5);

  // Visitante não consulta; conta excluída leva as fotos.
  await entrar(db, null, 'anon');
  await recusa(`select * from public.fotos_lugares(array['${lugar}']::uuid[])`, 'permission denied');
  await servidor();
  await db.exec(`delete from auth.users where id = '${ana}'`);
  await entrar(db, bia);
  assert.deepEqual(await noMapa(), []);
  console.log('Fotos de lugares: tudo certo.');
} finally {
  await db.close();
}
