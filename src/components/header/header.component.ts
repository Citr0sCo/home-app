import { ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, QueryList, signal, ViewChild, ViewChildren, WritableSignal } from '@angular/core';
import { Subscription } from 'rxjs';
import { LinkService } from '../../services/link-service/link.service';
import { IColumn } from '../../services/link-service/types/column.type';
import { WebSocketService } from '../../services/websocket-service/web-socket.service';
import { WebSocketKey } from '../../services/websocket-service/types/web-socket.key';
import { findLinkSearchResults, ILinkSearchResult } from './link-search';
import { PendingRequestCancellationService } from '../../services/pending-request-cancellation.service';

@Component({
    selector: 'header-component',
    templateUrl: './header.component.html',
    styleUrls: ['./header.component.scss'],
    standalone: false
})
export class HeaderComponent implements OnInit, OnDestroy {

    @ViewChild('dialogSearchInput')
    public dialogSearchInput!: ElementRef<HTMLInputElement>;

    @ViewChild('searchOverlay')
    public searchOverlay?: ElementRef<HTMLElement>;

    @ViewChildren('searchResult')
    public searchResultElements!: QueryList<ElementRef<HTMLButtonElement>>;

    // A signal, because Angular 22 components are OnPush by default and would
    // not repaint for a field changed from a timer.
    public currentTime: WritableSignal<Date> = signal<Date>(new Date());
    public webQuery: string = '';
    public isConnected: WritableSignal<boolean> = signal<boolean>(false);
    public isSearchOpen: WritableSignal<boolean> = signal<boolean>(false);
    public searchResults: WritableSignal<Array<ILinkSearchResult>> = signal<Array<ILinkSearchResult>>([]);
    public selectedResultIndex: WritableSignal<number> = signal<number>(-1);

    private readonly _subscriptions: Subscription = new Subscription();
    private readonly _changeDetectorRef: ChangeDetectorRef;
    private readonly _webSocketService: WebSocketService;
    private readonly _linkService: LinkService;
    private readonly _pendingRequestCancellationService: PendingRequestCancellationService;
    private _columns: Array<IColumn> = [];
    private _isTrackingSearchViewport: boolean = false;

    constructor(changeDetectorRef: ChangeDetectorRef, linkService: LinkService, pendingRequestCancellationService: PendingRequestCancellationService) {
        this._changeDetectorRef = changeDetectorRef;
        this._linkService = linkService;
        this._pendingRequestCancellationService = pendingRequestCancellationService;
        this._webSocketService = WebSocketService.instance();
    }

    public ngOnInit(): void {
        this._subscriptions.add(
            this._linkService.getAllColumns().subscribe((columns) => {
                this._columns = columns;
                this.updateSearchResults();
            })
        );

        this._subscriptions.add(
            this._webSocketService.isConnected
                .asObservable()
                .subscribe((isConnected: boolean) => {
                    this.isConnected.set(isConnected);

                    if (!this.isConnected()) {
                        console.log('Attempting to reconnect to websocket in 5 seconds...');
                        setTimeout(() => {
                            if (location.href.indexOf('https') > -1 || location.href.indexOf('localhost') > -1) {
                                this._webSocketService.connect(true);
                            } else {
                                this._webSocketService.connect();
                            }
                        }, 5000);
                    }
                })
        );

        const clock = setInterval(() => this.currentTime.set(new Date()), 1000);
        this._subscriptions.add(() => clearInterval(clock));

        this._webSocketService.send(WebSocketKey.Handshake, { Test: 'Hello World!' });
    }

    public getGreeting(): string {

        let greeting = 'Welcome';

        if (this.currentTime().getHours() < 12) {
            greeting = 'Good Morning';
        }
        if (this.currentTime().getHours() > 12) {
            greeting = 'Good Afternoon';
        }
        if (this.currentTime().getHours() > 18) {
            greeting = 'Good Evening';
        }

        return greeting;
    }

    public openSearch(): void {
        if (this.isSearchOpen()) {
            return;
        }

        this.isSearchOpen.set(true);
        this.updateSearchResults();

        // Render the dialog and focus it within the user gesture; mobile browsers
        // only open the keyboard when focus happens synchronously on tap.
        this._changeDetectorRef.detectChanges();
        this.dialogSearchInput?.nativeElement.focus();
        this.trackSearchViewport();
    }

    public closeSearch(): void {
        this.isSearchOpen.set(false);
        this.selectedResultIndex.set(-1);
        this.stopTrackingSearchViewport();
    }

    public updateSearchResults(): void {
        this.searchResults.set(findLinkSearchResults(this.searchableColumns(), this.webQuery));
        this.selectedResultIndex.set(-1);
    }

