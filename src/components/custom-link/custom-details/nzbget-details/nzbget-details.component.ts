import { Component, Input, OnDestroy, OnInit, signal, WritableSignal } from '@angular/core';
import { finalize, Subject, takeUntil } from 'rxjs';
import { formatBytes } from '../../../../core/byte-format';
import { ILink } from '../../../../services/link-service/types/link.type';
import { NzbGetService } from '../../../../services/nzbget-service/nzbget.service';
import { INzbGetStats } from '../../../../services/nzbget-service/types/nzbget-stats.type';

@Component({
    selector: 'nzbget-details',
    templateUrl: './nzbget-details.component.html',
    styleUrls: ['./nzbget-details.component.scss'],
    standalone: false
})
export class NzbGetDetailsComponent implements OnInit, OnDestroy {

    @Input()
    public item: ILink | null = null;

    public stats: WritableSignal<INzbGetStats | null> = signal<INzbGetStats | null>(null);
    public formattedDownloadedLast30Days: WritableSignal<string> = signal<string>('0 B');
    public isLoading: WritableSignal<boolean> = signal<boolean>(true);

    private readonly _destroy: Subject<void> = new Subject();
    private readonly _nzbGetService: NzbGetService;

    constructor(nzbGetService: NzbGetService) {
        this._nzbGetService = nzbGetService;
    }

    public ngOnInit(): void {
        this._nzbGetService.getStats(this.item?.identifier!)
            .pipe(
                takeUntil(this._destroy),
                finalize(() => this.isLoading.set(false))
            )
            .subscribe({
                next: (stats: INzbGetStats) => {
                    this.updateStats(stats);
                    this.isLoading.set(false);
                },
                error: () => this.isLoading.set(false)
            });

        this._nzbGetService.activities
            .asObservable()
            .pipe(takeUntil(this._destroy))
            .subscribe((activities: Array<INzbGetStats>) => {
                const stats = activities.find((activity) => activity.identifier === this.item?.identifier) ?? null;
                if (stats) {
                    this.updateStats(stats);
                }
                this.isLoading.set(false);
            });

        this._nzbGetService.ngOnInit();
    }

    public ngOnDestroy(): void {
        this._nzbGetService.ngOnDestroy();
        this._destroy.next();
        this._destroy.complete();
    }

    private updateStats(stats: INzbGetStats): void {
        this.stats.set(stats);
        this.formattedDownloadedLast30Days.set(formatBytes(stats.downloadedLast30Days));
    }
}
