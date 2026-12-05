import Svg, { Circle, Ellipse, G, Line, Path } from 'react-native-svg';

import { useColors } from '@/theme/theme';

import type { ColorName } from './Text';

/**
 * A pata do logo, desenhada como no ficheiro do logo: virada ao contrário,
 * com a almofada em cima e os dedos em baixo. Faz de "a" em "palo".
 */
function Paw({ fill }: { fill: string }) {
  return (
    <G fill={fill} transform="translate(132.5 33.15) scale(1.45) rotate(180 50 53)">
      <Path d="M50 48 C62 48 70 60 76 70 C82 80 80 90 70 91 C62 92 58 88 50 88 C42 88 38 92 30 91 C20 90 18 80 24 70 C30 60 38 48 50 48 Z" />
      <Ellipse cx={37} cy={27} rx={9} ry={12} />
      <Ellipse cx={63} cy={27} rx={9} ry={12} />
      <Ellipse cx={16} cy={51} rx={8} ry={11} transform="rotate(-25 16 51)" />
      <Ellipse cx={84} cy={51} rx={8} ry={11} transform="rotate(25 84 51)" />
    </G>
  );
}

/**
 * O logótipo "palo": o p, a pata, o l e o o. A caixa é a da tinta (sem a
 * margem do ficheiro original), por isso a altura é a do p ao l.
 */
export function Wordmark({ height = 20, color = 'text' }: { height?: number; color?: ColorName }) {
  const fill = useColors()[color];
  return (
    <Svg width={height * 2.1} height={height} viewBox="20 10 420 200" accessibilityLabel="palo">
      <G fill="none" stroke={fill} strokeWidth={22} strokeLinecap="round">
        <Circle cx={70} cy={110} r={39} />
        <Line x1={31} y1={71} x2={31} y2={199} />
        <Line x1={300} y1={21} x2={300} y2={149} />
        <Circle cx={390} cy={110} r={39} />
      </G>
      <Paw fill={fill} />
    </Svg>
  );
}
