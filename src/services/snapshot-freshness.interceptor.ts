import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { tap } from 'rxjs';
import { DataFreshness } from '../core/data-freshness';

export const SNAPSHOT_KEY_HEADER = 'X-Snapshot-Key';
export const RECORDED_AT_HEADER = 'X-Recorded-At';

/**
 * Widget endpoints answer from the backend's latest poll and say when that
 * poll ran. Record it so the widget can show how old its data is.
 */
export const snapshotFreshnessInterceptor: HttpInterceptorFn = (request, next) => next(request).pipe(
    tap((event) => {
        if (!(event instanceof HttpResponse)) {
            return;
        }

        const key = event.headers.get(SNAPSHOT_KEY_HEADER);
        const recordedAt = event.headers.get(RECORDED_AT_HEADER);

        if (key && recordedAt) {
            DataFreshness.record(key, new Date(recordedAt));
        }
    })
);
