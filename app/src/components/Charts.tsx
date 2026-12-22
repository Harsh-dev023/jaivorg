import React from 'react';
import { Text, View } from 'react-native';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { colors } from '../theme';

const PALETTE = ['#3F6B26', '#7FA653', '#B5C99A', '#2F6F95', '#E0A43A', '#A35C2E', '#6C8E7B', '#C9D8B6', '#8C9486'];

export function BarChart({ data, height = 200, width = 340, color = colors.leaf }: { data: { label: string; value: number | null }[]; height?: number; width?: number; color?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value ?? 0));
  const pad = 24;
  const bw = (width - pad) / data.length;
  return (
    <Svg width="100%" height={height + 24} viewBox={`0 0 ${width} ${height + 24}`} accessibilityLabel="bar chart">
      {data.map((d, i) => {
        const h = ((d.value ?? 0) / max) * (height - 20);
        return (
          <G key={d.label}>
            <Rect x={pad + i * bw + 3} y={height - h} width={bw - 6} height={h} rx={3} fill={d.value ? color : colors.border} />
            {d.value ? (
              <SvgText x={pad + i * bw + bw / 2} y={height - h - 4} fontSize={9} fill={colors.muted} textAnchor="middle">
                {Math.round(d.value)}
              </SvgText>
            ) : null}
            <SvgText x={pad + i * bw + bw / 2} y={height + 16} fontSize={10} fill={colors.text} textAnchor="middle">
              {d.label}
            </SvgText>
          </G>
        );
      })}
    </Svg>
  );
}

export function PieChart({ data, size = 200 }: { data: { label: string; value: number }[]; size?: number }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = size / 2;
  let angle = -Math.PI / 2;
  const slices = data.map((d, i) => {
    const sweep = (d.value / total) * Math.PI * 2;
    const x1 = r + r * Math.cos(angle);
    const y1 = r + r * Math.sin(angle);
    angle += sweep;
    const x2 = r + r * Math.cos(angle);
    const y2 = r + r * Math.sin(angle);
    const large = sweep > Math.PI ? 1 : 0;
    const path = data.length === 1 ? `M ${r} 0 A ${r} ${r} 0 1 1 ${r - 0.01} 0 Z` : `M ${r} ${r} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
    return <Path key={d.label} d={path} fill={PALETTE[i % PALETTE.length]} stroke="#fff" strokeWidth={1} />;
  });
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 }}>
      <Svg width={size} height={size} accessibilityLabel="pie chart">
        {slices}
      </Svg>
      <View style={{ gap: 6 }}>
        {data.map((d, i) => (
          <View key={d.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 14, height: 14, borderRadius: 3, backgroundColor: PALETTE[i % PALETTE.length] }} />
            <Text style={{ color: colors.text }}>
              {d.label} · {d.value} ({Math.round((d.value / total) * 100)}%)
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
