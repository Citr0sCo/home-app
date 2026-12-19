import { of, Subject } from 'rxjs';
import { PlexService } from '../../../../services/plex-service/plex.service';
import { IPlexSession } from '../../../../services/plex-service/types/plex-session.type';
import { DataFreshness } from '../../../../core/data-freshness';
import { WebSocketKey } from '../../../../services/websocket-service/types/web-socket.key';
import { PlexDetailsComponent } from './plex-details.component';

describe('PlexDetailsComponent', () => {
    const start = new Date('2026-12-06T12:00:00Z');

    const session = (viewOffset: number, state: string = 'playing'): IPlexSession => ({
        user: 'me',
        fullTitle: 'Movie',
        state,
        viewOffset,
        duration: 600000,
        progressPercentage: (viewOffset / 600000) * 100,
        videoTranscodeDecision: 'direct play',
        isLiveTv: false
    });

    let updates: Subject<Array<IPlexSession>>;
    let component: PlexDetailsComponent;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(start);
        DataFreshness.reset();
        DataFreshness.record(WebSocketKey.PlexActivity, start);
        updates = new Subject<Array<IPlexSession>>();

        component = new PlexDetailsComponent({
            activity: updates,
            getActivity: () => of([session(60000)]),
            ngOnInit: vi.fn(),
            ngOnDestroy: vi.fn()
        } as unknown as PlexService);
        component.ngOnInit();
    });

    afterEach(() => {
        component.ngOnDestroy();
        vi.useRealTimers();
    });

    it('moves a playing session forward every second without new data', () => {
        expect(component.plexSessions()[0].viewOffset).toBe(60000);

        vi.advanceTimersByTime(3000);

        expect(component.plexSessions()[0].viewOffset).toBe(63000);
    });

    it('snaps to the reported position when fresh data arrives', () => {
        vi.advanceTimersByTime(30000);
        DataFreshness.record(WebSocketKey.PlexActivity, new Date(start.getTime() + 30000));

        updates.next([session(85000)]);

        expect(component.plexSessions()[0].viewOffset).toBe(85000);
    });

    it('keeps a paused session still', () => {
        updates.next([session(60000, 'paused')]);

        vi.advanceTimersByTime(5000);

        expect(component.plexSessions()[0].viewOffset).toBe(60000);
    });
});
