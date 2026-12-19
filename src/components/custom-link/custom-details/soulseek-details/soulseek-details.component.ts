import { Component, Input, OnDestroy, OnInit, signal, WritableSignal } from '@angular/core';
import { finalize, Subject, takeUntil } from 'rxjs';
import { ILink } from '../../../../services/link-service/types/link.type';
import { SoulseekService } from '../../../../services/soulseek-service/soulseek.service';
import { ISoulseekStats } from '../../../../services/soulseek-service/types/soulseek-stats.type';

@Component({
    selector: 'soulseek-details',
    templateUrl: './soulseek-details.component.html',
    styleUrls: ['./soulseek-details.component.scss'],
    standalone: false
})
export class SoulseekDetailsComponent implements OnInit, OnDestroy {

    @Input()
    public item: ILink | null = null;

    public stats: WritableSignal<ISoulseekStats | null> = signal<ISoulseekStats | null>(null);
    public formattedDownloaded: WritableSignal<string> = signal<string>('0 B');
    public formattedUploaded: WritableSignal<string> = signal<string>('0 B');
    public formattedRatio: WritableSignal<string> = signal<string>('-');
    public isLoading: WritableSignal<boolean> = signal<boolean>(true);

    private readonly _destroy: Subject<void> = new Subject();
    private readonly _soulseekService: SoulseekService;

    constructor(soulseekService: SoulseekService) {
        this._soulseekService = soulseekService;
    }

    public ngOnInit(): void {
        this._soulseekService.getStats(this.item?.identifier!)
            .pipe(
                takeUntil(this._destroy),
                finalize(() => this.isLoading.set(false))
            )
            .subscribe({
                next: (stats: ISoulseekStats) => {
                    this.updateStats(stats);
                    this.isLoading.set(false);
                },
                error: () => this.isLoading.set(false)
            });

        this._soulseekService.activities
            .asObservable()
            .pipe(takeUntil(this._destroy))
            .subscribe((activities: Array<ISoulseekStats>) => {
                const stats = activities.find((activity) => activity.identifier === this.item?.identifier) ?? null;
                if (stats) {
                    this.updateStats(stats);
                }
                this.isLoading.set(false);
            });

        this._soulseekService.ngOnInit();
    }

    public ngOnDestroy(): void {
        this._soulseekService.ngOnDestroy();
        this._destroy.next();
        this._destroy.complete();
    }

    private updateStats(stats: ISoulseekStats): void {
        this.stats.set(stats);
        this.formattedDownloaded.set(this.formatBytes(stats.downloadedBytes));
        this.formattedUploaded.set(this.formatBytes(stats.uploadedBytes));
        this.formattedRatio.set(stats.ratio === null ? '-' : stats.ratio.toFixed(2));
    }

    private formatBytes(bytes: number): string {
        if (!bytes || bytes <= 0) {
            return '0 B';
        }

        const units = ['B', 'KB', 'MB', 'GB', 'TB'];
        const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
        const value = bytes / Math.pow(1024, unitIndex);

        return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unitIndex]}`;
    }
}
