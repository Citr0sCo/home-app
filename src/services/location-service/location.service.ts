import { Injectable } from '@angular/core';
import { catchError, map, Observable, of } from 'rxjs';
import { ILocationData } from './types/location-data.type';
import { LocationMapper } from './location.mapper';

export const LOCATION_CACHE_DURATION_MS = 1000 * 60 * 60;
export const DEFAULT_LOCATION = { latitude: 53.0033, longitude: -2.1827 };

const GEOLOCATION_TIMEOUT_MS = 10_000;

// Older builds stored this default, with the longitude sign flipped, as if it were a real position.
// It points into the North Sea, so every lookup near it comes back empty.
const LEGACY_DEFAULT_LOCATION = { latitude: 53.0033, longitude: 2.1827 };

@Injectable()
export class LocationService {

    private static readStoredLocation(): ILocationData | null {
        const stored = localStorage.getItem('cachedLocation');

        if (!stored) {
            return null;
        }

        try {
            const location = JSON.parse(stored) as ILocationData;

            if (location.latitude === LEGACY_DEFAULT_LOCATION.latitude && location.longitude === LEGACY_DEFAULT_LOCATION.longitude) {
                localStorage.removeItem('cachedLocation');
                return null;
            }

            return location;
        } catch {
            localStorage.removeItem('cachedLocation');
            return null;
        }
    }

    private _cachedLocation: ILocationData | null = null;

    /**
     * Returns the cached location while it is fresher than LOCATION_CACHE_DURATION_MS,
     * otherwise asks the browser for the current position.
     */
    public getLocation(): Observable<ILocationData> {

        if (this._cachedLocation === null) {
            this._cachedLocation = LocationService.readStoredLocation();
        }

        return this.getCurrentLocation();
    }

    public getCurrentLocation(force: boolean = false): Observable<ILocationData> {

        if (this._cachedLocation !== null && !force) {
            const differenceInTime = new Date().getTime() - new Date(this._cachedLocation.timestamp).getTime();

            if (differenceInTime < LOCATION_CACHE_DURATION_MS) {
                return of(this._cachedLocation);
            }
        }

        return this.requestBrowserPosition(force ? 0 : LOCATION_CACHE_DURATION_MS)
            .pipe(
                map((position) => {
                    const location = LocationMapper.map(position);
                    localStorage.setItem('cachedLocation', JSON.stringify(location));
                    this._cachedLocation = location;
                    return location;
                }),
                catchError((error) => {
                    console.error('Unable to get the browser location. Using the last known or default location...', error);

                    // Keep the fallback in memory only, so a real position is never overwritten
                    // in storage and the browser is asked again once this one expires.
                    this._cachedLocation = LocationMapper.map(this._cachedLocation ?? DEFAULT_LOCATION);
                    return of(this._cachedLocation);
                })
            );
    }

    private requestBrowserPosition(maximumAge: number): Observable<GeolocationPosition> {
        return new Observable<GeolocationPosition>((subscriber) => {

            if (!window.isSecureContext || !navigator.geolocation) {
                subscriber.error(new Error('Geolocation is not supported by this browser.'));
                return;
            }

            navigator.geolocation.getCurrentPosition(
                (position) => {
                    subscriber.next(position);
                    subscriber.complete();
                },
                (error) => subscriber.error(error),
                { timeout: GEOLOCATION_TIMEOUT_MS, maximumAge: maximumAge }
            );
        });
    }

}
