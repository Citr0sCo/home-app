import { NEVER, Subject, of } from 'rxjs';
import { SoulseekDetailsComponent } from './soulseek-details.component';
import { SoulseekService } from '../../../../services/soulseek-service/soulseek.service';
import { ISoulseekStats } from '../../../../services/soulseek-service/types/soulseek-stats.type';

describe('SoulseekDetailsComponent', () => {
    it('formats downloaded, uploaded and ratio stats from the last 30 days', () => {
        const activities = new Subject<Array<ISoulseekStats>>();
        const service = {
            activities,
            getStats: () => of({
                identifier: 'soulseek-1',
                downloadedBytes: 1073741824,
                uploadedBytes: 1610612736,
                ratio: 1.5
            }),
            ngOnInit: vi.fn(),
            ngOnDestroy: vi.fn()
        } as unknown as SoulseekService;
        const component = new SoulseekDetailsComponent(service);
        component.item = { identifier: 'soulseek-1' } as any;

        component.ngOnInit();

        expect(component.formattedDownloaded()).toBe('1.0 GB');
        expect(component.formattedUploaded()).toBe('1.5 GB');
        expect(component.formattedRatio()).toBe('1.50');
        expect(component.isLoading()).toBe(false);

        activities.next([{
            identifier: 'soulseek-1',
            downloadedBytes: 524288000,
            uploadedBytes: 15728640,
            ratio: 0.03
        }]);

        expect(component.formattedDownloaded()).toBe('500 MB');
        expect(component.formattedUploaded()).toBe('15 MB');
        expect(component.formattedRatio()).toBe('0.03');
        expect(component.stats()?.downloadedBytes).toBe(524288000);

        component.ngOnDestroy();
        expect(service.ngOnInit).toHaveBeenCalledOnce();
        expect(service.ngOnDestroy).toHaveBeenCalledOnce();
    });

    it('shows a dash when no ratio is available', () => {
        const service = {
            activities: new Subject<Array<ISoulseekStats>>(),
            getStats: () => of({
                identifier: 'soulseek-1',
                downloadedBytes: 0,
                uploadedBytes: 0,
                ratio: null
            }),
            ngOnInit: vi.fn(),
            ngOnDestroy: vi.fn()
        } as unknown as SoulseekService;
        const component = new SoulseekDetailsComponent(service);
        component.item = { identifier: 'soulseek-1' } as any;

        component.ngOnInit();

        expect(component.formattedDownloaded()).toBe('0 B');
        expect(component.formattedUploaded()).toBe('0 B');
        expect(component.formattedRatio()).toBe('-');
    });

    it('stops loading when the initial request is canceled', () => {
        const service = {
            activities: new Subject<Array<ISoulseekStats>>(),
            getStats: () => NEVER,
            ngOnInit: vi.fn(),
            ngOnDestroy: vi.fn()
        } as unknown as SoulseekService;
        const component = new SoulseekDetailsComponent(service);
        component.item = { identifier: 'soulseek-1' } as any;

        component.ngOnInit();
        expect(component.isLoading()).toBe(true);

        component.ngOnDestroy();

        expect(component.isLoading()).toBe(false);
    });
});
