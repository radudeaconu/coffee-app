import { useEffect, useRef, useState } from "react";
import { StyleSheet, View, Text, ActivityIndicator } from "react-native";
import MapView, { Marker, Callout, Region } from "react-native-maps";
import { useLocalSearchParams } from "expo-router";
import api from "../lib/api";
import { useUserLocation } from "../lib/location";
import { useTheme } from "../lib/theme";

type Location = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
};

const BUCHAREST_REGION: Region = {
  latitude: 44.4368,
  longitude: 26.0980,
  latitudeDelta: 0.08,
  longitudeDelta: 0.08,
};

export default function MapScreen() {
  const { selectedId } = useLocalSearchParams<{ selectedId?: string }>();
  const { colors } = useTheme();
  const { userCoords } = useUserLocation();
  const mapRef = useRef<MapView>(null);

  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/locations/")
      .then(({ data }) => setLocations(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedId || locations.length === 0) return;
    const target = locations.find((l) => l.id === selectedId);
    if (target && mapRef.current) {
      mapRef.current.animateToRegion(
        {
          latitude: target.latitude,
          longitude: target.longitude,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        },
        600
      );
    }
  }, [selectedId, locations]);

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
          Se incarca harta...
        </Text>
      </View>
    );
  }

  return (
    <MapView
      ref={mapRef}
      style={styles.map}
      initialRegion={BUCHAREST_REGION}
      showsUserLocation={true}
      showsMyLocationButton={true}
    >
      {locations.map((loc) => (
        <Marker
          key={loc.id}
          coordinate={{ latitude: loc.latitude, longitude: loc.longitude }}
          pinColor="#6F4E37"
        >
          <Callout tooltip={false}>
            <View style={styles.callout}>
              <Text style={styles.calloutName}>{loc.name}</Text>
              <Text style={styles.calloutAddress}>{loc.address}</Text>
            </View>
          </Callout>
        </Marker>
      ))}
    </MapView>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  loadingText: { fontSize: 15 },
  callout: {
    padding: 10,
    minWidth: 180,
    maxWidth: 260,
  },
  calloutName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#3B2212",
    marginBottom: 4,
  },
  calloutAddress: {
    fontSize: 13,
    color: "#6B5040",
  },
});
