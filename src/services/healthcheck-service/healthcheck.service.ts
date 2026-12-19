import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { BehaviorSubject, distinctUntilChanged, filter, finalize, map, Observable, Subscriber, Subscription, takeUntil } from 'rxjs';
import { environment } from '../../environments/environment';
import { PendingRequestCancellationService } from '../pending-request-cancellation.service';
import { WebSocketService } from '../websocket-service/web-socket.service';
import { WebSocketKey } from '../websocket-service/types/web-socket.key';

export interface IHealthCheckResult {
    statusCode: number;
    statusDescription: string | null;
    durationInMilliseconds: number;
    recordedAt: string | null;
}

interface LatestHealthChecksState {
    results: Record<string, IHealthCheckResult>;
    /** False while only the copy cached in the browser is known. */
    isFromServer: boolean;
}

const HEALTH_CACHE_KEY = 'cachedHealthChecks';
const LATEST_REFRESH_INTERVAL_MILLISECONDS = 60 * 1000;

interface QueuedHealthCheck {
    url: string;
    isSecure: boolean;
    linkReference: string | null;
    subscriber: Subscriber<any>;
    subscription: Subscription | null;
    cancelled: boolean;
}

@Injectable({ providedIn: 'root' })
export class HealthCheckService {

    private static readonly _MAX_CONCURRENT_CHECKS = 4;

    public static mapLatest(payload: any): Record<string, IHealthCheckResult> {
        const results: Record<string, IHealthCheckResult> = {};

        for (const result of payload?.Results ?? []) {
            if (!result?.LinkIdentifier) {
                continue;
            }

            results[String(result.LinkIdentifier).toLowerCase()] = {
                statusCode: result.StatusCode,
                statusDescription: result.StatusDescription ?? null,
                durationInMilliseconds: result.DurationInMilliseconds,
                recordedAt: result.RecordedAt ?? null
            };
        }

        return results;
    }

    private static readCache(): Record<string, IHealthCheckResult> {
        try {
            const cached = localStorage.getItem(HEALTH_CACHE_KEY);
            return cached ? JSON.parse(cached) : {};
        } catch {
            return {};
        }
    }

    private readonly _httpClient: HttpClient;
    private readonly _queue: Array<QueuedHealthCheck> = [];
    private readonly _requests: Array<QueuedHealthCheck> = [];
    private _activeChecks = 0;
    private _queueProcessingScheduled = false;
    private readonly _pendingRequestCancellationService: PendingRequestCancellationService;
    private readonly _latest: BehaviorSubject<LatestHealthChecksState> = new BehaviorSubject<LatestHealthChecksState>({
        results: HealthCheckService.readCache(),
        isFromServer: false
    });
    private _latestRequest: Subscription | null = null;
    private _latestFetchedAt = 0;
    private _isWatchingWebSocket = false;

    constructor(httpClient: HttpClient, pendingRequestCancellationService: PendingRequestCancellationService) {
        this._httpClient = httpClient;
        this._pendingRequestCancellationService = pendingRequestCancellationService;
        this._pendingRequestCancellationService.cancelled$.subscribe(() => this.cancelPendingRequests());
    }

    /**
     * The latest recorded health of a link. Emits the copy cached in the
     * browser straight away, then the backend's result, then updates pushed
     * after each background check. Emits null once the backend has confirmed it
     * has no result for the link yet.
     */
    public watch(linkReference: string): Observable<IHealthCheckResult | null> {
        this.watchWebSocket();
        this.refreshLatest();

        const key = linkReference.toLowerCase();

        return this._latest.pipe(
            map((state) => ({ result: state.results[key] ?? null, isFromServer: state.isFromServer })),
            filter((state) => state.result !== null || state.isFromServer),
            map((state) => state.result),
            distinctUntilChanged((previous, current) => JSON.stringify(previous) === JSON.stringify(current))
        );
    }

    public check(url: string, isSecure: boolean, linkReference: string | null = null): Observable<any> {
        return new Observable<any>((subscriber) => {
            const request: QueuedHealthCheck = {
                url,
                isSecure,
                linkReference,
                subscriber,
                subscription: null,
                cancelled: false
            };

            this._requests.push(request);
            this._queue.push(request);
            this.scheduleQueueProcessing();

            return () => {
                request.cancelled = true;

                const queuedIndex = this._queue.indexOf(request);
                if (queuedIndex !== -1) {
                    this._queue.splice(queuedIndex, 1);
                }

                const requestIndex = this._requests.indexOf(request);
                if (requestIndex !== -1) {
                    this._requests.splice(requestIndex, 1);
                }

                request.subscription?.unsubscribe();
            };
        }).pipe(takeUntil(this._pendingRequestCancellationService.cancelled$));
    }

    private refreshLatest(): void {
        if (this._latestRequest !== null || Date.now() - this._latestFetchedAt < LATEST_REFRESH_INTERVAL_MILLISECONDS) {
            return;
        }

        this._latestRequest = this._httpClient.get(`${environment.apiBaseUrl}/api/healthcheck/latest`)
            .pipe(finalize(() => this._latestRequest = null))
            .subscribe({
                next: (response) => {
                    this._latestFetchedAt = Date.now();
                    this.setLatest(HealthCheckService.mapLatest(response));
                },
                // Links with no cached result fall back to checking one by one.
                error: () => this._latest.next({ ...this._latest.value, isFromServer: true })
            });
    }

    private watchWebSocket(): void {
        if (this._isWatchingWebSocket) {
            return;
        }

        this._isWatchingWebSocket = true;
        WebSocketService.instance().subscribe(WebSocketKey.HealthCheckResults, (payload: any) => {
            this._latestFetchedAt = Date.now();
            this.setLatest(HealthCheckService.mapLatest(payload));
        });
    }

    private setLatest(results: Record<string, IHealthCheckResult>): void {
        this._latest.next({ results, isFromServer: true });

        try {
            localStorage.setItem(HEALTH_CACHE_KEY, JSON.stringify(results));
        } catch {
            // The cache only speeds up the next visit.
        }
    }

    private cancelPendingRequests(): void {
        this._queue.length = 0;

        for (const request of [...this._requests]) {
            request.cancelled = true;
            request.subscription?.unsubscribe();
        }
    }

    private scheduleQueueProcessing(): void {
        if (this._queueProcessingScheduled) {
            return;
        }

        this._queueProcessingScheduled = true;
        setTimeout(() => {
            this._queueProcessingScheduled = false;
            this.processQueue();
        });
    }

    private processQueue(): void {
        while (this._activeChecks < HealthCheckService._MAX_CONCURRENT_CHECKS && this._queue.length > 0) {
            const request = this._queue.shift()!;

            if (request.cancelled) {
                continue;
            }

            this._activeChecks++;
            let params = new HttpParams()
                .set('url', request.url)
                .set('isSecure', request.isSecure);

            if (request.linkReference) {
                params = params.set('linkReference', request.linkReference);
            }

            request.subscription = this._httpClient.get(`${environment.apiBaseUrl}/api/healthcheck`, { params })
                .pipe(
                    finalize(() => {
                        this._activeChecks--;
                        this.processQueue();
                    })
                )
                .subscribe({
                    next: (response) => request.subscriber.next(response),
                    error: (error) => request.subscriber.error(error),
                    complete: () => request.subscriber.complete()
                });
        }
    }
}
