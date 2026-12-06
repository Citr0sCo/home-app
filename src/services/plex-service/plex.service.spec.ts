import { of } from 'rxjs';
import { PlexRepository } from './plex.repository';
import { PlexService } from './plex.service';
import { IPlexSession } from './types/plex-session.type';
import { WebSocketService } from '../websocket-service/web-socket.service';
import { WebSocketKey } from '../websocket-service/types/web-socket.key';

describe('PlexService', () => {
    it('requests current activity on every read instead of reusing a snapshot', () => {
        const firstSession = { fullTitle: 'First movie' } as IPlexSession;
        const secondSession = { fullTitle: 'Currently playing movie' } as IPlexSession;
        const repository = {
            getActivity: vi.fn()
                .mockReturnValueOnce(of([firstSession]))
                .mockReturnValueOnce(of([secondSession]))
        } as unknown as PlexRepository;
        const service = new PlexService(repository);
        let result: Array<IPlexSession> = [];

        service.getActivity().subscribe((sessions) => result = sessions);
        service.getActivity().subscribe((sessions) => result = sessions);

        expect(repository.getActivity).toHaveBeenCalledTimes(2);
        expect(result).toEqual([secondSession]);
    });
});

describe('PlexService websocket updates', () => {
    afterEach(() => vi.restoreAllMocks());

    it('publishes sessions pushed over the websocket', () => {
        let callback: ((payload: any) => void) | null = null;
        vi.spyOn(WebSocketService, 'instance').mockReturnValue({
            subscribe: (key: WebSocketKey, handler: (payload: any) => void) => {
                expect(key).toBe(WebSocketKey.PlexActivity);
                callback = handler;
            }
        } as unknown as WebSocketService);
        const service = new PlexService({} as PlexRepository);
        const received: Array<Array<IPlexSession>> = [];
        service.activity.subscribe((sessions) => received.push(sessions));

        service.ngOnInit();
        callback!({ Response: { Data: { Sessions: [{ FullTitle: 'Movie', User: 'me', ViewOffset: 10, Duration: 100 }] } } });
        callback!({ Response: { Data: { Sessions: null } } });

        expect(received[0][0].fullTitle).toBe('Movie');
        expect(received[1]).toEqual([]);
    });
});
