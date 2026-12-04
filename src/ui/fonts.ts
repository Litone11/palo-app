import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { useFonts } from 'expo-font';
import { Platform } from 'react-native';

/**
 * Carrega a Inter onde ela é usada (Android e web). No iPhone, iPad e Mac a
 * app usa a fonte do sistema e não há nada para carregar.
 */
export function useAppFonts(): boolean {
  const needsInter = Platform.OS === 'android' || Platform.OS === 'web';
  const [loaded, error] = useFonts(
    needsInter ? { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } : {},
  );
  // Se a fonte falhar, segue com a do sistema em vez de ficar num ecrã branco.
  return !needsInter || loaded || !!error;
}
