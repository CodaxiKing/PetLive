/**
 * Catálogo de condições de saúde acompanhadas na área Minha Saúde: cada
 * condição diz quais campos o tutor registra. O formulário, o resumo e os
 * gráficos são montados a partir daqui. Esta cópia embutida é a mesma
 * semeada em `catalogo_condicoes` (a migração é conferida por teste) e vale
 * quando o servidor não responde.
 *
 * Arquivo sem dependências. As condições são as diagnosticadas pelo
 * veterinário: o app só organiza o acompanhamento.
 */

export type OpcaoCampo = { valor: string; rotulo: string; atencao?: boolean }

type Base = { chave: string; rotulo: string; ajuda?: string }

export type CampoCondicao =
  /** Nota de 0 a 10. `maiorPior` diz o sentido (dor: maior é pior; mobilidade: maior é melhor). */
  | (Base & { tipo: 'escala'; maiorPior: boolean; grafico?: boolean })
  | (Base & { tipo: 'numero'; unidade: string; min: number; max: number; decimais: 0 | 1; grafico?: boolean })
  | (Base & { tipo: 'opcao'; opcoes: OpcaoCampo[] })
  | (Base & { tipo: 'multi'; opcoes: OpcaoCampo[] })
  | (Base & { tipo: 'sim_nao'; simAtencao?: boolean })
  | (Base & { tipo: 'texto'; limite: number })

export type TipoCampo = CampoCondicao['tipo']

export type Condicao = {
  tipo: string
  nome: string
  descricao: string
  /** Cada registro é um episódio (crise), e não uma medida do dia. */
  episodio: boolean
  /** Como chamar um registro: "registro", "crise", "episódio". */
  registro: { singular: string; plural: string }
  campos: CampoCondicao[]
}

const o = (valor: string, rotulo: string, atencao?: boolean): OpcaoCampo => (atencao ? { valor, rotulo, atencao } : { valor, rotulo })

const REGISTRO = { singular: 'registro', plural: 'registros' }
const CRISE = { singular: 'crise', plural: 'crises' }
const EPISODIO = { singular: 'episódio', plural: 'episódios' }

const INTENSIDADE = [o('nenhuma', 'Nenhuma'), o('leve', 'Leve'), o('moderada', 'Moderada', true), o('intensa', 'Intensa', true)]
const APETITE = [o('normal', 'Normal'), o('reduzido', 'Reduzido', true), o('nao_comeu', 'Não comeu', true)]
const AGUA = [o('menos', 'Menos', true), o('normal', 'Normal'), o('mais', 'Mais', true)]
const REGIOES = [
  o('orelhas', 'Orelhas'),
  o('face', 'Face'),
  o('pescoco', 'Pescoço'),
  o('axilas', 'Axilas'),
  o('patas', 'Patas'),
  o('barriga', 'Barriga'),
  o('virilha', 'Virilha'),
  o('dorso', 'Dorso'),
  o('cauda', 'Cauda'),
]