    public handleSearchKeydown(event: KeyboardEvent): void {
        if (event.key === 'Escape') {
            event.preventDefault();
            this.closeSearch();
            return;
        }

        if (event.key === 'ArrowDown') {
            event.preventDefault();
            this.selectResult(0);
            this.focusSelectedResult();
            return;
        }

        if (event.key === 'Enter' && this.selectedResultIndex() >= 0) {
            event.preventDefault();
            this.openSelectedResult();
        }
    }

    public handleResultKeydown(event: KeyboardEvent, index: number): void {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            this.selectResult(Math.min(index + 1, this.searchResults().length));
            this.focusSelectedResult();
            return;
        }

        if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (index === 0) {
                this.selectedResultIndex.set(-1);
                this.dialogSearchInput?.nativeElement.focus();
                return;
            }
            this.selectResult(index - 1);
            this.focusSelectedResult();
            return;
        }

        if (event.key === 'Enter') {
            event.preventDefault();
            this.openSelectedResult();
            return;
        }

        if (event.key === 'Escape') {
            event.preventDefault();
            this.closeSearch();
        }
    }

    public selectResult(index: number): void {
        this.selectedResultIndex.set(index);
    }

    public openResult(result: ILinkSearchResult): void {
        this._pendingRequestCancellationService.cancelAll();

        if (result.isGoogleSearch) {
            this.searchWeb();
            return;
        }

        if (result.link) {
            window.location.href = result.link.url;
        }
    }

    public handleSearchIconError(event: Event, result: ILinkSearchResult): void {
        if (!result.link) {
            return;
        }

        const image = event.target as HTMLImageElement;
        if ((result.link.iconUrl ?? '').indexOf('https://cdn.jsdelivr.net/') === -1) {
            result.link.iconUrl = `https://cdn.jsdelivr.net/gh/selfhst/icons/png/${(result.link.name ?? '').replace(/\s+/g, '-').toLowerCase()}.png`;
            image.src = result.link.iconUrl;
            return;
        }

        result.link.iconUrl = './assets/apps/default.png';
        image.src = result.link.iconUrl;
    }

    public searchWeb(): void {
        this._pendingRequestCancellationService.cancelAll();
        window.location.href = `https://www.google.com/search?q=${encodeURIComponent(this.webQuery)}`;
    }

    public ngOnDestroy(): void {
        this._subscriptions.unsubscribe();
        this.stopTrackingSearchViewport();
    }

    // iOS Safari pans the visual viewport instead of resizing the layout viewport
    // when the keyboard opens, so a fixed overlay with `inset: 0` gets pushed above
    // the screen. Track the visual viewport and pin the overlay to it instead.
    private readonly syncSearchViewport = (): void => {
        const viewport = window.visualViewport;
        const overlay = this.searchOverlay?.nativeElement;

        if (!viewport || !overlay) {
            return;
        }

        overlay.style.setProperty('--search-overlay-top', `${Math.max(0, viewport.offsetTop)}px`);
        overlay.style.setProperty('--search-overlay-height', `${viewport.height}px`);
    };

    private trackSearchViewport(): void {
        const viewport = window.visualViewport;

        if (!viewport || this._isTrackingSearchViewport) {
            return;
        }

        viewport.addEventListener('resize', this.syncSearchViewport);
        viewport.addEventListener('scroll', this.syncSearchViewport);
        this._isTrackingSearchViewport = true;
        this.syncSearchViewport();
    }

    private stopTrackingSearchViewport(): void {
        const viewport = window.visualViewport;

        if (!viewport || !this._isTrackingSearchViewport) {
            return;
        }

        viewport.removeEventListener('resize', this.syncSearchViewport);
        viewport.removeEventListener('scroll', this.syncSearchViewport);
        this._isTrackingSearchViewport = false;
    }

    /**
     * The dashboard's live columns while it is on screen, so links added since
     * this header was created are searchable; the cached snapshot read at
     * startup otherwise, for the pages that show no dashboard.
     */
    private searchableColumns(): Array<IColumn> {
        const trackedColumns = this._linkService.trackedColumns();
        return trackedColumns.length > 0 ? trackedColumns : this._columns;
    }

    private openSelectedResult(): void {
        const index = this.selectedResultIndex();
        const result = this.searchResults()[index] ?? {
            link: null,
            columnName: null,
            folderName: null,
            isGoogleSearch: true
        };

        this.openResult(result);
    }

    private focusSelectedResult(): void {
        setTimeout(() => this.searchResultElements.get(this.selectedResultIndex())?.nativeElement.focus());
    }
}
