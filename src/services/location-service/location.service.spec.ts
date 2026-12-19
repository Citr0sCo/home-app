import { DEFAULT_LOCATION, LOCATION_CACHE_DURATION_MS, LocationService } from './location.service';
import { ILocationData } from './types/location-data.type';

describe('LocationService', () => {
    const realPosition = { coords: { latitude: 51.5, longitude: -0.12 } } as GeolocationPosition;

    let getCurrentPosition: ReturnType<typeof vi.fn>;
    let service: LocationService;
    let originalSecureContext: PropertyDescriptor | undefined;
    let originalGeolocation: PropertyDescriptor | undefined;

    function read(observable: ReturnType<LocationService['getLocation']>): ILocationData | null {
        let result: ILocationData | null = null;
        observable.subscribe((location) => result = location);
        return result;
    }

    function storeLocationAged(ageMs: number): void {
        localStorage.setItem('cachedLocation', JSON.stringify({ latitude: 1, longitude: 2, timestamp: new Date(Date.now() - ageMs) }));
    }

    beforeEach(() => {
        localStorage.clear();
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        getCurrentPosition = vi.fn((success: PositionCallback) => success(realPosition));

        originalSecureContext = Object.getOwnPropertyDescriptor(window, 'isSecureContext');
        originalGeolocation = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
        Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
        Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });

        service = new LocationService();
    });

    afterEach(() => {
        localStorage.clear();
        if (originalSecureContext) {
            Object.defineProperty(window, 'isSecureContext', originalSecureContext);
        } else {
            delete (window as { isSecureContext?: boolean }).isSecureContext;
        }
        if (originalGeolocation) {
            Object.defineProperty(navigator, 'geolocation', originalGeolocation);
        } else {
            delete (navigator as { geolocation?: Geolocation }).geolocation;
        }
    });

    it('returns and stores the browser position instead of the defaults', () => {
        const location = read(service.getLocation());

        expect(location).toMatchObject({ latitude: 51.5, longitude: -0.12 });
        expect(JSON.parse(localStorage.getItem('cachedLocation')!)).toMatchObject({ latitude: 51.5, longitude: -0.12 });
    });

    it('emits only once the browser answers', () => {
        let respond: PositionCallback = () => undefined;
        getCurrentPosition.mockImplementation((success: PositionCallback) => respond = success);
        const emitted: Array<ILocationData> = [];

        service.getLocation().subscribe((location) => emitted.push(location));
        expect(emitted).toEqual([]);

        respond(realPosition);
        expect(emitted).toHaveLength(1);
        expect(emitted[0]).toMatchObject({ latitude: 51.5, longitude: -0.12 });
    });

    it('uses a stored location under an hour old without asking the browser', () => {
        storeLocationAged(LOCATION_CACHE_DURATION_MS - 60_000);

        expect(read(service.getLocation())).toMatchObject({ latitude: 1, longitude: 2 });
        expect(getCurrentPosition).not.toHaveBeenCalled();
    });

    it('asks the browser again once the stored location is over an hour old', () => {
        storeLocationAged(LOCATION_CACHE_DURATION_MS + 60_000);

        expect(read(service.getLocation())).toMatchObject({ latitude: 51.5, longitude: -0.12 });
        expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    });

    it('falls back to the defaults without storing them when the browser refuses', () => {
        getCurrentPosition.mockImplementation((success: PositionCallback, failure: PositionErrorCallback) =>
            failure({ code: 1, message: 'denied' } as GeolocationPositionError));

        expect(read(service.getLocation())).toMatchObject(DEFAULT_LOCATION);
        expect(localStorage.getItem('cachedLocation')).toBeNull();
    });

    it('keeps the last known location when a refresh fails', () => {
        storeLocationAged(LOCATION_CACHE_DURATION_MS + 60_000);
        getCurrentPosition.mockImplementation((success: PositionCallback, failure: PositionErrorCallback) =>
            failure({ code: 3, message: 'timeout' } as GeolocationPositionError));

        expect(read(service.getLocation())).toMatchObject({ latitude: 1, longitude: 2 });
    });

    it('falls back to the defaults outside a secure context', () => {
        Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true });

        expect(read(service.getLocation())).toMatchObject(DEFAULT_LOCATION);
        expect(getCurrentPosition).not.toHaveBeenCalled();
    });

    it('discards the wrongly signed default stored by older builds', () => {
        localStorage.setItem('cachedLocation', JSON.stringify({ latitude: 53.0033, longitude: 2.1827, timestamp: new Date(0) }));
        Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true });

        expect(read(service.getLocation())).toMatchObject(DEFAULT_LOCATION);
        expect(localStorage.getItem('cachedLocation')).toBeNull();
    });

    it('ignores a stored location that is not valid JSON', () => {
        localStorage.setItem('cachedLocation', '{not json');

        expect(read(service.getLocation())).toMatchObject({ latitude: 51.5, longitude: -0.12 });
    });

    it('bypasses both caches when forced', () => {
        storeLocationAged(0);
        service.getLocation().subscribe();

        read(service.getCurrentLocation(true));

        expect(getCurrentPosition).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), expect.objectContaining({ maximumAge: 0 }));
    });
});
