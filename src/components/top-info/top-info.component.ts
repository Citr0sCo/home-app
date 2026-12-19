import { Component, OnDestroy, OnInit, signal, WritableSignal } from '@angular/core';
import { Subscription } from 'rxjs';
import { IStatResponse } from '../../services/stats-service/types/stat.response';
import { StatService } from '../../services/stats-service/stat.service';
import { IStatModel } from '../../services/stats-service/types/stat-model.type';
import { INodeStats } from '../../services/stats-service/types/node-stats.type';

@Component({
    selector: 'top-info',
    templateUrl: './top-info.component.html',
    styleUrls: ['./top-info.component.scss'],
    standalone: false
})
export class TopInfoComponent implements OnInit, OnDestroy {

    public allStats: WritableSignal<Array<IStatModel>> = signal<Array<IStatModel>>(new Array<IStatModel>());
    public nodes: WritableSignal<Array<INodeStats>> = signal<Array<INodeStats>>(new Array<INodeStats>());

    private readonly _subscriptions: Subscription = new Subscription();
    private readonly _statService: StatService;

    constructor(statService: StatService) {
        this._statService = statService;
    }

    public ngOnInit(): void {

        this._subscriptions.add(
            this._statService.getAll()
                .subscribe((response: IStatResponse | null) => {
                    this.allStats.set(response?.stats ?? new Array<IStatModel>());
                    this.nodes.set(response?.nodes ?? new Array<INodeStats>());
                })
        );

        this._subscriptions.add(
            this._statService.stats
                .asObservable()
                .subscribe((response: IStatResponse | null) => {
                    this.allStats.set(response?.stats ?? new Array<IStatModel>());
                    this.nodes.set(response?.nodes ?? new Array<INodeStats>());
                })
        );

        this._statService.ngOnInit();
    }

    public ngOnDestroy(): void {
        this._statService.ngOnDestroy();

        this._subscriptions.unsubscribe();
    }
}
