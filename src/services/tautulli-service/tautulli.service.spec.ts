import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { TautulliRepository } from './tautulli.repository';
import { TautulliService } from './tautulli.service';
import { WebSocketService } from '../websocket-service/web-socket.service';

describe('TautulliService', () => {
    beforeEach(() => {
        vi.spyOn(WebSocketService, 'instance').mockReturnValue({
            subscribe: vi.fn(),
            unsubscribe: vi.fn()
        } as unknown as WebSocketService);
    });

    afterEach(() => vi.restoreAllMocks());

    it('can be injected without a WebSocketService provider', () => {
        TestBed.configureTestingModule({
            providers: [TautulliService, TautulliRepository, provideHttpClient()]
        });

        expect(TestBed.inject(TautulliService)).toBeInstanceOf(TautulliService);
    });

    it('refreshes stats from the repository instead of returning a websocket snapshot', () => {
        const repository = {
            getStats: vi.fn(() => of({
                identifier: 'tautulli-1',
                totalMovies: 120,
                totalShows: 45,
                totalUsers: 8
            }))
        } as unknown as TautulliRepository;
        const service = new TautulliService(repository);
        service.handleNewActivity({
            Response: {
                Data: {
                    Activities: [{
                        Identifier: 'tautulli-1',
                        TotalMovies: 1,
                        TotalShows: 2,
                        TotalUsers: 3
                    }]
                }
            }
        });

        let result;
        service.getStats('tautulli-1').subscribe((stats) => result = stats);

        expect(repository.getStats).toHaveBeenCalledWith('tautulli-1');
        expect(result).toEqual({
            identifier: 'tautulli-1',
            totalMovies: 120,
            totalShows: 45,
            totalUsers: 8
        });
    });

    it('requests fresh stats for every widget read', () => {
        const repository = {
            getStats: vi.fn()
                .mockReturnValueOnce(of({ identifier: 'tautulli-1', totalMovies: 1, totalShows: 2, totalUsers: 3 }))
                .mockReturnValueOnce(of({ identifier: 'tautulli-1', totalMovies: 4, totalShows: 5, totalUsers: 6 }))
        } as unknown as TautulliRepository;
        const service = new TautulliService(repository);
        let result;

        service.getStats('tautulli-1').subscribe((stats) => result = stats);
        service.getStats('tautulli-1').subscribe((stats) => result = stats);

        expect(repository.getStats).toHaveBeenCalledTimes(2);
        expect(result).toEqual({
            identifier: 'tautulli-1',
            totalMovies: 4,
            totalShows: 5,
            totalUsers: 6
        });
    });
});
