import { Easing, ReduceMotion, type WithSpringConfig, type WithTimingConfig } from 'react-native-reanimated';

/**
 * Três molas para tudo. Curtas e sem ressalto visível: a app deve parecer
 * rápida, não brincalhona. Quem pediu menos movimento no sistema não as vê.
 */
export const spring = {
  /** Botões, visto, pequenos estados. */
  snappy: { damping: 26, stiffness: 420, mass: 0.7, reduceMotion: ReduceMotion.System },
  /** Linhas a entrar, sair e mudar de sítio. */
  standard: { damping: 28, stiffness: 300, mass: 0.9, reduceMotion: ReduceMotion.System },
  /** Folhas e painéis. */
  gentle: { damping: 34, stiffness: 340, mass: 1, reduceMotion: ReduceMotion.System },
} satisfies Record<string, WithSpringConfig>;

export const timing = {
  fast: { duration: 140, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System },
  standard: { duration: 220, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System },
} satisfies Record<string, WithTimingConfig>;
