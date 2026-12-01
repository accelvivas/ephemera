import * as Location from 'expo-location';

export type LocationStampResult =
  | { readonly status: 'resolved'; readonly label: string }
  | {
      readonly status: 'denied';
      readonly canAskAgain: boolean;
      readonly message: string;
    }
  | { readonly status: 'unavailable'; readonly message: string };

const LOCATION_TIMEOUT_MS = 8000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Location request timed out.'));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

export function formatGeocodedLocationLabel(
  address: Pick<
    Location.LocationGeocodedAddress,
    'city' | 'district' | 'subregion' | 'region' | 'country' | 'name'
  >
): string | null {
  const primary =
    address.city?.trim() ||
    address.district?.trim() ||
    address.subregion?.trim() ||
    address.name?.trim() ||
    '';

  const secondary = address.region?.trim() || address.country?.trim() || '';

  const parts: string[] = [];
  if (primary) {
    parts.push(primary);
  }
  if (secondary && secondary.toLowerCase() !== primary.toLowerCase()) {
    parts.push(secondary);
  }

  if (parts.length === 0) {
    return null;
  }

  return parts.join(', ').slice(0, 100);
}

/**
 * Requests foreground location permission on demand, reads a one-shot device fix,
 * and attempts to resolve a human-readable city/region label without storing or
 * logging raw coordinates. Always allows manual entry fallback when offline.
 */
export async function stampCurrentLocation(): Promise<LocationStampResult> {
  try {
    const existing = await Location.getForegroundPermissionsAsync();
    let granted = existing.granted;
    let canAskAgain = existing.canAskAgain;

    if (!granted) {
      if (!canAskAgain) {
        return {
          status: 'denied',
          canAskAgain: false,
          message:
            'Location access is disabled in Settings. You can still type a location manually.',
        };
      }

      const requested = await Location.requestForegroundPermissionsAsync();
      granted = requested.granted;
      canAskAgain = requested.canAskAgain;

      if (!granted) {
        return {
          status: 'denied',
          canAskAgain,
          message:
            'Location permission was not granted. You can still type a city or venue manually.',
        };
      }
    }

    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      return {
        status: 'unavailable',
        message: 'Device location services are off. Enter a location manually if desired.',
      };
    }

    let position: Location.LocationObject | null = null;
    try {
      position = await withTimeout(
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        LOCATION_TIMEOUT_MS
      );
    } catch {
      position = await Location.getLastKnownPositionAsync({
        maxAge: 10 * 60 * 1000,
      });
    }

    if (!position) {
      return {
        status: 'unavailable',
        message: 'Unable to determine a device position right now. Enter a location manually.',
      };
    }

    const addresses = await withTimeout(
      Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      }),
      LOCATION_TIMEOUT_MS
    );

    const first = addresses[0];
    const label = first ? formatGeocodedLocationLabel(first) : null;

    if (!label) {
      return {
        status: 'unavailable',
        message:
          'Locality lookup is unavailable offline. You can type a city or venue manually.',
      };
    }

    return {
      status: 'resolved',
      label,
    };
  } catch {
    return {
      status: 'unavailable',
      message:
        'Could not resolve location automatically (offline or unavailable). Enter a place manually.',
    };
  }
}
