import { ChangeDetectionStrategy, Component, computed, EventEmitter, Input, OnDestroy, OnInit, Output, Signal, signal, WritableSignal } from '@angular/core';
import { DataFreshness, describeAge } from '../../core/data-freshness';
import { finalize, first, Subject, takeUntil } from 'rxjs';
import { HealthCheckService, IHealthCheckResult } from '../../services/healthcheck-service/healthcheck.service';

@Component({
    selector: 'url-health-checker',
    templateUrl: './url-health-checker.component.html',
    styleUrls: ['./url-health-checker.component.scss'],
    standalone: false,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class UrlHealthCheckerComponent implements OnInit, OnDestroy {

    @Input()
    public url: string = '';

    @Input()
    public host: string = '';

    @Input()
    public port: number = 0;

    @Input()
    public linkReference: string | null = null;

    /** The feed behind the link's widget, whose age the tooltip shows. */
    @Input()
    public set freshnessKey(key: string | null) {
        this._freshnessKey.set(key);
    }

    @Output()
    public statusChanged: EventEmitter<string> = new EventEmitter<string>();

    public isSecure: WritableSignal<boolean> = signal<boolean>(false);

    public status: WritableSignal<string> = signal<string>('');

    public statusDescription: WritableSignal<string> = signal<string>('Unknown state');

    public responseTime: WritableSignal<number> = signal<number>(0);

    public isLoading: WritableSignal<boolean> = signal<boolean>(true);

    /** The status, and how old the widget's data is, read when the pointer arrives. */
    public readonly tooltip: Signal<string> = computed(() => {
        const key = this._freshnessKey();
        const recordedAt = key ? DataFreshness.recordedAt(key)() : null;

        if (!recordedAt) {
            return this.statusDescription();
        }

        const stale = DataFreshness.isStale(recordedAt, this._hoveredAt()) ? ' (overdue)' : '';
        return `${this.statusDescription()}\nWidget data updated ${describeAge(recordedAt, this._hoveredAt())}${stale}`;
    });

    private readonly _freshnessKey: WritableSignal<string | null> = signal<string | null>(null);
    private readonly _hoveredAt: WritableSignal<number> = signal<number>(Date.now());

    private readonly _destroy: Subject<void> = new Subject();
    private _isLiveCheckRequested = false;
    private readonly _healthCheckService: HealthCheckService;

    constructor(healthCheckService: HealthCheckService) {
        this._healthCheckService = healthCheckService;
    }

    public ngOnInit(): void {

        this.isSecure.set(this.url.toLowerCase().startsWith('https://'));

        if (!this.linkReference) {
            this.runLiveCheck();
            return;
        }

        // Show the result the backend recorded on its last background check.
        // Only a link it has never checked is checked live from here.
        this._healthCheckService.watch(this.linkReference)
            .pipe(takeUntil(this._destroy))
            .subscribe((result: IHealthCheckResult | null) => {
                if (result) {
                    this.applyResult(result.statusCode, result.statusDescription, result.durationInMilliseconds);
                } else if (!this._isLiveCheckRequested) {
                    this.runLiveCheck();
                }
            });
    }

    public refreshTooltip(): void {
        this._hoveredAt.set(Date.now());
    }

    public determineResponseTime(responseTime: number): string {

        if (responseTime >= 1000) {
            return `${Math.round((responseTime / 1000) * 100) / 100} s`;
        }

        return `${responseTime} ms`;
    }

    public ngOnDestroy(): void {
        this._destroy.next();
        this._destroy.complete();
    }

    private runLiveCheck(): void {
        this._isLiveCheckRequested = true;
        const target = this.port > 0 ? `${this.host}:${this.port}` : this.host;

        this._healthCheckService.check(target, this.isSecure(), this.linkReference)
            .pipe(
                first(),
                takeUntil(this._destroy),
                finalize(() => this.isLoading.set(false))
            )
            .subscribe({
                next: (response: any) => this.applyResult(
                    response.StatusCode,
                    response.StatusDescription,
                    response.DurationInMilliseconds
                ),
                error: (error) => {
                    this.status.set('down');
                    this.statusDescription.set('Service is down.');
                    this.responseTime.set(0);
                    this.isLoading.set(false);
                    this.statusChanged.emit(this.status());
                    console.error(error);
                }
            });
    }

    private applyResult(statusCode: number, statusDescription: string | null, durationInMilliseconds: number): void {
        const statusClass = statusCode.toString()[0];

        if (statusClass === '2' || statusClass === '3') {
            this.status.set('up');
            this.statusDescription.set('Service is reachable.');
        } else if (statusClass === '4') {
            this.status.set('warning');
            this.statusDescription.set(`Service has returned an '${statusDescription}' response.`);
        } else {
            this.status.set('down');
            this.statusDescription.set(statusDescription ?? 'Service is down.');
        }
        this.responseTime.set(durationInMilliseconds);
        this.isLoading.set(false);
        this.statusChanged.emit(this.status());
    }
}
