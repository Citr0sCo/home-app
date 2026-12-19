import { loadMapbox } from './load-mapbox';

describe('loadMapbox', () => {
    afterEach(() => {
        document.head.querySelectorAll('script[src*="mapbox"], link[href*="mapbox"]').forEach((node) => node.remove());
        delete (window as any).mapboxgl;
    });

    it('uses Mapbox GL when it is already on the page', async () => {
        const mapboxgl = { Map: vi.fn() };
        (window as any).mapboxgl = mapboxgl;

        await expect(loadMapbox()).resolves.toBe(mapboxgl);
        expect(document.head.querySelector('script[src*="mapbox"]')).toBeNull();
    });

    it('injects the script and stylesheet once and resolves when it loads', async () => {
        const first = loadMapbox();
        const second = loadMapbox();

        expect(second).toBe(first);
        expect(document.head.querySelectorAll('script[src*="mapbox-gl.js"]').length).toBe(1);
        expect(document.head.querySelectorAll('link[href*="mapbox-gl.css"]').length).toBe(1);

        const mapboxgl = { Map: vi.fn() };
        (window as any).mapboxgl = mapboxgl;
        document.head.querySelector<HTMLScriptElement>('script[src*="mapbox-gl.js"]')!.onload!(new Event('load'));

        await expect(first).resolves.toBe(mapboxgl);
    });

    it('allows a retry after the script fails to load', async () => {
        const attempt = loadMapbox();
        document.head.querySelector<HTMLScriptElement>('script[src*="mapbox-gl.js"]')!.onerror!(new Event('error'));

        await expect(attempt).rejects.toThrow('Failed to load Mapbox GL');
        expect(loadMapbox()).not.toBe(attempt);
    });
});
