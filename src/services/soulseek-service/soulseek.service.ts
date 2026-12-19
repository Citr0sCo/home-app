import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { WebSocketService } from '../websocket-service/web-socket.service';
import { WebSocketKey } from '../websocket-service/types/web-socket.key';
import { SoulseekMapper } from './soulseek.mapper';
import { SoulseekRepository } from './soulseek.repository';
import { ISoulseekStats } from './types/soulseek-stats.type';

@Injectable()
export class SoulseekService {

    public activities: Subject<Array<ISoulseekStats>> = new Subject<Array<ISoulseekStats>>();

    private readonly _repository: SoulseekRepository;
    private readonly _webSocketService: WebSocketService;

    constructor(
        repository: SoulseekRepository,
        webSocketService: WebSocketService = WebSocketService.instance()) {
        this._repository = repository;
        this._webSocketService = webSocketService;
    }

    public ngOnInit(): void {
        this._webSocketService.subscribe(WebSocketKey.SoulseekStats, (payload: any) => {
            this.handleNewActivity(payload);
        });
    }

    public getStats(identifier: string): Observable<ISoulseekStats> {
        return this._repository.getStats(identifier);
    }

    public handleNewActivity(payload: any): void {
        this.activities.next(SoulseekMapper.mapActivities(payload));
    }

    public ngOnDestroy(): void {
        this._webSocketService.unsubscribe(WebSocketKey.SoulseekStats);
    }
}
