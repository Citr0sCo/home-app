import { Injectable, Signal, signal, WritableSignal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { WebSocketService } from '../websocket-service/web-socket.service';
import { WebSocketKey } from '../websocket-service/types/web-socket.key';
import { ContainerUsageMapper } from './container-usage.mapper';
import { ContainerUsageRepository } from './container-usage.repository';
import { IContainerUsageResponse } from './types/container-usage.type';

/**
 * CPU and memory of the containers on every docker host set up on the
 * settings page, kept current over the websocket.
 */
@Injectable()
export class ContainerUsageService {

    private readonly _usage: WritableSignal<IContainerUsageResponse | null> = signal<IContainerUsageResponse | null>(null);
    private readonly _repository: ContainerUsageRepository;
    private _isListening: boolean = false;

    constructor(repository: ContainerUsageRepository) {
        this._repository = repository;
    }

    public get usage(): Signal<IContainerUsageResponse | null> {
        return this._usage.asReadonly();
    }

    public listen(): void {
        if (this._isListening) {
            return;
        }

        this._isListening = true;
        WebSocketService.instance().subscribe(WebSocketKey.ContainerUsage, (payload: any) => {
            this._usage.set(ContainerUsageMapper.map(payload));
        });
    }

    /** Reads the hosts now, for example straight after they were changed. */
    public refresh(): Observable<IContainerUsageResponse> {
        return this._repository.get().pipe(tap((usage) => this._usage.set(usage)));
    }
}
