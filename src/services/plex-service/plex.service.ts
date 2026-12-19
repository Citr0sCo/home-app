import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { PlexRepository } from './plex.repository';
import { IPlexSession } from './types/plex-session.type';
import { WebSocketService } from '../websocket-service/web-socket.service';
import { WebSocketKey } from '../websocket-service/types/web-socket.key';
import { PlexMapper } from './plex.mapper';

@Injectable()
export class PlexService {

    public activity: Subject<Array<IPlexSession>> = new Subject<Array<IPlexSession>>();

    private _repository: PlexRepository;

    constructor(repository: PlexRepository) {
        this._repository = repository;
    }

    public ngOnInit(): void {
        WebSocketService.instance().subscribe(WebSocketKey.PlexActivity, (payload: any) => {
            this.activity.next(PlexMapper.mapActivity(payload));
        });
    }

    public getActivity(): Observable<Array<IPlexSession>> {
        return this._repository.getActivity();
    }

    public ngOnDestroy(): void {
        WebSocketService.instance().unsubscribe(WebSocketKey.PlexActivity);
    }

}