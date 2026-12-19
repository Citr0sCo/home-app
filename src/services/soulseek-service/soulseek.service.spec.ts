import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { SoulseekRepository } from './soulseek.repository';
import { SoulseekService } from './soulseek.service';
import { WebSocketService } from '../websocket-service/web-socket.service';

describe('SoulseekService', () => {
    afterEach(() => vi.restoreAllMocks());

    it('can be injected without a WebSocketService provider', () => {
        vi.spyOn(WebSocketService, 'instance').mockReturnValue({
            subscribe: vi.fn(),
            unsubscribe: vi.fn()
        } as unknown as WebSocketService);

        TestBed.configureTestingModule({
            providers: [SoulseekService, SoulseekRepository, provideHttpClient()]
        });

        expect(TestBed.inject(SoulseekService)).toBeInstanceOf(SoulseekService);
    });
});
