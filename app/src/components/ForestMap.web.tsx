import React from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { colors, radius } from '../theme';

export interface MapPoint {
  id: number | string;
  latitude: number;
  longitude: number;
  title?: string;
  description?: string;
}

/** Web build: an OpenStreetMap view of the area plus links that open each pin in Google Maps. */
export function ForestMap({ points, height = 260, onPressPoint }: { points: MapPoint[]; height?: number; onPressPoint?: (id: MapPoint['id']) => void }) {
  if (!points.length) return null;
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const pad = 0.03;
  const bbox = [Math.min(...lngs) - pad, Math.min(...lats) - pad, Math.max(...lngs) + pad, Math.max(...lats) + pad].join(',');
  const marker = points.length === 1 ? `&marker=${points[0].latitude},${points[0].longitude}` : '';
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={{ height, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.input }}>
        {React.createElement('iframe', {
          title: 'map',
          src: `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik${marker}`,
          style: { border: 0, width: '100%', height: '100%' },
          loading: 'lazy',
        })}
      </View>
      {points.length > 1 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {points.slice(0, 40).map((p) => (
            <Pressable
              key={p.id}
              onPress={() => (onPressPoint ? onPressPoint(p.id) : Linking.openURL(`https://www.google.com/maps?q=${p.latitude},${p.longitude}`))}
              style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: colors.mint }}
            >
              <Text style={{ color: colors.forestDark }}>📍 {p.title}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
