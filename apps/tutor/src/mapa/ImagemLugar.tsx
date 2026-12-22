import { Image, StyleSheet, View } from 'react-native';
import { IlustracaoLugar } from './IlustracaoLugar';
import type { CategoriaLugar } from './lugares';

/** Foto aprovada do lugar; o desenho da categoria fica por baixo enquanto ela carrega ou se falhar. */
export function ImagemLugar({ categoria, tamanho, foto }: { categoria: CategoriaLugar; tamanho: number; foto?: string | null }) {
  return (
    <View style={{ width: tamanho, height: tamanho }}>
      <IlustracaoLugar categoria={categoria} tamanho={tamanho} />
      {foto ? <Image source={{ uri: foto }} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} /> : null}
    </View>
  );
}
