import { NEVER, Subject, of } from 'rxjs';
import { NzbGetDetailsComponent } from './nzbget-details.component';
import { NzbGetService } from '../../../../services/nzbget-service/nzbget.service';
import { INzbGetStats } from '../../../../services/nzbget-service/types/nzbget-stats.type';

describe('NzbGetDetailsComponent', () => {
    it('formats active, job and downloaded stats', () => {
        const activities = new Subject<Array<INzbGetStats>>();
        const service = {
            activities,
            getStats: () => of({
                identifier: 'nzbget-1',
                activeCount: 2,
                jobsLast30Days: 14,
                downloadedLast30Days: 1073741824
            }),
            ngOnInit: vi.fn(),
            ngOnDestroy: vi.fn()
        } as unknown as NzbGetService;
        const component = new NzbGetDetailsComponent(service);
        component.item = { identifier: 'nzbget-1' } as any;

        component.ngOnInit();

        expect(component.stats()?.activeCount).toBe(2);
        expect(component.stats()?.jobsLast30Days).toBe(14);
        expect(component.formattedDownloadedLast30Days()).toBe('1.0 GB');
        expect(component.isLoading()).toBe(false);

        activities.next([{
            identifier: 'nzbget-1',
            activeCount: 1,
            jobsLast30Days: 16,
            downloadedLast30Days: 524288000
        }]);

        expect(component.stats()?.activeCount).toBe(1);
        expect(component.stats()?.jobsLast30Days).toBe(16);
        expect(component.formattedDownloadedLast30Days()).toBe('500 MB');

        component.ngOnDestroy();
        expect(service.ngOnInit).toHaveBeenCalledOnce();
        expect(service.ngOnDestroy).toHaveBeenCalledOnce();
    });

    it('stops loading when the initial request is canceled', () => {
        const activities = new Subject<Array<INzbGetStats>>();
        const service = {
            activities,
            getStats: () => NEVER,
            ngOnInit: vi.fn(),
            ngOnDestroy: vi.fn()
        } as unknown as NzbGetService;
        const component = new NzbGetDetailsComponent(service);
        component.item = { identifier: 'nzbget-1' } as any;

        component.ngOnInit();
        expect(component.isLoading()).toBe(true);

        component.ngOnDestroy();

        expect(component.isLoading()).toBe(false);
    });
});
