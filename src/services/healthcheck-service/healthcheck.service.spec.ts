import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Subscription } from 'rxjs';
import { PendingRequestCancellationService } from '../pending-request-cancellation.service';
import { HealthCheckService, IHealthCheckResult } from './healthcheck.service';
import { WebSocketService } from '../websocket-service/web-socket.service';
import { WebSocketKey } from '../websocket-service/types/web-socket.key';

describe('HealthCheckService', () => {
    let service: HealthCheckService;
    let http: HttpTestingController;
    let cancellationService: PendingRequestCancellationService;

    let webSocketCallbacks: Map<WebSocketKey, (payload: any) => void>;

    beforeEach(() => {
        localStorage.clear();
        webSocketCallbacks = new Map();
        vi.spyOn(WebSocketService, 'instance').mockReturnValue({
            subscribe: (key: WebSocketKey, callback: (payload: any) => void) => webSocketCallbacks.set(key, callback)
        } as unknown as WebSocketService);

        TestBed.configureTestingModule({
            providers: [
                HealthCheckService,
                provideHttpClient(),
                provideHttpClientTesting()
            ]
        });

        service = TestBed.inject(HealthCheckService);
        http = TestBed.inject(HttpTestingController);
        cancellationService = TestBed.inject(PendingRequestCancellationService);
        vi.useFakeTimers();
    });

    afterEach(() => {
        http.verify();
        TestBed.resetTestingModule();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('defers the first requests until the current render completes', () => {
        const subscription = service.check('example.com', false).subscribe();

        expect(http.match((testRequest) => testRequest.url.endsWith('/api/healthcheck'))).toHaveLength(0);

        vi.runOnlyPendingTimers();

        const request = http.expectOne((testRequest) =>
            testRequest.url.endsWith('/api/healthcheck') &&
            testRequest.params.get('url') === 'example.com' &&
            testRequest.params.get('isSecure') === 'false'
        );
        request.flush({});
        subscription.unsubscribe();
    });

    it('limits concurrent checks and starts queued checks as requests finish', () => {
        const subscriptions = createChecks(5);

        vi.runOnlyPendingTimers();

        const requests = http.match((testRequest) => testRequest.url.endsWith('/api/healthcheck'));
        expect(requests).toHaveLength(4);

        requests[0].flush({});

        const queuedRequest = http.expectOne((testRequest) =>
            testRequest.url.endsWith('/api/healthcheck') &&
            testRequest.params.get('url') === 'example-4.com'
        );
        queuedRequest.flush({});

        subscriptions.forEach((subscription) => subscription.unsubscribe());
    });

    it('cancels active and queued checks when navigation starts', () => {
        const subscriptions = createChecks(5);

        vi.runOnlyPendingTimers();
        const requests = http.match((testRequest) => testRequest.url.endsWith('/api/healthcheck'));
        expect(requests).toHaveLength(4);

        cancellationService.cancelAll();

        expect(requests.every((request) => request.cancelled)).toBe(true);
        expect(http.match((testRequest) => testRequest.url.endsWith('/api/healthcheck'))).toHaveLength(0);

        subscriptions.forEach((subscription) => subscription.unsubscribe());
    });

    it('cancels checks that are still waiting in the queue', () => {
        const subscriptions = createChecks(5);
        subscriptions[4].unsubscribe();

        vi.runOnlyPendingTimers();

        expect(http.match((testRequest) => testRequest.url.endsWith('/api/healthcheck'))).toHaveLength(4);

        subscriptions.forEach((subscription) => subscription.unsubscribe());
    });

    describe('watch', () => {
        const linkId = 'A3E832D1-1507-4ABC-AEBC-9D9BF640F001';
        const latestResponse = {
            Results: [{
                LinkIdentifier: linkId.toLowerCase(),
                StatusCode: 200,
                StatusDescription: 'OK',
                DurationInMilliseconds: 12,
                RecordedAt: '2026-12-06T12:00:00Z'
            }]
        };

        it('loads every link in one request and shares it between links', () => {
            const results: Array<IHealthCheckResult | null> = [];
            const other: Array<IHealthCheckResult | null> = [];

            service.watch(linkId).subscribe((result) => results.push(result));
            service.watch('another-link').subscribe((result) => other.push(result));

            http.expectOne((request) => request.url.endsWith('/api/healthcheck/latest')).flush(latestResponse);

            expect(results).toEqual([{
                statusCode: 200,
                statusDescription: 'OK',
                durationInMilliseconds: 12,
                recordedAt: '2026-12-06T12:00:00Z'
            }]);
            expect(other).toEqual([null]);
            expect(http.match((request) => request.url.endsWith('/api/healthcheck'))).toHaveLength(0);
        });

        it('shows the cached result before the request completes, then caches the new one', () => {
            localStorage.setItem('cachedHealthChecks', JSON.stringify({
                [linkId.toLowerCase()]: { statusCode: 500, statusDescription: 'Down', durationInMilliseconds: 1, recordedAt: null }
            }));
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({ providers: [HealthCheckService, provideHttpClient(), provideHttpClientTesting()] });
            service = TestBed.inject(HealthCheckService);
            http = TestBed.inject(HttpTestingController);

            const statusCodes: Array<number | undefined> = [];
            service.watch(linkId).subscribe((result) => statusCodes.push(result?.statusCode));

            expect(statusCodes).toEqual([500]);

            http.expectOne((request) => request.url.endsWith('/api/healthcheck/latest')).flush(latestResponse);

            expect(statusCodes).toEqual([500, 200]);
            expect(JSON.parse(localStorage.getItem('cachedHealthChecks')!)[linkId.toLowerCase()].statusCode).toBe(200);
        });

        it('does not request the latest results again within a minute', () => {
            service.watch(linkId).subscribe();
            http.expectOne((request) => request.url.endsWith('/api/healthcheck/latest')).flush(latestResponse);

            service.watch(linkId).subscribe();
            expect(http.match((request) => request.url.endsWith('/api/healthcheck/latest'))).toHaveLength(0);

            vi.advanceTimersByTime(60 * 1000 + 1);
            service.watch(linkId).subscribe();
            http.expectOne((request) => request.url.endsWith('/api/healthcheck/latest')).flush(latestResponse);
        });

        it('applies results pushed after a background check', () => {
            const statusCodes: Array<number | undefined> = [];
            service.watch(linkId).subscribe((result) => statusCodes.push(result?.statusCode));
            http.expectOne((request) => request.url.endsWith('/api/healthcheck/latest')).flush(latestResponse);

            webSocketCallbacks.get(WebSocketKey.HealthCheckResults)!({
                Results: [{ ...latestResponse.Results[0], StatusCode: 503 }]
            });

            expect(statusCodes).toEqual([200, 503]);
        });

        it('lets links fall back to a live check when the latest results cannot be loaded', () => {
            const results: Array<IHealthCheckResult | null> = [];
            service.watch(linkId).subscribe((result) => results.push(result));

            http.expectOne((request) => request.url.endsWith('/api/healthcheck/latest'))
                .flush('error', { status: 500, statusText: 'Server Error' });

            expect(results).toEqual([null]);
        });
    });

    function createChecks(count: number): Array<Subscription> {
        return Array.from({ length: count }, (value, index) =>
            service.check(`example-${index}.com`, false).subscribe()
        );
    }
});
