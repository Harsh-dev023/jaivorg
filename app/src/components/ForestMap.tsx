import React from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { colors, radius } from '../theme';

export interface MapPoint {
  id: number | string;
  latitude: number;
  longitude: number;
  title?: string;
  description?: string;
}

/** Google Maps on Android/iOS (react-native-maps). The web build uses ForestMap.web.tsx. */
export function ForestMap({ points, height = 260, onPressPoint }: { points: MapPoint[]; height?: number; onPressPoint?: (id: MapPoint['id']) => void }) {
  const first = points[0] ?? { latitude: 10.7867, longitude: 76.6548 };
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const span = (v: number[]) => (v.length > 1 ? Math.max(0.05, (Math.max(...v) - Math.min(...v)) * 1.4) : 0.05);
  return (
    <View style={[styles.wrap, { height }]}>
      <MapView
        style={StyleSheet.absoluteFill}
        initialRegion={{
          latitude: points.length > 1 ? (Math.max(...lats) + Math.min(...lats)) / 2 : first.latitude,
          longitude: points.length > 1 ? (Math.max(...lngs) + Math.min(...lngs)) / 2 : first.longitude,
          latitudeDelta: span(lats),
          longitudeDelta: span(lngs),
        }}
      >
        {points.map((p) => (
          <Marker
            key={p.id}
            coordinate={{ latitude: p.latitude, longitude: p.longitude }}
            title={p.title}
            description={p.description}
            pinColor={colors.forest}
            onCalloutPress={() => onPressPoint?.(p.id)}
          />
        ))}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.input, marginBottom: 12 } });
