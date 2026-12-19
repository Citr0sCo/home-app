import { NEVER, Subject, of } from 'rxjs';
import { QBitTorrentDetailsComponent } from './qbittorrent-details.component';
import { QBitTorrentService } from '../../../../services/qbittorrent-service/qbittorrent.service';
import { IQBitTorrentStats } from '../../../../services/qbittorrent-service/types/qbittorrent-stats.type';

describe('QBitTorrentDetailsComponent', () => {
    it('formats downloaded and uploaded totals for the last 30 days', () => {
        const activities = new Subject<Array<IQBitTorrentStats>>();
        const service = {
            activities,
            getStats: () => of({
                identifier: 'qbittorrent-1',
                totalTorrents: 12,
                uploadRate: 10240,
                downloadRate: 1048576,
                totalLeeches: 4,
                downloadedLast30Days: 1073741824,
                uploadedLast30Days: 1610612736
            }),
            ngOnInit: vi.fn(),
            ngOnDestroy: vi.fn()
        } as unknown as QBitTorrentService;
        const component = new QBitTorrentDetailsComponent(service);
        component.item = { identifier: 'qbittorrent-1' } as any;

        component.ngOnInit();

        expect(component.formattedDownloadedLast30Days()).toBe('1.0 GB');
        expect(component.formattedUploadedLast30Days()).toBe('1.5 GB');
        expect(component.isLoading()).toBe(false);

        activities.next([{
            identifier: 'qbittorrent-1',
            totalTorrents: 14,
            uploadRate: 1024,
            downloadRate: 1073741824,
            totalLeeches: 5,
            downloadedLast30Days: 524288000,
            uploadedLast30Days: 15728640
        }]);

        expect(component.formattedDownloadedLast30Days()).toBe('500 MB');
        expect(component.formattedUploadedLast30Days()).toBe('15 MB');
        expect(component.stats()?.totalTorrents).toBe(14);

        component.ngOnDestroy();
        expect(service.ngOnInit).toHaveBeenCalledOnce();
        expect(service.ngOnDestroy).toHaveBeenCalledOnce();
    });

    it('stops loading when the initial request is canceled', () => {
        const activities = new Subject<Array<IQBitTorrentStats>>();
        const service = {
            activities,
            getStats: () => NEVER,
            ngOnInit: vi.fn(),
            ngOnDestroy: vi.fn()
        } as unknown as QBitTorrentService;
        const component = new QBitTorrentDetailsComponent(service);
        component.item = { identifier: 'qbittorrent-1' } as any;

        component.ngOnInit();
        expect(component.isLoading()).toBe(true);

        component.ngOnDestroy();

        expect(component.isLoading()).toBe(false);
    });
});
