import { Component, computed, Input, OnDestroy, OnInit, Signal, signal, WritableSignal } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { ILink } from '../../../../services/link-service/types/link.type';
import { IPlexSession } from '../../../../services/plex-service/types/plex-session.type';
import { PlexService } from '../../../../services/plex-service/plex.service';
import { estimatePlexSession } from '../../../../services/plex-service/plex-progress';
import { DataFreshness } from '../../../../core/data-freshness';
import { WebSocketKey } from '../../../../services/websocket-service/types/web-socket.key';

@Component({
    selector: 'plex-details',
    templateUrl: './plex-details.component.html',
    styleUrls: ['./plex-details.component.scss'],
    standalone: false
})
export class PlexDetailsComponent implements OnInit, OnDestroy {

    @Input()
    public item: ILink | null = null;

    /**
     * The sessions as last reported, with playing ones moved forward every
     * second so the bars keep moving between the backend's minute-long polls.
     */
    public plexSessions: Signal<Array<IPlexSession>> = computed(() => {
        const now = this._now();
        return this._reportedSessions().map((session) => estimatePlexSession(session, this._reportedAt(), now));
    });
    public isLoading: WritableSignal<boolean> = signal<boolean>(true);

    private readonly _destroy: Subject<void> = new Subject();
    private readonly _reportedSessions: WritableSignal<Array<IPlexSession>> = signal<Array<IPlexSession>>([]);
    private readonly _reportedAt: WritableSignal<number> = signal<number>(Date.now());
    private readonly _now: WritableSignal<number> = signal<number>(Date.now());
    private _ticker: ReturnType<typeof setInterval> | null = null;
    private readonly _plexService: PlexService;

    constructor(plexService: PlexService) {
        this._plexService = plexService;
    }

    public ngOnInit() {
        // The backend pushes new sessions every few seconds while the page is
        // open, so only the first render needs a request.
        this._plexService.activity
            .pipe(takeUntil(this._destroy))
            .subscribe((response: Array<IPlexSession>) => this.showSessions(response));

        this._plexService.getActivity()
            .pipe(takeUntil(this._destroy))
            .subscribe({
                next: (response: Array<IPlexSession>) => this.showSessions(response),
                error: () => this.isLoading.set(false)
            });

        this._plexService.ngOnInit();

        this._ticker = setInterval(() => {
            if (this._reportedSessions().some((session) => session.state === 'playing')) {
                this._now.set(Date.now());
            }
        }, 1000);
    }

    public getTimeFromDuration(duration: number): string {

        const date = new Date(duration);

        let displayText = '';

        const hours = date.getUTCHours();
        if (hours > 0) {
            displayText += `${hours}:`;
        }

        const minutes = date.getMinutes();
        if (minutes < 10) {
            displayText += `0${minutes}:`;
        } else {
            displayText += `${minutes}:`;
        }

        const seconds = date.getSeconds();
        if (seconds < 10) {
            displayText += `0${seconds}`;
        } else {
            displayText += `${seconds}`;
        }

        return displayText;
    }

    public trimTitle(title: string): string {
        if (title.length > 18) {
            return `${title.slice(0, 18).trim()}...`;
        }
        return title;
    }

    public ngOnDestroy(): void {
        this._plexService.ngOnDestroy();

        if (this._ticker !== null) {
            clearInterval(this._ticker);
        }

        this._destroy.next();
        this._destroy.complete();
    }

    private showSessions(sessions: Array<IPlexSession>): void {
        // The backend's poll time is when these positions were true; fall back
        // to now if it is not known.
        const recordedAt = DataFreshness.recordedAt(WebSocketKey.PlexActivity)();
        this._reportedAt.set(recordedAt?.getTime() ?? Date.now());
        this._now.set(Date.now());
        this._reportedSessions.set(sessions);
        this.isLoading.set(false);
    }
}