export const CATALOGO_EMBUTIDO: Condicao[] = [
  {
    tipo: 'alergias',
    nome: 'Alergias',
    descricao: 'Crises, possíveis desencadeadores, alimentos e sintomas.',
    episodio: true,
    registro: CRISE,
    campos: [
      { chave: 'intensidade', rotulo: 'Intensidade da crise', tipo: 'escala', maiorPior: true, grafico: true },
      {
        chave: 'sintomas',
        rotulo: 'Sintomas',
        tipo: 'multi',
        opcoes: [o('coceira', 'Coceira'), o('vermelhidao', 'Vermelhidão'), o('inchaco', 'Inchaço'), o('espirros', 'Espirros'), o('vomito', 'Vômito'), o('diarreia', 'Diarreia'), o('lambedura', 'Lambedura')],
      },
      { chave: 'regioes', rotulo: 'Regiões afetadas', tipo: 'multi', opcoes: REGIOES },
      { chave: 'desencadeador', rotulo: 'Possível desencadeador', ajuda: 'O que mudou antes da crise: lugar, produto, planta, picada.', tipo: 'texto', limite: 120 },
      { chave: 'alimento', rotulo: 'Alimento consumido', tipo: 'texto', limite: 120 },
    ],
  },
  {
    tipo: 'dermatite_atopica',
    nome: 'Dermatite atópica',
    descricao: 'Coceira, lesões, fotos e tratamentos.',
    episodio: false,
    registro: REGISTRO,
    campos: [
      { chave: 'coceira', rotulo: 'Coceira', ajuda: '0 é sem coceira; 10 é coçar sem parar.', tipo: 'escala', maiorPior: true, grafico: true },
      { chave: 'regioes', rotulo: 'Regiões afetadas', tipo: 'multi', opcoes: REGIOES },
      { chave: 'vermelhidao', rotulo: 'Vermelhidão', tipo: 'opcao', opcoes: INTENSIDADE },
      { chave: 'queda_pelos', rotulo: 'Queda de pelos', tipo: 'opcao', opcoes: [o('nao', 'Não'), o('pouca', 'Pouca'), o('muita', 'Muita', true)] },
      { chave: 'alimentacao', rotulo: 'Alimentação consumida', tipo: 'texto', limite: 120 },
      { chave: 'banho', rotulo: 'Produto usado no banho', tipo: 'texto', limite: 120 },
      { chave: 'alergenos', rotulo: 'Exposição a possíveis alérgenos', ajuda: 'Grama, poeira, pulgas, produto de limpeza.', tipo: 'texto', limite: 120 },
    ],
  },
  {
    tipo: 'diabetes',
    nome: 'Diabetes',
    descricao: 'Glicemia, alimentação e insulina prescrita.',
    episodio: false,
    registro: REGISTRO,
    campos: [
      { chave: 'glicemia', rotulo: 'Glicemia', tipo: 'numero', unidade: 'mg/dL', min: 10, max: 900, decimais: 0, grafico: true },
      {
        chave: 'momento',
        rotulo: 'Momento da medição',
        tipo: 'opcao',
        opcoes: [o('jejum', 'Em jejum'), o('antes_refeicao', 'Antes de comer'), o('depois_refeicao', 'Depois de comer'), o('antes_insulina', 'Antes da insulina'), o('outro', 'Outro')],
      },
      { chave: 'insulina', rotulo: 'Insulina aplicada', ajuda: 'A dose prescrita pelo veterinário.', tipo: 'numero', unidade: 'UI', min: 0, max: 100, decimais: 1 },
      { chave: 'alimentacao', rotulo: 'Alimentação', tipo: 'opcao', opcoes: [o('tudo', 'Comeu tudo'), o('parte', 'Comeu parte', true), o('nao_comeu', 'Não comeu', true)] },
      { chave: 'agua', rotulo: 'Água', tipo: 'opcao', opcoes: AGUA },
    ],
  },
  {
    tipo: 'obesidade',
    nome: 'Obesidade',
    descricao: 'Evolução de peso, alimentação e atividades físicas.',
    episodio: false,
    registro: REGISTRO,
    campos: [
      { chave: 'peso', rotulo: 'Peso', tipo: 'numero', unidade: 'kg', min: 0.1, max: 200, decimais: 1, grafico: true },
      { chave: 'atividade', rotulo: 'Atividade física', tipo: 'numero', unidade: 'min', min: 0, max: 600, decimais: 0, grafico: true },
      { chave: 'alimentacao', rotulo: 'Alimentação do dia', tipo: 'texto', limite: 160 },
      { chave: 'petiscos', rotulo: 'Petiscos fora do plano', tipo: 'sim_nao', simAtencao: true },
    ],
  },
  {
    tipo: 'doenca_renal',
    nome: 'Doença renal',
    descricao: 'Consumo de água, exames e alimentação.',
    episodio: false,
    registro: REGISTRO,
    campos: [
      { chave: 'agua', rotulo: 'Água consumida', tipo: 'numero', unidade: 'ml', min: 0, max: 10000, decimais: 0, grafico: true },
      { chave: 'apetite', rotulo: 'Apetite', tipo: 'opcao', opcoes: APETITE },
      { chave: 'vomito', rotulo: 'Vômito', tipo: 'sim_nao', simAtencao: true },
      { chave: 'alimentacao', rotulo: 'Alimentação', tipo: 'texto', limite: 120 },
      { chave: 'exame', rotulo: 'Exame feito', ajuda: 'Nome do exame e resultado informado pelo veterinário.', tipo: 'texto', limite: 160 },
    ],
  },
  {
    tipo: 'epilepsia',
    nome: 'Epilepsia',
    descricao: 'Diário de crises, duração, frequência e medicamentos.',
    episodio: true,
    registro: CRISE,
    campos: [
      { chave: 'duracao', rotulo: 'Duração da crise', tipo: 'numero', unidade: 'min', min: 0, max: 180, decimais: 1, grafico: true },
      { chave: 'tipo_crise', rotulo: 'Como foi', tipo: 'opcao', opcoes: [o('corpo_todo', 'Corpo todo'), o('parte', 'Parte do corpo'), o('ausencia', 'Ficou ausente'), o('nao_sei', 'Não sei dizer')] },
      { chave: 'recuperacao', rotulo: 'Tempo até voltar ao normal', tipo: 'numero', unidade: 'min', min: 0, max: 1440, decimais: 0 },
      { chave: 'medicacao_em_dia', rotulo: 'Medicação estava em dia', tipo: 'sim_nao' },
      { chave: 'gatilho', rotulo: 'O que aconteceu antes', ajuda: 'Barulho, estresse, calor, dose atrasada.', tipo: 'texto', limite: 120 },
    ],
  },
  {
    tipo: 'artrite_artrose',
    nome: 'Artrite e artrose',
    descricao: 'Mobilidade, dor e atividades.',
    episodio: false,
    registro: REGISTRO,
    campos: [
      { chave: 'mobilidade', rotulo: 'Mobilidade', ajuda: '0 é quase sem se mover; 10 é andar normalmente.', tipo: 'escala', maiorPior: false, grafico: true },
      { chave: 'dor', rotulo: 'Sinais de dor', tipo: 'escala', maiorPior: true, grafico: true },
      { chave: 'rigidez', rotulo: 'Rigidez ao levantar', tipo: 'opcao', opcoes: INTENSIDADE },
      { chave: 'atividade', rotulo: 'Atividade do dia', tipo: 'texto', limite: 120 },
    ],
  },
  {
    tipo: 'cardiaca',
    nome: 'Problemas cardíacos',
    descricao: 'Frequência respiratória, sintomas e exames.',
    episodio: false,
    registro: REGISTRO,
    campos: [
      { chave: 'frequencia_respiratoria', rotulo: 'Respirações por minuto', ajuda: 'Conte com o pet dormindo ou em repouso.', tipo: 'numero', unidade: 'rpm', min: 4, max: 200, decimais: 0, grafico: true },
      { chave: 'tosse', rotulo: 'Tosse', tipo: 'opcao', opcoes: INTENSIDADE },
      { chave: 'cansaco', rotulo: 'Cansaço', tipo: 'opcao', opcoes: INTENSIDADE },
      { chave: 'desmaio', rotulo: 'Desmaio', tipo: 'sim_nao', simAtencao: true },
      { chave: 'exame', rotulo: 'Exame feito', tipo: 'texto', limite: 160 },
    ],
  },
  {
    tipo: 'gastrointestinal',
    nome: 'Problemas gastrointestinais',
    descricao: 'Vômitos, fezes e alimentação.',
    episodio: false,
    registro: REGISTRO,
    campos: [
      { chave: 'vomitos', rotulo: 'Vômitos no dia', tipo: 'numero', unidade: 'vezes', min: 0, max: 30, decimais: 0, grafico: true },
      { chave: 'fezes', rotulo: 'Fezes', tipo: 'opcao', opcoes: [o('normal', 'Normal'), o('mole', 'Mole', true), o('diarreia', 'Diarreia', true), o('ressecada', 'Ressecada', true), o('nao_fez', 'Não fez', true)] },
      { chave: 'sangue', rotulo: 'Sangue nas fezes ou no vômito', tipo: 'sim_nao', simAtencao: true },
      { chave: 'apetite', rotulo: 'Apetite', tipo: 'opcao', opcoes: APETITE },
      { chave: 'alimentacao', rotulo: 'Alimentação', tipo: 'texto', limite: 120 },
    ],
  },
  {
    tipo: 'otite',
    nome: 'Otite',
    descricao: 'Sintomas, higienização prescrita e tratamentos.',
    episodio: false,
    registro: REGISTRO,
    campos: [
      { chave: 'orelha', rotulo: 'Orelha', tipo: 'opcao', opcoes: [o('direita', 'Direita'), o('esquerda', 'Esquerda'), o('duas', 'As duas')] },
      { chave: 'coceira', rotulo: 'Coceira ou balançar a cabeça', tipo: 'escala', maiorPior: true, grafico: true },
      { chave: 'secrecao', rotulo: 'Secreção', tipo: 'opcao', opcoes: INTENSIDADE },
      { chave: 'odor', rotulo: 'Odor forte', tipo: 'sim_nao', simAtencao: true },
      {
        chave: 'sintomas',
        rotulo: 'Outros sintomas',
        tipo: 'multi',
        opcoes: [o('cabeca_inclinada', 'Cabeça inclinada'), o('dor_toque', 'Dor ao tocar'), o('vermelhidao', 'Orelha vermelha'), o('inchaco', 'Inchaço'), o('desequilibrio', 'Desequilíbrio')],
      },
      { chave: 'limpeza', rotulo: 'Limpeza prescrita feita', tipo: 'sim_nao' },
    ],
  },
  {
    tipo: 'ansiedade_separacao',
    nome: 'Ansiedade de separação',
    descricao: 'Registro comportamental e acompanhamento profissional.',
    episodio: true,
    registro: EPISODIO,
    campos: [
      { chave: 'intensidade', rotulo: 'Intensidade', tipo: 'escala', maiorPior: true, grafico: true },
      {
        chave: 'comportamentos',
        rotulo: 'O que aconteceu',
        tipo: 'multi',
        opcoes: [o('latidos', 'Latidos ou choro'), o('destruicao', 'Destruição'), o('xixi', 'Xixi ou cocô fora do lugar'), o('salivacao', 'Salivação'), o('fuga', 'Tentativa de fuga'), o('nao_comeu', 'Não comeu')],
      },
      { chave: 'tempo_sozinho', rotulo: 'Tempo sozinho', tipo: 'numero', unidade: 'h', min: 0, max: 48, decimais: 1 },
      { chave: 'orientacao', rotulo: 'Orientação do profissional seguida', tipo: 'texto', limite: 160 },
    ],
  },
  {
    tipo: 'displasia',
    nome: 'Displasia',
    descricao: 'Evolução da mobilidade e acompanhamento fisioterapêutico.',
    episodio: false,
    registro: REGISTRO,
    campos: [
      { chave: 'mobilidade', rotulo: 'Mobilidade', ajuda: '0 é quase sem se mover; 10 é andar normalmente.', tipo: 'escala', maiorPior: false, grafico: true },
      { chave: 'dor', rotulo: 'Sinais de dor', tipo: 'escala', maiorPior: true, grafico: true },
      { chave: 'fisioterapia', rotulo: 'Fisioterapia feita', tipo: 'sim_nao' },
      { chave: 'atividade', rotulo: 'Atividade do dia', tipo: 'texto', limite: 120 },
    ],
  },
  {
    tipo: 'urinaria',
    nome: 'Doenças urinárias',
    descricao: 'Frequência urinária, hidratação e sintomas.',
    episodio: false,
    registro: REGISTRO,
    campos: [
      { chave: 'frequencia', rotulo: 'Vezes que urinou', tipo: 'numero', unidade: 'vezes', min: 0, max: 60, decimais: 0, grafico: true },
      { chave: 'esforco', rotulo: 'Esforço ou dor para urinar', tipo: 'sim_nao', simAtencao: true },
      { chave: 'sangue', rotulo: 'Sangue na urina', tipo: 'sim_nao', simAtencao: true },
      { chave: 'fora_do_lugar', rotulo: 'Urinou fora do lugar', tipo: 'sim_nao', simAtencao: true },
      { chave: 'agua', rotulo: 'Água', tipo: 'opcao', opcoes: AGUA },
    ],
  },
  {
    tipo: 'ocular',
    nome: 'Doenças oculares',
    descricao: 'Acompanhamento fotográfico e tratamentos.',
    episodio: false,
    registro: REGISTRO,
    campos: [
      { chave: 'olho', rotulo: 'Olho', tipo: 'opcao', opcoes: [o('direito', 'Direito'), o('esquerdo', 'Esquerdo'), o('dois', 'Os dois')] },
      { chave: 'vermelhidao', rotulo: 'Vermelhidão', tipo: 'opcao', opcoes: INTENSIDADE },
      { chave: 'secrecao', rotulo: 'Secreção', tipo: 'opcao', opcoes: INTENSIDADE },
      { chave: 'olho_fechado', rotulo: 'Mantém o olho fechado', tipo: 'sim_nao', simAtencao: true },
      {
        chave: 'sintomas',
        rotulo: 'Outros sintomas',
        tipo: 'multi',
        opcoes: [o('lacrimejamento', 'Lacrimejamento'), o('esfrega', 'Esfrega o olho'), o('opaco', 'Olho opaco'), o('incomodo_luz', 'Incômodo com luz'), o('esbarra', 'Esbarra nas coisas')],
      },
      { chave: 'colirio', rotulo: 'Colírio prescrito aplicado', tipo: 'sim_nao' },
    ],
  },
]

export const TIPOS_CONDICAO = CATALOGO_EMBUTIDO.map((c) => c.tipo)

export const AVISO_CONDICAO =
  'O PetLive organiza os registros para você e para o veterinário. Ele não faz diagnóstico, não indica tratamento e não aponta a causa de nada. Se algo preocupar, procure atendimento.'
