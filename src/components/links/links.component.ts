import { Component, computed, HostListener, OnDestroy, OnInit, Signal, signal, WritableSignal } from '@angular/core';
import { BehaviorSubject, Subject, switchMap, takeUntil } from 'rxjs';
import { LinkService } from '../../services/link-service/link.service';
import { IStatResponse } from '../../services/stats-service/types/stat.response';
import { StatService } from '../../services/stats-service/stat.service';
import { IBuild } from '../../services/build-service/types/build.type';
import { WebSocketService } from '../../services/websocket-service/web-socket.service';
import { WebSocketKey } from '../../services/websocket-service/types/web-socket.key';
import { IStatModel } from '../../services/stats-service/types/stat-model.type';
import { IColumn } from '../../services/link-service/types/column.type';
import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { ILink } from '../../services/link-service/types/link.type';
import { ColumnItems } from '../../services/link-service/column-items';
import { ContainerUsageService } from '../../services/container-usage-service/container-usage.service';
import { ContainerUsageMapper } from '../../services/container-usage-service/container-usage.mapper';

@Component({
    selector: 'links',
    templateUrl: './links.component.html',
    styleUrls: ['./links.component.scss'],
    standalone: false
})
export class LinksComponent implements OnInit, OnDestroy {

    public columns: WritableSignal<Array<IColumn>> = signal<Array<IColumn>>([]);

    public currentTime: Date = new Date();
    public builds: Array<IBuild> = [];
    public isEditModeEnabled: WritableSignal<boolean> = signal<boolean>(false);
    public allStats: WritableSignal<Array<IStatModel>> = signal<Array<IStatModel>>(new Array<IStatModel>());
    /**
     * What link cards show usage from: every docker host's containers once
     * hosts are set up on the settings page, otherwise this host's.
     */
    public linkStats: Signal<Array<IStatModel>> = computed(() => {
        const usage = this._containerUsageService.usage();
        return usage?.isConfigured ? ContainerUsageMapper.toStatModels(usage.containers) : this.allStats();
    });
    public refreshCache: BehaviorSubject<boolean> = new BehaviorSubject<boolean>(false);
    public showWidgets: WritableSignal<boolean> = signal<boolean>(false);
    public hasDifferentLinks: WritableSignal<boolean> = signal<boolean>(false);

    private readonly _linkService: LinkService;
    private readonly _statService: StatService;
    private readonly _webSocketService: WebSocketService;
    private readonly _containerUsageService: ContainerUsageService;
    private readonly _destroy: Subject<void> = new Subject();

    constructor(linkService: LinkService, statService: StatService, containerUsageService: ContainerUsageService) {
        this._linkService = linkService;
        this._statService = statService;
        this._containerUsageService = containerUsageService;
        this._webSocketService = WebSocketService.instance();
    }

    public ngOnInit(): void {
        this._statService.getAll()
            .pipe(takeUntil(this._destroy))
            .subscribe((response: IStatResponse | null) => {
                this.allStats.set(response?.stats ?? new Array<IStatModel>());
            });

        this._statService.stats
            .asObservable()
            .subscribe((response: IStatResponse | null) => {
                this.allStats.set(response?.stats ?? new Array<IStatModel>());
            });

        this._containerUsageService.listen();
        this._containerUsageService.refresh()
            .pipe(takeUntil(this._destroy))
            .subscribe({ error: () => undefined });

        this._linkService.trackColumns(this.columns);

        this._linkService.getAllColumns()
            .pipe(takeUntil(this._destroy))
            .subscribe((columns) => this.columns.set(columns));

        this.loadBackendColumns();

        const showWidgets = localStorage.getItem('showWidgets');
        if (showWidgets !== null) {
            this.showWidgets.set(showWidgets === 'true');
            localStorage.setItem('showWidgets', this.showWidgets().toString());
        }

        setInterval(() => {
            this.currentTime = new Date();
        }, 1000);

        this._webSocketService.send(WebSocketKey.Handshake, { Test: 'Hello World!' });

        this._statService.ngOnInit();
    }

    /**
     * iOS keeps the dashboard in the back/forward cache while a link is open
     * and restores it as it was. Clicking a link cancels in-flight requests,
     * so the restored page may hold half-loaded data: fetch the links again.
     */
    @HostListener('window:pageshow', ['$event'])
    public handlePageShow(event: PageTransitionEvent): void {
        if (event.persisted && !this.isEditModeEnabled()) {
            this.loadBackendColumns();
        }
    }

    public refreshLinkCache(): void {
        this._linkService.cacheColumns(this.columns());
    }

    public refreshLinks(): void {
        this._linkService.getUpdatedColumns()
            .pipe(takeUntil(this._destroy))
            .subscribe((columns) => {
                this.columns.set(columns);
                this.hasDifferentLinks.set(false);
            });
    }

    public refreshFromBackend(): void {
        this.refreshCache.next(true);

        this._linkService.refreshCache()
            .pipe(
                switchMap(() => this._linkService.getUpdatedColumns()),
                takeUntil(this._destroy)
            )
            .subscribe((columns) => {
                this.columns.set(columns);
                this.hasDifferentLinks.set(false);
            });
    }

    public createColumn(): void {

        const request = {
            identifier: null,
            name: `Column ${this.columns().length + 1}`,
            icon: 'fas fa-file-alt',
            sortOrder: this.columns().length,
            links: [],
            folders: []
        } as IColumn;

        this._linkService.createColumn(request)
            .pipe(takeUntil(this._destroy))
            .subscribe((column) => {
                this.columns.update((columns) => [...columns, column]);
                this.refreshLinkCache();
            });
    }

    public removeColumn(identifier: string): void {
        this.columns.update((columns) => columns.filter((column) => column.identifier !== identifier));
        this.refreshLinkCache();
    }

    public toggleWidgets(): void {
        this.showWidgets.set(!this.showWidgets());
        localStorage.setItem('showWidgets', this.showWidgets().toString());
    }

    public persistChanges(): void {

        this.isEditModeEnabled.set(!this.isEditModeEnabled());

        if (this.isEditModeEnabled()) {
            return;
        }

        this.columns.set(this.columns().map((column) => {
            ColumnItems.write(column, ColumnItems.sort(column));
            return column;
        }));

        this._linkService.importColumns(this.columns()).subscribe(() => {
            this.refreshLinkCache();
        });
    }

    public drop($event: CdkDragDrop<Array<string>>): void {
        moveItemInArray(this.columns(), $event.previousIndex, $event.currentIndex);

        this.columns.set(this.columns().map((column, index) => {
            column.sortOrder = index;
            return column;
        }));

    }

    public ngOnDestroy(): void {
        this._statService.ngOnDestroy();
        this._destroy.next();
    }

    private loadBackendColumns(): void {
        this._linkService.getBackendColumns()
            .pipe(takeUntil(this._destroy))
            .subscribe({
                next: (backendColumns) => {
                    const cachedColumns = this.columns();

                    // Nothing cached (first visit, or the browser cleared its
                    // storage): show the backend's links instead of an empty page.
                    if (cachedColumns.length === 0) {
                        this.columns.set(backendColumns);
                        this._linkService.cacheColumns(backendColumns);
                        this.hasDifferentLinks.set(false);
                        return;
                    }

                    const mergedColumns = this._linkService.mergeLastAccessedAt(cachedColumns, backendColumns);
                    this.columns.set(mergedColumns);
                    this._linkService.cacheColumns(mergedColumns);
                    this.hasDifferentLinks.set(this._linkService.linksDiffer(mergedColumns, backendColumns));
                },
                error: () => this.hasDifferentLinks.set(false)
            });
    }
}
