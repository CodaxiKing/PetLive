import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CaretDown } from 'phosphor-react-native/src/icons/CaretDown';
import { Tocavel } from '../components/Animacoes';
import { Etiqueta, Linha, Lista } from '../components/Design';
import { AvatarPet } from '../pets/AvatarPet';
import { usePets } from '../pets/PetsProvider';
import { colors } from '../theme/colors';
import { fontFamily } from '../theme/typography';

/**
 * Pet do topo do Início: um botão só com a foto, o nome e a seta. Ao tocar
 * abre a lista dos pets para trocar, abrir o perfil ou cadastrar outro,
 * no lugar da rolagem lateral de pets.
 */
export function SeletorPet() {
  const { pets, petAtivo, definirPetAtivo, seniores } = usePets();
  const [aberto, setAberto] = useState(false);
  const insets = useSafeAreaInsets();

  function ir(destino: () => void) {
    setAberto(false);
    destino();
  }

  if (!petAtivo) {
    return (
      <Tocavel accessibilityRole="button" accessibilityLabel="Cadastrar pet" onPress={() => router.push('/pet/novo')} style={estilos.botao}>
        <Text style={estilos.nome}>Cadastrar pet</Text>
      </Tocavel>
    );
  }

  return (
    <>
      <Tocavel
        accessibilityRole="button"
        accessibilityLabel={`${petAtivo.nome}. Trocar de pet`}
        accessibilityState={{ expanded: aberto }}
        onPress={() => setAberto(true)}
        style={estilos.botao}
      >
        <AvatarPet especie={petAtivo.especie} foto={petAtivo.foto_url} size={32} borda={petAtivo.borda} />
        <Text style={estilos.nome} numberOfLines={1}>{petAtivo.nome}</Text>
        <CaretDown size={16} color={colors.black} weight="bold" />
      </Tocavel>

      <Modal visible={aberto} transparent animationType="fade" onRequestClose={() => setAberto(false)}>
        <Pressable accessibilityLabel="Fechar" style={estilos.fundo} onPress={() => setAberto(false)} />
        <View style={[estilos.folha, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={estilos.alca} />
          <Text style={estilos.titulo} accessibilityRole="header">Seus pets</Text>
          <ScrollView style={estilos.rolagem} contentContainerStyle={estilos.listaConteudo} showsVerticalScrollIndicator={false}>
            <Lista>
              {pets.map((pet) => {
                const ativo = pet.id === petAtivo.id;
                return (
                  <Linha
                    key={pet.id}
                    titulo={pet.nome}
                    sub={ativo ? 'Mostrando no Início' : 'Toque para mostrar no Início'}
                    esquerda={<AvatarPet especie={pet.especie} foto={pet.foto_url} size={40} borda={pet.borda} />}
                    marcado={ativo}
                    direita={seniores.has(pet.id) ? <Etiqueta texto="Sênior" tom="atencao" /> : undefined}
                    rotuloAcessivel={ativo ? `${pet.nome}, mostrando no Início` : `Mostrar ${pet.nome}`}
                    onPress={() => ir(() => definirPetAtivo(pet.id))}
                  />
                );
              })}
            </Lista>
            <Lista>
              <Linha titulo={`Ver o perfil ${petAtivo.sexo === 'femea' ? 'da' : 'do'} ${petAtivo.nome}`} icone="pata" tom="azul" onPress={() => ir(() => router.push({ pathname: '/pet/[id]', params: { id: petAtivo.id } }))} />
              <Linha titulo="Cadastrar outro pet" icone="cruz" tom="neutro" onPress={() => ir(() => router.push('/pet/novo'))} />
            </Lista>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const estilos = StyleSheet.create({
  botao: {
    height: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 6,
    paddingRight: 14,
    backgroundColor: colors.white,
    alignSelf: 'center',
  },
  nome: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black, maxWidth: 150 },
  fundo: { flex: 1, backgroundColor: 'rgba(16, 24, 40, 0.45)' },
  folha: { backgroundColor: colors.background, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, paddingHorizontal: 20, maxHeight: '80%' },
  alca: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, marginBottom: 12 },
  titulo: { fontFamily: fontFamily.extraBold, fontSize: 20, color: colors.black, marginBottom: 12, marginLeft: 4 },
  rolagem: { flexGrow: 0 },
  listaConteudo: { gap: 12, paddingBottom: 4 },
});
