import React, { createContext, useContext, useEffect, useState } from "react";
import * as ExpoLocation from "expo-location";

export type UserCoords = { latitude: number; longitude: number };

type LocationContextType = {
  userCoords: UserCoords | null;
  isLoading: boolean;
  errorMsg: string | null;
  requestPermission: () => Promise<void>;
};

const LocationContext = createContext<LocationContextType>({
  userCoords: null,
  isLoading: true,
  errorMsg: null,
  requestPermission: async () => {},
});

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const [userCoords, setUserCoords] = useState<UserCoords | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const requestPermission = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const { status } = await ExpoLocation.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setErrorMsg("Permisiunea de locatie a fost refuzata");
        return;
      }
      const loc = await ExpoLocation.getCurrentPositionAsync({
        accuracy: ExpoLocation.Accuracy.Balanced,
      });
      setUserCoords({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      });
    } catch {
      setErrorMsg("Nu s-a putut obtine locatia");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    requestPermission();
  }, []);

  return (
    <LocationContext.Provider value={{ userCoords, isLoading, errorMsg, requestPermission }}>
      {children}
    </LocationContext.Provider>
  );
}

export function useUserLocation() {
  return useContext(LocationContext);
}

/**
 * Returns the id of the nearest location from a list.
 * Uses simple squared-distance (sufficient for same-city comparisons).
 */
export function findNearestLocation(
  userCoords: UserCoords | null,
  locations: Array<{ id: string; latitude: number; longitude: number }>
): string | null {
  if (!userCoords || locations.length === 0) return null;
  let nearestId = locations[0].id;
  let minDist = Infinity;
  for (const loc of locations) {
    const d =
      Math.pow(loc.latitude - userCoords.latitude, 2) +
      Math.pow(loc.longitude - userCoords.longitude, 2);
    if (d < minDist) {
      minDist = d;
      nearestId = loc.id;
    }
  }
  return nearestId;
}
