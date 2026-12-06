import { ChangeDetectionStrategy, Component, computed, input, OnDestroy, OnInit, signal, Signal } from '@angular/core';
import { DataFreshness } from '../../core/data-freshness';

const REFRESH_INTERVAL_MILLISECONDS = 10 * 1000;

/**
 * Shows when a widget's data was fetched, and marks it once it is old enough
 * that it should have been refreshed by now.
 */
@Component({
    selector: 'data-freshness',
    templateUrl: './data-freshness.component.html',
    styleUrls: ['./data-freshness.component.scss'],
    standalone: false,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class DataFreshnessComponent implements OnInit, OnDestroy {

    public readonly key = input.required<string>();

    public readonly recordedAt: Signal<Date | null> = computed(() => DataFreshness.recordedAt(this.key())());

    public readonly isStale: Signal<boolean> = computed(() => DataFreshness.isStale(this.recordedAt(), this._now()));

    private readonly _now = signal<number>(Date.now());
    private _timer: ReturnType<typeof setInterval> | null = null;

    public ngOnInit(): void {
        this._timer = setInterval(() => this._now.set(Date.now()), REFRESH_INTERVAL_MILLISECONDS);
    }

    public ngOnDestroy(): void {
        if (this._timer !== null) {
            clearInterval(this._timer);
        }
    }
}
