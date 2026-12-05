import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useColors } from '@/theme/theme';

/**
 * O círculo de progresso de um projeto: um anel com a fatia feita preenchida.
 * Diz "quanto falta" sem números, ao lado de um nome na sidebar.
 */
export function ProgressPie({ value, color, size = 14 }: { value: number; color?: string; size?: number }) {
  const c = useColors();
  const ink = color ?? c.textSecondary;
  const r = size / 2;
  const inner = r - 2.5;
  const v = Math.max(0, Math.min(1, value));
  const angle = v * 2 * Math.PI;
  const x = r + inner * Math.sin(angle);
  const y = r - inner * Math.cos(angle);
  const large = angle > Math.PI ? 1 : 0;
  return (
    <Svg width={size} height={size}>
      <Circle cx={r} cy={r} r={r - 0.75} stroke={ink} strokeWidth={1.5} fill="none" />
      {v >= 1 ? (
        <Circle cx={r} cy={r} r={inner} fill={ink} />
      ) : v > 0 ? (
        <Path d={`M ${r} ${r} L ${r} ${r - inner} A ${inner} ${inner} 0 ${large} 1 ${x} ${y} Z`} fill={ink} />
      ) : null}
    </Svg>
  );
}

/** Uma barra fina, para quando há espaço para ela (página do projeto). */
export function ProgressBar({ value, color }: { value: number; color: string }) {
  const c = useColors();
  const v = Math.max(0, Math.min(1, value));
  return (
    <View style={{ height: 4, borderRadius: 2, backgroundColor: c.well, overflow: 'hidden' }}>
      <View style={{ width: `${v * 100}%`, height: '100%', borderRadius: 2, backgroundColor: color }} />
    </View>
  );
}
