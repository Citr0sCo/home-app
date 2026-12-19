import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { WebSocketService } from '../websocket-service/web-socket.service';
import { WebSocketKey } from '../websocket-service/types/web-socket.key';
import { NzbGetMapper } from './nzbget.mapper';
import { NzbGetRepository } from './nzbget.repository';
import { INzbGetStats } from './types/nzbget-stats.type';

@Injectable()
export class NzbGetService {

    public activities: Subject<Array<INzbGetStats>> = new Subject<Array<INzbGetStats>>();

    private readonly _repository: NzbGetRepository;
    private readonly _webSocketService: WebSocketService;

    constructor(repository: NzbGetRepository) {
        this._repository = repository;
        this._webSocketService = WebSocketService.instance();
    }

    public ngOnInit(): void {
        this._webSocketService.subscribe(WebSocketKey.NzbGetStats, (payload: any) => {
            this.handleNewActivity(payload);
        });
    }

    public getStats(identifier: string): Observable<INzbGetStats> {
        return this._repository.getStats(identifier);
    }

    public handleNewActivity(payload: any): void {
        this.activities.next(NzbGetMapper.mapActivities(payload));
    }

    public ngOnDestroy(): void {
        this._webSocketService.unsubscribe(WebSocketKey.NzbGetStats);
    }
}
