import { Platform } from 'react-native';

/**
 * Atributos `data-*` na web (o `dataSet` do react-native-web). O teclado, o
 * menu de contexto e o arrastar encontram as linhas e os alvos por eles.
 */
export const webData = (data: Record<string, string>) => (Platform.OS === 'web' ? ({ dataSet: data } as object) : {});

/**
 * A correr dentro da app do Mac (`desktop/mac`)? Ela marca a página antes de o
 * código arrancar. Aí os botões da janela ficam por cima do topo da sidebar.
 */
export const macShell = Platform.OS === 'web' && typeof window !== 'undefined' && (window as { paloMac?: boolean }).paloMac === true;

/** Está a escrever-se num campo? Aí as teclas são do campo, não da app. */
export const typing = () => {
  if (Platform.OS !== 'web') return false;
  const el = document.activeElement;
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable);
};
