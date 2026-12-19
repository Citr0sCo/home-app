const MAPBOX_VERSION = 'v2.14.1';
const MAPBOX_SCRIPT_URL = `https://api.mapbox.com/mapbox-gl-js/${MAPBOX_VERSION}/mapbox-gl.js`;
const MAPBOX_STYLESHEET_URL = `https://api.mapbox.com/mapbox-gl-js/${MAPBOX_VERSION}/mapbox-gl.css`;

let mapboxLoading: Promise<any> | null = null;

/**
 * Loads Mapbox GL on demand. It used to be a render-blocking <script> in
 * index.html, so every cold start of the dashboard (e.g. iOS reloading the
 * home-screen app after evicting it) waited on a third-party CDN before the
 * app could boot. Only the map needs it, so fetch it when the map is shown.
 */
export function loadMapbox(doc: Document = document): Promise<any> {
    const existing = (doc.defaultView as any)?.mapboxgl;
    if (existing) {
        return Promise.resolve(existing);
    }

    if (mapboxLoading) {
        return mapboxLoading;
    }

    if (!doc.head.querySelector(`link[href="${MAPBOX_STYLESHEET_URL}"]`)) {
        const stylesheet = doc.createElement('link');
        stylesheet.rel = 'stylesheet';
        stylesheet.href = MAPBOX_STYLESHEET_URL;
        doc.head.appendChild(stylesheet);
    }

    mapboxLoading = new Promise((resolve, reject) => {
        const script = doc.createElement('script');
        script.src = MAPBOX_SCRIPT_URL;
        script.async = true;
        script.onload = () => {
            // Later calls pick up the global directly.
            mapboxLoading = null;
            resolve((doc.defaultView as any).mapboxgl);
        };
        script.onerror = () => {
            // Allow a later attempt instead of caching the failure forever.
            mapboxLoading = null;
            script.remove();
            reject(new Error('Failed to load Mapbox GL'));
        };
        doc.head.appendChild(script);
    });

    return mapboxLoading;
}
