import { Observable, of, Subject } from 'rxjs';
import { HealthCheckService, IHealthCheckResult } from '../../services/healthcheck-service/healthcheck.service';
import { UrlHealthCheckerComponent } from './url-health-checker.component';
import { DataFreshness } from '../../core/data-freshness';

describe('UrlHealthCheckerComponent', () => {

    const createComponent = (healthCheckService: Partial<HealthCheckService>, linkReference: string | null): UrlHealthCheckerComponent => {
        const component = new UrlHealthCheckerComponent(healthCheckService as HealthCheckService);
        component.url = 'https://example.com';
        component.host = 'example.com';
        component.port = 443;
        component.linkReference = linkReference;
        return component;
    };

    const result = (statusCode: number): IHealthCheckResult => ({
        statusCode,
        statusDescription: statusCode === 404 ? 'Not Found' : 'OK',
        durationInMilliseconds: 25,
        recordedAt: '2026-12-06T12:00:00Z'
    });

    it('shows the recorded result without running a live check', () => {
        const check = vi.fn();
        const component = createComponent({ watch: () => of(result(200)), check }, 'link-id');

        component.ngOnInit();

        expect(component.status()).toBe('up');
        expect(component.responseTime()).toBe(25);
        expect(component.isLoading()).toBe(false);
        expect(check).not.toHaveBeenCalled();
    });

    it('updates when a newer result arrives', () => {
        const results = new Subject<IHealthCheckResult | null>();
        const statuses: Array<string> = [];
        const component = createComponent({ watch: () => results, check: vi.fn() }, 'link-id');
        component.statusChanged.subscribe((status) => statuses.push(status));

        component.ngOnInit();
        results.next(result(200));
        results.next(result(404));

        expect(statuses).toEqual(['up', 'warning']);
        expect(component.statusDescription()).toBe('Service has returned an \'Not Found\' response.');
    });

    it('checks live once when the backend has no result for the link yet', () => {
        const results = new Subject<IHealthCheckResult | null>();
        const check = vi.fn((): Observable<any> => of({ StatusCode: 500, StatusDescription: 'Refused', DurationInMilliseconds: 3 }));
        const component = createComponent({ watch: () => results, check }, 'link-id');

        component.ngOnInit();
        results.next(null);
        results.next(null);

        expect(check).toHaveBeenCalledOnce();
        expect(check).toHaveBeenCalledWith('example.com:443', true, 'link-id');
        expect(component.status()).toBe('down');
        expect(component.statusDescription()).toBe('Refused');
    });

    it('checks live when the link has no identifier', () => {
        const watch = vi.fn();
        const check = vi.fn((): Observable<any> => of({ StatusCode: 200, StatusDescription: 'OK', DurationInMilliseconds: 3 }));
        const component = createComponent({ watch, check }, null);

        component.ngOnInit();

        expect(watch).not.toHaveBeenCalled();
        expect(component.status()).toBe('up');
    });

    describe('tooltip', () => {
        afterEach(() => {
            DataFreshness.reset();
            vi.useRealTimers();
        });

        it('shows only the status for a link without a widget', () => {
            const component = createComponent({ watch: () => of(result(200)), check: vi.fn() }, 'link-id');
            component.ngOnInit();

            expect(component.tooltip()).toBe('Service is reachable.');
        });

        it('adds how old the widget data is when hovered', () => {
            vi.useFakeTimers();
            vi.setSystemTime(new Date('2026-12-06T12:02:00Z'));
            DataFreshness.record('PlexActivity', new Date('2026-12-06T12:00:00Z'));

            const component = createComponent({ watch: () => of(result(200)), check: vi.fn() }, 'link-id');
            component.freshnessKey = 'PlexActivity';
            component.ngOnInit();
            component.refreshTooltip();

            expect(component.tooltip()).toBe('Service is reachable.\nWidget data updated 2 minutes ago');

            vi.setSystemTime(new Date('2026-12-06T12:05:00Z'));
            component.refreshTooltip();

            expect(component.tooltip()).toBe('Service is reachable.\nWidget data updated 5 minutes ago (overdue)');
        });
    });
});
